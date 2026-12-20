// Server functions powering the admin dashboard.
// Every fn re-checks admin role via user_roles (RLS would otherwise hide rows).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { vsetkyStrany } from "./db-davky.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

/**
 * Stavy objednávky tak, ako ich pozná databáza. Filter z formulára je obyčajný
 * reťazec, takže ho pred vložením do dotazu zúžime — neznámu hodnotu radšej
 * ignorujeme, než by mala spadnúť na pretypovaní enumu v Postgrese.
 */
type OrderStatus = Database["public"]["Enums"]["order_status"];
const ORDER_STATUSES: readonly OrderStatus[] = [
  "pending",
  "awaiting_payment",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "expired",
];
const asOrderStatus = (v: string): OrderStatus | null =>
  (ORDER_STATUSES as readonly string[]).includes(v) ? (v as OrderStatus) : null;

async function assertAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

export type OverviewKPI = {
  today_revenue: number;
  today_tickets: number;
  active_events: number;
  organizers: number;
  pending_refunds: number;
  paid_orders_total: number;
};

export type DailyPoint = { d: string; revenue: number; tickets: number };
export type TopEvent = { id: string; name: string; sold: number };
export type RecentOrder = {
  id: string;
  event_title: string | null;
  customer_email: string | null;
  total_amount: number;
  status: string;
  created_at: string;
  qty: number;
};

