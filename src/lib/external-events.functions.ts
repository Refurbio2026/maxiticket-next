// Zahraničné podujatia a zážitky od affiliate partnerov — verejné čítanie pre
// /zahranicie a /zazitky. Úplne oddelené od vlastných podujatí: nič odtiaľto
// nesiaha na `events`, objednávky ani katalóg.
//
// Kým `EXTERNAL_EVENTS_ENABLED` nie je true, sekcie sa tvária, že neexistujú
// (zoznam aj detail vracajú null → 404).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cachuj } from "@/lib/cache.server";
import {
  externalEventsEnabled,
  nazovProvidera,
  PROVIDER_REGEX,
  vsetciProvideri,
} from "@/lib/affiliate/index.ts";
import { prioritaProviderov } from "@/lib/affiliate/dedup.ts";
import { smieSekundarnyTrh } from "@/lib/affiliate/stubhub.ts";
import { mestaZEnv } from "@/lib/affiliate/zazitky-api.ts";
import { envStr } from "@/lib/affiliate/util.ts";

export type ExternalEventCard = {
  id: string;
  provider: string;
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
  /** Či ponúknuť sekundárny trh (len vypredaný Ticketmaster a zapnutý StubHub). */
  sekundarny_trh: boolean;
};

export type ExternalConfig = {
  enabled: boolean;
  /** Partnerské id widgetov — nie sú tajné, idú aj do HTML widgetu. */
  tiqetsPartnerId: string | null;
  gygPartnerId: string | null;
  /** Provideri s odkazom na vyhľadávanie (zážitky v meste, klasická hudba …). */
  odkazy: { id: string; label: string }[];
};

export type ExperienceCard = {
  id: string;
  provider: string;
  provider_label: string;
  title: string;
  description: string | null;
  city: string;
  country_code: string | null;
  image_url: string | null;
  price_from: number | null;
  currency: string | null;
  rating: number | null;
};

const DETAIL =
  "id, provider, title, start_at, timezone, venue_name, city, country_code, image_url, category, description, end_at, lat, lng, price_min, price_max, currency, sold_out";
const ZAZITOK =
  "id, provider, title, description, city, country_code, image_url, price_from, currency, rating";
export const NA_STRANU = 24;

function zapnute() {
  return externalEventsEnabled(process.env);
}

function sLabelom<T extends { provider: string }>(r: T) {
  return { ...r, provider_label: nazovProvidera(process.env, r.provider) };
}

/** Provideri s vyhľadávacím odkazom, ktorí sú zapnutí (bez importu aj s ním). */
function odkazovi() {
  return vsetciProvideri(process.env)
    .filter((p) => p.isEnabled() && p.searchUrl && p.id !== "stubhub")
    .map((p) => ({ id: p.id, label: p.label }));
}

export const getExternalConfig = createServerFn({ method: "POST" }).handler(
  async (): Promise<ExternalConfig> => {
    if (!zapnute())
      return { enabled: false, tiqetsPartnerId: null, gygPartnerId: null, odkazy: [] };
    return {
      enabled: true,
      tiqetsPartnerId: envStr(process.env, "TIQETS_PARTNER_ID") ?? null,
      gygPartnerId: envStr(process.env, "GYG_PARTNER_ID") ?? null,
      odkazy: odkazovi(),
    };
  },
);

const Filtre = z.object({
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  city: z.string().max(120).optional(),
  category: z.string().max(120).optional(),
  provider: z.string().regex(PROVIDER_REGEX).optional(),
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

/**
 * Zoznam s deduplikáciou: ten istý koncert od Ticketmastera aj Eventimu sa
 * ukáže raz, podľa `AFFILIATE_PROVIDER_PRIORITY`. Robí to databáza
 * (`external_events_zoznam`), aby sedelo stránkovanie aj počet.
 */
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
        const { data: rows, error } = await supabaseAdmin.rpc("external_events_zoznam", {
          p_od: data.from ? polnocBratislava(data.from) : new Date().toISOString(),
          p_do: data.to ? polnocBratislava(data.to, 1) : null,
          p_krajina: data.country ?? null,
          p_mesto: data.city ?? null,
          p_kategoria: data.category ?? null,
          p_provider: data.provider ?? null,
          p_priorita: prioritaProviderov(process.env),
          p_limit: NA_STRANU,
          p_offset: (data.page - 1) * NA_STRANU,
        });
        if (error) throw new Error(error.message);
        const total = Number(rows?.[0]?.total ?? 0);
        return {
          items: (rows ?? []).map(({ total: _t, sold_out: _s, ...r }) => {
            void _t;
            void _s;
            return sLabelom(r);
          }),
          total,
          page: data.page,
          pages: Math.max(1, Math.ceil(total / NA_STRANU)),
        };
      });
    },
  );

