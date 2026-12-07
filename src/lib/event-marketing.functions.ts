// Marketing pri podujatí — príspevky, kampane, materiály, odkazy, plán.
//
// Smie admin a organizátor daného podujatia. Organizátor nevidí ani
// nezapíše nič k cudziemu podujatiu — vlastník sa vždy overuje zo záznamu
// podujatia, nie z požiadavky.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  BUCKET_MATERIALOV,
  KANALY,
  MAX_MATERIAL_BYTES,
  STAVY,
  TYPY,
  TYPY_MATERIALOV,
} from "./event-marketing";

export { KANALY, STAVY, TYPY };

export type MarketingPolozka = {
  id: string;
  event_id: string;
  typ: (typeof TYPY)[number];
  kanal: (typeof KANALY)[number] | null;
  nazov: string;
  url: string | null;
  datum: string | null;
  stav: (typeof STAVY)[number];
  poznamka: string | null;
  autor: string | null;
  created_at: string;
  /** Nahraný súbor (plagát, video). Stiahnuť cez `odkazNaMaterial`. */
  subor: { nazov: string; typ: string; velkost: number } | null;
};

async function overPristup(userId: string, eventId: string): Promise<void> {
  const [{ data: roly }, { data: e }] = await Promise.all([
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
    supabaseAdmin.from("events").select("organizer_id").eq("id", eventId).maybeSingle(),
  ]);
  if (!e) throw new Error("Podujatie sa nenašlo");
  const admin = (roly || []).some((r) => r.role === "admin");
  if (!admin && e.organizer_id !== userId) {
    throw new Error("Forbidden: marketing cudzieho podujatia");
  }
}

export const listMarketingPodujatia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ event_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<MarketingPolozka[]> => {
    await overPristup(context.userId, data.event_id);
    const { data: rows, error } = await supabaseAdmin
      .from("event_marketing_items")
      .select(
        "id, event_id, typ, kanal, nazov, url, datum, stav, poznamka, author_id, created_at, subor_cesta, subor_nazov, subor_typ, subor_velkost",
      )
      .eq("event_id", data.event_id)
      .order("datum", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);

    const autori = [...new Set((rows || []).map((r) => r.author_id).filter(Boolean))] as string[];
    const mena = new Map<string, string>();
    if (autori.length) {
      const { data: p } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, company_name")
        .in("id", autori);
      for (const x of p || []) mena.set(x.id, x.full_name || x.company_name || "");
    }
    return (rows || []).map((r) => ({
      id: r.id,
      event_id: r.event_id,
      typ: r.typ as MarketingPolozka["typ"],
      kanal: (r.kanal as MarketingPolozka["kanal"]) ?? null,
      nazov: r.nazov,
      url: r.url,
      datum: r.datum,
      stav: r.stav as MarketingPolozka["stav"],
      poznamka: r.poznamka,
      autor: r.author_id ? (mena.get(r.author_id) ?? null) : null,
      created_at: r.created_at,
      subor: r.subor_cesta
        ? {
            nazov: r.subor_nazov ?? "súbor",
            typ: r.subor_typ ?? "",
            velkost: Number(r.subor_velkost ?? 0),
          }
        : null,
    }));
  });

const Polozka = z.object({
  id: z.string().uuid().optional(),
  event_id: z.string().uuid(),
  typ: z.enum(TYPY),
  kanal: z.enum(KANALY).nullable().optional(),
  nazov: z.string().trim().min(1, "Zadaj názov").max(300),
  url: z
    .string()
    .trim()
    .max(2000)
    .regex(/^https?:\/\//i, "Odkaz musí začínať http:// alebo https://")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  datum: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  stav: z.enum(STAVY).default("hotove"),
  poznamka: z.string().trim().max(4000).nullable().optional(),
  // Súbor nahraný cez `pripravNahratieMaterialu`. Len pri novej položke.
  subor: z
    .object({
      cesta: z.string().max(300),
      nazov: z.string().trim().min(1).max(200),
      typ: z.string().max(100),
      velkost: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});

export const ulozMarketingPolozku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => Polozka.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await overPristup(context.userId, data.event_id);
    const row = {
      event_id: data.event_id,
      typ: data.typ,
      kanal: data.kanal ?? null,
      nazov: data.nazov,
      url: data.url || null,
      datum: data.datum || null,
      stav: data.stav,
      poznamka: data.poznamka?.trim() || null,
    };
    if (data.id) {
      // Položka musí patriť tomu istému podujatiu — inak by sa cez vlastné
      // podujatie dala prepísať položka cudzieho.
      const { data: zmenene, error } = await supabaseAdmin
        .from("event_marketing_items")
        .update(row)
        .eq("id", data.id)
        .eq("event_id", data.event_id)
        .select("id");
      if (error) throw new Error(error.message);
      if (!zmenene?.length) throw new Error("Položka sa nenašla");
      return { id: data.id };
    }
    let subor = {};
    if (data.subor) {
      // Cesta musí patriť tomuto podujatiu a súbor tam naozaj musí byť —
      // inak by sa dal k podujatiu „pripojiť" cudzí materiál.
      const s = data.subor;
      const meno = s.cesta.slice(data.event_id.length + 1);
      if (
        !s.cesta.startsWith(`${data.event_id}/`) ||
        !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(meno)
      ) {
        throw new Error("Neplatná cesta k súboru");
      }
      const { data: najdene } = await supabaseAdmin.storage
        .from(BUCKET_MATERIALOV)
        .list(data.event_id, { search: meno, limit: 1 });
      if (!najdene?.some((f) => f.name === meno)) throw new Error("Súbor sa nenahral");
      subor = {
        subor_cesta: s.cesta,
        subor_nazov: s.nazov,
        subor_typ: s.typ,
        subor_velkost: s.velkost,
      };
    }
    const { data: nova, error } = await supabaseAdmin
      .from("event_marketing_items")
      .insert({ ...row, ...subor, author_id: context.userId })
      .select("id")
      .single();
    if (error || !nova) throw new Error(error?.message || "Položku sa nepodarilo uložiť");
    return { id: nova.id };
  });

export const zmazMarketingPolozku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), event_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await overPristup(context.userId, data.event_id);
    const { data: zmazane, error } = await supabaseAdmin
      .from("event_marketing_items")
      .delete()
      .eq("id", data.id)
      .eq("event_id", data.event_id)
      .select("subor_cesta");
    if (error) throw new Error(error.message);
    const cesty = (zmazane || []).map((z) => z.subor_cesta).filter((c): c is string => !!c);
    if (cesty.length) await supabaseAdmin.storage.from(BUCKET_MATERIALOV).remove(cesty);
    return { ok: true };
  });

