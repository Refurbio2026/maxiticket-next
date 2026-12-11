// Register providerov. Worker aj web sa pýtajú len tu.
//
// Celé napojenie má navyše hlavný vypínač `EXTERNAL_EVENTS_ENABLED`: kým nie je
// `true`, worker nič nesťahuje a web sekciu „Zahraničné podujatia" neukazuje,
// aj keby niektorý kľúč už bol vyplnený.

import { eventimProvider, ticketioProvider } from "./awin.ts";
import { StubHubProvider } from "./stubhub.ts";
import { TicketmasterProvider } from "./ticketmaster.ts";
import type { Env, ExternalProvider, ProviderId } from "./types.ts";
import { envStr } from "./util.ts";
import { GetYourGuideProvider, TiqetsProvider } from "./widgety.ts";

export type { ExternalProvider, NormalizedEvent, ProviderId, FetchParams, Env } from "./types.ts";

/** Provideri, ktorých podujatia sa importujú do `external_events`. */
export const IMPORTOVANI: ProviderId[] = ["ticketmaster", "eventim", "ticketio"];

export function externalEventsEnabled(env: Env): boolean {
  return /^(1|true|yes|on)$/i.test(envStr(env, "EXTERNAL_EVENTS_ENABLED") ?? "");
}

export function vsetciProvideri(env: Env): ExternalProvider[] {
  return [
    new TicketmasterProvider(env),
    eventimProvider(env),
    ticketioProvider(env),
    new TiqetsProvider(env),
    new GetYourGuideProvider(env),
    new StubHubProvider(),
  ];
}

export function provider(env: Env, id: string): ExternalProvider | undefined {
  return vsetciProvideri(env).find((p) => p.id === id);
}

/** Meno providera pre UI aj bez prostredia (napr. pri vykresľovaní uloženého záznamu). */
export const NAZVY: Record<ProviderId, string> = {
  ticketmaster: "Ticketmaster",
  eventim: "Eventim",
  ticketio: "ticket.io",
  tiqets: "Tiqets",
  gyg: "GetYourGuide",
  stubhub: "StubHub",
};
