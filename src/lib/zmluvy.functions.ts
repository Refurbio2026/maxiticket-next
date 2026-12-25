// Evidencia zmlúv (s organizátormi, dodávateľmi…) v administrácii.
//
// Súbor leží v súkromnom buckete `zmluvy`: nahráva sa jednorazovým
// podpísaným odkazom, sťahuje 15-minútovým. Do databázy ide len cesta.
// Priradenie k organizátorovi je voliteľné (`organizer_id`); po zmazaní
// účtu zmluva ostane, len bez väzby.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zmluvaNaDiskPoUlozeni } from "@/lib/google-disk/zmluvy.server";

const BUCKET = "zmluvy";
const MAX_BYTES = 25 * 1024 * 1024;
const PRIPONY: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export const TYPY_ZMLUV = {
  zmluva: "Zmluva",
  dodatok: "Dodatok",
  objednavka: "Objednávka",
  nda: "NDA / mlčanlivosť",
  ine: "Iné",
} as const;
export const STAVY_ZMLUV = { navrh: "Návrh", platna: "Platná", ukoncena: "Ukončená" } as const;

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export type Zmluva = {
  id: string;
  nazov: string;
  typ: keyof typeof TYPY_ZMLUV;
  organizer_id: string | null;
  organizator: string | null;
  protistrana: string | null;
  cislo: string | null;
  podpisana_dna: string | null;
  platna_od: string | null;
  platna_do: string | null;
  stav: keyof typeof STAVY_ZMLUV;
  poznamka: string | null;
  subor_nazov: string | null;
  subor_velkost: number | null;
  ma_subor: boolean;
  google_drive_url: string | null;
  created_at: string;
};

/** Všetky zmluvy + zoznam organizátorov na priradenie. */
export const listZmluvy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ zmluvy: Zmluva[]; organizatori: { id: string; nazov: string }[] }> => {
      await assertAdmin(context.userId);
      const [{ data: z_, error }, { data: roly }] = await Promise.all([
        supabaseAdmin
          .from("zmluvy")
          .select(
            "id, nazov, typ, organizer_id, protistrana, cislo, podpisana_dna, platna_od, platna_do, stav, poznamka, subor_cesta, subor_nazov, subor_velkost, google_drive_url, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(2000),
        supabaseAdmin.from("user_roles").select("user_id").eq("role", "organizer"),
      ]);
      if (error) throw new Error(error.message);
      const ids = [
        ...new Set([
          ...(roly ?? []).map((r) => r.user_id),
          ...(z_ ?? []).map((z) => z.organizer_id).filter((x): x is string => !!x),
        ]),
      ];
      const mena = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 100) {
        const { data: p } = await supabaseAdmin
          .from("profiles")
          .select("id, company_name, display_name, full_name")
          .in("id", ids.slice(i, i + 100));
        for (const x of p ?? []) {
          mena.set(x.id, x.company_name || x.display_name || x.full_name || x.id.slice(0, 8));
        }
      }
      return {
        zmluvy: (z_ ?? []).map((z) => ({
          id: z.id,
          nazov: z.nazov,
          typ: z.typ as Zmluva["typ"],
          organizer_id: z.organizer_id,
          organizator: z.organizer_id ? (mena.get(z.organizer_id) ?? null) : null,
          protistrana: z.protistrana,
          cislo: z.cislo,
          podpisana_dna: z.podpisana_dna,
          platna_od: z.platna_od,
          platna_do: z.platna_do,
          stav: z.stav as Zmluva["stav"],
          poznamka: z.poznamka,
          subor_nazov: z.subor_nazov,
          subor_velkost: z.subor_velkost,
          ma_subor: !!z.subor_cesta,
          google_drive_url: z.google_drive_url,
          created_at: z.created_at,
        })),
        organizatori: (roly ?? [])
          .map((r) => ({ id: r.user_id, nazov: mena.get(r.user_id) ?? r.user_id.slice(0, 8) }))
          .sort((a, b) => a.nazov.localeCompare(b.nazov, "sk")),
      };
    },
  );

/** Jednorazový odkaz na nahratie súboru zmluvy. */
export const pripravNahratieZmluvy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ typ: z.string().max(120), velkost: z.number().int().positive() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ cesta: string; token: string }> => {
    await assertAdmin(context.userId);
    const ext = PRIPONY[data.typ];
    if (!ext) throw new Error("Podporujeme PDF, Word (DOC, DOCX) a obrázky (JPG, PNG).");
    if (data.velkost > MAX_BYTES) throw new Error("Súbor má viac ako 25 MB.");
    const cesta = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
    const { data: podpis, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUploadUrl(cesta);
    if (error || !podpis) throw new Error(error?.message || "Nahrávanie sa nepodarilo pripraviť");
    return { cesta, token: podpis.token };
  });

