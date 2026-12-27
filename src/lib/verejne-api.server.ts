// Verejné API pre organizátorov (v1) a webhooky.
//
// Kľúč: `et_live_<32 znakov>`; v databáze len SHA-256 a prvých 12 znakov na
// rozpoznanie. Kľúč patrí organizátorovi a vidí len jeho podujatia.
// API nikdy nevracia osobné údaje kupujúcich (meno, e-mail, telefón) —
// organizátor ich od nás nedostáva ani v administrácii.
// Webhook `order.paid` je podpísaný HMAC-SHA256 tajomstvom webhooku
// (hlavička `X-Eticketo-Signature: t=<unix>,v1=<hex>` nad `<t>.<telo>`).
import { createHash, createHmac, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { desifruj } from "./secrets.server";

export const PREFIX_KLUCA = "et_live_";

export function novyKluc(): { kluc: string; hash: string; prefix: string } {
  const kluc = PREFIX_KLUCA + randomBytes(24).toString("base64url");
  return { kluc, hash: hashKluca(kluc), prefix: kluc.slice(0, 12) };
}

export const hashKluca = (kluc: string) => createHash("sha256").update(kluc).digest("hex");

export class ApiChyba extends Error {
  constructor(
    public stav: number,
    sprava: string,
  ) {
    super(sprava);
  }
}

/** Overí kľúč z hlavičky `Authorization: Bearer …` a vráti id organizátora. */
export async function overKluc(request: Request): Promise<string> {
  const h = request.headers.get("authorization") ?? "";
  const kluc = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!kluc.startsWith(PREFIX_KLUCA)) throw new ApiChyba(401, "Chýba alebo je neplatný API kľúč.");
  const { data } = await supabaseAdmin
    .from("api_kluce")
    .select("id, organizer_id, revoked_at")
    .eq("hash", hashKluca(kluc))
    .maybeSingle();
  if (!data || data.revoked_at) throw new ApiChyba(401, "Chýba alebo je neplatný API kľúč.");

  const { data: ok, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: `api:${data.id}`,
    p_limit: 600,
    p_window_seconds: 3600,
  });
  if (!error && ok === false)
    throw new ApiChyba(429, "Prekročený limit 600 požiadaviek za hodinu.");

  void supabaseAdmin
    .from("api_kluce")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => undefined);
  return data.organizer_id;
}

