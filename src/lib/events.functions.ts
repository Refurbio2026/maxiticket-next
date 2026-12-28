// Server funkcie pre katalóg podujatí (fáza 2 — presun z localStorage do Supabase).
// Drž tento súbor tenký: len createServerFn deklarácie a mapovanie riadkov.
import { krajinyZPoziadavky } from "./krajina.server";
import { MAX_GALERIA, vycistiGaleriu } from "./galeria";
import { createServerFn } from "@tanstack/react-start";
import { MAX_ODKAZOV, vycistiOdkazy, type OdkazPodujatia } from "./odkazy-podujatia";
import { z } from "zod";
import { MENY_PODUJATIA } from "./meny";
import { stavTerminu, type StavTerminu } from "./stav-terminu";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cachuj, zabudni } from "./cache.server";
import { deleteEventImageIfUnused } from "./event-images.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { podujatiaSBuducimTerminom } from "./podujatia-v-predaji.server";
import { vsetkyPreHodnoty } from "./db-davky.server";
import { MAX_DLZKA_SLUGU, SLUG_PODUJATIA } from "./adresa-podujatia";

// BEZPEČNOSŤ: supabaseAdmin obchádza RLS, takže stĺpce vymenúvame ručne.
// `scanner_token` je zdieľané tajomstvo, ktoré autorizuje skenovanie vstupeniek —
// nesmie sa dostať do odpovede pre verejnosť. Nikdy tu nepoužívaj select("*").
const EVENT_COLUMNS =
  "id, organizer_id, title, category, event_date, event_time, venue, city, address, description, image_url, status, sale_type, venue_id, venue_layout_id, group_id, base_price, total_tickets, vip_price, vat_rate, currency, country, permanentka, menne_vstupenky, max_tickets_per_person, facebook_event_url, media_links, gallery, slug, created_at, updated_at";

export type EventTicketType = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  /** Cenová vlna: predáva sa len v tomto okne (NULL = bez obmedzenia). */
  sale_from: string | null;
  sale_to: string | null;
  /** Zľava v % z ceny sedadla / základnej ceny; `null` = pevná cena `price`. */
  discount_pct: number | null;
  /** Ponúka sa aj pri sedadlách (ZŤP, dôchodca…). */
  for_seats: boolean;
  /** Dynamická cena: poradie v rade vĺn podľa predaja (NULL = mimo radu). */
  poradie_vlny: number | null;
};

/** Termín podujatia tak, ako ho potrebuje katalóg a výber dátumu pri nákupe. */
export type EventDateSummary = {
  id: string;
  event_date: string;
  event_time: string;
  status: StavTerminu;
  total_tickets?: number;
  note?: string;
};

/** Tvar zhodný s pôvodným `EventItem` z local-db, aby sa konzumenti menili minimálne. */
export type EventRecord = {
  id: string;
  organizer_id: string;
  organizer_name?: string;
  title: string;
  /** Textová adresa `/podujatia/<slug>`; chýba len pri podujatí spred migrácie. */
  slug?: string;
  category: string;
  /** Sadzba DPH pre vstupné v percentách; `null` = predvolená sadzba platformy. */
  vat_rate: number | null;
  /** Mena cien podujatia (ISO 4217): EUR alebo CZK. */
  currency: string;
  /** Krajina podujatia (ISO 3166-1 alpha-2); SK/CZ = katalóg eticketo.eu, ostatné len eticketo.com. */
  country: string;
  /** Vstupenky platia ako permanentka na všetky podujatia skupiny. */
  permanentka: boolean;
  /** Menné vstupenky: pri nákupe sa zadáva meno držiteľa každej vstupenky. */
  menne_vstupenky: boolean;
  /** Strop vstupeniek na osobu; `null` = bez vlastného stropu. */
  max_tickets_per_person: number | null;
  /** Odkaz na Facebook udalosť; ukazuje sa na stránke podujatia. */
  facebook_event_url: string | null;
  /** Video, sociálne siete a iné odkazy (len https, overené v odkazy-podujatia.ts). */
  media_links: OdkazPodujatia[];
  /** Galéria obrázkov (https odkazy do úložiska), najviac 12. */
  gallery: string[];
  event_date: string;
  event_time: string;
  venue: string;
  city: string;
  address?: string;
  description?: string;
  image_url?: string;
  status: "draft" | "published" | "cancelled";
  created_at: string;
  tickets: EventTicketType[];
  /** Termíny; `event_date` vyššie je len ten najbližší z nich. */
  dates: EventDateSummary[];
  sale_type?: "standing" | "seating" | "seating_map";
  /** Séria / festivalový ročník, do ktorého podujatie patrí. */
  group_id?: string;
  group_name?: string;
  /** Slug série — odkaz na jej verejnú stránku. */
  group_slug?: string;
  venue_id?: string;
  venue_layout_id?: string;
  base_price?: number;
  total_tickets?: number;
  vip_price?: number;
};

