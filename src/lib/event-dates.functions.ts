// Server funkcie pre termíny podujatí (jedno podujatie = viac dátumov).
// Drž tento súbor tenký: len createServerFn deklarácie a mapovanie riadkov.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chybaPredajaOnline, STAVY_TERMINU, stavTerminu, type StavTerminu } from "./stav-terminu";
import { platneMiesto } from "./miesta-saly";
import type { Shape } from "./layout-types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cachuj, zabudni } from "./cache.server";
import { vsetkyStrany } from "./db-davky.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ipBucket } from "./client-ip.server";

/**
 * Stropy na držanie sedadiel.
 *
 * Účtujú sa **sedadlá, nie volania** — jedno volanie drží až 20 miest, takže
 * strop na volania by útočníkovi stačil. Poctivý kupujúci si do košíka nedá
 * viac, než smie kúpiť (strop objednávky je 20); aj kto si 15 minút rozmýšľa,
 * spotrebuje okolo 35 vrátane predlžovaní.
 *
 * Brzdí sa na dvoch veciach a každá rieši niečo iné:
 *
 *  - **relácia** — rozlišuje jedného kupujúceho od druhého vždy, aj keď nám
 *    perimeter zlieva adresy. Reláciu si ale posiela volajúci, takže si ju vie
 *    meniť: je to strop na poctivého, nie na útočníka.
 *  - **IP** — to je skutočná ochrana proti skriptu, ale použije sa len vtedy,
 *    keď adresa vôbec rozlišuje volajúcich. Dnes nerozlišuje (OPNsense
 *    prepisuje zdrojovú adresu, nginx vidí `192.168.1.1`), takže je vypnutá
 *    sama a zapne sa, keď sa perimeter opraví. Keby sa použila teraz, bol by
 *    z nej strop na celý web.
 *
 * Hodnoty sa dajú povoliť premennými prostredia bez nasadenia.
 *
 * POZOR: ani s opraveným perimetrom to neohraničí útok z mnohých adries. Na to
 * treba WAF pred aplikáciou, nie zmenu v kóde.
 */
const STROP_SEDADIEL = Number(process.env.HOLD_SEAT_LIMIT || 200);
const STROP_RELACIE = Number(process.env.HOLD_SESSION_LIMIT || 60);
const OKNO_SEDADIEL = Number(process.env.HOLD_SEAT_WINDOW || 900);

/**
 * Zaráta do jedného kľúča. Pri chybe počítadla požiadavku pustíme — brzda je
 * ochrana, nie kritická cesta, a výpadok `rate_limits` nesmie zastaviť predaj.
 * Rovnako to robí `payments.functions.ts`.
 */
async function zarataj(kluc: string, strop: number, vaha: number): Promise<boolean> {
  const { data: allowed, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: kluc,
    p_limit: strop,
    p_window_seconds: OKNO_SEDADIEL,
    p_weight: vaha,
  });
  if (error) {
    console.error("brzda držania sedadiel zlyhala", kluc, error.message);
    return true;
  }
  return allowed !== false;
}

/**
 * Smie táto požiadavka podržať `vaha` sedadiel? Obidve kontroly idú súbežne,
 * aby držanie neplatilo dvoma cestami do databázy namiesto jednej — je to
 * horúca cesta, pri spustení predaja po nej ide tisíc ľudí.
 */
async function pustiDrzanie(session: string, vaha: number): Promise<boolean> {
  const kluceIp = ipBucket("hold:ip:");
  const vysledky = await Promise.all([
    zarataj(`hold:ses:${session}`, STROP_RELACIE, vaha),
    kluceIp ? zarataj(kluceIp, STROP_SEDADIEL, vaha) : Promise.resolve(true),
  ]);
  return vysledky.every(Boolean);
}

const SPRAVA_STROPU = "Priveľa pokusov o podržanie sedadiel. Skús to prosím o pár minút.";

export type EventDateRecord = {
  id: string;
  event_id: string;
  event_date: string;
  event_time: string;
  status: StavTerminu;
  total_tickets?: number;
  note?: string;
  /** Vydané vstupenky na tento termín. */
  sold: number;
  /** Sedadlá, ktoré práve drží nedoplatená objednávka. */
  reserved: number;
};

