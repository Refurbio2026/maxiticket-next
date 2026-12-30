// Letenky z Travelpayouts Data API — sieť, cache a plánovač (len server).
//
// Ceny sa obnovujú pri štarte servera a potom každých 45 minút. Web beží ako
// trvalý Node proces (pm2), preto stačí plánovač v pamäti; posledný snímok sa
// navyše ukladá na disk, aby reštart neukázal prázdne sekcie. Verejný endpoint
// číta výhradne z cache — návštevník nikdy nespustí volanie Travelpayouts.
//
// Pri chybe, limite 429 alebo prázdnom výsledku ostáva posledný snímok
// a označí sa `stale: true`. Token ide v hlavičke X-Access-Token, nikdy do URL
// ani do logu.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { hodnota, pripravPristupy } from "../pristupy.server";
import {
  MENA,
  OBLUBENE,
  ODLETY,
  PRAZDNA_ODPOVED,
  naPolozku,
  rozbalOdpoved,
  vyberAkcie,
  vyberDestinacie,
  type Dopravca,
  type OdpovedLetov,
  type Ponuka,
} from "./data";

const API = "https://api.travelpayouts.com";
const TIMEOUT_MS = 15_000;
const OBNOVA_MS = 45 * 60_000;
const CISELNIK_MS = 7 * 24 * 3600_000;

const ADRESAR = process.env.FLIGHTS_CACHE_DIR || "/opt/maxiticket/cache/letenky";
const SUBOR_SNIMKU = "snimok.json";
const SUBOR_MIEST = "mesta.json";
const SUBOR_DOPRAVCOV = "dopravcovia.json";

export class ChybaApi extends Error {
  constructor(
    message: string,
    readonly stav?: number,
  ) {
    super(message);
  }
}

/** Token: premenná prostredia, inak token z admina (Systém → Integrácie). */
export async function tokenApi(): Promise<string | null> {
  const env = process.env.TRAVELPAYOUTS_API_TOKEN?.trim();
  if (env) return env;
  try {
    await pripravPristupy();
    return hodnota("travelpayouts", "TRAVELPAYOUTS_TOKEN")?.trim() || null;
  } catch {
    return null;
  }
}

type Fetch = typeof fetch;

async function getJson(url: string, token: string | null, f: Fetch): Promise<unknown> {
  const r = await f(url, {
    headers: { accept: "application/json", ...(token ? { "x-access-token": token } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) throw new ChybaApi(`HTTP ${r.status}`, r.status);
  return r.json();
}

// ---------------------------------------------------------------------------
// Disk (atomický zápis cez dočasný súbor)
// ---------------------------------------------------------------------------
async function citaj<T>(subor: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(ADRESAR, subor), "utf8")) as T;
  } catch {
    return null;
  }
}
async function zapis(subor: string, data: unknown): Promise<void> {
  try {
    await mkdir(ADRESAR, { recursive: true });
    const ciel = path.join(ADRESAR, subor);
    const docasny = `${ciel}.${process.pid}.tmp`;
    await writeFile(docasny, JSON.stringify(data));
    await rename(docasny, ciel);
  } catch (e) {
    console.warn("[letenky] cache sa nepodarilo zapísať:", (e as Error).message);
  }
}

// ---------------------------------------------------------------------------
// Číselníky (7 dní)
// ---------------------------------------------------------------------------
type Ciselnik<T> = { stiahnute: number; data: Record<string, T> };

async function ciselnik<T>(
  subor: string,
  url: string,
  prevod: (x: Record<string, unknown>) => [string, T] | null,
  f: Fetch,
): Promise<Record<string, T>> {
  const ulozeny = await citaj<Ciselnik<T>>(subor);
  if (ulozeny && Date.now() - ulozeny.stiahnute < CISELNIK_MS) return ulozeny.data;
  try {
    const zoznam = await getJson(url, null, f);
    if (!Array.isArray(zoznam)) throw new ChybaApi("neplatný číselník");
    const data: Record<string, T> = {};
    for (const x of zoznam) {
      const par = prevod(x as Record<string, unknown>);
      if (par) data[par[0]] = par[1];
    }
    await zapis(subor, { stiahnute: Date.now(), data } satisfies Ciselnik<T>);
    return data;
  } catch {
    return ulozeny?.data ?? {};
  }
}

const nazovEn = (x: Record<string, unknown>) =>
  ((x.name_translations as { en?: string } | undefined)?.en || (x.name as string) || "").trim();

const mesta = (f: Fetch) =>
  ciselnik<string>(
    SUBOR_MIEST,
    `${API}/data/cities.json`,
    (x) => (typeof x.code === "string" && nazovEn(x) ? [x.code, nazovEn(x)] : null),
    f,
  );