export type AdminOverview = {
  kpi: OverviewKPI;
  series: DailyPoint[];
  top_events: TopEvent[];
  recent_orders: RecentOrder[];
};

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOverview> => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const start7 = new Date(Date.now() - 6 * 86400_000);
    start7.setHours(0, 0, 0, 0);

    const [
      todayOrdersRes,
      weekOrdersRes,
      eventsRes,
      organizersRes,
      refundsRes,
      paidTotalRes,
      topRes,
      recentRes,
    ] = await Promise.all([
      // Súčty cez všetky strany — PostgREST vráti najviac 1000 riadkov
      // a dashboard by pri rušnom dni ticho ukázal menšiu tržbu.
      vsetkyStrany((od, doRiadku) =>
        supabaseAdmin
          .from("orders")
          .select("total_amount, id")
          .eq("status", "paid")
          .gte("paid_at", startToday)
          .order("id")
          .range(od, doRiadku),
      ).then((data) => ({ data })),
      vsetkyStrany((od, doRiadku) =>
        supabaseAdmin
          .from("orders")
          .select("total_amount, paid_at, id")
          .eq("status", "paid")
          .gte("paid_at", start7.toISOString())
          .order("id")
          .range(od, doRiadku),
      ).then((data) => ({ data })),
      supabaseAdmin
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
      supabaseAdmin
        .from("user_roles")
        .select("user_id", { count: "exact", head: true })
        .eq("role", "organizer"),
      supabaseAdmin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", ["refunded"]),
      vsetkyStrany((od, doRiadku) =>
        supabaseAdmin
          .from("orders")
          .select("id, total_amount")
          .eq("status", "paid")
          .order("id")
          .range(od, doRiadku),
      ).then((data) => ({ data })),
      vsetkyStrany((od, doRiadku) =>
        supabaseAdmin
          .from("tickets")
          .select("id, event_id, events ( id, title )")
          .is("refunded_at", null)
          .order("id")
          .range(od, doRiadku),
      ).then((data) => ({ data })),
      supabaseAdmin
        .from("orders")
        .select(
          "id, customer_email, total_amount, status, created_at, event_id, events ( title ), order_items ( quantity )",
        )
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    // Vstupenky vydané dnes. Refundované sa nerátajú — inak by dlaždica ukazovala
    // lístky, ktoré už neplatia, a nesedela by s tržbami vedľa nej.
    const { count: todayTickets } = await supabaseAdmin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .is("refunded_at", null)
      .gte("issued_at", startToday);

    const today_revenue = (todayOrdersRes.data || []).reduce(
      (s, r) => s + Number(r.total_amount || 0),
      0,
    );
    const paid_orders_total = (paidTotalRes.data || []).reduce(
      (s, r) => s + Number(r.total_amount || 0),
      0,
    );

    // Build 7-day series
    const buckets = new Map<string, { revenue: number; tickets: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(start7.getTime() + i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { revenue: 0, tickets: 0 });
    }
    for (const r of weekOrdersRes.data || []) {
      const key = r.paid_at?.slice(0, 10);
      const b = key && buckets.get(key);
      if (b) b.revenue += Number(r.total_amount || 0);
    }
    // tickets per day
    const { data: weekTickets } = await supabaseAdmin
      .from("tickets")
      .select("issued_at")
      .is("refunded_at", null)
      .gte("issued_at", start7.toISOString());
    for (const t of weekTickets || []) {
      const key = t.issued_at?.slice(0, 10);
      const b = key && buckets.get(key);
      if (b) b.tickets += 1;
    }
    const dayLabels = ["Ne", "Po", "Ut", "St", "Št", "Pi", "So"];
    const series: DailyPoint[] = [...buckets.entries()].map(([key, v]) => {
      const d = new Date(key + "T00:00:00");
      return { d: dayLabels[d.getDay()], revenue: v.revenue, tickets: v.tickets };
    });

    // Top events (aggregate from tickets sample)
    const evMap = new Map<string, { name: string; sold: number }>();
    for (const t of topRes.data || []) {
      const ev = t.events;
      if (!ev?.id) continue;
      const cur = evMap.get(ev.id) || { name: ev.title, sold: 0 };
      cur.sold += 1;
      evMap.set(ev.id, cur);
    }
    const top_events: TopEvent[] = [...evMap.entries()]
      .map(([id, v]) => ({ id, name: v.name, sold: v.sold }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 6);

    const recent_orders: RecentOrder[] = (recentRes.data || []).map((r) => ({
      id: r.id,
      event_title: r.events?.title ?? null,
      customer_email: r.customer_email,
      total_amount: Number(r.total_amount || 0),
      status: r.status,
      created_at: r.created_at,
      qty: (r.order_items || []).reduce((s: number, it) => s + Number(it.quantity || 0), 0),
    }));

    return {
      kpi: {
        today_revenue,
        today_tickets: todayTickets || 0,
        active_events: eventsRes.count || 0,
        organizers: organizersRes.count || 0,
        pending_refunds: refundsRes.count || 0,
        paid_orders_total,
      },
      series,
      top_events,
      recent_orders,
    };
  });

// ---------- Orders list (admin sales) ----------
export type AdminOrderRow = {
  id: string;
  created_at: string;
  paid_at: string | null;
  status: string;
  total_amount: number;
  /** Koľko z objednávky už bolo vrátené — čiastočný refund ju necháva `paid`. */
  refunded_amount: number;
  currency: string;
  customer_name: string | null;
  customer_email: string | null;
  event_title: string | null;
  qty: number;
  invoice_number: string | null;
  invoice_pdf_url: string | null;
  /** `web` / `pos`; NULL pri starších objednávkach = web. */
  channel: string | null;
  payment_method: string | null;
};

export const listAdminOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        status: z.string().optional().nullable(),
        search: z.string().max(200).optional().nullable(),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<AdminOrderRow[]> => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let q = supabaseAdmin
      .from("orders")
      .select(
        "id, created_at, paid_at, status, total_amount, refunded_amount, currency, customer_name, customer_email, channel, payment_method, superfaktura_invoice_number, superfaktura_invoice_pdf_url, events ( title ), order_items ( quantity )",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);
    const status = data.status && data.status !== "all" ? asOrderStatus(data.status) : null;
    if (status) q = q.eq("status", status);
    if (data.search) {
      // Čiarka a zátvorky sú v PostgREST `or()` oddeľovače — „Novák, Ján“
      // by rozbil celý filter. Presná zhoda id len pri platnom UUID.
      const s = data.search
        .trim()
        .replace(/[,()*%\\]/g, " ")
        .replace(/\s+/g, " ");
      const jeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
      q = q.or(
        `customer_email.ilike.%${s}%,customer_name.ilike.%${s}%${jeId ? `,id.eq.${s}` : ""}`,
      );
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows || []).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      paid_at: r.paid_at,
      status: r.status,
      total_amount: Number(r.total_amount || 0),
      refunded_amount: Number(r.refunded_amount || 0),
      currency: r.currency,
      customer_name: r.customer_name,
      customer_email: r.customer_email,
      event_title: r.events?.title ?? null,
      qty: (r.order_items || []).reduce((s: number, it) => s + Number(it.quantity || 0), 0),
      invoice_number: r.superfaktura_invoice_number,
      invoice_pdf_url: r.superfaktura_invoice_pdf_url,
      channel: r.channel ?? null,
      payment_method: r.payment_method ?? null,
    }));
  });

// ---------- Finance stats ----------
export type FinanceStats = {
  total_paid_amount: number;
  total_paid_orders: number;
  total_pending_amount: number;
  total_pending_orders: number;
  total_refunded_amount: number;
  total_refunded_orders: number;
  invoices_issued: number;
  invoices_failed: number;
  by_provider: { provider: string; amount: number; count: number }[];
  monthly: { month: string; revenue: number; orders: number }[];
};

