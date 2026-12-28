// Burza vstupeniek v admine (ET-170): poplatok burzy a prehľad ponúk.
// Poplatok sa zafixuje k ponuke pri jej vytvorení, zmena nastavenia sa týka
// len nových ponúk.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export type PonukaAdmin = {
  id: string;
  podujatie: string;
  datum: string | null;
  label: string | null;
  stav: string;
  cena: number;
  mena: string;
  poplatok: number | null;
  vyplata: number | null;
  refund_chyba: string | null;
  created_at: string;
  sold_at: string | null;
};

export const burzaAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { nastavenieBurzy } = await import("./burza.server");
    const nastavenie = await nastavenieBurzy();
    const { data, error } = await supabaseAdmin
      .from("burza_ponuky")
      .select(
        "id, label, stav, cena, mena, poplatok, vyplata, refund_chyba, created_at, sold_at, rezervovane_do, events(title), event_dates(event_date)",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    const teraz = Date.now();
    const ponuky: PonukaAdmin[] = (data ?? []).map((p) => ({
      id: p.id,
      podujatie: (p.events as unknown as { title: string } | null)?.title ?? "—",
      datum: (p.event_dates as unknown as { event_date: string } | null)?.event_date ?? null,
      label: p.label,
      stav:
        p.stav === "reserved" && p.rezervovane_do && Date.parse(p.rezervovane_do) < teraz
          ? "offered"
          : p.stav,
      cena: Number(p.cena),
      mena: p.mena,
      poplatok: p.poplatok == null ? null : Number(p.poplatok),
      vyplata: p.vyplata == null ? null : Number(p.vyplata),
      refund_chyba: p.refund_chyba,
      created_at: p.created_at,
      sold_at: p.sold_at,
    }));
    return { nastavenie, ponuky };
  });

export const ulozNastavenieBurzy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ pct: z.number().min(0).max(50), min: z.number().min(0).max(100) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .update({
        burza_poplatok_pct: Math.round(data.pct * 100) / 100,
        burza_poplatok_min: Math.round(data.min * 100) / 100,
      })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
