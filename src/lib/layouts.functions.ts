// Server funkcie pre rozloženia sál (presun z localStorage do databázy).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { HallLayout, HallType, Shape, CurveGroup, StavSaly } from "./layout-types";

const COLUMNS =
  "id, owner_id, name, type, city, address, note, capacity, shapes, curve_groups, created_at, updated_at, status, review_note, source_layout_id";

// Zoznam sál zámerne BEZ `shapes` a `curve_groups`. Plán sály má aj 30 tisíc
// sedadiel; po importe zo starého systému majú všetky sály dokopy vyše 45 MB
// tvarov a `listLayouts` ich ťahá aj na verejný detail podujatia. Kto potrebuje
// samotný plán, načíta si ho cez `getLayoutById`.
const SUMMARY_COLUMNS = "id, name, type, city, capacity, updated_at";
const SPRAVA_COLUMNS =
  "id, name, type, city, capacity, updated_at, status, owner_id, review_note, submitted_at, source_layout_id";

/** Sála bez plánu — toľko stačí na výber v číselníkoch a na zoznam v adminovi. */
export type LayoutSummary = {
  id: string;
  name: string;
  type: HallType;
  city?: string;
  capacity?: number;
  updated_at: string;
};

/** Sála v správe (admin, „Moje sály" organizátora) — so stavom schválenia. */
export type LayoutSpravaSummary = LayoutSummary & {
  status: StavSaly;
  owner_id: string | null;
  owner_name: string | null;
  review_note: string | null;
  submitted_at: string | null;
  source_layout_id: string | null;
};

type Row = Record<string, unknown>;

function mapLayout(r: Row): HallLayout {
  const opt = <T>(v: unknown): T | undefined =>
    v === null || v === undefined ? undefined : (v as T);
  return {
    id: r.id as string,
    name: r.name as string,
    type: r.type as HallType,
    city: opt<string>(r.city),
    address: opt<string>(r.address),
    note: opt<string>(r.note),
    capacity: opt<number>(r.capacity),
    shapes: (r.shapes as Shape[]) ?? [],
    curveGroups: (r.curve_groups as CurveGroup[]) ?? [],
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    status: (r.status as StavSaly) ?? "approved",
    review_note: opt<string>(r.review_note),
    owner_id: opt<string>(r.owner_id),
    source_layout_id: opt<string>(r.source_layout_id),
  };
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

async function isOrganizer(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["organizer", "admin"]);
  return (data ?? []).length > 0;
}

/**
 * Zoznam SCHVÁLENÝCH sál. Verejný — plán sály je súčasť ponuky a musí ho vidieť
 * aj kupujúci. Z neho sa vyberá sála do podujatia, takže koncept sem nepatrí.
 */
export const listLayouts = createServerFn({ method: "POST" }).handler(
  async (): Promise<LayoutSummary[]> => {
    const { data, error } = await supabaseAdmin
      .from("venue_layouts")
      .select(SUMMARY_COLUMNS)
      .eq("status", "approved")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data as Row[]) || []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      type: r.type as HallType,
      city: (r.city as string) ?? undefined,
      capacity: (r.capacity as number) ?? undefined,
      updated_at: r.updated_at as string,
    }));
  },
);

/**
 * Sály v správe so stavom schválenia. Admin vidí všetky, organizátor svoje
 * (aj neschválené). Schválené cudzie si organizátor berie z `listLayouts`.
 */
export const listLayoutsSprava = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LayoutSpravaSummary[]> => {
    const admin = await isAdmin(context.userId);
    if (!admin && !(await isOrganizer(context.userId))) throw new Error("Forbidden");
    let q = supabaseAdmin.from("venue_layouts").select(SPRAVA_COLUMNS).order("name");
    if (!admin) q = q.eq("owner_id", context.userId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = (data as Row[]) || [];

    const vlastnici = [...new Set(rows.map((r) => r.owner_id as string).filter(Boolean))];
    const mena = new Map<string, string>();
    if (admin && vlastnici.length) {
      const { data: profily } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, company_name")
        .in("id", vlastnici.slice(0, 300));
      for (const p of profily ?? []) {
        mena.set(p.id, p.company_name || p.full_name || "—");
      }
    }

    return rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      type: r.type as HallType,
      city: (r.city as string) ?? undefined,
      capacity: (r.capacity as number) ?? undefined,
      updated_at: r.updated_at as string,
      status: ((r.status as StavSaly) ?? "approved") as StavSaly,
      owner_id: (r.owner_id as string) ?? null,
      owner_name: r.owner_id ? (mena.get(r.owner_id as string) ?? null) : null,
      review_note: (r.review_note as string) ?? null,
      submitted_at: (r.submitted_at as string) ?? null,
      source_layout_id: (r.source_layout_id as string) ?? null,
    }));
  });