export type EventDateWithEvent = EventDateRecord & {
  event_title: string;
  venue: string;
  city: string;
  event_status: "draft" | "published";
  sale_type: string | null;
  revenue: number;
};

type DateRow = {
  id: string;
  event_id: string;
  event_date: string;
  event_time: string;
  status: string;
  total_tickets: number | null;
  note: string | null;
};

async function isAdmin(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return !!data;
}

/**
 * Koľko je na termínoch predané a koľko rozpredané.
 * `sold` počítame z vydaných vstupeniek, nie z objednávok — vstupenka vzniká až
 * po zaplatení, takže sa do štatistiky nedostane rozpracovaný nákup.
 */
async function loadCounts(dateIds: string[]) {
  const sold = new Map<string, number>();
  const reserved = new Map<string, number>();
  if (dateIds.length === 0) return { sold, reserved };

  const [{ data: tickets }, { data: seats }] = await Promise.all([
    // Refundovaná vstupenka nie je predaná — držiteľa už pri dverách nepustia.
    supabaseAdmin
      .from("tickets")
      .select("event_date_id")
      .in("event_date_id", dateIds)
      .is("refunded_at", null),
    supabaseAdmin
      .from("seat_inventory")
      .select("event_date_id, status, reserved_until")
      .in("event_date_id", dateIds)
      .eq("status", "reserved"),
  ]);

  for (const t of tickets || []) {
    const key = t.event_date_id as string;
    sold.set(key, (sold.get(key) || 0) + 1);
  }
  const now = Date.now();
  for (const s of seats || []) {
    const until = s.reserved_until ? new Date(s.reserved_until).getTime() : Infinity;
    if (until <= now) continue; // vypršaná rezervácia sa neráta, cron ju čoskoro uvoľní
    const key = s.event_date_id as string;
    reserved.set(key, (reserved.get(key) || 0) + 1);
  }
  return { sold, reserved };
}

function mapDate(row: DateRow, sold: number, reserved: number): EventDateRecord {
  return {
    id: row.id,
    event_id: row.event_id,
    event_date: row.event_date,
    event_time: (row.event_time || "").slice(0, 5),
    status: stavTerminu(row.status),
    total_tickets: row.total_tickets ?? undefined,
    note: row.note ?? undefined,
    sold,
    reserved,
  };
}

/** Termíny jedného podujatia. Koncept vidí len vlastník alebo admin. */
export const listEventDates = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ event_id: z.string().uuid(), viewer_id: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data }): Promise<EventDateRecord[]> => {
    const { data: event } = await supabaseAdmin
      .from("events")
      .select("id, status, organizer_id")
      .eq("id", data.event_id)
      .maybeSingle();
    if (!event) return [];
    if (event.status !== "published") {
      const viewer = data.viewer_id;
      const allowed = !!viewer && (viewer === event.organizer_id || (await isAdmin(viewer)));
      if (!allowed) return [];
    }

    const { data: rows } = await supabaseAdmin
      .from("event_dates")
      .select("id, event_id, event_date, event_time, status, total_tickets, note")
      .eq("event_id", data.event_id)
      .order("event_date", { ascending: true })
      .order("event_time", { ascending: true });

    const list = (rows || []) as DateRow[];
    const { sold, reserved } = await loadCounts(list.map((r) => r.id));
    return list.map((r) => mapDate(r, sold.get(r.id) || 0, reserved.get(r.id) || 0));
  });

/**
 * Prehľad termínov naprieč podujatiami pre admin stránku.
 * Organizátor vidí len svoje, admin všetky.
 */
