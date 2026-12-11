// Zahraničné podujatia od affiliate partnerov (`external_events`) — verejné
// čítanie pre /zahranicie. Úplne oddelené od vlastných podujatí: nič odtiaľto
// nesiaha na `events`, objednávky ani katalóg.
//
// Kým `EXTERNAL_EVENTS_ENABLED` nie je true, sekcia sa tvári, že neexistuje
// (zoznam aj detail vracajú null → 404).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cachuj } from "@/lib/cache.server";
import { externalEventsEnabled, NAZVY, type ProviderId } from "@/lib/affiliate/index.ts";
import { envStr } from "@/lib/affiliate/util.ts";

export type ExternalEventCard = {
  id: string;
  provider: ProviderId;
  provider_label: string;
  title: string;
  start_at: string;
  timezone: string | null;
  venue_name: string | null;
  city: string | null;
  country_code: string | null;
  image_url: string | null;
  category: string | null;
};

export type ExternalEventDetail = ExternalEventCard & {
  description: string | null;
  end_at: string | null;
  lat: number | null;
  lng: number | null;
  price_min: number | null;
  price_max: number | null;
  currency: string | null;
};

export type ExternalConfig = {
  enabled: boolean;
  /** Partnerské id widgetov — nie sú tajné, idú aj do HTML widgetu. */
  tiqetsPartnerId: string | null;
  gygPartnerId: string | null;
};

const KARTA =
  "id, provider, title, start_at, timezone, venue_name, city, country_code, image_url, category";
const DETAIL = `${KARTA}, description, end_at, lat, lng, price_min, price_max, currency`;
export const NA_STRANU = 24;

function zapnute() {
  return externalEventsEnabled(process.env);
}

function karta<T extends { provider: string }>(r: T) {
  return {
    ...r,
    provider: r.provider as ProviderId,
    provider_label: NAZVY[r.provider as ProviderId] ?? r.provider,
  };
}

export const getExternalConfig = createServerFn({ method: "POST" }).handler(
  async (): Promise<ExternalConfig> => ({
    enabled: zapnute(),
    tiqetsPartnerId: zapnute() ? (envStr(process.env, "TIQETS_PARTNER_ID") ?? null) : null,
    gygPartnerId: zapnute() ? (envStr(process.env, "GYG_PARTNER_ID") ?? null) : null,
  }),
);

const Filtre = z.object({
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  city: z.string().max(120).optional(),
  category: z.string().max(120).optional(),
  /** YYYY-MM-DD, od (vrátane) / do (vrátane) — v čase Bratislavy. */
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.number().int().min(1).max(500).default(1),
});
export type ExternalFiltre = z.input<typeof Filtre>;

/** Začiatok dňa v Bratislave ako ISO — „od 1. 3." má platiť od polnoci u nás. */
function polnocBratislava(den: string, plusDni = 0): string {
  const [y, m, d] = den.split("-").map(Number);
  const odhad = Date.UTC(y, m - 1, d + plusDni);
  const posun =
    new Date(new Date(odhad).toLocaleString("en-US", { timeZone: "Europe/Bratislava" })).getTime() -
    new Date(new Date(odhad).toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(odhad - posun).toISOString();
}

export const listExternalEvents = createServerFn({ method: "POST" })
  .inputValidator((input) => Filtre.parse(input ?? {}))
  .handler(
    async ({
      data,
    }): Promise<{
      items: ExternalEventCard[];
      total: number;
      page: number;
      pages: number;
    } | null> => {
      if (!zapnute()) return null;
      return cachuj(`external:list:${JSON.stringify(data)}`, 60_000, async () => {
        const od = data.from ? polnocBratislava(data.from) : new Date().toISOString();
        let q = supabaseAdmin
          .from("external_events")
          .select(KARTA, { count: "exact" })
          .gte("start_at", od)
          .order("start_at", { ascending: true })
          .order("id", { ascending: true });
        if (data.to) q = q.lt("start_at", polnocBratislava(data.to, 1));
        if (data.country) q = q.eq("country_code", data.country);
        if (data.city)
          q = q.ilike(
            "city",
            data.city.replace(/[%_\\]/g, (c) => `\\${c}`),
          );
        if (data.category) q = q.eq("category", data.category);
        const zac = (data.page - 1) * NA_STRANU;
        const { data: rows, count, error } = await q.range(zac, zac + NA_STRANU - 1);
        if (error) throw new Error(error.message);
        const total = count ?? 0;
        return {
          items: (rows ?? []).map(karta),
          total,
          page: data.page,
          pages: Math.max(1, Math.ceil(total / NA_STRANU)),
        };
      });
    },
  );

/** Hodnoty do filtrov — z toho, čo je naozaj v ponuke (budúce podujatia). */
export const listExternalFilters = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ countries: string[]; cities: string[]; categories: string[] } | null> => {
    if (!zapnute()) return null;
    return cachuj("external:filters", 10 * 60_000, async () => {
      const krajiny = new Set<string>();
      const mesta = new Map<string, number>();
      const kategorie = new Set<string>();
      const teraz = new Date().toISOString();
      // Stránkovane — PostgREST vráti najviac 1000 riadkov naraz. Strop 50 strán
      // zodpovedá EXTERNAL_EVENTS_MAX_ROWS.
      for (let od = 0; od < 50_000; od += 1000) {
        const { data, error } = await supabaseAdmin
          .from("external_events")
          .select("country_code, city, category")
          .gte("start_at", teraz)
          .order("id")
          .range(od, od + 999);
        if (error) throw new Error(error.message);
        for (const r of data ?? []) {
          if (r.country_code) krajiny.add(r.country_code);
          if (r.city) mesta.set(r.city, (mesta.get(r.city) ?? 0) + 1);
          if (r.category) kategorie.add(r.category);
        }
        if (!data || data.length < 1000) break;
      }
      return {
        countries: [...krajiny].sort(),
        // Do výberu len mestá s aspoň dvomi podujatiami, najviac 300 — inak je
        // zoznam nepoužiteľný. Ostatné sa dajú napísať do filtra ručne.
        cities: [...mesta]
          .filter(([, n]) => n >= 2)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 300)
          .map(([c]) => c)
          .sort((a, b) => a.localeCompare(b)),
        categories: [...kategorie].sort((a, b) => a.localeCompare(b)),
      };
    });
  },
);

export const getExternalEvent = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<ExternalEventDetail | null> => {
    if (!zapnute()) return null;
    return cachuj(`external:detail:${data.id}`, 60_000, async () => {
      const { data: row, error } = await supabaseAdmin
        .from("external_events")
        .select(DETAIL)
        .eq("id", data.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return row ? karta(row) : null;
    });
  });
