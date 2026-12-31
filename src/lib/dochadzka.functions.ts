// Dochádzka zamestnancov (admini so značkou v `zamestnanci`).
//
// Zamestnanec zapisuje len sám sebe a len dnešný deň: príchod pri vstupe do
// adminu, odchod so súhrnom práce pri odhlásení. Opraviť čas alebo doplniť
// zabudnutý deň smie admin so sekciou Systém (`upravZaznamDochadzky`) —
// zostane pri tom stopa v `upravil`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { bratislavaNaIso, denBa, dniMesiaca, type ZaznamDochadzky } from "./dochadzka";

const STLPCE = "id, user_id, den, prichod_at, odchod_at, suhrn, poznamka, upravil, fotky";
const BUCKET_FOTIEK = "dochadzka-fotky";
const MAX_FOTIEK = 10;
const PRIPONY: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};
const MESIAC = z.string().regex(/^\d{4}-\d{2}$/);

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

async function zamestnanec(userId: string) {
  const { data } = await supabaseAdmin
    .from("zamestnanci")
    .select("pozicia, aktivny")
    .eq("user_id", userId)
    .maybeSingle();
  return data && data.aktivny ? data : null;
}

/**
 * Kto vidí dochádzku všetkých: vedúci (hlavný účet) a admin, ktorý nie je
 * zamestnancom. Zamestnanci medzi sebou svoje záznamy nevidia.
 */
async function vidiVsetkych(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("zamestnanci")
    .select("aktivny, veduci")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return true;
  return Boolean(data.veduci) || !data.aktivny;
}

async function assertVidiVsetkych(userId: string) {
  await assertAdmin(userId);
  if (!(await vidiVsetkych(userId))) {
    throw new Error("Dochádzku ostatných vidí len vedúci.");
  }
}

/** Podpísané odkazy na fotky záznamov (15 minút). */
async function sOdkazmiNaFotky(zaznamy: ZaznamDochadzky[]): Promise<ZaznamDochadzky[]> {
  const cesty = zaznamy.flatMap((z) => (Array.isArray(z.fotky) ? z.fotky : []));
  if (!cesty.length) return zaznamy.map((z) => ({ ...z, fotky: z.fotky ?? [], fotkyUrl: [] }));
  const { data } = await supabaseAdmin.storage.from(BUCKET_FOTIEK).createSignedUrls(cesty, 900);
  const url = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return zaznamy.map((z) => ({
    ...z,
    fotky: z.fotky ?? [],
    fotkyUrl: (z.fotky ?? []).map((c) => url.get(c)).filter((u): u is string => Boolean(u)),
  }));
}

async function assertZamestnanec(userId: string) {
  await assertAdmin(userId);
  if (!(await zamestnanec(userId))) {
    throw new Error("Dochádzku si zapisujú len účty označené ako zamestnanec.");
  }
}

async function dnesnyZaznam(userId: string, den: string) {
  const { data, error } = await supabaseAdmin
    .from("dochadzka")
    .select(STLPCE)
    .eq("user_id", userId)
    .eq("den", den)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as ZaznamDochadzky | null;
}

export type MojaDochadzka = {
  zamestnanec: boolean;
  /** Smie otvoriť prehľad všetkých zamestnancov. */
  vidiVsetkych: boolean;
  pozicia: string | null;
  den: string;
  dnes: ZaznamDochadzky | null;
  mesiac: ZaznamDochadzky[];
};

/** Môj stav: som zamestnanec, dnešný záznam a záznamy mesiaca. */
export const mojaDochadzka = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ mesiac: MESIAC.optional() }).parse(input ?? {}))
  .handler(async ({ data, context }): Promise<MojaDochadzka> => {
    const den = denBa();
    const z_ = await zamestnanec(context.userId);
    const vsetkych = await vidiVsetkych(context.userId);
    if (!z_)
      return {
        zamestnanec: false,
        vidiVsetkych: vsetkych,
        pozicia: null,
        den,
        dnes: null,
        mesiac: [],
      };
    const { od, do: doDna } = dniMesiaca(data.mesiac ?? den.slice(0, 7));
    const [dnes, { data: mesiac, error }] = await Promise.all([
      dnesnyZaznam(context.userId, den),
      supabaseAdmin
        .from("dochadzka")
        .select(STLPCE)
        .eq("user_id", context.userId)
        .gte("den", od)
        .lte("den", doDna)
        .order("den", { ascending: false }),
    ]);
    if (error) throw new Error(error.message);
    const [dnesS] = dnes ? await sOdkazmiNaFotky([dnes]) : [null];
    return {
      zamestnanec: true,
      vidiVsetkych: vsetkych,
      pozicia: z_.pozicia ?? null,
      den,
      dnes: dnesS,
      mesiac: await sOdkazmiNaFotky((mesiac ?? []) as unknown as ZaznamDochadzky[]),
    };
  });