type EventRow = Record<string, unknown>;

function mapEvent(
  row: EventRow,
  tickets: EventTicketType[],
  dates: EventDateSummary[],
  organizerName?: string,
  group?: { name: string; slug: string },
): EventRecord {
  const opt = <T>(v: unknown): T | undefined =>
    v === null || v === undefined ? undefined : (v as T);
  return {
    id: row.id as string,
    organizer_id: row.organizer_id as string,
    organizer_name: organizerName,
    title: row.title as string,
    slug: opt<string>(row.slug),
    category: row.category as string,
    vat_rate: row.vat_rate === null || row.vat_rate === undefined ? null : Number(row.vat_rate),
    currency: (row.currency as string | null) || "EUR",
    country: (row.country as string | null) || "SK",
    permanentka: row.permanentka === true,
    menne_vstupenky: row.menne_vstupenky === true,
    max_tickets_per_person:
      row.max_tickets_per_person === null || row.max_tickets_per_person === undefined
        ? null
        : Number(row.max_tickets_per_person),
    facebook_event_url: (row.facebook_event_url as string | null) ?? null,
    gallery: vycistiGaleriu(row.gallery),
    media_links: vycistiOdkazy(
      Array.isArray(row.media_links) ? (row.media_links as OdkazPodujatia[]) : [],
    ),
    event_date: row.event_date as string,
    event_time: row.event_time as string,
    venue: row.venue as string,
    city: row.city as string,
    address: opt<string>(row.address),
    description: opt<string>(row.description),
    image_url: opt<string>(row.image_url),
    status: row.status as "draft" | "published" | "cancelled",
    created_at: row.created_at as string,
    tickets,
    dates,
    sale_type: opt<EventRecord["sale_type"]>(row.sale_type),
    venue_id: opt<string>(row.venue_id),
    venue_layout_id: opt<string>(row.venue_layout_id),
    group_id: opt<string>(row.group_id),
    group_name: group?.name,
    group_slug: group?.slug,
    base_price: row.base_price === null ? undefined : Number(row.base_price),
    total_tickets: opt<number>(row.total_tickets),
    vip_price: row.vip_price === null ? undefined : Number(row.vip_price),
  };
}

/**
 * Skupiny (série) pre podujatia — katalóg podľa nich filtruje a zoskupuje
 * turné do jednej karty. Slug je tu preto, aby karta vedela odkázať na
 * stránku série bez ďalšieho dotazu.
 */
async function loadGroupNames(groupIds: (string | null | undefined)[]) {
  const ids = [...new Set(groupIds.filter(Boolean))] as string[];
  if (ids.length === 0) return new Map<string, { name: string; slug: string }>();
  const { data } = await supabaseAdmin.from("event_groups").select("id, name, slug").in("id", ids);
  return new Map((data || []).map((g) => [g.id, { name: g.name, slug: g.slug }]));
}

