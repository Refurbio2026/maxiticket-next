// Ticketmaster — Discovery API v2.
// https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/
//
// Affiliate sledovanie rieši Impact: Publisher ID je naviazané na API kľúč
// v developer portáli, takže `url` z API je už sledovaný odkaz a neupravuje sa.
//
// Limity API, ktoré treba rešpektovať:
// - 5 požiadaviek za sekundu, 5 000 za deň (na kľúč),
// - hlboké stránkovanie: `page * size` musí byť < 1000. Viac než 1000 výsledkov
//   jedného dotazu sa nedá prečítať — preto sa ide po krajinách a dátumových
//   oknách a okno, ktoré narazí na strop, sa rozpolí.

import type { Env, ExternalProvider, FetchParams, NormalizedEvent } from "./types.ts";
import {
  cislo,
  cistyText,
  envList,
  envStr,
  httpUrl,
  kodKrajiny,
  orezRaw,
  plusDni,
  sleep,
} from "./util.ts";

const API = "https://app.ticketmaster.com/discovery/v2/events.json";
const SIZE = 200;
/** API vráti najviac `page * size < 1000`, teda prvých 1000 výsledkov. */
const HLBKA = 1000;
/** Rozostup požiadaviek: 4/s, pod limitom 5/s aj s rezervou na latenciu. */
const ROZOSTUP_MS = 250;
const OKNO_DNI = 14;
const MIN_OKNO_MS = 6 * 3_600_000;
const DEFAULT_KRAJINY = ["AT", "CZ", "PL", "HU", "DE"];

type TmImage = { url?: string; width?: number; ratio?: string; fallback?: boolean };
type TmVenue = {
  name?: string;
  city?: { name?: string };
  country?: { countryCode?: string };
  location?: { latitude?: string; longitude?: string };
  timezone?: string;
};
type TmEvent = {
  id: string;
  name?: string;
  url?: string;
  info?: string;
  description?: string;
  pleaseNote?: string;
  dates?: {
    start?: { dateTime?: string; localDate?: string; localTime?: string };
    end?: { dateTime?: string };
    timezone?: string;
    status?: { code?: string };
  };
  images?: TmImage[];
  priceRanges?: { min?: number; max?: number; currency?: string }[];
  classifications?: { segment?: { name?: string }; genre?: { name?: string } }[];
  _embedded?: { venues?: TmVenue[] };
};
type TmOdpoved = {
  _embedded?: { events?: TmEvent[] };
  page?: { totalElements?: number; totalPages?: number; number?: number };
};