/** Príchod — raz za deň; druhý pokus nič neprepíše. */
export const zaznamenajPrichod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ZaznamDochadzky> => {
    await assertZamestnanec(context.userId);
    const den = denBa();
    const teraz = await dnesnyZaznam(context.userId, den);
    if (teraz?.prichod_at) return teraz;
    if (teraz) {
      const { data, error } = await supabaseAdmin
        .from("dochadzka")
        .update({ prichod_at: new Date().toISOString() })
        .eq("id", teraz.id)
        .select(STLPCE)
        .single();
      if (error) throw new Error(error.message);
      return data as unknown as ZaznamDochadzky;
    }
    const { data, error } = await supabaseAdmin
      .from("dochadzka")
      .insert({ user_id: context.userId, den, prichod_at: new Date().toISOString() })
      .select(STLPCE)
      .single();
    // Súbežný druhý klik narazí na unique (user_id, den) — vráť už zapísaný.
    if (error?.code === "23505") return (await dnesnyZaznam(context.userId, den))!;
    if (error) throw new Error(error.message);
    return data as unknown as ZaznamDochadzky;
  });

/**
 * Odchod so súhrnom práce. Bez dnešného príchodu založí záznam len
 * s odchodom (príchod doplní admin) — súhrn sa nesmie stratiť.
 * Opakovaný odchod v ten istý deň prepíše čas aj súhrn.
 */
export const zaznamenajOdchod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        suhrn: z.string().trim().min(1, "Napíš, čo si dnes robil.").max(4000),
        fotky: z.array(z.string().max(200)).max(MAX_FOTIEK).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ZaznamDochadzky> => {
    await assertZamestnanec(context.userId);
    const den = denBa();
    const teraz = await dnesnyZaznam(context.userId, den);
    // Fotky smú byť len vlastné a z dnešného dňa (cestu vydal server).
    const predpona = `${context.userId}/${den}/`;
    const fotky = [...new Set([...(teraz?.fotky ?? []), ...(data.fotky ?? [])])]
      .filter((c) => c.startsWith(predpona) && !c.includes(".."))
      .slice(0, MAX_FOTIEK);
    const zmena = { odchod_at: new Date().toISOString(), suhrn: data.suhrn, fotky };
    const dotaz = teraz
      ? supabaseAdmin.from("dochadzka").update(zmena).eq("id", teraz.id)
      : supabaseAdmin.from("dochadzka").insert({ user_id: context.userId, den, ...zmena });
    const { data: r, error } = await dotaz.select(STLPCE).single();
    if (error) throw new Error(error.message);
    return r as unknown as ZaznamDochadzky;
  });

/** Jednorazový odkaz na nahratie fotky k dnešnému dňu (súkromný bucket). */
export const pripravFotkuDochadzky = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ content_type: z.string().min(1).max(60), velkost: z.number().int().positive() })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string }> => {
    await assertZamestnanec(context.userId);
    const ext = PRIPONY[data.content_type];
    if (!ext) throw new Error("Fotka musí byť JPG, PNG, WEBP alebo HEIC.");
    if (data.velkost > 10 * 1024 * 1024) throw new Error("Fotka má viac ako 10 MB.");
    const path = `${context.userId}/${denBa()}/${crypto.randomUUID()}.${ext}`;
    const { data: podpis, error } = await supabaseAdmin.storage
      .from(BUCKET_FOTIEK)
      .createSignedUploadUrl(path);
    if (error || !podpis) throw new Error(error?.message || "Nahrávanie sa nepodarilo pripraviť");
    return { path, token: podpis.token };
  });