export const getLayoutById = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<HallLayout | null> => {
    const { data: row } = await supabaseAdmin
      .from("venue_layouts")
      .select(COLUMNS)
      .eq("id", data.id)
      .maybeSingle();
    return row ? mapLayout(row as Row) : null;
  });

// Tvary editora sú voľné štruktúry — validujeme hranice (počet, veľkosť), nie
// každý atribút. Prísna schéma by sa rozbila pri každej zmene editora.
const ShapeSchema = z.object({ id: z.string().min(1) }).passthrough();

const LayoutInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(200),
  type: z.string().max(60).default("koncertna-hala"),
  city: z.string().max(200).optional().nullable(),
  address: z.string().max(400).optional().nullable(),
  note: z.string().max(2000).optional().nullable(),
  capacity: z.number().int().nonnegative().optional().nullable(),
  shapes: z.array(ShapeSchema).max(20000).default([]),
  curveGroups: z.array(ShapeSchema).max(2000).default([]),
});

export type LayoutInputData = z.input<typeof LayoutInput>;

/** Vytvorí alebo upraví sálu. Organizátor smie svoje, admin všetky. */
export const upsertLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => LayoutInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const admin = await isAdmin(context.userId);
    if (!admin && !(await isOrganizer(context.userId))) throw new Error("Forbidden");

    let ownerId = context.userId;
    // Admin sála je hneď schválená; organizátor kreslí koncept, ktorý schváli admin.
    let status: StavSaly = admin ? "approved" : "draft";
    if (data.id) {
      const { data: existing } = await supabaseAdmin
        .from("venue_layouts")
        .select("id, owner_id, status")
        .eq("id", data.id)
        .maybeSingle();
      if (!existing) throw new Error("Sála sa nenašla");
      if (existing.owner_id !== context.userId && !admin) {
        throw new Error("Forbidden: sála patrí inému organizátorovi");
      }
      ownerId = existing.owner_id ?? context.userId;
      if (admin) {
        status = existing.status as StavSaly;
      } else {
        // Schválenú sálu môžu používať podujatia s predanými sedadlami — zmena
        // tvarov by im ich posunula. Organizátor si urobí kópiu.
        if (existing.status === "approved") {
          throw new Error("Schválenú sálu už nemôžete meniť. Vytvorte si jej kópiu.");
        }
        if (existing.status === "pending") {
          throw new Error("Sála čaká na schválenie. Ak ju chcete upraviť, stiahnite ju späť.");
        }
        // Vrátená sála ostáva vrátená, kým ju organizátor znova neodošle —
        // inak by mu poznámka admina zmizla hneď po otvorení editora.
        status = existing.status === "rejected" ? "rejected" : "draft";
      }
    }

    const row = {
      owner_id: ownerId,
      status,
      name: data.name,
      type: data.type,
      city: data.city ?? null,
      address: data.address ?? null,
      note: data.note ?? null,
      capacity: data.capacity ?? null,
      shapes: data.shapes as unknown as never,
      curve_groups: data.curveGroups as unknown as never,
    };

    if (data.id) {
      const { error } = await supabaseAdmin.from("venue_layouts").update(row).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: created, error } = await supabaseAdmin
      .from("venue_layouts")
      .insert(row)
      .select("id")
      .single();
    if (error || !created) throw new Error(error?.message || "Sálu sa nepodarilo vytvoriť");
    return { id: created.id };
  });