export const listAllEventDates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        search: z.string().max(200).optional(),
        when: z.enum(["upcoming", "past", "all"]).default("upcoming"),
        limit: z.number().int().positive().max(1000).default(300),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<EventDateWithEvent[]> => {
    const admin = await isAdmin(context.userId);

    let eventQuery = supabaseAdmin
      .from("events")
      .select("id, title, venue, city, status, sale_type, total_tickets");
    if (!admin) eventQuery = eventQuery.eq("organizer_id", context.userId);
    const { data: events } = await eventQuery;
    const eventById = new Map((events || []).map((e) => [e.id, e]));
    if (eventById.size === 0) return [];

    let q = supabaseAdmin
      .from("event_dates")
      .select("id, event_id, event_date, event_time, status, total_tickets, note")
      .in("event_id", [...eventById.keys()])
      .limit(data.limit);

    const today = new Date().toISOString().slice(0, 10);
    if (data.when === "upcoming") q = q.gte("event_date", today);
    if (data.when === "past") q = q.lt("event_date", today);

    const { data: rows, error } = await q
      .order("event_date", { ascending: data.when !== "past" })
      .order("event_time", { ascending: true });
    if (error) throw new Error(error.message);

    let list = (rows || []) as DateRow[];
    const needle = data.search?.trim().toLowerCase();
    if (needle) {
      list = list.filter((r) => {
        const e = eventById.get(r.event_id);
        return (
          (e?.title || "").toLowerCase().includes(needle) ||
          (e?.venue || "").toLowerCase().includes(needle) ||
          (e?.city || "").toLowerCase().includes(needle)
        );
      });
    }

    const ids = list.map((r) => r.id);
    const { sold, reserved } = await loadCounts(ids);

    // Tržba za termín — z položiek zaplatených objednávok viazaných na termín.
    const revenue = new Map<string, number>();
    if (ids.length > 0) {
      const { data: orders } = await supabaseAdmin
        .from("orders")
        .select("event_date_id, total_amount")
        .in("event_date_id", ids)
        .eq("status", "paid");
      for (const o of orders || []) {
        const key = o.event_date_id as string;
        revenue.set(key, (revenue.get(key) || 0) + Number(o.total_amount || 0));
      }
    }

    return list.map((r) => {
      const e = eventById.get(r.event_id);
      return {
        ...mapDate(r, sold.get(r.id) || 0, reserved.get(r.id) || 0),
        event_title: e?.title || "—",
        venue: e?.venue || "",
        city: e?.city || "",
        event_status: (e?.status as "draft" | "published") ?? "draft",
        sale_type: (e?.sale_type as string) ?? null,
        revenue: Math.round((revenue.get(r.id) || 0) * 100) / 100,
      };
    });
  });

const DateInput = z.object({
  id: z.string().uuid().optional(),
  event_id: z.string().uuid(),
  event_date: z.string().min(1),
  event_time: z.string().min(1),
  status: z.enum(STAVY_TERMINU).default("on_sale"),
  total_tickets: z.number().int().nonnegative().optional().nullable(),
  note: z.string().max(2000).optional().nullable(),
});

export type EventDateInputData = z.input<typeof DateInput>;

/** Vlastníctvo sa vynucuje na serveri — termín smie meniť len majiteľ podujatia alebo admin. */
async function assertEventAccess(eventId: string, userId: string) {
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("id, organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) throw new Error("Podujatie sa nenašlo");
  if (event.organizer_id !== userId && !(await isAdmin(userId))) {
    throw new Error("Forbidden: podujatie patrí inému organizátorovi");
  }
}

export const upsertEventDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => DateInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await assertEventAccess(data.event_id, context.userId);

    const row = {
      event_id: data.event_id,
      event_date: data.event_date,
      event_time: data.event_time,
      status: data.status,
      total_tickets: data.total_tickets ?? null,
      note: data.note ?? null,
      updated_at: new Date().toISOString(),
    };

    if (data.id) {
      // Prístup sa vyššie overil na `data.event_id` — teda na podujatí, ktoré
      // poslal klient. Samo to nestačí: bez kontroly, že upravovaný termín k
      // tomu podujatiu naozaj patrí, by stačilo poslať `id` cudzieho termínu
      // a vlastné `event_id`. Kontrola by prešla na vlastnom podujatí a zápis
      // by prepísal riadok iného organizátora — vrátane presunu pod seba a
      // zrušenia termínu, po ktorom jeho vstupenky pri dverách neprejdú.
      const { data: existing } = await supabaseAdmin
        .from("event_dates")
        .select("id, event_id")
        .eq("id", data.id)
        .maybeSingle();
      if (!existing) throw new Error("Termín sa nenašiel");
      if (existing.event_id !== data.event_id) {
        throw new Error("Termín patrí inému podujatiu.");
      }

      // Filter na `event_id` je druhý zámok: aj keby sa riadok medzitým zmenil,
      // zápis sa nemá kam minúť.
      const { error } = await supabaseAdmin
        .from("event_dates")
        .update(row)
        .eq("id", data.id)
        .eq("event_id", data.event_id);
      if (error) throw new Error(friendly(error.message));
      return { id: data.id };
    }
    const { data: created, error } = await supabaseAdmin
      .from("event_dates")
      .insert(row)
      .select("id")
      .single();
    if (error || !created)
      throw new Error(friendly(error?.message || "Termín sa nepodarilo uložiť"));
    return { id: created.id };
  });