export function apiOdpoved(data: unknown, stav = 200): Response {
  return new Response(JSON.stringify(data), {
    status: stav,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function apiChyba(e: unknown): Response {
  if (e instanceof ApiChyba) return apiOdpoved({ error: e.message }, e.stav);
  console.error("Verejné API", e);
  return apiOdpoved({ error: "Interná chyba." }, 500);
}

/** Podujatia organizátora s termínmi. */
export async function apiPodujatia(organizerId: string) {
  const { data: events } = await supabaseAdmin
    .from("events")
    .select("id, title, slug, category, status, venue, city, currency, permanentka, image_url")
    .eq("organizer_id", organizerId)
    .order("event_date", { ascending: false })
    .limit(500);
  const ids = (events ?? []).map((e) => e.id);
  const { data: dates } = ids.length
    ? await supabaseAdmin
        .from("event_dates")
        .select("id, event_id, event_date, event_time, status, total_tickets")
        .in("event_id", ids)
    : { data: [] };
  return (events ?? []).map((e) => ({
    ...e,
    url: e.slug ? `https://eticketo.eu/podujatia/${e.slug}` : `https://eticketo.eu/events/${e.id}`,
    dates: (dates ?? [])
      .filter((d) => d.event_id === e.id)
      .map(({ event_id: _e, ...d }) => d)
      .sort((a, b) => a.event_date.localeCompare(b.event_date)),
  }));
}

/** Predaj podujatia po termínoch — len súčty, bez osobných údajov. */
export async function apiPredaj(organizerId: string, eventId: string) {
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("id, organizer_id, currency")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev || ev.organizer_id !== organizerId) throw new ApiChyba(404, "Podujatie sa nenašlo.");
  const { data: rows, error } = await supabaseAdmin.rpc("predaj_podujati", {
    p_event_ids: [eventId],
    p_od: "2000-01-01",
    p_do: new Date().toISOString().slice(0, 10),
  });
  if (error) throw new ApiChyba(500, "Predaj sa nepodarilo načítať.");
  return { event_id: eventId, currency: ev.currency, sales: rows ?? [] };
}

/** Objednávky podujatia — id, stav, suma, počet vstupeniek, kanál; bez mena a e-mailu. */
export async function apiObjednavky(organizerId: string, eventId: string, od?: string | null) {
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("id, organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev || ev.organizer_id !== organizerId) throw new ApiChyba(404, "Podujatie sa nenašlo.");
  let q = supabaseAdmin
    .from("orders")
    .select(
      "id, event_date_id, status, channel, total_amount, refunded_amount, currency, paid_at, created_at",
    )
    .eq("event_id", eventId)
    .in("status", ["paid", "refunded"])
    .order("paid_at", { ascending: true })
    .limit(1000);
  if (od) q = q.gte("paid_at", od);
  const { data: orders } = await q;
  const ids = (orders ?? []).map((o) => o.id);
  const pocty = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: t } = await supabaseAdmin
      .from("tickets")
      .select("order_id")
      .in("order_id", ids.slice(i, i + 100))
      .is("refunded_at", null);
    for (const r of t ?? []) pocty.set(r.order_id, (pocty.get(r.order_id) ?? 0) + 1);
  }
  return (orders ?? []).map((o) => ({
    ...o,
    total_amount: Number(o.total_amount),
    refunded_amount: Number(o.refunded_amount ?? 0),
    tickets: pocty.get(o.id) ?? 0,
  }));
}

export function podpisWebhooku(tajomstvo: string, telo: string, t: number): string {
  return createHmac("sha256", tajomstvo).update(`${t}.${telo}`).digest("hex");
}

/** Pošle `order.paid` všetkým aktívnym webhookom organizátora podujatia objednávky. */
export async function posliWebhookZaplatenia(orderId: string): Promise<void> {
  const { data: o } = await supabaseAdmin
    .from("orders")
    .select("id, event_id, event_date_id, channel, total_amount, currency, paid_at")
    .eq("id", orderId)
    .maybeSingle();
  if (!o) return;
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("organizer_id")
    .eq("id", o.event_id)
    .maybeSingle();
  if (!ev) return;
  const { data: hooky } = await supabaseAdmin
    .from("webhooky")
    .select("id, url, tajomstvo")
    .eq("organizer_id", ev.organizer_id)
    .eq("aktivny", true);
  if (!hooky?.length) return;
  const { count } = await supabaseAdmin
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("order_id", o.id);

  const telo = JSON.stringify({
    type: "order.paid",
    created: new Date().toISOString(),
    data: {
      order_id: o.id,
      event_id: o.event_id,
      event_date_id: o.event_date_id,
      channel: o.channel,
      total_amount: Number(o.total_amount),
      currency: o.currency,
      tickets: count ?? 0,
      paid_at: o.paid_at,
    },
  });
  await Promise.all(
    hooky.map(async (h) => {
      const tajomstvo = desifruj(h.tajomstvo);
      let stav: number | null = null;
      let chyba: string | null = null;
      try {
        if (!tajomstvo) throw new Error("Tajomstvo webhooku sa nedá dešifrovať.");
        const t = Math.floor(Date.now() / 1000);
        const r = await fetch(h.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "eticketo-webhook/1",
            "x-eticketo-event": "order.paid",
            "x-eticketo-signature": `t=${t},v1=${podpisWebhooku(tajomstvo, telo, t)}`,
          },
          body: telo,
          signal: AbortSignal.timeout(8000),
          redirect: "manual",
        });
        stav = r.status;
        if (!r.ok) chyba = `HTTP ${r.status}`;
      } catch (e) {
        chyba = e instanceof Error ? e.message.slice(0, 300) : "Neznáma chyba";
      }
      await supabaseAdmin
        .from("webhooky")
        .update({
          posledne_odoslanie: new Date().toISOString(),
          posledny_stav: stav,
          posledna_chyba: chyba,
        })
        .eq("id", h.id);
    }),
  );
}