/** Načíta typy lístkov pre zadané podujatia naraz (bez N+1 dotazov). */
async function loadTicketTypes(eventIds: string[]): Promise<Map<string, EventTicketType[]>> {
  const byEvent = new Map<string, EventTicketType[]>();
  if (eventIds.length === 0) return byEvent;
  const { data } = await supabaseAdmin
    .from("ticket_types")
    .select(
      "id, event_id, name, price, quantity, sale_from, sale_to, discount_pct, for_seats, poradie_vlny",
    )
    .in("event_id", eventIds)
    .order("created_at", { ascending: true });
  for (const t of data || []) {
    const list = byEvent.get(t.event_id) || [];
    list.push({
      id: t.id,
      name: t.name,
      price: Number(t.price),
      quantity: t.quantity,
      sale_from: t.sale_from,
      sale_to: t.sale_to,
      discount_pct: t.discount_pct === null ? null : Number(t.discount_pct),
      for_seats: !!t.for_seats,
      poradie_vlny: t.poradie_vlny ?? null,
    });
    byEvent.set(t.event_id, list);
  }
  return byEvent;
}

/** Načíta termíny pre zadané podujatia naraz (bez N+1 dotazov). */
async function loadDates(eventIds: string[]): Promise<Map<string, EventDateSummary[]>> {
  const byEvent = new Map<string, EventDateSummary[]>();
  if (eventIds.length === 0) return byEvent;
  const { data } = await supabaseAdmin
    .from("event_dates")
    .select("id, event_id, event_date, event_time, status, total_tickets, note")
    .in("event_id", eventIds)
    .order("event_date", { ascending: true })
    .order("event_time", { ascending: true });
  for (const d of data || []) {
    const list = byEvent.get(d.event_id) || [];
    list.push({
      id: d.id,
      event_date: d.event_date,
      event_time: (d.event_time || "").slice(0, 5),
      status: stavTerminu(d.status),
      total_tickets: d.total_tickets ?? undefined,
      note: d.note ?? undefined,
    });
    byEvent.set(d.event_id, list);
  }
  return byEvent;
}

async function loadOrganizerNames(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return map;
  const { data } = await supabaseAdmin.from("profiles").select("id, full_name").in("id", unique);
  for (const p of data || []) if (p.full_name) map.set(p.id, p.full_name);
  return map;
}

async function jeOrganizator(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "organizer")
    .maybeSingle();
  return !!data;
}

async function isAdmin(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return !!data;
}

/** Spoločné obohatenie riadkov o typy lístkov, termíny, organizátora a sériu. */
async function obohat(list: EventRow[]): Promise<EventRecord[]> {
  const ids = list.map((r) => r.id as string);
  const [tickets, dates, names, groups] = await Promise.all([
    loadTicketTypes(ids),
    loadDates(ids),
    loadOrganizerNames(list.map((r) => r.organizer_id as string)),
    loadGroupNames(list.map((r) => r.group_id as string | null)),
  ]);
  return list.map((r) =>
    mapEvent(
      r,
      tickets.get(r.id as string) || [],
      dates.get(r.id as string) || [],
      names.get(r.organizer_id as string),
      r.group_id ? groups.get(r.group_id as string) : undefined,
    ),
  );
}

/**
 * Verejný katalóg: len publikované podujatia, ktoré majú ešte budúci termín.
 *
 * BEZPEČNOSŤ: predtým funkcia prijímala `status` od klienta, takže
 * `{ status: "draft" }` vrátilo nezverejnené koncepty všetkých organizátorov.
 * Pole `status` sa kvôli kompatibilite ešte prijme, ale ignoruje sa —
 * koncepty a archív vracia len `listMyEvents` za prihlásením.
 */
export const listEvents = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        status: z.enum(["published", "draft", "cancelled", "all"]).optional(),
        organizer_id: z.string().uuid().optional(),
        limit: z.number().int().positive().max(500).default(200),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }): Promise<EventRecord[]> => {
    // Odohrané podujatia sa vyradia už v dotaze — inak by pri limite zaberali
    // miesto pred tými, čo sú v predaji (radí sa od najstaršieho).
    const buduce = [...(await podujatiaSBuducimTerminom())];
    if (buduce.length === 0) return [];
    const krajiny = krajinyZPoziadavky();
    const rows = await vsetkyPreHodnoty<EventRow, string>(buduce, (davka, od, d) => {
      let q = supabaseAdmin
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("status", "published")
        .in("id", davka);
      if (data.organizer_id) q = q.eq("organizer_id", data.organizer_id);
      // eticketo.eu ukazuje len SK/CZ, eticketo.com všetko (ET-160).
      if (krajiny) q = q.in("country", [...krajiny]);
      return q.order("id").range(od, d) as unknown as PromiseLike<{
        data: EventRow[] | null;
        error: { message: string } | null;
      }>;
    });
    rows.sort((a, b) => String(a.event_date ?? "").localeCompare(String(b.event_date ?? "")));
    return obohat(rows.slice(0, data.limit));
  });

