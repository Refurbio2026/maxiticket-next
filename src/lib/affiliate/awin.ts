// AWIN — produktové feedy (datafeed) obchodníkov, ktorí predávajú vstupenky.
// Jeden adaptér pre Eventim aj ticket.io; líšia sa len id obchodníka (MID)
// a feedov.
//
// Feed je gzip CSV so stovkami MB. Sťahuje sa a parsuje prúdom
// (fetch → DecompressionStream → TextDecoderStream → csvZaznamy), do pamäte sa
// nikdy nenačíta celý.
//
// POZOR — mapovanie stĺpcov je odhad. Štandardné stĺpce AWIN (aw_product_id,
// product_name, aw_deep_link, merchant_deep_link, search_price, currency, …)
// sú zdokumentované, ale dátum, mesto a miesto konania nesie každý obchodník
// v inom stĺpci (často custom_1…custom_9). Kým nemáme schválený účet, nevieme
// to overiť — preto sa dá mapovanie prebiť `AWIN_FIELD_MAP` (JSON) a záznam
// bez rozpoznaného dátumu sa preskočí (bez dátumu ho nevieme ukázať).

import { csvZaznamy } from "./csv-stream.ts";
import type { Env, ExternalProvider, FetchParams, NormalizedEvent } from "./types.ts";
import { cislo, cistyText, envList, envStr, httpUrl, kodKrajiny, orezRaw } from "./util.ts";

const FEED_BASE = "https://productdata.awin.com/datafeed";

type Pole =
  | "external_id"
  | "title"
  | "description"
  | "start_at"
  | "end_at"
  | "venue_name"
  | "city"
  | "country_code"
  | "image_url"
  | "price"
  | "price_max"
  | "currency"
  | "category"
  | "deep_link"
  | "merchant_deep_link"
  | "lat"
  | "lng";

/** Kandidáti na stĺpec pre každé pole — prvý neprázdny vyhráva. */
const KANDIDATI: Record<Pole, string[]> = {
  external_id: ["aw_product_id", "merchant_product_id", "product_id"],
  title: ["product_name", "event_name", "title"],
  description: ["description", "product_short_description", "promotional_text"],
  start_at: ["event_date", "event_start", "start_date", "valid_from", "date"],
  end_at: ["event_end", "end_date", "valid_to"],
  venue_name: ["venue_name", "event_venue", "venue", "location_name"],
  city: ["event_city", "venue_city", "city"],
  country_code: ["event_country", "venue_country", "country_code", "country"],
  image_url: ["merchant_image_url", "aw_image_url", "large_image", "image_url"],
  price: ["search_price", "display_price", "store_price", "price"],
  price_max: ["rrp_price", "base_price"],
  currency: ["currency"],
  category: ["merchant_category", "category_name"],
  deep_link: ["aw_deep_link"],
  merchant_deep_link: ["merchant_deep_link", "deep_link"],
  lat: ["latitude", "lat"],
  lng: ["longitude", "lng", "lon"],
};

/** Raw si nechá len tieto stĺpce (ak sú vyplnené) — na ladenie mapovania. */
const RAW_KLUCE = [
  "aw_product_id",
  "merchant_product_id",
  "merchant_id",
  "data_feed_id",
  "merchant_category",
  "category_name",
  "last_updated",
  "custom_1",
  "custom_2",
  "custom_3",
  "custom_4",
  "custom_5",
];

type Konfig = {
  id: "eventim" | "ticketio";
  label: string;
  /** Prefix premenných: EVENTIM_AWIN_*, TICKETIO_AWIN_*. */
  prefix: "EVENTIM" | "TICKETIO";
};

/** Miestny čas „bez zóny" v danej IANA zóne → UTC. */
export function lokalnyNaUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  zona: string,
): Date {
  const odhad = Date.UTC(y, mo - 1, d, h, mi);
  const casti = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(odhad));
  const g = (t: string) => Number(casti.find((p) => p.type === t)?.value);
  const vZone = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
  return new Date(odhad - (vZone - odhad));
}