/** Formát, ktorý API chce: bez milisekúnd, so `Z`. */
function tmCas(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function najlepsiObrazok(images?: TmImage[]): string | null {
  const vhodne = (images ?? []).filter((i) => i.url && !i.fallback);
  const zoradene = (vhodne.length ? vhodne : (images ?? []))
    .filter((i) => i.url)
    .sort((a, b) => {
      // 16:9 okolo 1024 px je pre kartu aj detail najlepšie.
      const sa = (a.ratio === "16_9" ? 0 : 1) * 10_000 + Math.abs((a.width ?? 0) - 1024);
      const sb = (b.ratio === "16_9" ? 0 : 1) * 10_000 + Math.abs((b.width ?? 0) - 1024);
      return sa - sb;
    });
  return httpUrl(zoradene[0]?.url);
}

export function normalizujTicketmaster(e: TmEvent, nowIso: string): NormalizedEvent | null {
  const url = httpUrl(e.url);
  const start = e.dates?.start?.dateTime;
  if (!e.id || !e.name || !url || !start) return null; // bez presného času ho neukážeme
  if (e.dates?.status?.code === "cancelled") return null;
  const v = e._embedded?.venues?.[0];
  const ceny = e.priceRanges ?? [];
  const mins = ceny.map((p) => cislo(p.min)).filter((x): x is number => x !== null);
  const maxs = ceny.map((p) => cislo(p.max)).filter((x): x is number => x !== null);
  const cls = e.classifications?.[0];
  const lat = cislo(v?.location?.latitude);
  const lng = cislo(v?.location?.longitude);
  return {
    provider: "ticketmaster",
    external_id: e.id,
    title: e.name.slice(0, 300),
    description: cistyText(e.description ?? e.info ?? e.pleaseNote ?? null),
    start_at: new Date(start).toISOString(),
    end_at: e.dates?.end?.dateTime ? new Date(e.dates.end.dateTime).toISOString() : null,
    timezone: e.dates?.timezone ?? v?.timezone ?? null,
    venue_name: v?.name ?? null,
    city: v?.city?.name ?? null,
    country_code: kodKrajiny(v?.country?.countryCode),
    lat,
    lng,
    image_url: najlepsiObrazok(e.images),
    price_min: mins.length ? Math.min(...mins) : null,
    price_max: maxs.length ? Math.max(...maxs) : null,
    currency: ceny[0]?.currency ?? null,
    category: cls?.segment?.name && cls.segment.name !== "Undefined" ? cls.segment.name : null,
    // `offsale` = predaj u Ticketmastera skončil (spravidla vypredané).
    sold_out: e.dates?.status?.code === "offsale",
    url,
    raw: orezRaw(
      {
        id: e.id,
        segment: cls?.segment?.name,
        genre: cls?.genre?.name,
        localDate: e.dates?.start?.localDate,
        localTime: e.dates?.start?.localTime,
        status: e.dates?.status?.code,
      },
      ["id", "segment", "genre", "localDate", "localTime", "status"],
    ),
    updated_at: nowIso,
  };
}

export class TicketmasterProvider implements ExternalProvider {
  readonly id = "ticketmaster" as const;
  readonly label = "Ticketmaster";
  readonly kind = "events" as const;
  private env: Env;
  private posledna = 0;
  private poziadavky = 0;

  constructor(env: Env) {
    this.env = env;
  }

  isEnabled(): boolean {
    return !!envStr(this.env, "TICKETMASTER_API_KEY");
  }

  canImport(): boolean {
    return this.isEnabled();
  }

  /**
   * Odkaz Ticketmastera sa nemení ani o click_id: Impact sleduje cez API kľúč
   * a cudzí parameter by mohol sledovanie rozbiť. Klik sa u nás zapíše aj tak.
   */
  withClickId(trackedUrl: string): string {
    return trackedUrl;
  }

  buildAffiliateUrl(rawUrl: string): string {
    // Impact sledovanie je naviazané na API kľúč — odkaz z API je už správny.
    return rawUrl;
  }

  /** Strop požiadaviek za jeden beh (cron beží 4× denne, denný limit je 5 000). */
  private strop(): number {
    const n = Number(envStr(this.env, "TICKETMASTER_MAX_REQUESTS_PER_RUN") ?? 1000);
    return Number.isFinite(n) && n > 0 ? n : 1000;
  }

  private async get(params: Record<string, string>, log?: FetchParams["log"]): Promise<TmOdpoved> {
    for (let pokus = 0; ; pokus++) {
      if (this.poziadavky >= this.strop()) {
        throw new Error(`Ticketmaster: vyčerpaný strop ${this.strop()} požiadaviek na beh`);
      }
      const cakaj = this.posledna + ROZOSTUP_MS - Date.now();
      if (cakaj > 0) await sleep(cakaj);
      this.posledna = Date.now();
      this.poziadavky++;

      const q = new URLSearchParams({
        ...params,
        apikey: envStr(this.env, "TICKETMASTER_API_KEY")!,
      });
      const r = await fetch(`${API}?${q}`, { headers: { accept: "application/json" } });
      if (r.status === 429 && pokus < 3) {
        const s = Number(r.headers.get("retry-after")) || 2 ** (pokus + 1);
        log?.(`Ticketmaster 429, čakám ${s} s`);
        await sleep(s * 1000);
        continue;
      }
      if (r.status >= 500 && pokus < 2) {
        await sleep(2000 * (pokus + 1));
        continue;
      }
      if (!r.ok) {
        // Kľúč sa do chyby nedostane — URL nevypisujeme.
        throw new Error(`Ticketmaster HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      }
      return (await r.json()) as TmOdpoved;
    }
  }

  /** Všetky podujatia jedného okna; keď ich je viac než 1000, okno sa rozpolí. */
  private async okno(
    krajina: string,
    od: Date,
    do_: Date,
    nowIso: string,
    params: FetchParams,
    out: Map<string, NormalizedEvent>,
  ): Promise<void> {
    const zaklad = {
      countryCode: krajina,
      startDateTime: tmCas(od),
      endDateTime: tmCas(do_),
      size: String(SIZE),
      sort: "date,asc",
      locale: "*",
    };
    const prva = await this.get({ ...zaklad, page: "0" }, params.log);
    const spolu = prva.page?.totalElements ?? 0;
    if (spolu >= HLBKA && do_.getTime() - od.getTime() > MIN_OKNO_MS) {
      const stred = new Date((od.getTime() + do_.getTime()) / 2);
      await this.okno(krajina, od, stred, nowIso, params, out);
      await this.okno(krajina, new Date(stred.getTime() + 1000), do_, nowIso, params, out);
      return;
    }
    if (spolu >= HLBKA) {
      params.log?.(
        `Ticketmaster ${krajina}: okno ${zaklad.startDateTime} má ${spolu} > 1000, berie sa prvých 1000`,
      );
    }
    const stran = Math.min(prva.page?.totalPages ?? 1, Math.floor((HLBKA - 1) / SIZE) + 1);
    const pridaj = (o: TmOdpoved) => {
      for (const e of o._embedded?.events ?? []) {
        const n = normalizujTicketmaster(e, nowIso);
        if (n) out.set(n.external_id, n);
      }
    };
    pridaj(prva);
    for (let p = 1; p < stran && (p + 1) * SIZE <= HLBKA; p++) {
      if (params.limit && out.size >= params.limit) return;
      pridaj(await this.get({ ...zaklad, page: String(p) }, params.log));
    }
  }

  async fetchEvents(params: FetchParams): Promise<NormalizedEvent[]> {
    if (!this.isEnabled()) return [];
    this.poziadavky = 0;
    const krajiny = envList(this.env, "TICKETMASTER_COUNTRIES")
      .map(kodKrajiny)
      .filter((k): k is string => !!k);
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedEvent>();
    for (const krajina of krajiny.length ? krajiny : DEFAULT_KRAJINY) {
      for (let od = params.from; od < params.to; od = plusDni(od, OKNO_DNI)) {
        if (params.limit && out.size >= params.limit) break;
        const do_ = new Date(Math.min(plusDni(od, OKNO_DNI).getTime() - 1000, params.to.getTime()));
        await this.okno(krajina, od, do_, nowIso, params, out);
      }
      params.log?.(`Ticketmaster ${krajina}: spolu ${out.size}, požiadaviek ${this.poziadavky}`);
    }
    const vysledok = [...out.values()];
    return params.limit ? vysledok.slice(0, params.limit) : vysledok;
  }
}