function friendly(message: string): string {
  if (message.includes("event_dates_unique_slot")) {
    return "Tento termín už pri podujatí existuje.";
  }
  return message;
}

/**
 * Zmazanie termínu. Termín, na ktorý sa už predávalo, sa nezmaže — namiesto toho
 * ho treba zrušiť (`cancelled`), inak by sa stratila väzba na vydané vstupenky.
 * Rovnako sa nedá zmazať posledný termín podujatia: bez termínu sa nedá kúpiť.
 */
export const deleteEventDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row } = await supabaseAdmin
      .from("event_dates")
      .select("id, event_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row) throw new Error("Termín sa nenašiel");
    await assertEventAccess(row.event_id, context.userId);

    const { count: orderCount } = await supabaseAdmin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("event_date_id", data.id)
      .in("status", ["pending", "awaiting_payment", "paid", "refunded"]);
    if ((orderCount ?? 0) > 0) {
      throw new Error(
        "Na tento termín už sú objednávky. Namiesto zmazania ho zruš — vstupenky tak ostanú dohľadateľné.",
      );
    }

    const { count: total } = await supabaseAdmin
      .from("event_dates")
      .select("id", { count: "exact", head: true })
      .eq("event_id", row.event_id);
    if ((total ?? 0) <= 1) {
      throw new Error("Podujatie musí mať aspoň jeden termín. Najprv pridaj iný.");
    }

    const { error } = await supabaseAdmin.from("event_dates").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type SeatAvailability = {
  /** Sedadlá, ktoré si už nikto iný nemôže vybrať (predané alebo platne držané). */
  taken: { seat_id: string; status: "reserved" | "sold" }[];
  /** Kapacita termínu pre predaj bez sedadiel (0 = neobmedzené). */
  capacity: number;
  /** Koľko z tej kapacity je už minutých. */
  taken_count: number;
};

/**
 * Obsadenosť konkrétneho termínu pre zákaznícku mapu.
 * Číta sa priamo z databázy, takže dvaja kupujúci na dvoch počítačoch vidia
 * ten istý stav — localStorage vie len o vlastnom prehliadači.
 */
export const getSeatAvailability = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ event_date_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<SeatAvailability> => {
    // Pri spustení predaja si mapu sedadiel obnovuje každý divák raz za 15 s.
    // Tisíc ľudí na jednom podujatí je 67 dopytov za sekundu na to isté —
    // preto sa odpoveď na dve sekundy pamätá a súbežné dopyty sa zlúčia.
    //
    // Dve sekundy zastarania sú bezpečné: či je sedadlo naozaj voľné,
    // nerozhoduje táto mapa, ale `reserve_seats` pri objednávke, ktorý stojí
    // na jedinečnom indexe `(event_date_id, seat_id)`. Mapa je len nápoveda,
    // aby človek needal klikať na obsadené. Po rezervácii sa navyše zahodí,
    // takže bežne je čerstvejšia než tie dve sekundy.
    return cachuj(`dostupnost:${data.event_date_id}`, 2000, () => nacitajDostupnost(data));
  });

