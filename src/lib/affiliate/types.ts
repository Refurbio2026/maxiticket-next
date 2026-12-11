// Spoločné typy napojenia na externé ticketingové platformy (affiliate).
//
// Tento adresár je zámerne bez `@/` aliasov, bez Supabase a bez `*.server.ts`
// importov: rovnaký kód púšťa aj worker `scripts/sync-external/` priamo cez
// Node (type stripping), mimo Vite. Importy medzi súbormi preto nesú `.ts`.

export type ProviderId = "ticketmaster" | "eventim" | "ticketio" | "tiqets" | "gyg" | "stubhub";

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
  /** Odkaz na kúpu, už s affiliate sledovaním. */
  url: string;
  /** Orezaný výber zo zdrojového záznamu (pozri `orezRaw`). */
  raw: Record<string, unknown>;
  updated_at: string;
};

export type FetchParams = {
  /** Od kedy (vrátane). Default: teraz. */
  from: Date;
  /** Do kedy (vrátane). Default: +180 dní. */
  to: Date;
  /** Strop počtu podujatí z jedného providera za beh. */
  limit?: number;
  log?: (msg: string, detail?: unknown) => void;
};

export interface ExternalProvider {
  readonly id: ProviderId;
  /** Ľudské meno do UI („Kúpiť na …"). */
  readonly label: string;
  /** Či má provider vyplnené prístupy. Bez nich sa ticho preskočí. */
  isEnabled(): boolean;
  /** Stiahne a znormalizuje podujatia. Provider bez importu vracia []. */
  fetchEvents(params: FetchParams): Promise<NormalizedEvent[]>;
  /** Doplní k cieľovej adrese affiliate sledovanie. */
  buildAffiliateUrl(rawUrl: string): string;
}

/** Prostredie — default `process.env`, v testoch sa podstrčí objekt. */
export type Env = Record<string, string | undefined>;
