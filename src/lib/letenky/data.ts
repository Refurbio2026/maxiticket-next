// Letenky z Travelpayouts Data API — čistá logika bez sieťových volaní
// (parsovanie odpovede, zlúčenie letísk do mesta, výber ponúk, odkazy).
// Sieť, cache a plánovač sú v `letenky.server.ts`.

export const ODLETY = ["BTS", "VIE"] as const;
export const OBLUBENE = [
  "BCN",
  "FCO",
  "MXP",
  "LON",
  "PAR",
  "ATH",
  "AGP",
  "NAP",
  "PMI",
  "LIS",
  "AMS",
];
export const POCET_AKCII = 8;
export const MENA = "eur";

/**
 * Mesto môže prísť pod kódom mesta aj letiska. Kľúč je kód, pod ktorým ho
 * zobrazujeme; hodnoty sú kódy, ktoré sa doň zlučujú.
 */
export const ZLUCENIE: Record<string, string[]> = {
  FCO: ["CIA", "ROM"],
  MXP: ["BGY", "LIN", "MIL"],
  LON: ["LHR", "LGW", "STN", "LTN", "LCY", "SEN"],
  PAR: ["CDG", "ORY", "BVA"],
};
const ALIAS: Record<string, string> = Object.fromEntries(
  Object.entries(ZLUCENIE).flatMap(([hlavny, ine]) => ine.map((k) => [k, hlavny])),
);
export const hlavnyKod = (kod: string): string => ALIAS[kod] ?? kod;

/** Slovenské názvy obľúbených miest; ostatné idú z číselníka Travelpayouts. */
export const NAZVY_SK: Record<string, string> = {
  BCN: "Barcelona",
  FCO: "Rím",
  ROM: "Rím",
  MXP: "Miláno",
  MIL: "Miláno",
  LON: "Londýn",
  PAR: "Paríž",
  ATH: "Atény",
  AGP: "Málaga",
  NAP: "Neapol",
  PMI: "Palma de Mallorca",
  LIS: "Lisabon",
  AMS: "Amsterdam",
  VIE: "Viedeň",
  BTS: "Bratislava",
};

export type Ponuka = {
  origin: string;
  destination: string;
  price: number;
  airline: string;
  flight_number?: number | string;
  departure_at: string;
  return_at: string | null;
  expires_at: string | null;
  prestupy: number;
};

/**
 * Rozbalí `{ data: { DEST: { "0": {...}, "1": {...} } } }` na zoznam ponúk.
 * Vnorený kľúč je počet prestupov. Neplatné, vypršané a už odletené ponuky
 * sa zahodia; kód cieľa sa zlúči na hlavný kód mesta.
 */
export function rozbalOdpoved(origin: string, telo: unknown, now = new Date()): Ponuka[] {
  const data = (telo as { data?: unknown } | null)?.data;
  if (!data || typeof data !== "object") return [];
  const out: Ponuka[] = [];
  for (const [dest, podlaPrestupov] of Object.entries(data as Record<string, unknown>)) {
    if (!podlaPrestupov || typeof podlaPrestupov !== "object") continue;
    for (const [kluc, p] of Object.entries(podlaPrestupov as Record<string, unknown>)) {
      const o = p as Record<string, unknown>;
      const price = Number(o?.price);
      const prestupy = Number(kluc);
      const departure = typeof o?.departure_at === "string" ? o.departure_at : "";
      if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(prestupy) || !departure)
        continue;
      const expires = typeof o.expires_at === "string" ? o.expires_at : null;
      if (expires && Date.parse(expires) < now.getTime()) continue;
      if (Date.parse(departure) < now.getTime()) continue;
      out.push({
        origin,
        destination: hlavnyKod(dest.toUpperCase()),
        price,
        airline: typeof o.airline === "string" ? o.airline : "",
        flight_number: o.flight_number as number | string | undefined,
        departure_at: departure,
        return_at: typeof o.return_at === "string" ? o.return_at : null,
        expires_at: expires,
        prestupy,
      });
    }
  }
  return out;
}

const lacnejsia = (a: Ponuka, b: Ponuka) =>
  a.price - b.price || a.departure_at.localeCompare(b.departure_at);

