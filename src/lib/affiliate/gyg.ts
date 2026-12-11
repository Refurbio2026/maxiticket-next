// GetYourGuide — zážitky a výlety (bez pevného dátumu).
//
// Bez GYG_API_KEY: len odkaz s `partner_id=<GYG_PARTNER_ID>` a widget.
// S kľúčom: import pre mestá z GYG_CITIES do external_experiences.
//
// POZOR — import podľa verejnej dokumentácie GetYourGuide Partner API
// (`/1/tours`, hlavička `X-ACCESS-TOKEN`), naživo neoverený; polia sa čítajú
// defenzívne. Kampaň (`cmp`) nesie naše click_id.
//
// TODO po schválení: overiť endpoint, tvar odpovede a parameter `cmp`.

import type {
  Env,
  ExternalProvider,
  FetchParams,
  NormalizedEvent,
  NormalizedExperience,
} from "./types.ts";
import { sParametrami } from "./tiqets.ts";
import { cislo, cistyText, envStr, httpUrl, kodKrajiny, orezRaw } from "./util.ts";
import { getJson, mestaZEnv, naMesto, prva } from "./zazitky-api.ts";

const API = "https://api.getyourguide.com/1";

export class GetYourGuideProvider implements ExternalProvider {
  readonly id = "gyg" as const;
  readonly label = "GetYourGuide";
  readonly kind = "experiences" as const;
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  isEnabled() {
    return !!envStr(this.env, "GYG_PARTNER_ID");
  }

  canImport() {
    return this.isEnabled() && !!envStr(this.env, "GYG_API_KEY");
  }

  async fetchEvents(): Promise<NormalizedEvent[]> {
    return [];
  }

  buildAffiliateUrl(rawUrl: string, clickId?: string): string {
    return sParametrami(rawUrl, "getyourguide.com", {
      partner_id: envStr(this.env, "GYG_PARTNER_ID"),
      cmp: clickId,
    });
  }

  withClickId(trackedUrl: string, clickId: string): string {
    return sParametrami(trackedUrl, "getyourguide.com", { cmp: clickId });
  }

  searchUrl(query: string, clickId?: string): string | null {
    if (!this.isEnabled() || !query.trim()) return null;
    return this.buildAffiliateUrl(
      `https://www.getyourguide.com/s/?q=${encodeURIComponent(query.trim())}`,
      clickId,
    );
  }

  async fetchExperiences(params: FetchParams): Promise<NormalizedExperience[]> {
    if (!this.canImport()) return [];
    const get = getJson({ "x-access-token": envStr(this.env, "GYG_API_KEY")! });
    const strop = naMesto(this.env);
    const nowIso = new Date().toISOString();
    const out = new Map<string, NormalizedExperience>();

    for (const mesto of mestaZEnv(this.env, "GYG_CITIES")) {
      let pocet = 0;
      for (let offset = 0; pocet < strop && offset < 2000; offset += 100) {
        const r = await get(
          `${API}/tours?q=${encodeURIComponent(mesto.nazov)}&cnt_language=en&currency=EUR&limit=100&offset=${offset}`,
        );
        const tury = (prva(r, "data.tours", "tours") as unknown[] | undefined) ?? [];
        for (const t of tury) {
          const id = prva(t, "tour_id", "id");
          const title = prva(t, "title");
          const url = httpUrl(prva(t, "url"));
          if (!id || typeof title !== "string" || !url) {
            params.preskoc?.("chýba id / title / url");
            continue;
          }
          const rating = cislo(prva(t, "overall_rating", "rating"));
          out.set(String(id), {
            provider: this.id,
            external_id: String(id).slice(0, 200),
            title: title.slice(0, 300),
            description: cistyText(prva(t, "abstract", "description"), 1000),
            city: String(prva(t, "locations.0.name") ?? mesto.nazov).slice(0, 120),
            country_code: kodKrajiny(prva(t, "locations.0.country")),
            image_url: httpUrl(
              String(prva(t, "pictures.0.url") ?? "").replace("[format_id]", "21"),
            ),
            price_from: cislo(prva(t, "price.values.amount", "price.amount")),
            currency: "EUR",
            rating: rating !== null && rating >= 0 && rating <= 5 ? rating : null,
            url: this.buildAffiliateUrl(url),
            raw: orezRaw({ id, reviews: prva(t, "number_of_ratings") }, ["id", "reviews"]),
            updated_at: nowIso,
          });
          if (++pocet >= strop) break;
        }
        if (tury.length < 100) break;
      }
      params.log?.(`GetYourGuide ${mesto.nazov}: ${pocet}`);
      if (params.limit && out.size >= params.limit) break;
    }
    return [...out.values()];
  }
}
