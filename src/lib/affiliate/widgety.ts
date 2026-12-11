// Tiqets a GetYourGuide — zatiaľ bez importu do databázy. Len odkaz s partnerským
// id a widget (`components/affiliate/AffiliateWidget.tsx`), ktorý sa načíta
// iba vtedy, keď je id nastavené.

import type { Env, ExternalProvider, NormalizedEvent } from "./types.ts";
import { envStr, httpUrl } from "./util.ts";

/** Doplní partnerský parameter k adrese na doméne poskytovateľa; cudziu doménu odmietne. */
function sParametrom(rawUrl: string, domena: string, param: string, hodnota?: string): string {
  const u = httpUrl(rawUrl);
  if (!u || !hodnota) return rawUrl;
  const url = new URL(u);
  if (url.hostname !== domena && !url.hostname.endsWith(`.${domena}`)) return rawUrl;
  url.searchParams.set(param, hodnota);
  return url.toString();
}

export class TiqetsProvider implements ExternalProvider {
  readonly id = "tiqets" as const;
  readonly label = "Tiqets";
  private env: Env;
  constructor(env: Env) {
    this.env = env;
  }
  isEnabled() {
    return !!envStr(this.env, "TIQETS_PARTNER_ID");
  }
  async fetchEvents(): Promise<NormalizedEvent[]> {
    return [];
  }
  buildAffiliateUrl(rawUrl: string) {
    return sParametrom(rawUrl, "tiqets.com", "partner", envStr(this.env, "TIQETS_PARTNER_ID"));
  }
  /** Výpis atrakcií v meste (cieľ odkazu „Ďalšie zážitky v meste"). */
  cityUrl(city: string) {
    return this.buildAffiliateUrl(`https://www.tiqets.com/en/search?q=${encodeURIComponent(city)}`);
  }
}

export class GetYourGuideProvider implements ExternalProvider {
  readonly id = "gyg" as const;
  readonly label = "GetYourGuide";
  private env: Env;
  constructor(env: Env) {
    this.env = env;
  }
  isEnabled() {
    return !!envStr(this.env, "GYG_PARTNER_ID");
  }
  async fetchEvents(): Promise<NormalizedEvent[]> {
    return [];
  }
  buildAffiliateUrl(rawUrl: string) {
    return sParametrom(
      rawUrl,
      "getyourguide.com",
      "partner_id",
      envStr(this.env, "GYG_PARTNER_ID"),
    );
  }
  cityUrl(city: string) {
    return this.buildAffiliateUrl(`https://www.getyourguide.com/s/?q=${encodeURIComponent(city)}`);
  }
}
