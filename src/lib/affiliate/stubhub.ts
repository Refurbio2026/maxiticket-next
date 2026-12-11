// StubHub — TODO. Zatiaľ len kostra rozhrania, aby sa dal neskôr doplniť bez
// zmeny workera a webu. `isEnabled()` je natvrdo false: žiadna premenná ho
// nezapne, kým tu nebude skutočná implementácia (API + affiliate program).

import type { ExternalProvider, NormalizedEvent } from "./types.ts";

export class StubHubProvider implements ExternalProvider {
  readonly id = "stubhub" as const;
  readonly label = "StubHub";
  isEnabled() {
    return false;
  }
  async fetchEvents(): Promise<NormalizedEvent[]> {
    // TODO: StubHub API (OAuth) + mapovanie na NormalizedEvent.
    return [];
  }
  buildAffiliateUrl(rawUrl: string) {
    // TODO: affiliate parameter podľa programu, do ktorého sa prihlásime.
    return rawUrl;
  }
}