/** Hodnoty do filtrov — z toho, čo je naozaj v ponuke (budúce podujatia). */
export const listExternalFilters = createServerFn({ method: "POST" }).handler(
  async (): Promise<{
    countries: string[];
    cities: string[];
    categories: string[];
    providers: { id: string; label: string }[];
  } | null> => {
    if (!zapnute()) return null;
    return cachuj("external:filters", 10 * 60_000, async () => {
      const krajiny = new Set<string>();
      const mesta = new Map<string, number>();
      const kategorie = new Set<string>();
      const provideri = new Set<string>();
      const teraz = new Date().toISOString();
      // Stránkovane — PostgREST vráti najviac 1000 riadkov naraz. Strop 50 strán
      // zodpovedá EXTERNAL_EVENTS_MAX_ROWS.
      for (let od = 0; od < 50_000; od += 1000) {
        const { data, error } = await supabaseAdmin
          .from("external_events")
          .select("country_code, city, category, provider")
          .gte("start_at", teraz)
          .order("id")
          .range(od, od + 999);
        if (error) throw new Error(error.message);
        for (const r of data ?? []) {
          if (r.country_code) krajiny.add(r.country_code);
          if (r.city) mesta.set(r.city, (mesta.get(r.city) ?? 0) + 1);
          if (r.category) kategorie.add(r.category);
          provideri.add(r.provider);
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
        providers: [...provideri]
          .map((id) => ({ id, label: nazovProvidera(process.env, id) }))
          .sort((a, b) => a.label.localeCompare(b.label)),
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
      if (!row) return null;
      const stubhub = vsetciProvideri(process.env).find((p) => p.id === "stubhub");
      const { sold_out, ...zvysok } = row;
      return {
        ...sLabelom(zvysok),
        sekundarny_trh:
          !!stubhub?.isEnabled() && smieSekundarnyTrh({ provider: row.provider, sold_out }),
      };
    });
  });

// --- Zážitky (/zazitky) ------------------------------------------------------

/**
 * Mestá so zážitkami: z importovaných záznamov a z TIQETS_CITIES / GYG_CITIES
 * (pri zapnutom providerovi bez importu ide aspoň odkaz na vyhľadávanie).
 */
export const listExperienceCities = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ city: string; count: number }[] | null> => {
    if (!zapnute()) return null;
    return cachuj("experiences:cities", 10 * 60_000, async () => {
      const pocty = new Map<string, { city: string; count: number }>();
      const pridaj = (city: string, n: number) => {
        const k = city.toLowerCase();
        const x = pocty.get(k);
        if (x) x.count += n;
        else pocty.set(k, { city, count: n });
      };
      for (let od = 0; od < 50_000; od += 1000) {
        const { data, error } = await supabaseAdmin
          .from("external_experiences")
          .select("city")
          .order("id")
          .range(od, od + 999);
        if (error) throw new Error(error.message);
        for (const r of data ?? []) pridaj(r.city, 1);
        if (!data || data.length < 1000) break;
      }
      const env = process.env;
      if (envStr(env, "TIQETS_PARTNER_ID"))
        for (const m of mestaZEnv(env, "TIQETS_CITIES")) pridaj(m.nazov, 0);
      if (envStr(env, "GYG_PARTNER_ID"))
        for (const m of mestaZEnv(env, "GYG_CITIES")) pridaj(m.nazov, 0);
      return [...pocty.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
    });
  },
);

/**
 * Zážitky v meste zoskupené podľa providera. Tiqets a GetYourGuide sa
 * nezlučujú — každý má na stránke mesta vlastný blok.
 */
export const listExperiencesForCity = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ city: z.string().min(1).max(120) }).parse(input))
  .handler(
    async ({
      data,
    }): Promise<{
      city: string;
      bloky: { provider: string; label: string; items: ExperienceCard[] }[];
    } | null> => {
      if (!zapnute()) return null;
      return cachuj(`experiences:city:${data.city.toLowerCase()}`, 5 * 60_000, async () => {
        const { data: rows, error } = await supabaseAdmin
          .from("external_experiences")
          .select(ZAZITOK)
          .ilike(
            "city",
            data.city.replace(/[%_\\]/g, (c) => `\\${c}`),
          )
          .order("rating", { ascending: false, nullsFirst: false })
          .limit(300);
        if (error) throw new Error(error.message);
        const bloky = new Map<string, ExperienceCard[]>();
        for (const r of rows ?? []) {
          const k = sLabelom(r);
          bloky.set(r.provider, [...(bloky.get(r.provider) ?? []), k].slice(0, 24));
        }
        return {
          city: rows?.[0]?.city ?? data.city,
          bloky: [...bloky].map(([provider, items]) => ({
            provider,
            label: nazovProvidera(process.env, provider),
            items,
          })),
        };
      });
    },
  );