/** Kópia sály — základ pre vlastnú sálu podujatia alebo upravenú verziu. */
export const kopirujSalu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), name: z.string().min(1).max(200).optional() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string; status: StavSaly }> => {
    const admin = await isAdmin(context.userId);
    if (!admin && !(await isOrganizer(context.userId))) throw new Error("Forbidden");
    const { data: zdroj } = await supabaseAdmin
      .from("venue_layouts")
      .select(
        "id, owner_id, status, name, type, city, address, note, capacity, shapes, curve_groups",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (!zdroj) throw new Error("Sála sa nenašla");
    // Organizátor kopíruje schválené sály (sú verejné ako plán) a svoje vlastné.
    if (!admin && zdroj.status !== "approved" && zdroj.owner_id !== context.userId) {
      throw new Error("Forbidden: sála patrí inému organizátorovi");
    }
    // Identifikátory tvarov sa nemenia — sedadlo je `<tvar>::rXcY` a obsadenosť
    // sa viaže na termín podujatia, takže kópia sa s originálom nebije.
    const status: StavSaly = admin ? "approved" : "draft";
    const { data: nova, error } = await supabaseAdmin
      .from("venue_layouts")
      .insert({
        owner_id: context.userId,
        status,
        source_layout_id: zdroj.id,
        name: (data.name?.trim() || `${zdroj.name} (kópia)`).slice(0, 200),
        type: zdroj.type,
        city: zdroj.city,
        address: zdroj.address,
        note: zdroj.note,
        capacity: zdroj.capacity,
        shapes: zdroj.shapes,
        curve_groups: zdroj.curve_groups,
      })
      .select("id")
      .single();
    if (error || !nova) throw new Error(error?.message || "Kópiu sa nepodarilo vytvoriť");
    return { id: nova.id, status };
  });

/** Organizátor odošle koncept na schválenie, alebo ho stiahne späť na úpravy. */
export const odosliSaluNaSchvalenie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), spat: z.boolean().default(false) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ status: StavSaly }> => {
    const { data: sala } = await supabaseAdmin
      .from("venue_layouts")
      .select("id, owner_id, status, shapes")
      .eq("id", data.id)
      .maybeSingle();
    if (!sala) throw new Error("Sála sa nenašla");
    if (sala.owner_id !== context.userId) throw new Error("Forbidden: sála nie je vaša");

    if (data.spat) {
      if (sala.status !== "pending") throw new Error("Sála nečaká na schválenie.");
      const { error } = await supabaseAdmin
        .from("venue_layouts")
        .update({ status: "draft", submitted_at: null })
        .eq("id", data.id)
        .eq("status", "pending");
      if (error) throw new Error(error.message);
      return { status: "draft" };
    }

    if (sala.status !== "draft" && sala.status !== "rejected") {
      throw new Error("Na schválenie sa dá odoslať len koncept alebo vrátená sála.");
    }
    const tvary = Array.isArray(sala.shapes) ? sala.shapes : [];
    if (tvary.length === 0) throw new Error("Sála je prázdna — najprv ju nakreslite.");
    const { error } = await supabaseAdmin
      .from("venue_layouts")
      .update({ status: "pending", submitted_at: new Date().toISOString() })
      .eq("id", data.id)
      .in("status", ["draft", "rejected"]);
    if (error) throw new Error(error.message);
    return { status: "pending" };
  });

/** Admin sálu schváli alebo vráti s poznámkou. */
export const posudSalu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        schvalit: z.boolean(),
        poznamka: z.string().max(2000).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ status: StavSaly }> => {
    if (!(await isAdmin(context.userId))) throw new Error("Forbidden: len admin");
    const poznamka = data.poznamka?.trim() || null;
    if (!data.schvalit && !poznamka) {
      throw new Error("Pri vrátení napíšte organizátorovi, čo má opraviť.");
    }
    const status: StavSaly = data.schvalit ? "approved" : "rejected";
    const { error } = await supabaseAdmin
      .from("venue_layouts")
      .update({
        status,
        review_note: poznamka,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { status };
  });

export const deleteLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: existing } = await supabaseAdmin
      .from("venue_layouts")
      .select("id, owner_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!existing) throw new Error("Sála sa nenašla");
    if (existing.owner_id !== context.userId && !(await isAdmin(context.userId))) {
      throw new Error("Forbidden: sála patrí inému organizátorovi");
    }
    // Podujatie má na rozloženie väzbu `on delete set null`: zmazanie by mu
    // ticho odpojilo mapu sály a predané sedadlá (seat_id = <tvar>::rXcY)
    // by ostali bez mapy. Preto sa používané rozloženie nezmaže.
    const { count } = await supabaseAdmin
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("venue_layout_id", data.id);
    if ((count ?? 0) > 0) {
      throw new Error(
        `Sálu používa ${count} ${count === 1 ? "podujatie" : count! < 5 ? "podujatia" : "podujatí"} — najprv im nastav iné rozloženie.`,
      );
    }
    const { error } = await supabaseAdmin.from("venue_layouts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