/**
 * Podujatia prihláseného: organizátor vidí svoje (aj koncepty a odohrané),
 * admin všetky, prípadne zúžené na `organizer_id`.
 */
export const listMyEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        status: z.enum(["published", "draft", "cancelled", "all"]).default("all"),
        organizer_id: z.string().uuid().optional(),
        limit: z.number().int().positive().max(500).default(500),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<EventRecord[]> => {
    const admin = await isAdmin(context.userId);
    const organizerId = admin ? data.organizer_id : context.userId;
    let q = supabaseAdmin.from("events").select(EVENT_COLUMNS).limit(data.limit);
    if (data.status !== "all") q = q.eq("status", data.status);
    if (organizerId) q = q.eq("organizer_id", organizerId);
    const { data: rows, error } = await q.order("event_date", { ascending: true });
    if (error) throw new Error(error.message);
    return obohat((rows || []) as EventRow[]);
  });

/** Detail podujatia pre verejnosť — len publikované (aj odohrané, na priamej adrese). */
export const getEventById = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    // `viewer_id` od klienta sa už nepoužíva — divák sa berie z prihlásenia
    // v `getMyEventById`. Pole sa prijme len kvôli starším klientom.
    z.object({ id: z.string().uuid(), viewer_id: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<EventRecord | null> => {
    return cachuj(`podujatie:${data.id}`, 30_000, () => nacitajPodujatie({ id: data.id }));
  });

/**
 * Detail podľa textovej adresy. Vráti podujatie, alebo pokyn na presmerovanie
 * (adresa sa zmenila a stará je v `event_slug_redirects`), alebo `null`.
 * Len publikované — koncept sa náhľadom otvára cez `/events/<id>`.
 */
export type PodujatiePodlaAdresy = { event: EventRecord } | { presmeruj: string } | null;

export const getEventBySlug = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ slug: z.string().min(1).max(MAX_DLZKA_SLUGU).regex(SLUG_PODUJATIA) }).parse(input),
  )
  .handler(async ({ data }): Promise<PodujatiePodlaAdresy> => {
    return cachuj(`podujatie-adresa:${data.slug}`, 30_000, () => najdiPodlaAdresy(data.slug));
  });

async function najdiPodlaAdresy(slug: string): Promise<PodujatiePodlaAdresy> {
  const { data: row, error } = await supabaseAdmin
    .from("events")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  // Chyba databázy nie je „neexistuje" — vyhodíme ju, loader ju rozlíši.
  if (error) throw new Error(error.message);
  if (row) {
    const event = await cachuj(`podujatie:${row.id}`, 30_000, () =>
      nacitajPodujatie({ id: row.id }),
    );
    return event ? { event } : null;
  }
  const { data: stara, error: chybaStarej } = await supabaseAdmin
    .from("event_slug_redirects")
    .select("event_id")
    .eq("slug", slug)
    .maybeSingle();
  if (chybaStarej) throw new Error(chybaStarej.message);
  if (!stara) return null;
  const { data: ciel } = await supabaseAdmin
    .from("events")
    .select("slug, status")
    .eq("id", stara.event_id)
    .maybeSingle();
  if (!ciel?.slug || ciel.status !== "published") return null;
  return { presmeruj: ciel.slug };
}

/** Obsadená adresa (unique index `events_slug_key`) → zrozumiteľná hláška. */
function chybaAdresy(error: { code?: string; message?: string }): string | null {
  if (error.code === "23505" && /events_slug_key/.test(error.message ?? "")) {
    return "Táto adresa podujatia je už obsadená. Zvoľ inú.";
  }
  if (error.code === "23514" && /events_slug_format/.test(error.message ?? "")) {
    return "Adresa smie obsahovať len malé písmená bez diakritiky, číslice a pomlčky.";
  }
  return null;
}