const DATUM = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));
const TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

/** Založí alebo upraví zmluvu. Nový súbor nahradí starý (starý sa zmaže). */
export const ulozZmluvu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().optional(),
        nazov: z.string().trim().min(1, "Zadaj názov zmluvy.").max(200),
        typ: z.enum(Object.keys(TYPY_ZMLUV) as [keyof typeof TYPY_ZMLUV]),
        stav: z.enum(Object.keys(STAVY_ZMLUV) as [keyof typeof STAVY_ZMLUV]),
        organizer_id: z.string().uuid().optional().nullable(),
        protistrana: TEXT(200),
        cislo: TEXT(60),
        podpisana_dna: DATUM,
        platna_od: DATUM,
        platna_do: DATUM,
        poznamka: TEXT(2000),
        subor: z
          .object({
            cesta: z.string().regex(/^\d{4}\/[0-9a-f-]{36}\.(pdf|jpg|png|doc|docx)$/),
            nazov: z.string().trim().min(1).max(255),
            typ: z.string().max(120),
            velkost: z.number().int().positive().max(MAX_BYTES),
          })
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string; chybaDisku: string | null }> => {
    await assertAdmin(context.userId);
    if (data.platna_od && data.platna_do && data.platna_do < data.platna_od) {
      throw new Error("Platnosť do nemôže byť pred platnosťou od.");
    }
    if (data.organizer_id) {
      const { data: r } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("user_id", data.organizer_id)
        .eq("role", "organizer")
        .maybeSingle();
      if (!r) throw new Error("Vybraný účet nie je organizátor.");
    }
    const riadok = {
      nazov: data.nazov,
      typ: data.typ,
      stav: data.stav,
      organizer_id: data.organizer_id || null,
      protistrana: data.protistrana || null,
      cislo: data.cislo || null,
      podpisana_dna: data.podpisana_dna || null,
      platna_od: data.platna_od || null,
      platna_do: data.platna_do || null,
      poznamka: data.poznamka || null,
      ...(data.subor
        ? {
            subor_cesta: data.subor.cesta,
            subor_nazov: data.subor.nazov,
            subor_typ: data.subor.typ,
            subor_velkost: data.subor.velkost,
            google_drive_id: null,
            google_drive_url: null,
          }
        : {}),
    };
    let staraCesta: string | null = null;
    if (data.id) {
      if (data.subor) {
        const { data: s } = await supabaseAdmin
          .from("zmluvy")
          .select("subor_cesta")
          .eq("id", data.id)
          .maybeSingle();
        staraCesta = s?.subor_cesta ?? null;
      }
      const { error } = await supabaseAdmin.from("zmluvy").update(riadok).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { data: n, error } = await supabaseAdmin
        .from("zmluvy")
        .insert({ ...riadok, vytvoril: context.userId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      data.id = n.id;
    }
    if (staraCesta && staraCesta !== data.subor?.cesta) {
      await supabaseAdmin.storage.from(BUCKET).remove([staraCesta]);
    }
    // Nový súbor → kópia na Google Disk, ak je pripojený. Chyba zmluvu neruší.
    const chybaDisku = data.subor ? await zmluvaNaDiskPoUlozeni(data.id!) : null;
    return { id: data.id!, chybaDisku };
  });

/** 15-minútový odkaz na stiahnutie súboru zmluvy. */
export const odkazNaZmluvu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    await assertAdmin(context.userId);
    const { data: z_ } = await supabaseAdmin
      .from("zmluvy")
      .select("subor_cesta, subor_nazov")
      .eq("id", data.id)
      .maybeSingle();
    if (!z_?.subor_cesta) throw new Error("Zmluva nemá súbor.");
    const { data: odkaz, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(z_.subor_cesta, 15 * 60, { download: z_.subor_nazov || true });
    if (error || !odkaz) throw new Error(error?.message || "Odkaz sa nepodarilo vytvoriť");
    return { url: odkaz.signedUrl };
  });

/** Zmaže zmluvu aj jej súbor. */
export const zmazZmluvu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    const { data: z_ } = await supabaseAdmin
      .from("zmluvy")
      .select("subor_cesta")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await supabaseAdmin.from("zmluvy").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    if (z_?.subor_cesta) await supabaseAdmin.storage.from(BUCKET).remove([z_.subor_cesta]);
    return { ok: true };
  });