async function nacitajDostupnost(data: { event_date_id: string }): Promise<SeatAvailability> {
  {
    const { data: date } = await supabaseAdmin
      .from("event_dates")
      .select("id, event_id, total_tickets")
      .eq("id", data.event_date_id)
      .maybeSingle();
    if (!date) return { taken: [], capacity: 0, taken_count: 0 };

    // Po stránkach: PostgREST vráti najviac 1000 riadkov a veľká sála so
    // zablokovanými miestami by ich mala viac — zvyšok by na mape vyzeral voľný.
    const rows = await vsetkyStrany<{
      seat_id: string;
      status: string;
      reserved_until: string | null;
    }>((od, po) =>
      supabaseAdmin
        .from("seat_inventory")
        .select("seat_id, status, reserved_until")
        .eq("event_date_id", data.event_date_id)
        .in("status", ["reserved", "sold", "blocked"])
        .order("seat_id")
        .range(od, po),
    );

    const now = Date.now();
    const taken = (rows || [])
      .filter((r) => {
        // Zablokované miesto sa nepredáva — pre kupujúceho je to obsadené
        // miesto ako predané (dôvod mu nič nehovorí).
        if (r.status === "sold" || r.status === "blocked") return true;
        const until = r.reserved_until ? new Date(r.reserved_until).getTime() : Infinity;
        return until > now;
      })
      .map((r) => ({
        seat_id: r.seat_id as string,
        status: (r.status === "reserved" ? "reserved" : "sold") as "reserved" | "sold",
      }));

    let capacity = date.total_tickets ?? 0;
    if (!capacity) {
      const { data: event } = await supabaseAdmin
        .from("events")
        .select("total_tickets")
        .eq("id", date.event_id)
        .maybeSingle();
      capacity = event?.total_tickets ?? 0;
    }

    // Predaj bez sedadiel: koľko kusov už drží živá alebo zaplatená objednávka.
    const { data: items } = await supabaseAdmin
      .from("order_items")
      .select("quantity, seat_id, orders!inner(event_date_id, status)")
      .eq("orders.event_date_id", data.event_date_id)
      .in("orders.status", ["pending", "awaiting_payment", "paid"]);
    const takenCount = (items || [])
      .filter((it) => !it.seat_id)
      .reduce((s, it: { quantity: number }) => s + (it.quantity || 0), 0);

    return { taken, capacity, taken_count: takenCount };
  }
}

// ---------------------------------------------------------------------------
// Držanie sedadiel pri výbere
// ---------------------------------------------------------------------------
//
// Kým sa toto robilo v `localStorage`, o vybranom sedadle nikto iný nevedel:
// dvaja kupujúci ho označili naraz, obaja vyplnili údaje a druhý sa dozvedel
// až pri odoslaní objednávky, že prišiel neskoro. Držanie je preto v databáze,
// viazané na nákupnú reláciu (`hold_session`) a s krátkou platnosťou.
//
// Platnosť je zámerne krátka (2 minúty) a stránka ju priebežne predlžuje, kým
// má človek košík otvorený. Kto zavrie okno, uvoľní sedadlo sám od seba.

const SedadloVstup = z.object({
  seat_id: z.string().min(1).max(120),
  price: z.number().nonnegative(),
  label: z.string().max(200).optional(),
  is_vip: z.boolean().optional(),
});

async function pravidlaDrzania(eventDateId: string): Promise<{
  eventId: string;
  chyba: string | null;
  tvary: Shape[] | null;
} | null> {
  const { data: termin } = await supabaseAdmin
    .from("event_dates")
    .select("event_id, status, event_date")
    .eq("id", eventDateId)
    .maybeSingle();
  if (!termin) return null;
  const dnes = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
  const chyba =
    chybaPredajaOnline(termin.status) ??
    (termin.event_date < dnes ? "Tento termín už prebehol" : null);
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("venue_layout_id")
    .eq("id", termin.event_id)
    .maybeSingle();
  let tvary: Shape[] | null = null;
  if (event?.venue_layout_id) {
    const { data: layout } = await supabaseAdmin
      .from("venue_layouts")
      .select("shapes")
      .eq("id", event.venue_layout_id)
      .maybeSingle();
    tvary = (layout?.shapes as Shape[] | null) ?? null;
  }
  return { eventId: termin.event_id, chyba, tvary };
}