export type RiadokPrehladu = ZaznamDochadzky & { meno: string };
export type PrehladDochadzky = {
  mesiac: string;
  zamestnanci: { user_id: string; meno: string; pozicia: string | null; aktivny: boolean }[];
  zaznamy: RiadokPrehladu[];
};

async function menaUctov(ids: string[]): Promise<Map<string, string>> {
  const mena = new Map<string, string>();
  if (!ids.length) return mena;
  const { data: profily } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name")
    .in("id", ids);
  for (const p of profily ?? []) if (p.full_name) mena.set(p.id, p.full_name);
  await Promise.all(
    ids
      .filter((id) => !mena.has(id))
      .map(async (id) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(id);
        mena.set(id, data?.user?.email ?? id.slice(0, 8));
      }),
  );
  return mena;
}

/** Prehľad všetkých zamestnancov za mesiac (sekcia Systém). */
export const prehladDochadzky = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ mesiac: MESIAC }).parse(input))
  .handler(async ({ data, context }): Promise<PrehladDochadzky> => {
    await assertVidiVsetkych(context.userId);
    const { od, do: doDna } = dniMesiaca(data.mesiac);
    const [{ data: zam, error: e1 }, { data: zaz, error: e2 }] = await Promise.all([
      supabaseAdmin.from("zamestnanci").select("user_id, pozicia, aktivny"),
      supabaseAdmin
        .from("dochadzka")
        .select(STLPCE)
        .gte("den", od)
        .lte("den", doDna)
        .order("den", { ascending: false })
        .limit(5000),
    ]);
    if (e1 || e2) throw new Error((e1 || e2)!.message);
    const ids = [
      ...new Set([...(zam ?? []).map((z) => z.user_id), ...(zaz ?? []).map((z) => z.user_id)]),
    ];
    const mena = await menaUctov(ids);
    return {
      mesiac: data.mesiac,
      zamestnanci: (zam ?? [])
        .map((z) => ({
          user_id: z.user_id,
          meno: mena.get(z.user_id) ?? z.user_id.slice(0, 8),
          pozicia: z.pozicia ?? null,
          aktivny: z.aktivny,
        }))
        .sort((a, b) => a.meno.localeCompare(b.meno, "sk")),
      zaznamy: (await sOdkazmiNaFotky((zaz ?? []) as unknown as ZaznamDochadzky[])).map((z) => ({
        ...z,
        meno: mena.get(z.user_id) ?? z.user_id.slice(0, 8),
      })),
    };
  });

/** Oprava alebo doplnenie dňa adminom (sekcia Systém). Časy `HH:MM` v Bratislave. */
export const upravZaznamDochadzky = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        den: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        prichod: z.string().max(5).optional().nullable(),
        odchod: z.string().max(5).optional().nullable(),
        suhrn: z.string().trim().max(4000).optional().nullable(),
        poznamka: z.string().trim().max(500).optional().nullable(),
        zmazat: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertVidiVsetkych(context.userId);
    if (data.zmazat) {
      const { error } = await supabaseAdmin
        .from("dochadzka")
        .delete()
        .eq("user_id", data.user_id)
        .eq("den", data.den);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const cas = (v: string | null | undefined, co: string) => {
      if (!v) return null;
      const iso = bratislavaNaIso(data.den, v);
      if (!iso) throw new Error(`${co}: zadaj čas v tvare HH:MM.`);
      return iso;
    };
    const prichod_at = cas(data.prichod, "Príchod");
    const odchod_at = cas(data.odchod, "Odchod");
    if (prichod_at && odchod_at && odchod_at < prichod_at) {
      throw new Error("Odchod nemôže byť pred príchodom.");
    }
    const { error } = await supabaseAdmin.from("dochadzka").upsert(
      {
        user_id: data.user_id,
        den: data.den,
        prichod_at,
        odchod_at,
        suhrn: data.suhrn || null,
        poznamka: data.poznamka || null,
        upravil: context.userId,
      },
      { onConflict: "user_id,den" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
