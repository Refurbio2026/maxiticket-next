// Spoločné typy napojenia na externé ticketingové platformy (affiliate).
//
// Tento adresár je zámerne bez `@/` aliasov, bez Supabase a bez `*.server.ts`
// importov: rovnaký kód púšťa aj worker `scripts/sync-external/` priamo cez
// Node (type stripping), mimo Vite. Importy medzi súbormi preto nesú `.ts`.

/**
 * Id providera tak, ako sa ukladá do DB. AWIN merchanti sú `awin:<slug>`
 * (napr. `awin:eventim_de`) — pridávajú sa len konfiguráciou `AWIN_MERCHANTS`.
 * Tvar stráži aj check v databáze (`PROVIDER_REGEX`).
 */
export type ProviderId =
  "ticketmaster" | `awin:${string}` | "stubhub" | "tiqets" | "gyg" | "classictic" | "tickadoo";

/** Rovnaký výraz ako check `external_events.provider` v databáze. */
export const PROVIDER_REGEX =
  /^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$/;

/**
 * Čo provider dodáva:
 * - `events` — podujatia s dátumom → `external_events`,
 * - `experiences` — zážitky bez pevného dátumu → `external_experiences`,
 * - `links` — len odkazy (bez importu).
 */
export type ProviderKind = "events" | "experiences" | "links";

/** Podujatie z cudzej platformy v jednotnom tvare — riadok `external_events`. */
export type NormalizedEvent = {
  provider: ProviderId;
  external_id: string;
  title: string;
  description: string | null;
  /** ISO 8601 v UTC. */
  start_at: string;
  end_at: string | null;
  /** IANA zóna miesta konania, ak ju zdroj pozná. */
  timezone: string | null;
  venue_name: string | null;
  city: string | null;
  /** ISO 3166-1 alpha-2, veľkými písmenami. */
  country_code: string | null;
  lat: number | null;
  lng: number | null;
  image_url: string | null;
  price_min: number | null;
  price_max: number | null;
  currency: string | null;
  category: string | null;
  /** Vypredané / bez dostupnosti — jediný prípad, keď sa ponúkne sekundárny trh. */
  sold_out?: boolean;
  /** Odkaz na kúpu, už s affiliate sledovaním (bez `click_id`, ten sa pridá pri kliku). */
  url: string;
  /** Orezaný výber zo zdrojového záznamu (pozri `orezRaw`). */
  raw: Record<string, unknown>;
  updated_at: string;
};

/** Zážitok / atrakcia bez pevného dátumu — riadok `external_experiences`. */
export type NormalizedExperience = {
  provider: ProviderId;
  external_id: string;
  title: string;
  description: string | null;
  city: string | null;
  country_code: string | null;
  image_url: string | null;
  price_from: number | null;
  currency: string | null;
  /** Priemerné hodnotenie 0–5, ak ho zdroj má. */
  rating: number | null;
  url: string;
  raw: Record<string, unknown>;
  updated_at: string;
};

export type FetchParams = {
  /** Od kedy (vrátane). Default: teraz. */
  from: Date;
  /** Do kedy (vrátane). Default: +180 dní. */
  to: Date;
  /** Strop počtu záznamov z jedného providera za beh. */
  limit?: number;
  log?: (msg: string, detail?: unknown) => void;
  /** Počítadlo záznamov, ktoré provider preskočil (chýbajúce pole a pod.). */
  preskoc?: (dovod: string) => void;
};

export interface ExternalProvider {
  readonly id: ProviderId;
  /** Ľudské meno do UI („Kúpiť na …"). */
  readonly label: string;
  readonly kind: ProviderKind;
  /** Či má provider vyplnené prístupy. Bez nich sa ticho preskočí. */
  isEnabled(): boolean;
  /** Či vie import (má kľúč k API / feedu). Provider bez importu je len odkaz. */
  canImport(): boolean;
  /** Stiahne a znormalizuje podujatia. Provider bez importu podujatí vracia []. */
  fetchEvents(params: FetchParams): Promise<NormalizedEvent[]>;
  /** Stiahne zážitky (Tiqets, GYG, AWIN merchant typu `experiences`). */
  fetchExperiences?(params: FetchParams): Promise<NormalizedExperience[]>;
  /**
   * Z cieľovej adresy u partnera urobí sledovaný odkaz. `clickId` je naše id
   * kliku (`affiliate_clicks.click_id`) — posiela sa ako clickref/subid, aby
   * sa dali spárovať konverzie.
   */
  buildAffiliateUrl(rawUrl: string, clickId?: string): string;
  /**
   * Doplní `clickId` k už sledovanému odkazu uloženému v DB. Uložené adresy
   * sú bez neho — id vzniká až pri kliku v `/go`.
   */
  withClickId(trackedUrl: string, clickId: string): string;
  /**
   * Sledovaný odkaz na vyhľadávanie u partnera (mesto, názov podujatia).
   * Len providery bez importu, napr. „zážitky v meste" alebo sekundárny trh.
   */
  searchUrl?(query: string, clickId?: string): string | null;
}

/** Prostredie — default `process.env`, v testoch sa podstrčí objekt. */
export type Env = Record<string, string | undefined>;
