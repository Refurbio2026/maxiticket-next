// AWIN — jeden generický adaptér pre všetkých merchantov siete AWIN.
// Merchant sa pridáva len konfiguráciou `AWIN_MERCHANTS`, nie kódom; v DB je
// provider `awin:<slug>` (napr. `awin:eventim_de`), na webe jeho `label`.
//
// Feed je gzip CSV so stovkami MB. Sťahuje sa a parsuje prúdom
// (fetch → DecompressionStream → TextDecoderStream → csvZaznamy), do pamäte sa
// nikdy nenačíta celý.
//
// POZOR — mapovanie stĺpcov je odhad. Štandardné stĺpce AWIN (aw_product_id,
// product_name, aw_deep_link, merchant_deep_link, search_price, currency, …)
// sú zdokumentované, ale dátum, mesto a miesto konania nesie každý merchant
// v inom stĺpci (často custom_1…custom_9). Preto má každý merchant vlastné
// `fields` v konfigurácii; záznam bez povinného poľa sa preskočí a zaloguje.

import { csvZaznamy } from "./csv-stream.ts";
import type {
  Env,
  ExternalProvider,
  FetchParams,
  NormalizedEvent,
  NormalizedExperience,
} from "./types.ts";
import { cislo, cistyText, envStr, httpUrl, kodKrajiny, orezRaw } from "./util.ts";

const FEED_BASE = "https://productdata.awin.com/datafeed";

export type Pole =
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
  | "lng"
  | "in_stock"
  | "rating";

/** Kandidáti na stĺpec pre každé pole — prvý neprázdny vyhráva. */
export const KANDIDATI: Record<Pole, string[]> = {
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
  in_stock: ["in_stock", "stock_status", "is_for_sale"],
  rating: ["average_rating", "rating", "product_rating"],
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
  "in_stock",
  "custom_1",
  "custom_2",
  "custom_3",
  "custom_4",
  "custom_5",
];

export type AwinMerchant = {
  /** Malými písmenami, číslice a `_` — z neho je provider `awin:<slug>`. */
  slug: string;
  /** Merchant ID v AWIN (awinmid). */
  mid: string;
  /** Feedy; prázdne = nájdu sa v zozname feedov podľa `mid`. */
  feedIds: string[];
  label: string;
  /** `events` (default) → external_events, `experiences` → external_experiences. */
  kind: "events" | "experiences";
  /** Mapovanie stĺpcov len pre tohto merchanta (pole → stĺpec). */
  fields: Partial<Record<Pole, string>>;
  /** Zóna časov bez posunu vo feede (default AWIN_FEED_TIMEZONE / Europe/Berlin). */
  timezone?: string;
};

const SLUG = /^[a-z0-9_]{1,40}$/;

/**
 * `AWIN_MERCHANTS` — JSON pole objektov, alebo CSV `slug:mid:feedId:label[:kind]`
 * oddelené čiarkou či novým riadkom (viac feedov v jednom: `123|456`, prázdne =
 * dohľadať podľa mid). Chybná položka sa preskočí s chybou v `chyby` —
 * nesmie zhodiť sync ani build.
 */
export function parsujMerchantov(env: Env): { merchanti: AwinMerchant[]; chyby: string[] } {
  const s = envStr(env, "AWIN_MERCHANTS");
  const merchanti: AwinMerchant[] = [];
  const chyby: string[] = [];
  if (!s) return { merchanti, chyby };

  const pridaj = (m: Partial<AwinMerchant> & { feedIds?: unknown }, popis: string) => {
    const slug = String(m.slug ?? "")
      .trim()
      .toLowerCase();
    const mid = String(m.mid ?? "").trim();
    if (!SLUG.test(slug)) return chyby.push(`${popis}: neplatný slug „${slug}"`);
    if (!/^\d+$/.test(mid)) return chyby.push(`${popis}: neplatné merchant ID „${mid}"`);
    if (merchanti.some((x) => x.slug === slug))
      return chyby.push(`${popis}: duplicitný slug ${slug}`);
    const feedIds = (Array.isArray(m.feedIds) ? m.feedIds : String(m.feedIds ?? "").split(/[|;]/))
      .map((x) => String(x).trim())
      .filter((x) => /^\d+$/.test(x));
    const fields: Partial<Record<Pole, string>> = {};
    for (const [k, v] of Object.entries(m.fields ?? {})) {
      if (k in KANDIDATI && typeof v === "string" && v.trim())
        fields[k as Pole] = v.trim().toLowerCase();
    }
    merchanti.push({
      slug,
      mid,
      feedIds,
      label: String(m.label ?? "").trim() || slug,
      kind: m.kind === "experiences" ? "experiences" : "events",
      fields,
      timezone: typeof m.timezone === "string" ? m.timezone : undefined,
    });
  };

  if (s.startsWith("[")) {
    try {
      const pole = JSON.parse(s) as Partial<AwinMerchant>[];
      if (!Array.isArray(pole)) throw new Error("nie je pole");
      pole.forEach((m, i) => pridaj(m ?? {}, `AWIN_MERCHANTS[${i}]`));
    } catch (e) {
      chyby.push(`AWIN_MERCHANTS nie je platný JSON: ${e instanceof Error ? e.message : e}`);
    }
    return { merchanti, chyby };
  }

  for (const polozka of s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    const [slug, mid, feed, label, kind] = polozka.split(":").map((x) => x.trim());
    pridaj(
      {
        slug,
        mid,
        feedIds: feed as unknown as string[],
        label,
        kind: kind as AwinMerchant["kind"],
      },
      polozka,
    );
  }
  return { merchanti, chyby };
}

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