/**
 * Dátum z feedu. Zvláda ISO s posunom (berie sa tak), ISO bez posunu,
 * `YYYY-MM-DD HH:mm[:ss]` a `DD.MM.YYYY[ HH:mm]` — tie sa čítajú v `zona`.
 */
export function parsujDatum(v: string | undefined, zona: string): Date | null {
  const t = (v ?? "").trim();
  if (!t) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(t) && /^\d{4}-\d{2}-\d{2}T/.test(t)) {
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) return lokalnyNaUtc(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), zona);
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/);
  if (m) return lokalnyNaUtc(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), zona);
  return null;
}

export class AwinProvider implements ExternalProvider {
  readonly id: "eventim" | "ticketio";
  readonly label: string;
  private env: Env;
  private prefix: string;

  constructor(env: Env, k: Konfig) {
    this.env = env;
    this.id = k.id;
    this.label = k.label;
    this.prefix = k.prefix;
  }

  private publisher() {
    return envStr(this.env, "AWIN_PUBLISHER_ID");
  }
  private apiKey() {
    return envStr(this.env, "AWIN_FEED_API_KEY");
  }
  private mid() {
    return envStr(this.env, `${this.prefix}_AWIN_MID`);
  }
  private feedIds() {
    return envList(this.env, `${this.prefix}_AWIN_FEED_IDS`).filter((x) => /^\d+$/.test(x));
  }

  isEnabled(): boolean {
    return !!(this.publisher() && this.apiKey() && (this.feedIds().length || this.mid()));
  }

  /**
   * Deeplink AWIN: cread.php s id obchodníka a publishera, cieľ v `ued`.
   * Bez MID sa nedá zložiť — vtedy sa odkaz vráti bez zmeny (a do DB sa
   * taký záznam nedostane, pozri `fetchEvents`).
   */
  buildAffiliateUrl(rawUrl: string, mid = this.mid()): string {
    const pub = this.publisher();
    if (!pub || !mid) return rawUrl;
    const q = new URLSearchParams({ awinmid: mid, awinaffid: pub, ued: rawUrl });
    return `https://www.awin1.com/cread.php?${q}`;
  }

  /** Mapovanie stĺpcov: `AWIN_FIELD_MAP` / `<PREFIX>_AWIN_FIELD_MAP` prebíja kandidátov. */
  private mapovanie(): Record<Pole, string[]> {
    const out = { ...KANDIDATI };
    for (const kluc of ["AWIN_FIELD_MAP", `${this.prefix}_AWIN_FIELD_MAP`]) {
      const s = envStr(this.env, kluc);
      if (!s) continue;
      try {
        const m = JSON.parse(s) as Record<string, string>;
        for (const [pole, stlpec] of Object.entries(m)) {
          if (pole in out && typeof stlpec === "string") {
            out[pole as Pole] = [stlpec.toLowerCase(), ...out[pole as Pole]];
          }
        }
      } catch {
        throw new Error(`${kluc} nie je platný JSON`);
      }
    }
    return out;
  }

  /** Feedy obchodníka zo zoznamu AWIN (keď nie sú zadané priamo). */
  private async najdiFeedy(log?: FetchParams["log"]): Promise<string[]> {
    const priame = this.feedIds();
    if (priame.length) return priame;
    const r = await fetch(`${FEED_BASE}/list/apikey/${encodeURIComponent(this.apiKey()!)}`);
    if (!r.ok || !r.body) throw new Error(`AWIN zoznam feedov HTTP ${r.status}`);
    const ids: string[] = [];
    const text = r.body.pipeThrough(new TextDecoderStream());
    for await (const z of csvZaznamy(text as unknown as AsyncIterable<string>)) {
      const aktivny = !z["membership status"] || /active|joined/i.test(z["membership status"]);
      if (z["advertiser id"] === this.mid() && aktivny && z["feed id"]) ids.push(z["feed id"]);
    }
    log?.(`${this.label}: feedy obchodníka ${this.mid()} → ${ids.join(",") || "žiadne"}`);
    return ids;
  }

