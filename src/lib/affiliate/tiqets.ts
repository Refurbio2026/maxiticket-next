// Tiqets — atrakcie a múzeá (zážitky bez pevného dátumu).
//
// Bez TIQETS_API_TOKEN: len odkaz s `partner=<TIQETS_PARTNER_ID>` a widget.
// S tokenom: import produktov pre mestá z TIQETS_CITIES do external_experiences.
//
// POZOR — import je napísaný podľa verejnej dokumentácie Tiqets Product API
// (v2, hlavička `Authorization: Token …`), naživo overený nie je. Polia sa
// čítajú defenzívne a mesto, ktoré sa nepodarí nájsť, sa preskočí s logom.
// Id mesta sa dá zadať priamo: TIQETS_CITIES=Vienna:12345.
//
// TODO po schválení: overiť endpointy, tvar odpovede a názov parametra
// kampane (`tq_campaign`) v partnerskom portáli.

import type {
  Env,
  ExternalProvider,
  FetchParams,
  NormalizedEvent,
  NormalizedExperience,
} from "./types.ts";
import { cislo, cistyText, envStr, httpUrl, kodKrajiny, orezRaw } from "./util.ts";
import { getJson, mestaZEnv, naMesto, prva } from "./zazitky-api.ts";

const API = "https://api.tiqets.com/v2";

/** Doplní parametre k adrese na doméne partnera; cudziu doménu nechá tak. */
export function sParametrami(
  rawUrl: string,
  domena: string,
  params: Record<string, string | undefined>,
): string {
  const u = httpUrl(rawUrl);
  if (!u) return rawUrl;
  const url = new URL(u);
  if (url.hostname !== domena && !url.hostname.endsWith(`.${domena}`)) return rawUrl;
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return url.toString();
}

export class TiqetsProvider implements ExternalProvider {
  readonly id = "tiqets" as const;
  readonly label = "Tiqets";
  readonly kind = "experiences" as const;
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  isEnabled() {
    return !!envStr(this.env, "TIQETS_PARTNER_ID");
  }

  canImport() {
    return this.isEnabled() && !!envStr(this.env, "TIQETS_API_TOKEN");
  }

  async fetchEvents(): Promise<NormalizedEvent[]> {
    return [];
  }

  buildAffiliateUrl(rawUrl: string, clickId?: string): string {
    return sParametrami(rawUrl, "tiqets.com", {
      partner: envStr(this.env, "TIQETS_PARTNER_ID"),
      tq_campaign: clickId,
    });
  }

  withClickId(trackedUrl: string, clickId: string): string {
    return sParametrami(trackedUrl, "tiqets.com", { tq_campaign: clickId });
  }

  searchUrl(query: string, clickId?: string): string | null {
    if (!this.isEnabled() || !query.trim()) return null;
    return this.buildAffiliateUrl(
      `https://www.tiqets.com/en/search?q=${encodeURIComponent(query.trim())}`,
      clickId,
    );
  }

  async fetchExperiences(params: FetchParams): Promise<NormalizedExperience[]> {
    if (!this.canImport()) return [];
    const get = getJson({ authorization: `Token ${envStr(this.env, "TIQETS_API_TOKEN")}` });
    const strop = naMesto(this.env);
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedExperience>();

    for (const mesto of mestaZEnv(this.env, "TIQETS_CITIES")) {
      let cityId = mesto.id;
      if (!cityId) {
        const r = await get(`${API}/cities?query=${encodeURIComponent(mesto.nazov)}&page_size=5`);
        const prvy = (prva(r, "cities", "results", "data") as unknown[] | undefined)?.[0];
        cityId = prvy ? String(prva(prvy, "id") ?? "") : undefined;
        if (!cityId) {
          params.log?.(
            `Tiqets: mesto „${mesto.nazov}" sa nenašlo — zadaj TIQETS_CITIES=${mesto.nazov}:<id>`,
          );
          params.preskoc?.("mesto sa nenašlo");
          continue;
        }
      }
      let pocet = 0;
      for (let strana = 1; pocet < strop && strana <= 20; strana++) {
        const r = await get(
          `${API}/products?city_id=${cityId}&lang=en&currency=EUR&page_size=100&page=${strana}`,
        );
        const produkty = (prva(r, "products", "results", "data") as unknown[] | undefined) ?? [];
        for (const p of produkty) {
          const id = prva(p, "id");
          const title = prva(p, "title", "name");
          const url = httpUrl(prva(p, "product_url", "url"));
          if (!id || typeof title !== "string" || !url) {
            params.preskoc?.("chýba id / title / url");
            continue;
          }
          const rating = cislo(prva(p, "ratings.average", "rating"));
          out.set(String(id), {
            provider: this.id,
            external_id: String(id).slice(0, 200),
            title: title.slice(0, 300),
            description: cistyText(prva(p, "tagline", "summary", "description"), 1000),
            city: String(prva(p, "city_name", "city.name") ?? mesto.nazov).slice(0, 120),
            country_code: kodKrajiny(prva(p, "country_code", "country.code")),
            image_url: httpUrl(
              prva(p, "images.0.large", "images.0.medium", "images.0.url", "image"),
            ),
            price_from: cislo(prva(p, "price", "from_price", "price.amount")),
            currency: String(prva(p, "currency", "price.currency") ?? "EUR")
              .slice(0, 3)
              .toUpperCase(),
            rating: rating !== null && rating >= 0 && rating <= 5 ? rating : null,
            url: this.buildAffiliateUrl(url),
            raw: orezRaw({ id, city_id: cityId, rating_total: prva(p, "ratings.total") }, [
              "id",
              "city_id",
              "rating_total",
            ]),
            updated_at: nowIso,
          });
          if (++pocet >= strop) break;
        }
        if (produkty.length < 100) break;
      }
      params.log?.(`Tiqets ${mesto.nazov}: ${pocet}`);
      if (params.limit && out.size >= params.limit) break;
    }
    return [...out.values()];
  }
}