export const getFinanceStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FinanceStats> => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const since = new Date();
    since.setMonth(since.getMonth() - 5);
    since.setDate(1);
    since.setHours(0, 0, 0, 0);

    // Po stranách a so súčtom logov cez count — PostgREST by finančný prehľad
    // ticho orezal na prvých 1000 riadkov.
    const { vsetkyStrany } = await import("./db-davky.server");
    const [orders, payments, sfOk, sfErr] = await Promise.all([
      vsetkyStrany<{
        total_amount: number;
        status: string;
        paid_at: string | null;
        created_at: string;
      }>((od, doRiadku) =>
        supabaseAdmin
          .from("orders")
          .select("total_amount, status, paid_at, created_at")
          .order("id")
          .range(od, doRiadku),
      ),
      vsetkyStrany<{ provider: string; amount: number; status: string }>((od, doRiadku) =>
        supabaseAdmin
          .from("payments")
          .select("provider, amount, status")
          .order("id")
          .range(od, doRiadku),
      ),
      supabaseAdmin
        .from("superfaktura_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "ok"),
      supabaseAdmin
        .from("superfaktura_logs")
        .select("id", { count: "exact", head: true })
        .eq("status", "error"),
    ]);

    let total_paid_amount = 0,
      total_paid_orders = 0,
      total_pending_amount = 0,
      total_pending_orders = 0,
      total_refunded_amount = 0,
      total_refunded_orders = 0;

    const monthly = new Map<string, { revenue: number; orders: number }>();
    for (let i = 0; i < 6; i++) {
      const d = new Date(since);
      d.setMonth(since.getMonth() + i);
      monthly.set(d.toISOString().slice(0, 7), { revenue: 0, orders: 0 });
    }

    for (const o of orders) {
      const amt = Number(o.total_amount || 0);
      if (o.status === "paid") {
        total_paid_amount += amt;
        total_paid_orders += 1;
        const key = (o.paid_at || o.created_at || "").slice(0, 7);
        const b = monthly.get(key);
        if (b) {
          b.revenue += amt;
          b.orders += 1;
        }
      } else if (o.status === "pending" || o.status === "awaiting_payment") {
        total_pending_amount += amt;
        total_pending_orders += 1;
      } else if (o.status === "refunded") {
        total_refunded_amount += amt;
        total_refunded_orders += 1;
      }
    }

    const providerMap = new Map<string, { amount: number; count: number }>();
    for (const p of payments) {
      if (p.status !== "paid") continue;
      const key = p.provider || "unknown";
      const cur = providerMap.get(key) || { amount: 0, count: 0 };
      cur.amount += Number(p.amount || 0);
      cur.count += 1;
      providerMap.set(key, cur);
    }

    const invoices_issued = sfOk.count ?? 0;
    const invoices_failed = sfErr.count ?? 0;

    return {
      total_paid_amount,
      total_paid_orders,
      total_pending_amount,
      total_pending_orders,
      total_refunded_amount,
      total_refunded_orders,
      invoices_issued,
      invoices_failed,
      by_provider: [...providerMap.entries()].map(([provider, v]) => ({ provider, ...v })),
      monthly: [...monthly.entries()].map(([month, v]) => ({ month, ...v })),
    };
  });

// ---------- Live scan stats across all events (admin) ----------
export type ScanEventRow = {
  event_id: string;
  event_title: string;
  event_date: string;
  sold: number;
  used: number;
  remaining: number;
};

export const getScanStatsAll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ScanEventRow[]> => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Kontrola vstupu má zmysel len pri podujatiach, ktoré sa práve konajú —
    // termín včera až zajtra. Predtým to bolo 50 najstarších zverejnených
    // podujatí × 2 dotazy každých 10 sekúnd, a ukazovali sa odohrané.
    const den = (posun: number) =>
      new Date(Date.now() + posun * 86_400_000).toLocaleDateString("sv-SE", {
        timeZone: "Europe/Bratislava",
      });
    const { data: terminy } = await supabaseAdmin
      .from("event_dates")
      .select("event_id, event_date")
      .gte("event_date", den(-1))
      .lte("event_date", den(1))
      .neq("status", "cancelled")
      .order("event_date", { ascending: true })
      .limit(100);
    const idsPodujati = [...new Set((terminy ?? []).map((t) => t.event_id))];
    const { data: events } = idsPodujati.length
      ? await supabaseAdmin.from("events").select("id, title, event_date").in("id", idsPodujati)
      : { data: [] as { id: string; title: string; event_date: string }[] };

    const rows: ScanEventRow[] = [];
    for (const e of events || []) {
      // Refundovanú vstupenku pri dverách nenaskenujú, takže do „predaných"
      // nepatrí — inak by zostatok na kontrole vstupu nikdy nedošiel na nulu.
      const [{ count: sold }, { count: used }] = await Promise.all([
        supabaseAdmin
          .from("tickets")
          .select("id", { count: "exact", head: true })
          .eq("event_id", e.id)
          .is("refunded_at", null),
        supabaseAdmin
          .from("tickets")
          .select("id", { count: "exact", head: true })
          .eq("event_id", e.id)
          .is("refunded_at", null)
          .not("used_at", "is", null),
      ]);
      const s = sold || 0;
      const u = used || 0;
      if (s === 0) continue;
      rows.push({
        event_id: e.id,
        event_title: e.title,
        event_date: e.event_date,
        sold: s,
        used: u,
        remaining: Math.max(0, s - u),
      });
    }
    return rows;
  });
