// Partneri predaja (Marketing → Partneri predaja): evidencia partnerov a
// report ich predajov s províziou. Predaj sa meria z objednávok (UTM značky
// z partnerského odkazu), nič sa nezadáva ručne.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { vsetkyStrany } from "./db-davky.server";
import { hraniceObdobia } from "./settlements.functions";
import {
  jePlatnyKod,
  kampanPartnera,
  kodZKampane,
  normalizujKod,
  proviziaZ,
  UTM_SOURCE_PARTNER,
} from "./partneri-predaja";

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

export type PartnerPredaja = {
  id: string;
  kod: string;
  nazov: string;
  email: string | null;
  kontakt: string | null;
  provizia_pct: number;
  aktivny: boolean;
  poznamka: string | null;
  created_at: string;
  objednavky: number;
  vstupenky: number;
  trzba: number;
  provizia: number;
};

export const zoznamPartnerov = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        od: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        do: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: partneri, error } = await supabaseAdmin
      .from("partneri_predaja")
      .select("id, kod, nazov, email, kontakt, provizia_pct, aktivny, poznamka, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    // Zaplatené (aj neskôr refundované) objednávky s partnerskou kampaňou.
    const objednavky = await vsetkyStrany<{
      id: string;
      utm_campaign: string | null;
      total_amount: number;
      refunded_amount: number | null;
    }>((od, po) => {
      let q = supabaseAdmin
        .from("orders")
        .select("id, utm_campaign, total_amount, refunded_amount")
        .eq("utm_source", UTM_SOURCE_PARTNER)
        .in("status", ["paid", "refunded"])
        .not("paid_at", "is", null);
      // Obdobie v slovenskom čase, `do` vrátane celého dňa.
      if (data.od) q = q.gte("paid_at", hraniceObdobia(data.od, data.od).od);
      if (data.do) q = q.lt("paid_at", hraniceObdobia(data.do, data.do).do);
      return q.order("id").range(od, po);
    });

    const ids = objednavky.map((o) => o.id);
    const kusy = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data: polozky } = await supabaseAdmin
        .from("order_items")
        .select("order_id, quantity")
        .in("order_id", ids.slice(i, i + 100));
      for (const p of polozky || []) kusy.set(p.order_id, (kusy.get(p.order_id) ?? 0) + p.quantity);
    }

    const sucet = new Map<string, { objednavky: number; vstupenky: number; trzba: number }>();
    for (const o of objednavky) {
      const kod = kodZKampane(o.utm_campaign);
      if (!kod) continue;
      const s = sucet.get(kod) ?? { objednavky: 0, vstupenky: 0, trzba: 0 };
      s.objednavky += 1;
      s.vstupenky += kusy.get(o.id) ?? 0;
      s.trzba += Number(o.total_amount) - Number(o.refunded_amount ?? 0);
      sucet.set(kod, s);
    }

    return (partneri || []).map((p): PartnerPredaja => {
      const s = sucet.get(p.kod) ?? { objednavky: 0, vstupenky: 0, trzba: 0 };
      const trzba = Math.round(s.trzba * 100) / 100;
      return {
        ...p,
        provizia_pct: Number(p.provizia_pct),
        objednavky: s.objednavky,
        vstupenky: s.vstupenky,
        trzba,
        provizia: proviziaZ(trzba, Number(p.provizia_pct)),
      };
    });
  });

export const ulozPartnera = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().optional(),
        kod: z.string().min(3).max(60),
        nazov: z.string().trim().min(2).max(160),
        email: z.string().trim().email().max(200).optional().nullable().or(z.literal("")),
        kontakt: z.string().trim().max(200).optional().nullable(),
        provizia_pct: z.number().min(0).max(50),
        aktivny: z.boolean().default(true),
        poznamka: z.string().trim().max(2000).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const kod = normalizujKod(data.kod);
    if (!jePlatnyKod(kod)) {
      throw new Error("Kód môže obsahovať len malé písmená, číslice a pomlčku (3–40 znakov).");
    }
    const riadok = {
      kod,
      nazov: data.nazov,
      email: data.email || null,
      kontakt: data.kontakt || null,
      provizia_pct: data.provizia_pct,
      aktivny: data.aktivny,
      poznamka: data.poznamka || null,
    };
    if (data.id) {
      // Kód je väzba na už uskutočnené predaje (utm_campaign) — po prvom predaji sa nemení.
      const { data: stary } = await supabaseAdmin
        .from("partneri_predaja")
        .select("kod")
        .eq("id", data.id)
        .maybeSingle();
      if (!stary) throw new Error("Partner sa nenašiel.");
      if (stary.kod !== kod) {
        const { count } = await supabaseAdmin
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("utm_source", UTM_SOURCE_PARTNER)
          .eq("utm_campaign", kampanPartnera(stary.kod));
        if ((count ?? 0) > 0) {
          throw new Error("Kód partnera, cez ktorý sa už predávalo, sa nedá zmeniť.");
        }
      }
      const { error } = await supabaseAdmin
        .from("partneri_predaja")
        .update(riadok)
        .eq("id", data.id);
      if (error)
        throw new Error(error.code === "23505" ? "Tento kód už má iný partner." : error.message);
      return { id: data.id, kod };
    }
    const { data: novy, error } = await supabaseAdmin
      .from("partneri_predaja")
      .insert({ ...riadok, created_by: context.userId })
      .select("id")
      .single();
    if (error)
      throw new Error(error.code === "23505" ? "Tento kód už má iný partner." : error.message);
    return { id: novy.id, kod };
  });

export const zmazPartnera = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: p } = await supabaseAdmin
      .from("partneri_predaja")
      .select("kod")
      .eq("id", data.id)
      .maybeSingle();
    if (!p) return { zmazany: false, deaktivovany: false };
    const { count } = await supabaseAdmin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("utm_source", UTM_SOURCE_PARTNER)
      .eq("utm_campaign", kampanPartnera(p.kod));
    // Partner s predajmi sa len vypne — inak by z reportu zmizla jeho provízia.
    if ((count ?? 0) > 0) {
      await supabaseAdmin.from("partneri_predaja").update({ aktivny: false }).eq("id", data.id);
      return { zmazany: false, deaktivovany: true };
    }
    await supabaseAdmin.from("partneri_predaja").delete().eq("id", data.id);
    return { zmazany: true, deaktivovany: false };
  });