/** `in_stock` = 0 / „out of stock" / „sold out" → vypredané. */
function vypredane(v: string | undefined): boolean {
  if (v === undefined) return false;
  const t = v.trim().toLowerCase();
  return t === "0" || t === "false" || t === "no" || /out of stock|sold ?out|ausverkauft/.test(t);
}

/** AWIN clickref: písmená a číslice, najviac 50 znakov. */
function clickref(clickId: string): string {
  return clickId.replace(/[^A-Za-z0-9]/g, "").slice(0, 50);
}

export class AwinMerchantProvider implements ExternalProvider {
  readonly id: `awin:${string}`;
  readonly label: string;
  readonly kind: "events" | "experiences";
  readonly merchant: AwinMerchant;
  private env: Env;

  constructor(env: Env, merchant: AwinMerchant) {
    this.env = env;
    this.merchant = merchant;
    this.id = `awin:${merchant.slug}`;
    this.label = merchant.label;
    this.kind = merchant.kind;
  }

  private publisher() {
    return envStr(this.env, "AWIN_PUBLISHER_ID");
  }
  private apiKey() {
    return envStr(this.env, "AWIN_FEED_API_KEY");
  }

  /** Na odkazy stačí publisher ID; na import aj kľúč k feedom. */
  isEnabled(): boolean {
    return !!this.publisher();
  }

  canImport(): boolean {
    return !!(this.publisher() && this.apiKey());
  }

  /** Deeplink AWIN: cread.php s id merchanta a publishera, cieľ v `ued`. */
  buildAffiliateUrl(rawUrl: string, clickId?: string): string {
    const pub = this.publisher();
    if (!pub) return rawUrl;
    const q = new URLSearchParams({ awinmid: this.merchant.mid, awinaffid: pub });
    if (clickId) q.set("clickref", clickref(clickId));
    q.set("ued", rawUrl);
    return `https://www.awin1.com/cread.php?${q}`;
  }

  /** Clickref sa pridá len k odkazu AWIN (cread.php aj hotový aw_deep_link). */
  withClickId(trackedUrl: string, clickId: string): string {
    try {
      const u = new URL(trackedUrl);
      if (u.hostname !== "awin1.com" && !u.hostname.endsWith(".awin1.com")) return trackedUrl;
      u.searchParams.set("clickref", clickref(clickId));
      return u.toString();
    } catch {
      return trackedUrl;
    }
  }

  /** Stĺpce pre pole: najprv mapovanie merchanta, potom kandidáti. */
  private stlpce(p: Pole): string[] {
    const vlastny = this.merchant.fields[p];
    return vlastny ? [vlastny, ...KANDIDATI[p]] : KANDIDATI[p];
  }

  /** Feedy merchanta: zadané priamo, inak zo zoznamu AWIN podľa mid. */
  private async najdiFeedy(log?: FetchParams["log"]): Promise<string[]> {
    if (this.merchant.feedIds.length) return this.merchant.feedIds;
    const r = await fetch(`${FEED_BASE}/list/apikey/${encodeURIComponent(this.apiKey()!)}`);
    if (!r.ok || !r.body) throw new Error(`AWIN zoznam feedov HTTP ${r.status}`);
    const ids: string[] = [];
    const text = r.body.pipeThrough(new TextDecoderStream());
    for await (const z of csvZaznamy(text as unknown as AsyncIterable<string>)) {
      const aktivny = !z["membership status"] || /active|joined/i.test(z["membership status"]);
      if (z["advertiser id"] === this.merchant.mid && aktivny && z["feed id"])
        ids.push(z["feed id"]);
    }
    log?.(`${this.label}: feedy merchanta ${this.merchant.mid} → ${ids.join(",") || "žiadne"}`);
    return ids;
  }

  /** Prúd záznamov feedu (alebo nič, keď merchant nemá feed). */
  private async *zaznamy(params: FetchParams): AsyncGenerator<Record<string, string>> {
    const feedy = await this.najdiFeedy(params.log);
    if (!feedy.length) return;
    const stlpce = envStr(this.env, "AWIN_FEED_COLUMNS");
    const url =
      `${FEED_BASE}/download/apikey/${encodeURIComponent(this.apiKey()!)}` +
      `/language/any/fid/${feedy.join(",")}` +
      (stlpce ? `/columns/${encodeURIComponent(stlpce)}` : "") +
      `/format/csv/delimiter/%2C/compression/gzip/adultcontent/1/`;
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(`${this.label}: AWIN feed HTTP ${r.status}`);
    const text = r.body
      .pipeThrough(new DecompressionStream("gzip"))
      .pipeThrough(new TextDecoderStream());
    yield* csvZaznamy(text as unknown as AsyncIterable<string>);
  }

