// StubHub / viagogo — sekundárny trh (predaj od iných fanúšikov).
//
// Zatiaľ len deeplink režim cez Partnerize (camref = STUBHUB_AFFILIATE_ID,
// pubref = naše click_id). Import podujatí je TODO, kým po schválení programu
// nedostaneme dokumentáciu API (STUBHUB_API_KEY je pripravený, nič ho nečíta).
//
// Kde sa smie zobraziť: len v samostatnom bloku „Vypredané? Skúste sekundárny
// trh" pri vypredanom podujatí Ticketmastera — NIKDY na detaile Eventimu
// (jeho podmienky zakazujú porovnanie s inými predajcami). Rozhoduje
// `smieSekundarnyTrh` nižšie, nie komponent.
//
// TODO po schválení: overiť tvar Partnerize odkazu (camref/pubref) v portáli.

import type { Env, ExternalProvider, NormalizedEvent } from "./types.ts";
import { envStr, httpUrl } from "./util.ts";

export class StubHubProvider implements ExternalProvider {
  readonly id = "stubhub" as const;
  readonly label = "StubHub";
  readonly kind = "links" as const;
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  isEnabled() {
    return !!envStr(this.env, "STUBHUB_AFFILIATE_ID");
  }

  canImport() {
    // TODO: import cez StubHub API (STUBHUB_API_KEY) po schválení a dokumentácii.
    return false;
  }

  async fetchEvents(): Promise<NormalizedEvent[]> {
    // TODO: StubHub API → NormalizedEvent (provider "stubhub").
    return [];
  }

  buildAffiliateUrl(rawUrl: string, clickId?: string): string {
    const id = envStr(this.env, "STUBHUB_AFFILIATE_ID");
    const ciel = httpUrl(rawUrl);
    if (!id || !ciel) return rawUrl;
    const pubref = clickId ? `/pubref:${encodeURIComponent(clickId)}` : "";
    return `https://stubhub.prf.hn/click/camref:${encodeURIComponent(id)}${pubref}/destination:${encodeURIComponent(ciel)}`;
  }

  withClickId(trackedUrl: string, clickId: string): string {
    if (
      !trackedUrl.startsWith("https://stubhub.prf.hn/click/") ||
      trackedUrl.includes("/pubref:")
    ) {
      return trackedUrl;
    }
    return trackedUrl.replace(
      "/destination:",
      `/pubref:${encodeURIComponent(clickId)}/destination:`,
    );
  }

  searchUrl(query: string, clickId?: string): string | null {
    if (!this.isEnabled() || !query.trim()) return null;
    return this.buildAffiliateUrl(
      `https://www.stubhub.com/search?q=${encodeURIComponent(query.trim())}`,
      clickId,
    );
  }
}

/**
 * Či sa pri podujatí smie ponúknuť sekundárny trh. Len vypredané podujatie
 * Ticketmastera — pri Eventime (awin:eventim_*) nikdy, ani v samostatnom bloku.
 */
export function smieSekundarnyTrh(ev: { provider: string; sold_out: boolean | null }): boolean {
  return ev.provider === "ticketmaster" && ev.sold_out === true;
}