/** Detail pre prihláseného — koncept vráti len vlastníkovi alebo adminovi. */
export const getMyEventById = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<EventRecord | null> => {
    return nacitajPodujatie({ id: data.id, viewer_id: context.userId });
  });

/** Samotné načítanie — oddelené, aby sa dalo obaliť pamäťou. */
async function nacitajPodujatie(data: { id: string; viewer_id?: string }) {
  {
    const { data: row } = await supabaseAdmin
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("id", data.id)
      .maybeSingle();
    if (!row) return null;

    const r = row as EventRow;
    if (r.status !== "published") {
      const viewer = data.viewer_id;
      const allowed = !!viewer && (viewer === r.organizer_id || (await isAdmin(viewer)));
      if (!allowed) return null;
    }

    const [tickets, dates, names, groups] = await Promise.all([
      loadTicketTypes([r.id as string]),
      loadDates([r.id as string]),
      loadOrganizerNames([r.organizer_id as string]),
      loadGroupNames([r.group_id as string | null]),
    ]);
    return mapEvent(
      r,
      tickets.get(r.id as string) || [],
      dates.get(r.id as string) || [],
      names.get(r.organizer_id as string),
      r.group_id ? groups.get(r.group_id as string) : undefined,
    );
  }
}

const TicketTypeInput = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(200),
    price: z.number().nonnegative(),
    quantity: z.number().int().nonnegative(),
    sale_from: z.string().datetime({ offset: true }).optional().nullable(),
    sale_to: z.string().datetime({ offset: true }).optional().nullable(),
    discount_pct: z.number().gt(0).max(100).optional().nullable(),
    for_seats: z.boolean().optional(),
    poradie_vlny: z.number().int().min(1).max(99).optional().nullable(),
  })
  .refine(
    (t) => !t.sale_from || !t.sale_to || Date.parse(t.sale_from) < Date.parse(t.sale_to),
    (t) => ({ message: `Pri vstupenke „${t.name}" je začiatok predaja po jeho konci.` }),
  );

const EventInput = z.object({
  id: z.string().uuid().optional(),
  // Rešpektuje sa VÝHRADNE adminovi (zakladanie podujatia za organizátora).
  // Bežnému používateľovi sa ignoruje — inak by si mohol podstrčiť cudzie id.
  organizer_id: z.string().uuid().optional(),
  title: z.string().min(1).max(300),
  category: z.string().min(1).max(120),
  event_date: z.string().min(1),
  event_time: z.string().min(1),
  venue: z.string().min(1).max(300),
  city: z.string().min(1).max(200),
  address: z.string().max(400).optional().nullable(),
  description: z.string().max(20000).optional().nullable(),
  image_url: z.string().max(2000).optional().nullable(),
  status: z.enum(["draft", "published"]).default("draft"),
  sale_type: z.enum(["standing", "seating", "seating_map"]).default("standing"),
  venue_id: z.string().uuid().optional().nullable(),
  venue_layout_id: z.string().max(200).optional().nullable(),
  group_id: z.string().uuid().optional().nullable(),
  base_price: z.number().nonnegative().optional().nullable(),
  total_tickets: z.number().int().nonnegative().optional().nullable(),
  vip_price: z.number().nonnegative().optional().nullable(),
  /** Sadzba DPH pre vstupné; NULL = predvolená sadzba platformy. */
  vat_rate: z.number().nonnegative().max(100).optional().nullable(),
  /** Mena podujatia; neposlaná = bez zmeny (pri založení EUR). */
  currency: z.enum(MENY_PODUJATIA).optional(),
  /** Krajina (ISO 3166-1 alpha-2); neposlaná = z miesta konania, inak bez zmeny (pri založení SK). */
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  /** Neposlané = bez zmeny. Permanentka potrebuje skupinu podujatí. */
  permanentka: z.boolean().optional(),
  menne_vstupenky: z.boolean().optional(),
  /** Strop vstupeniek na jednu e-mailovú adresu; NULL = bez vlastného stropu. */
  max_tickets_per_person: z.number().int().positive().max(1000).optional().nullable(),
  /** Len https odkaz na facebook.com / fb.me — rovnaké pravidlo stráži aj databáza. */
  facebook_event_url: z
    .string()
    .trim()
    .max(500)
    .regex(
      /^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.me)\//i,
      "Odkaz musí viesť na facebook.com.",
    )
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  media_links: z
    .array(z.object({ url: z.string().max(500), nazov: z.string().max(80).optional().nullable() }))
    .max(MAX_ODKAZOV)
    .optional(),
  gallery: z.array(z.string().max(1000)).max(MAX_GALERIA).optional(),
  /**
   * Ručne zvolená adresa. Prázdna = nemeniť (nové podujatie ju dostane od
   * databázy). Stará adresa sa pri zmene zapíše do presmerovaní.
   */
  slug: z
    .string()
    .trim()
    .max(MAX_DLZKA_SLUGU, "Adresa môže mať najviac 100 znakov.")
    .regex(
      SLUG_PODUJATIA,
      "Adresa smie obsahovať len malé písmená bez diakritiky, číslice a pomlčky.",
    )
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  tickets: z.array(TicketTypeInput).max(50).default([]),
});