export type ZdrojPodujatia = {
  kluc: string;
  /** Kanál zo zdroja nákupu; „pos" = pokladňa; null = nezistené. */
  kanal: string | null;
  platene: boolean;
  nakupy: number;
  trzba: number;
};

/**
 * Nákupy podujatia podľa zdroja (posledný nepriamy zdroj, zdroj/zdroj.ts).
 * Objednávky spred zavedenia merania majú zdroj „nezistené".
 */
export const zdrojePodujatia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ event_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<ZdrojPodujatia[]> => {
    await overPristup(context.userId, data.event_id);
    const skupiny = new Map<string, ZdrojPodujatia>();
    for (let od = 0; ; od += 1000) {
      const { data: rows, error } = await supabaseAdmin
        .from("orders")
        .select("id, channel, status, total_amount, refunded_amount, source_channel, source_paid")
        .eq("event_id", data.event_id)
        .in("status", ["paid", "refunded"])
        .order("id")
        .range(od, od + 999);
      if (error) throw new Error(error.message);
      for (const o of rows || []) {
        const kanal = o.channel === "pos" ? "pos" : (o.source_channel ?? null);
        const platene = kanal !== "pos" && !!o.source_paid;
        const kluc = `${kanal ?? "-"}:${platene ? 1 : 0}`;
        const s = skupiny.get(kluc) ?? { kluc, kanal, platene, nakupy: 0, trzba: 0 };
        if (o.status !== "refunded") s.nakupy += 1;
        s.trzba =
          Math.round((s.trzba + Number(o.total_amount) - Number(o.refunded_amount ?? 0)) * 100) /
          100;
        skupiny.set(kluc, s);
      }
      if (!rows || rows.length < 1000) break;
    }
    return [...skupiny.values()].sort((a, b) => b.trzba - a.trzba);
  });

/**
 * Jednorazový podpísaný odkaz na nahratie materiálu. Prehliadač nahrá súbor
 * priamo do úložiska (videá môžu mať desiatky MB — cez serverovú funkciu v
 * base64 by to nešlo). Typ a veľkosť stráži aj samotný bucket.
 */
export const pripravNahratieMaterialu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        event_id: z.string().uuid(),
        typ: z.string().max(100),
        velkost: z.number().int().positive(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ cesta: string; token: string }> => {
    await overPristup(context.userId, data.event_id);
    const ext = TYPY_MATERIALOV[data.typ];
    if (!ext)
      throw new Error(
        "Podporujeme obrázky (JPG, PNG, WEBP, GIF, AVIF), PDF a video (MP4, MOV, WEBM).",
      );
    if (data.velkost > MAX_MATERIAL_BYTES) throw new Error("Súbor má viac ako 100 MB.");
    const cesta = `${data.event_id}/${crypto.randomUUID()}.${ext}`;
    const { data: podpis, error } = await supabaseAdmin.storage
      .from(BUCKET_MATERIALOV)
      .createSignedUploadUrl(cesta);
    if (error || !podpis) throw new Error(error?.message || "Nahrávanie sa nepodarilo pripraviť");
    return { cesta, token: podpis.token };
  });

/** Krátkodobý odkaz na stiahnutie materiálu (15 minút). */
export const odkazNaMaterial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), event_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    await overPristup(context.userId, data.event_id);
    const { data: p } = await supabaseAdmin
      .from("event_marketing_items")
      .select("subor_cesta, subor_nazov")
      .eq("id", data.id)
      .eq("event_id", data.event_id)
      .maybeSingle();
    if (!p?.subor_cesta) throw new Error("Materiál nemá súbor");
    const { data: odkaz, error } = await supabaseAdmin.storage
      .from(BUCKET_MATERIALOV)
      .createSignedUrl(p.subor_cesta, 15 * 60, { download: p.subor_nazov || true });
    if (error || !odkaz) throw new Error(error?.message || "Odkaz sa nepodarilo vytvoriť");
    return { url: odkaz.signedUrl };
  });