/** Podrží sedadlá pre danú nákupnú reláciu. Vráti tie, ktoré sa naozaj podarilo získať. */
export const holdSeats = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        event_id: z.string().uuid(),
        event_date_id: z.string().uuid(),
        session: z.string().min(6).max(80),
        seats: z.array(SedadloVstup).min(1).max(20),
        minutes: z.number().int().min(1).max(15).default(2),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ held: string[] }> => {
    if (!(await pustiDrzanie(data.session, data.seats.length))) throw new Error(SPRAVA_STROPU);

    // Podržať sa dá len miesto, ktoré sála má, na termíne, ktorý sa online
    // predáva. Záväzne to ešte raz overí `submitOrder`; tu ide o to, aby sa
    // skriptom nedali blokovať miesta na termín mimo predaja či mimo sály.
    const pravidla = await cachuj(`drzanie:${data.event_date_id}`, 15_000, () =>
      pravidlaDrzania(data.event_date_id),
    );
    if (!pravidla || pravidla.eventId !== data.event_id) throw new Error("Termín sa nenašiel");
    if (pravidla.chyba) throw new Error(pravidla.chyba);
    if (pravidla.tvary && data.seats.some((s) => !platneMiesto(pravidla.tvary!, s.seat_id))) {
      throw new Error("Vybrané miesto v sále neexistuje. Obnov stránku a vyber ho znova.");
    }

    const until = new Date(Date.now() + data.minutes * 60_000).toISOString();
    const { data: rows, error } = await supabaseAdmin.rpc("hold_seats", {
      p_event_id: data.event_id,
      p_event_date_id: data.event_date_id,
      p_session: data.session,
      p_seats: data.seats,
      p_until: until,
    });
    if (error) throw new Error(error.message);
    // Mapa sedadiel sa dve sekundy pamätá — po zmene ju treba zahodiť, inak
    // by ostatní o obsadení sedadla vedeli až o chvíľu neskôr.
    zabudni(`dostupnost:${data.event_date_id}`);
    return { held: (rows || []).map((r: { seat_id: string }) => r.seat_id) };
  });

/** Uvoľní jedno sedadlo, alebo všetky, ktoré relácia na termíne drží. */
export const releaseHolds = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        event_date_id: z.string().uuid(),
        session: z.string().min(6).max(80),
        seat_id: z.string().min(1).max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ released: number }> => {
    const { data: pocet, error } = await supabaseAdmin.rpc("release_holds", {
      p_event_date_id: data.event_date_id,
      p_session: data.session,
      p_seat_id: data.seat_id ?? null,
    });
    if (error) throw new Error(error.message);
    zabudni(`dostupnost:${data.event_date_id}`);
    return { released: Number(pocet || 0) };
  });

/** Predĺži platnosť držaných sedadiel, kým má človek košík otvorený. */
export const extendHolds = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        event_date_id: z.string().uuid(),
        session: z.string().min(6).max(80),
        minutes: z.number().int().min(1).max(15).default(2),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ extended: number }> => {
    // Predlžovanie je držanie v čase: bez stropu by sa raz podržaná sála
    // obnovovala donekonečna za jedno volanie.
    if (!(await pustiDrzanie(data.session, 1))) throw new Error(SPRAVA_STROPU);

    const { data: pocet, error } = await supabaseAdmin.rpc("extend_holds", {
      p_event_date_id: data.event_date_id,
      p_session: data.session,
      p_until: new Date(Date.now() + data.minutes * 60_000).toISOString(),
    });
    if (error) throw new Error(error.message);
    return { extended: Number(pocet || 0) };
  });

// ---------------------------------------------------------------------------
// Blokovanie miest na termín
// ---------------------------------------------------------------------------
//
// Jedna sála slúži viacerým termínom a na každý sa púšťa do predaja iný počet
// miest. Zablokované miesto je riadok `seat_inventory` so stavom `blocked`;
// zapisuje ho výhradne databázová funkcia `zablokuj_miesta`, ktorá si berie
// len voľné miesta — predané ani práve držané miesto nezablokuje.