/**
 * Akciové letenky: najlacnejšie priame lety, každá destinácia najviac raz
 * (najlacnejšia ponuka zo všetkých odletov). Cieľ zhodný s odletom vynecháme.
 */
export function vyberAkcie(ponuky: Ponuka[], pocet = POCET_AKCII): Ponuka[] {
  const naj = new Map<string, Ponuka>();
  for (const p of ponuky) {
    if (p.prestupy !== 0) continue;
    if ((ODLETY as readonly string[]).includes(p.destination)) continue;
    const s = naj.get(p.destination);
    if (!s || lacnejsia(p, s) < 0) naj.set(p.destination, p);
  }
  return [...naj.values()].sort(lacnejsia).slice(0, pocet);
}

/**
 * Obľúbená destinácia: najlacnejší priamy let, inak najlacnejšia ponuka
 * s prestupom. Destinácia bez ceny sa vynechá. Poradie podľa zoznamu.
 */
export function vyberDestinacie(ponuky: Ponuka[], ciele = OBLUBENE): Ponuka[] {
  const out: Ponuka[] = [];
  for (const ciel of ciele) {
    const pre = ponuky.filter((p) => p.destination === ciel).sort(lacnejsia);
    const priamy = pre.find((p) => p.prestupy === 0);
    const vyber = priamy ?? pre[0];
    if (vyber) out.push(vyber);
  }
  return out;
}

export const datumIso = (s: string | null): string | null => (s ? s.slice(0, 10) : null);

/** Odkaz na rezerváciu na fly.maxisky.eu. */
export function odkazNaLet(
  p: Pick<Ponuka, "origin" | "destination" | "departure_at" | "return_at">,
): string {
  const q = new URLSearchParams({
    origin_iata: p.origin,
    destination_iata: p.destination,
    adults: "1",
    currency: MENA,
  });
  const tam = datumIso(p.departure_at);
  const spat = datumIso(p.return_at);
  if (tam) q.set("depart_date", tam);
  if (spat) q.set("return_date", spat);
  return `https://fly.maxisky.eu/flights/?${q.toString()}`;
}

export type Dopravca = { name: string; lowcost: boolean };

export type PolozkaLetu = {
  origin: string;
  destination: string;
  city: string;
  price: number;
  currency: "EUR";
  roundTrip: boolean;
  departAt: string;
  returnAt: string | null;
  airline: { code: string; name: string; lowcost: boolean };
  direct: boolean;
  url: string;
};

export type OdpovedLetov = {
  generated_at: string | null;
  snapshot_date: string | null;
  currency: "EUR";
  round_trip: true;
  stale: boolean;
  deals: PolozkaLetu[];
  destinations: PolozkaLetu[];
};

export const PRAZDNA_ODPOVED: OdpovedLetov = {
  generated_at: null,
  snapshot_date: null,
  currency: "EUR",
  round_trip: true,
  stale: true,
  deals: [],
  destinations: [],
};

/**
 * Názov mesta z číselníka Travelpayouts (anglicky). Zlúčené mestá sa hľadajú aj
 * pod kódmi letísk a mesta (FCO → ROM „Rome“). Slovenský názov dopĺňa až
 * prehliadač podľa jazyka (`NAZVY_SK`).
 */
export function nazovMesta(kod: string, mesta: Record<string, string>): string {
  if (mesta[kod]) return mesta[kod];
  for (const alias of ZLUCENIE[kod] ?? []) if (mesta[alias]) return mesta[alias];
  return kod;
}

export function naPolozku(
  p: Ponuka,
  mesta: Record<string, string>,
  dopravcovia: Record<string, Dopravca>,
): PolozkaLetu {
  const d = dopravcovia[p.airline];
  return {
    origin: p.origin,
    destination: p.destination,
    city: nazovMesta(p.destination, mesta),
    price: Math.round(p.price),
    currency: "EUR",
    roundTrip: !!p.return_at,
    departAt: p.departure_at,
    returnAt: p.return_at,
    airline: { code: p.airline, name: d?.name ?? p.airline, lowcost: !!d?.lowcost },
    direct: p.prestupy === 0,
    url: odkazNaLet(p),
  };
}
