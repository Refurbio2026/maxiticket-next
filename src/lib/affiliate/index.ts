// Register providerov. Worker aj web sa pýtajú len tu.
//
// Celé napojenie má navyše hlavný vypínač `EXTERNAL_EVENTS_ENABLED`: kým nie je
// `true`, worker nič nesťahuje a web sekcie /zahranicie a /zazitky neukazuje,
// aj keby niektorý kľúč už bol vyplnený.

import { awinProvideri } from "./awin.ts";
import { classicticProvider, tickadooProvider } from "./odkazy.ts";
import { StubHubProvider } from "./stubhub.ts";
import { TicketmasterProvider } from "./ticketmaster.ts";
import { GetYourGuideProvider } from "./gyg.ts";
import { TiqetsProvider } from "./tiqets.ts";
import type { Env, ExternalProvider } from "./types.ts";
import { envStr } from "./util.ts";

export type {
  ExternalProvider,
  NormalizedEvent,
  NormalizedExperience,
  ProviderId,
  ProviderKind,
  FetchParams,
  Env,
} from "./types.ts";
export { PROVIDER_REGEX } from "./types.ts";

export function externalEventsEnabled(env: Env): boolean {
  return /^(1|true|yes|on)$/i.test(envStr(env, "EXTERNAL_EVENTS_ENABLED") ?? "");
}

/** Všetci provideri vrátane vypnutých (AWIN merchanti podľa konfigurácie). */
export function vsetciProvideri(env: Env): ExternalProvider[] {
  return [
    new TicketmasterProvider(env),
    ...awinProvideri(env).provideri,
    new StubHubProvider(env),
    new TiqetsProvider(env),
    new GetYourGuideProvider(env),
    classicticProvider(env),
    tickadooProvider(env),
  ];
}

/** Chyby konfigurácie (napr. zlý AWIN_MERCHANTS) — na log a admin prehľad. */
export function chybyKonfiguracie(env: Env): string[] {
  return awinProvideri(env).chyby;
}

export function provider(env: Env, id: string): ExternalProvider | undefined {
  return vsetciProvideri(env).find((p) => p.id === id);
}

const PEVNE_NAZVY: Record<string, string> = {
  ticketmaster: "Ticketmaster",
  stubhub: "StubHub",
  tiqets: "Tiqets",
  gyg: "GetYourGuide",
  classictic: "Classictic",
  tickadoo: "tickadoo",
};

/** Meno providera pre UI. AWIN merchant podľa labelu v konfigurácii. */
export function nazovProvidera(env: Env, id: string): string {
  if (PEVNE_NAZVY[id]) return PEVNE_NAZVY[id];
  const awin = awinProvideri(env).provideri.find((p) => p.id === id);
  return awin?.label ?? id.replace(/^awin:/, "");
}