const MAX_MIEST_NARAZ = 5000;

export type BlokovanieMiest = {
  event_id: string;
  venue_layout_id: string | null;
  /** Zablokované miesta tohto termínu. */
  zablokovane: string[];
  /** Predané alebo práve rezervované — tie sa zablokovať nedajú. */
  obsadene: string[];
};

async function terminNaBlokovanie(eventDateId: string, userId: string) {
  const { data: termin } = await supabaseAdmin
    .from("event_dates")
    .select("id, event_id")
    .eq("id", eventDateId)
    .maybeSingle();
  if (!termin) throw new Error("Termín sa nenašiel");
  await assertEventAccess(termin.event_id, userId);
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("venue_layout_id")
    .eq("id", termin.event_id)
    .maybeSingle();
  return {
    eventId: termin.event_id as string,
    layoutId: (event?.venue_layout_id as string) ?? null,
  };
}

export const nacitajBlokovanieMiest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ event_date_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<BlokovanieMiest> => {
    const { eventId, layoutId } = await terminNaBlokovanie(data.event_date_id, context.userId);
    const rows = await vsetkyStrany<{
      seat_id: string;
      status: string;
      reserved_until: string | null;
    }>((od, po) =>
      supabaseAdmin
        .from("seat_inventory")
        .select("seat_id, status, reserved_until")
        .eq("event_date_id", data.event_date_id)
        .in("status", ["reserved", "sold", "blocked"])
        .order("seat_id")
        .range(od, po),
    );
    const teraz = Date.now();
    const zablokovane: string[] = [];
    const obsadene: string[] = [];
    for (const r of rows) {
      if (r.status === "blocked") zablokovane.push(r.seat_id);
      else if (r.status === "sold") obsadene.push(r.seat_id);
      else if (!r.reserved_until || new Date(r.reserved_until).getTime() > teraz) {
        obsadene.push(r.seat_id);
      }
    }
    return { event_id: eventId, venue_layout_id: layoutId, zablokovane, obsadene };
  });

export const ulozBlokovanieMiest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        event_date_id: z.string().uuid(),
        zablokovat: z.array(z.string().min(1).max(120)).max(MAX_MIEST_NARAZ).default([]),
        odblokovat: z.array(z.string().min(1).max(120)).max(MAX_MIEST_NARAZ).default([]),
      })
      .parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ zablokovane: number; odblokovane: number; nezablokovane: string[] }> => {
      const { layoutId } = await terminNaBlokovanie(data.event_date_id, context.userId);
      if (!layoutId) throw new Error("Podujatie nemá priradenú sálu — nie je čo blokovať.");
      const { data: layout } = await supabaseAdmin
        .from("venue_layouts")
        .select("shapes")
        .eq("id", layoutId)
        .maybeSingle();
      const tvary = (layout?.shapes as Shape[] | null) ?? [];
      const zle = [...data.zablokovat, ...data.odblokovat].find((id) => !platneMiesto(tvary, id));
      if (zle) throw new Error(`Miesto ${zle} v sále neexistuje. Obnov stránku.`);

      let odblokovane = 0;
      if (data.odblokovat.length) {
        const { data: rows, error } = await supabaseAdmin.rpc("zablokuj_miesta", {
          p_event_date_id: data.event_date_id,
          p_seats: data.odblokovat,
          p_blokovat: false,
        });
        if (error) throw new Error(error.message);
        odblokovane = (rows || []).length;
      }
      let zablokovane = 0;
      let nezablokovane: string[] = [];
      if (data.zablokovat.length) {
        const { data: rows, error } = await supabaseAdmin.rpc("zablokuj_miesta", {
          p_event_date_id: data.event_date_id,
          p_seats: data.zablokovat,
          p_blokovat: true,
        });
        if (error) throw new Error(error.message);
        const hotove = new Set((rows || []).map((r: { seat_id: string }) => r.seat_id));
        zablokovane = hotove.size;
        nezablokovane = data.zablokovat.filter((id) => !hotove.has(id));
      }
      zabudni(`dostupnost:${data.event_date_id}`);
      return { zablokovane, odblokovane, nezablokovane };
    },
  );