/** Vstup pre `upsertEvent` tak, ako ho posiela klient (polia s default sú voliteľné). */
export type EventInputData = z.input<typeof EventInput>;

/**
 * Vytvorí alebo upraví podujatie aj s typmi lístkov.
 * Vlastníctvo sa vynucuje na serveri: organizátor smie meniť len svoje podujatia,
 * admin všetky. `organizer_id` sa nikdy nepreberá z klienta.
 */
export const upsertEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => EventInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const admin = await isAdmin(context.userId);
    // Podujatie (aj koncept) zakladá len organizátor alebo admin. Bežný
    // zákaznícky účet tu nemá čo robiť.
    if (!admin && !(await jeOrganizator(context.userId))) {
      throw new Error("Forbidden: podujatia zakladá len organizátor");
    }

    let organizerId = admin && data.organizer_id ? data.organizer_id : context.userId;
    // Obrázok pred úpravou — ak ho organizátor vymení, ten starý po zápise
    // upraceme, inak by v úložisku ostal navždy.
    let povodnyObrazok: string | null = null;
    if (data.id) {
      const { data: existing } = await supabaseAdmin
        .from("events")
        .select("id, organizer_id, image_url, currency")
        .eq("id", data.id)
        .maybeSingle();
      if (!existing) throw new Error("Podujatie sa nenašlo");
      // Mena sa po prvej objednávke nemení — sumy objednávok, faktúr aj
      // protokolov sú v pôvodnej mene.
      if (data.currency && data.currency !== (existing.currency || "EUR")) {
        const { count } = await supabaseAdmin
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("event_id", data.id);
        if ((count ?? 0) > 0) {
          throw new Error("Menu podujatia, na ktoré už existujú objednávky, nie je možné zmeniť.");
        }
      }
      if (existing.organizer_id !== context.userId && !admin) {
        throw new Error("Forbidden: podujatie patrí inému organizátorovi");
      }
      povodnyObrazok = existing.image_url;
      // Pri úprave sa vlastník zachová; prepísať ho môže len admin, a to
      // výslovným poslaním `organizer_id`.
      organizerId = admin && data.organizer_id ? data.organizer_id : existing.organizer_id;
    }

    if (data.permanentka && !data.group_id) {
      throw new Error(
        "Permanentka potrebuje skupinu podujatí — vyberte, na ktoré podujatia bude platiť.",
      );
    }

    // Miesto konania je zdroj pravdy: adresu z neho odtlačíme do podujatia,
    // aby ju verejný katalóg, PDF aj e-maily čítali bez ďalšieho dotazu — a aby
    // podujatie prežilo zmazanie miesta s tým, kde sa naozaj konalo.
    let venue = data.venue;
    let city = data.city;
    let address = data.address ?? null;
    let country = data.country;
    if (data.venue_id) {
      const { data: place } = await supabaseAdmin
        .from("venues")
        .select("name, city, address, country")
        .eq("id", data.venue_id)
        .maybeSingle();
      if (place) {
        venue = place.name;
        city = place.city;
        address = place.address;
        // Krajina z miesta konania, ak ju formulár výslovne nezmenil.
        if (!country && place.country) country = place.country as string;
      }
    }

    // POZOR: `event_date` / `event_time` na podujatí sú len odtlačok najbližšieho
    // termínu — udržiava ich trigger `trg_event_dates_sync_event`. Preto ich tu
    // pri úprave nezapisujeme; meníme samotný termín a databáza si to premietne.
    const row = {
      title: data.title,
      category: data.category,
      vat_rate: data.vat_rate ?? null,
      ...(data.currency ? { currency: data.currency } : {}),
      ...(country ? { country } : {}),
      ...(data.permanentka !== undefined ? { permanentka: data.permanentka } : {}),
      ...(data.menne_vstupenky !== undefined ? { menne_vstupenky: data.menne_vstupenky } : {}),
      max_tickets_per_person: data.max_tickets_per_person ?? null,
      facebook_event_url: data.facebook_event_url ?? null,
      // Neposlané pole (starší klient) odkazy nemaže.
      ...(data.media_links ? { media_links: vycistiOdkazy(data.media_links) } : {}),
      ...(data.gallery ? { gallery: vycistiGaleriu(data.gallery) } : {}),
      // Adresu meníme len vtedy, keď ju niekto naozaj zadal — inak by formulár
      // bez poľa (starší klient) adresu zmazal a databáza by vymyslela novú.
      ...(data.slug ? { slug: data.slug } : {}),
      venue,
      city,
      address,
      description: data.description ?? null,
      image_url: data.image_url ?? null,
      status: data.status,
      sale_type: data.sale_type,
      venue_id: data.venue_id ?? null,
      venue_layout_id: data.venue_layout_id ?? null,
      group_id: data.group_id ?? null,
      base_price: data.base_price ?? null,
      total_tickets: data.total_tickets ?? null,
      vip_price: data.vip_price ?? null,
      organizer_id: organizerId,
      updated_at: new Date().toISOString(),
    };

    let eventId: string;
    if (data.id) {
      const { error } = await supabaseAdmin.from("events").update(row).eq("id", data.id);
      if (error) throw new Error(chybaAdresy(error) ?? error.message);
      eventId = data.id;
      if (povodnyObrazok && povodnyObrazok !== row.image_url) {
        await deleteEventImageIfUnused(povodnyObrazok);
      }
    } else {
      const { data: created, error } = await supabaseAdmin
        .from("events")
        .insert({ ...row, event_date: data.event_date, event_time: data.event_time })
        .select("id")
        .single();
      if (error || !created)
        throw new Error(
          (error && chybaAdresy(error)) || error?.message || "Podujatie sa nepodarilo vytvoriť",
        );
      eventId = created.id;
    }

    // Podujatie sa pol minúty pamätá — po úprave to zahodíme, nech organizátor
    // svoju zmenu vidí hneď a nie až po vypršaní platnosti.
    zabudni(`podujatie:${eventId}`);

    // Termíny. Podujatie bez termínu sa nedá kúpiť, takže prvý vzniká hneď pri
    // založení. Pri úprave posunieme termín len vtedy, keď je jediný — pri
    // repríze by inak formulár podujatia prepísal jeden z viacerých dátumov.
    const { data: existingDates } = await supabaseAdmin
      .from("event_dates")
      .select("id")
      .eq("event_id", eventId)
      .order("event_date", { ascending: true })
      .order("event_time", { ascending: true });
    if (!existingDates || existingDates.length === 0) {
      await supabaseAdmin.from("event_dates").insert({
        event_id: eventId,
        event_date: data.event_date,
        event_time: data.event_time,
      });
    } else if (existingDates.length === 1) {
      await supabaseAdmin
        .from("event_dates")
        .update({
          event_date: data.event_date,
          event_time: data.event_time,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingDates[0].id);
    }

    // Typy lístkov: dorovnáme na stav poslaný klientom. Odstránené riadky sa
    // zmažú; `order_items.ticket_type_id` má `on delete set null`, takže už
    // predané položky si zachovajú svoj názov aj cenu (sú denormalizované).
    const { data: current } = await supabaseAdmin
      .from("ticket_types")
      .select("id")
      .eq("event_id", eventId);
    const keep = new Set(data.tickets.map((t) => t.id).filter(Boolean) as string[]);
    const toDelete = (current || []).map((t) => t.id).filter((id) => !keep.has(id));
    if (toDelete.length > 0) {
      await supabaseAdmin.from("ticket_types").delete().in("id", toDelete);
    }
    for (const t of data.tickets) {
      const payload = {
        event_id: eventId,
        name: t.name,
        price: t.price,
        quantity: t.quantity,
        sale_from: t.sale_from ?? null,
        sale_to: t.sale_to ?? null,
        discount_pct: t.discount_pct ?? null,
        for_seats: !!t.for_seats,
        poradie_vlny: t.poradie_vlny ?? null,
      };
      // BEZPEČNOSŤ: typ sa mení len v rámci tohto podujatia. Predtým stačilo
      // poslať id typu z cudzieho podujatia a presunul sa sem.
      if (t.id) {
        const { data: zmenene } = await supabaseAdmin
          .from("ticket_types")
          .update(payload)
          .eq("id", t.id)
          .eq("event_id", eventId)
          .select("id");
        if (!zmenene || zmenene.length === 0) {
          await supabaseAdmin.from("ticket_types").insert(payload);
        }
      } else {
        await supabaseAdmin.from("ticket_types").insert(payload);
      }
    }

    return { id: eventId };
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: existing } = await supabaseAdmin
      .from("events")
      .select("id, organizer_id, image_url")
      .eq("id", data.id)
      .maybeSingle();
    if (!existing) throw new Error("Podujatie sa nenašlo");
    if (existing.organizer_id !== context.userId && !(await isAdmin(context.userId))) {
      throw new Error("Forbidden: podujatie patrí inému organizátorovi");
    }
    const { error } = await supabaseAdmin.from("events").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    zabudni(`podujatie:${data.id}`);
    await deleteEventImageIfUnused(existing.image_url);
    return { ok: true };
  });

