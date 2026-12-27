// Prehľad výplat pre prihláseného organizátora — pohľad na jeho vlastné
// vyúčtovacie protokoly, tržbu, ktorá ešte nie je v protokole, a nevyúčtované
// náklady. Nová tabuľka tu nie je, rovnako ako v admin bilanciách
// (organizer-finance.functions.ts), len je obmedzený na vlastníka.
import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { vsetkyStrany } from "./db-davky.server";

export type MojaVyplata = {
  id: string;
  obdobie_od: string;
  obdobie_do: string;
  podujatie: string | null;
  vstupenky: number;
  trzba: number;
  provizia: number;
  naklady: number;
  hotovost: number;
  suma: number;
  stav: "draft" | "approved" | "paid";
  vyplatene: string | null;
  referencia: string | null;
  faktura: string | null;
};

export type PrehladVyplat = {
  vyplatene: number;
  na_uhradu: number;
  v_priprave: number;
  mimo_protokolov: number;
  nevyuctovane_naklady: number;
  iban: string | null;
  protokoly: MojaVyplata[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export const mojePrehladVyplat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PrehladVyplat> => {
    const ja = context.userId;
    const [{ data: profil }, events, { data: protokoly, error }, { data: naklady }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("payout_iban").eq("id", ja).maybeSingle(),
        vsetkyStrany<{ id: string; title: string }>((od, doRiadku) =>
          supabaseAdmin
            .from("events")
            .select("id, title")
            .eq("organizer_id", ja)
            .order("id")
            .range(od, doRiadku),
        ),
        supabaseAdmin
          .from("settlements")
          .select(
            "id, event_id, period_from, period_to, tickets_sold, gross_amount, commission_amount, costs_amount, cash_amount, net_amount, status, paid_at, payout_reference, invoice_number",
          )
          .eq("organizer_id", ja)
          .order("period_to", { ascending: false })
          .limit(500),
        supabaseAdmin
          .from("organizer_costs")
          .select("amount")
          .eq("organizer_id", ja)
          .is("settlement_id", null),
      ]);
    if (error) throw new Error("Výplaty sa nepodarilo načítať.");

    const nazov = new Map(events.map((e) => [e.id, e.title]));
    const ids = events.map((e) => e.id);
    let trzba = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const davka = ids.slice(i, i + 100);
      const orders = await vsetkyStrany<{ total_amount: number; refunded_amount: number | null }>(
        (od, doRiadku) =>
          supabaseAdmin
            .from("orders")
            .select("total_amount, refunded_amount")
            .in("event_id", davka)
            .not("paid_at", "is", null)
            .order("id")
            .range(od, doRiadku),
      );
      for (const o of orders) trzba += Number(o.total_amount || 0) - Number(o.refunded_amount || 0);
    }

    const rows = protokoly || [];
    const sucet = (st: string) =>
      r2(rows.filter((p) => p.status === st).reduce((s, p) => s + Number(p.net_amount || 0), 0));
    const vProtokoloch = rows.reduce((s, p) => s + Number(p.gross_amount || 0), 0);

    return {
      vyplatene: sucet("paid"),
      na_uhradu: sucet("approved"),
      v_priprave: sucet("draft"),
      mimo_protokolov: r2(trzba - vProtokoloch),
      nevyuctovane_naklady: r2((naklady || []).reduce((s, c) => s + Number(c.amount || 0), 0)),
      iban: profil?.payout_iban ?? null,
      protokoly: rows.map((p) => ({
        id: p.id,
        obdobie_od: p.period_from,
        obdobie_do: p.period_to,
        podujatie: p.event_id ? (nazov.get(p.event_id) ?? null) : null,
        vstupenky: Number(p.tickets_sold || 0),
        trzba: Number(p.gross_amount || 0),
        provizia: Number(p.commission_amount || 0),
        naklady: Number(p.costs_amount || 0),
        hotovost: Number(p.cash_amount || 0),
        suma: Number(p.net_amount || 0),
        stav: p.status as MojaVyplata["stav"],
        vyplatene: p.paid_at,
        referencia: p.payout_reference,
        faktura: p.invoice_number,
      })),
    };
  });