const dopravcovia = (f: Fetch) =>
  ciselnik<Dopravca>(
    SUBOR_DOPRAVCOV,
    `${API}/data/airlines.json`,
    (x) =>
      typeof x.code === "string" && nazovEn(x)
        ? [x.code, { name: nazovEn(x), lowcost: x.is_lowcost === true }]
        : null,
    f,
  );

// ---------------------------------------------------------------------------
// Snímok cien
// ---------------------------------------------------------------------------
let pamat: OdpovedLetov | null = null;
let beziObnova: Promise<OdpovedLetov> | null = null;

/** Posledný snímok z pamäte, inak z disku, inak prázdne sekcie. */
export async function snimok(): Promise<OdpovedLetov> {
  if (pamat) return pamat;
  const z = await citaj<OdpovedLetov>(SUBOR_SNIMKU);
  if (z && Array.isArray(z.deals) && Array.isArray(z.destinations)) pamat = z;
  return pamat ?? PRAZDNA_ODPOVED;
}

async function oznacStary(dovod: string): Promise<OdpovedLetov> {
  const s = await snimok();
  console.warn(`[letenky] obnova zlyhala (${dovod}), ostáva posledný snímok`);
  if (s === PRAZDNA_ODPOVED) return s;
  pamat = { ...s, stale: true };
  await zapis(SUBOR_SNIMKU, pamat);
  return pamat;
}

/** Stiahne ceny, zostaví sekcie a uloží snímok. Súbežné volania sa zlúčia. */
export function obnovLetenky(f: Fetch = fetch): Promise<OdpovedLetov> {
  if (!beziObnova) {
    beziObnova = obnov(f).finally(() => {
      beziObnova = null;
    });
  }
  return beziObnova;
}

async function obnov(f: Fetch): Promise<OdpovedLetov> {
  const token = await tokenApi();
  if (!token) return oznacStary("chýba TRAVELPAYOUTS_API_TOKEN");
  const cena = (origin: string, destination?: string) =>
    `${API}/v1/prices/cheap?origin=${origin}&currency=${MENA}${destination ? `&destination=${destination}` : ""}`;
  try {
    const ponuky: Ponuka[] = [];
    for (const origin of ODLETY) {
      ponuky.push(...rozbalOdpoved(origin, await getJson(cena(origin), token, f)));
    }
    // Obľúbené z Bratislavy, ktoré súhrnná odpoveď nevrátila, sa dopýtajú
    // zvlášť (pri zlúčených mestách stačí hlavný kód — API vráti aj letiská).
    const zBts = ponuky.filter((p) => p.origin === "BTS");
    for (const ciel of OBLUBENE) {
      if (zBts.some((p) => p.destination === ciel)) continue;
      try {
        ponuky.push(...rozbalOdpoved("BTS", await getJson(cena("BTS", ciel), token, f)));
      } catch (e) {
        if (e instanceof ChybaApi && e.stav === 429) throw e;
      }
    }
    const deals = vyberAkcie(ponuky);
    const destinations = vyberDestinacie(ponuky.filter((p) => p.origin === "BTS"));
    if (deals.length === 0 && destinations.length === 0) return oznacStary("prázdny výsledok");

    const [m, d] = await Promise.all([mesta(f), dopravcovia(f)]);
    const teraz = new Date();
    pamat = {
      generated_at: teraz.toISOString(),
      snapshot_date: teraz.toISOString().slice(0, 10),
      currency: "EUR",
      round_trip: true,
      stale: false,
      deals: deals.map((p) => naPolozku(p, m, d)),
      destinations: destinations.map((p) => naPolozku(p, m, d)),
    };
    await zapis(SUBOR_SNIMKU, pamat);
    return pamat;
  } catch (e) {
    const stav = e instanceof ChybaApi ? e.stav : undefined;
    return oznacStary(stav === 429 ? "limit 429" : stav ? `HTTP ${stav}` : (e as Error).name);
  }
}

/** Plánovač: obnova pri štarte a potom každých 45 minút. Spustí sa raz. */
let planovac: ReturnType<typeof setInterval> | null = null;
export function spustPlanovacLeteniek(): void {
  if (planovac || process.env.VITEST) return;
  const kolo = () => void obnovLetenky().catch(() => undefined);
  setTimeout(kolo, 5_000);
  planovac = setInterval(kolo, OBNOVA_MS);
  planovac.unref?.();
}

/** Len pre testy. */
export function _vynulujPamat(): void {
  pamat = null;
}