export type OrganizerOption = {
  id: string;
  full_name: string;
  email: string;
  company_name: string;
};

/**
 * Zoznam organizátorov pre admin výber „za koho zakladám podujatie".
 * Vracia reálnych používateľov z databázy — demo účty z localStorage majú id
 * ako `demo-organizer`, ktoré by `upsertEvent` odmietol (čaká UUID).
 */
export const listOrganizers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OrganizerOption[]> => {
    if (!(await isAdmin(context.userId))) throw new Error("Forbidden: vyžaduje sa rola admin");

    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role")
      .in("role", ["organizer", "admin"]);
    const ids = [...new Set((roles || []).map((r) => r.user_id))];
    if (ids.length === 0) return [];

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, company_name")
      .in("id", ids);
    const names = new Map((profiles || []).map((p) => [p.id, p.full_name || ""]));
    const firmy = new Map((profiles || []).map((p) => [p.id, p.company_name || ""]));

    const { data: authList } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const emails = new Map((authList?.users || []).map((u) => [u.id, u.email || ""]));

    return ids
      .map((id) => ({
        id,
        full_name: names.get(id) || emails.get(id) || id,
        email: emails.get(id) || "",
        company_name: firmy.get(id) || "",
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "sk"));
  });

/**
 * Skenovací token podujatia. Je to zdieľané tajomstvo, ktoré autorizuje
 * označovanie vstupeniek za použité, takže ho vydávame výhradne vlastníkovi
 * podujatia alebo adminovi — nikdy ho neprikladáme k bežnému detailu.
 */
export const getEventScannerToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ scanner_token: string }> => {
    const { data: row } = await supabaseAdmin
      .from("events")
      .select("organizer_id, scanner_token")
      .eq("id", data.id)
      .maybeSingle();
    if (!row) throw new Error("Podujatie sa nenašlo");
    if (row.organizer_id !== context.userId && !(await isAdmin(context.userId))) {
      throw new Error("Forbidden: podujatie patrí inému organizátorovi");
    }
    return { scanner_token: row.scanner_token };
  });