  async fetchEvents(params: FetchParams): Promise<NormalizedEvent[]> {
    if (!this.isEnabled()) return [];
    const feedy = await this.najdiFeedy(params.log);
    if (!feedy.length) return [];

    const stlpce = envStr(this.env, "AWIN_FEED_COLUMNS");
    const url =
      `${FEED_BASE}/download/apikey/${encodeURIComponent(this.apiKey()!)}` +
      `/language/any/fid/${feedy.join(",")}` +
      (stlpce ? `/columns/${encodeURIComponent(stlpce)}` : "") +
      `/format/csv/delimiter/%2C/compression/gzip/adultcontent/1/`;
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(`${this.label}: AWIN feed HTTP ${r.status}`);

    const zona = envStr(this.env, "AWIN_FEED_TIMEZONE") ?? "Europe/Berlin";
    const map = this.mapovanie();
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedEvent>();
    let precitane = 0;
    let bezDatumu = 0;

    const text = r.body
      .pipeThrough(new DecompressionStream("gzip"))
      .pipeThrough(new TextDecoderStream());
    for await (const z of csvZaznamy(text as unknown as AsyncIterable<string>)) {
      precitane++;
      const ber = (p: Pole) => {
        for (const s of map[p]) if (z[s]?.trim()) return z[s].trim();
        return undefined;
      };
      const start = parsujDatum(ber("start_at"), zona);
      if (!start) {
        bezDatumu++;
        continue;
      }
      if (start < params.from || start > params.to) continue;
      const id = ber("external_id");
      const title = ber("title");
      if (!id || !title) continue;

      // Merchant MID: z konfigurácie, inak zo záznamu (feed ho nesie).
      const mid = this.mid() ?? z["merchant_id"];
      const awDeep = httpUrl(ber("deep_link"));
      const cielovy = httpUrl(ber("merchant_deep_link"));
      // Hotový aw_deep_link berieme len vtedy, keď nesie náš publisher ID.
      const url =
        awDeep && awDeep.includes(`awinaffid=${this.publisher()}`)
          ? awDeep
          : cielovy && mid
            ? this.buildAffiliateUrl(cielovy, mid)
            : null;
      if (!url) continue; // bez sledovaného odkazu nemá zmysel ho ukazovať

      const cena = cislo(ber("price"));
      const cenaMax = cislo(ber("price_max"));
      const koniec = parsujDatum(ber("end_at"), zona);
      out.set(id, {
        provider: this.id,
        external_id: id.slice(0, 200),
        title: title.slice(0, 300),
        description: cistyText(ber("description")),
        start_at: start.toISOString(),
        end_at: koniec && koniec > start ? koniec.toISOString() : null,
        timezone: null,
        venue_name: ber("venue_name")?.slice(0, 300) ?? null,
        city: ber("city")?.slice(0, 120) ?? null,
        country_code: kodKrajiny(ber("country_code")),
        lat: cislo(ber("lat")),
        lng: cislo(ber("lng")),
        image_url: httpUrl(ber("image_url")),
        price_min: cena,
        price_max: cenaMax !== null && cena !== null && cenaMax > cena ? cenaMax : cena,
        currency: ber("currency")?.slice(0, 3).toUpperCase() ?? null,
        category: ber("category")?.slice(0, 120) ?? null,
        url,
        raw: orezRaw(z, RAW_KLUCE),
        updated_at: nowIso,
      });
      if (params.limit && out.size >= params.limit) break;
    }
    params.log?.(
      `${this.label}: prečítaných ${precitane}, bez rozpoznaného dátumu ${bezDatumu}, v okne ${out.size}`,
    );
    if (precitane > 0 && bezDatumu === precitane) {
      params.log?.(
        `${this.label}: žiadny záznam nemá rozpoznaný dátum — nastav AWIN_FIELD_MAP (napr. {"start_at":"custom_1"})`,
      );
    }
    return [...out.values()];
  }
}

export const eventimProvider = (env: Env) =>
  new AwinProvider(env, { id: "eventim", label: "Eventim", prefix: "EVENTIM" });
export const ticketioProvider = (env: Env) =>
  new AwinProvider(env, { id: "ticketio", label: "ticket.io", prefix: "TICKETIO" });