  /** Spoločné polia oboch druhov: id, názov a sledovaný odkaz. */
  private zaklad(ber: (p: Pole) => string | undefined, skip: (d: string) => void) {
    const id = ber("external_id");
    const title = ber("title");
    if (!id) return (skip("chýba external_id"), null);
    if (!title) return (skip("chýba title"), null);
    const awDeep = httpUrl(ber("deep_link"));
    const cielovy = httpUrl(ber("merchant_deep_link"));
    // Hotový aw_deep_link berieme len vtedy, keď nesie náš publisher ID.
    const url =
      awDeep && awDeep.includes(`awinaffid=${this.publisher()}`)
        ? awDeep
        : cielovy
          ? this.buildAffiliateUrl(cielovy)
          : null;
    if (!url) return (skip("chýba odkaz (aw_deep_link / merchant_deep_link)"), null);
    return { id: id.slice(0, 200), title: title.slice(0, 300), url };
  }

  private citac(params: FetchParams) {
    const dovody = new Map<string, number>();
    return {
      skip: (d: string) => {
        dovody.set(d, (dovody.get(d) ?? 0) + 1);
        params.preskoc?.(d);
      },
      vypis: (precitane: number, vysledok: number) => {
        params.log?.(
          `${this.label}: prečítaných ${precitane}, prijatých ${vysledok}`,
          Object.fromEntries(dovody),
        );
        if (precitane > 0 && (dovody.get("chýba start_at") ?? 0) === precitane) {
          params.log?.(
            `${this.label}: žiadny záznam nemá rozpoznaný dátum — doplň merchantovi "fields":{"start_at":"<stĺpec>"} v AWIN_MERCHANTS`,
          );
        }
      },
    };
  }

  async fetchEvents(params: FetchParams): Promise<NormalizedEvent[]> {
    if (this.kind !== "events" || !this.canImport()) return [];
    const zona =
      this.merchant.timezone ?? envStr(this.env, "AWIN_FEED_TIMEZONE") ?? "Europe/Berlin";
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedEvent>();
    const c = this.citac(params);
    let precitane = 0;

    for await (const z of this.zaznamy(params)) {
      precitane++;
      const ber = (p: Pole) => {
        for (const s of this.stlpce(p)) if (z[s]?.trim()) return z[s].trim();
        return undefined;
      };
      const start = parsujDatum(ber("start_at"), zona);
      if (!start) {
        c.skip("chýba start_at");
        continue;
      }
      if (start < params.from || start > params.to) {
        c.skip("mimo okna");
        continue;
      }
      const zaklad = this.zaklad(ber, c.skip);
      if (!zaklad) continue;
      const cena = cislo(ber("price"));
      const cenaMax = cislo(ber("price_max"));
      const koniec = parsujDatum(ber("end_at"), zona);
      out.set(zaklad.id, {
        provider: this.id,
        external_id: zaklad.id,
        title: zaklad.title,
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
        sold_out: vypredane(ber("in_stock")),
        url: zaklad.url,
        raw: orezRaw(z, RAW_KLUCE),
        updated_at: nowIso,
      });
      if (params.limit && out.size >= params.limit) break;
    }
    c.vypis(precitane, out.size);
    return [...out.values()];
  }

  async fetchExperiences(params: FetchParams): Promise<NormalizedExperience[]> {
    if (this.kind !== "experiences" || !this.canImport()) return [];
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedExperience>();
    const c = this.citac(params);
    let precitane = 0;
    for await (const z of this.zaznamy(params)) {
      precitane++;
      const ber = (p: Pole) => {
        for (const s of this.stlpce(p)) if (z[s]?.trim()) return z[s].trim();
        return undefined;
      };
      const zaklad = this.zaklad(ber, c.skip);
      if (!zaklad) continue;
      const city = ber("city")?.slice(0, 120);
      if (!city) {
        c.skip("chýba city");
        continue;
      }
      const rating = cislo(ber("rating"));
      out.set(zaklad.id, {
        provider: this.id,
        external_id: zaklad.id,
        title: zaklad.title,
        description: cistyText(ber("description"), 1000),
        city,
        country_code: kodKrajiny(ber("country_code")),
        image_url: httpUrl(ber("image_url")),
        price_from: cislo(ber("price")),
        currency: ber("currency")?.slice(0, 3).toUpperCase() ?? null,
        rating: rating !== null && rating >= 0 && rating <= 5 ? rating : null,
        url: zaklad.url,
        raw: orezRaw(z, RAW_KLUCE),
        updated_at: nowIso,
      });
      if (params.limit && out.size >= params.limit) break;
    }
    c.vypis(precitane, out.size);
    return [...out.values()];
  }
}

/** Všetci AWIN merchanti z konfigurácie ako provideri. */
export function awinProvideri(env: Env): { provideri: AwinMerchantProvider[]; chyby: string[] } {
  const { merchanti, chyby } = parsujMerchantov(env);
  return { provideri: merchanti.map((m) => new AwinMerchantProvider(env, m)), chyby };
}
