// Permanentky: podujatie označené `events.permanentka = true` predáva vstupenky,
// ktoré platia na každé podujatie z tej istej skupiny (`events.group_id`,
// napr. „Divadelná sezóna 2027“) — na každý termín raz. Permanentka je bežná
// vstupenka (tickets/orders), takže platba, PDF, wallet aj refund fungujú bez
// zmeny; líši sa len rozhodnutie skenera.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { vsetkyStrany } from "./db-davky.server";

/** Kľúč stavu skenera pre permanentku — zvlášť pre každý termín. */
export const klucPermanentky = (ticketId: string, eventDateId: string) =>
  `P:${ticketId}:${eventDateId}`;

type Ev = { id: string; group_id: string | null; permanentka: boolean | null; status: string };

async function podujatia(ids: string[]): Promise<Map<string, Ev>> {
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, group_id, permanentka, status")
    .in("id", ids);
  return new Map(((data ?? []) as Ev[]).map((e) => [e.id, e]));
}

/**
 * Platí vstupenka z podujatia `ticketEventId` ako permanentka na `scannedEventId`?
 * Áno, keď je jej podujatie permanentka, nie je zrušené a obe sú v tej istej skupine.
 */
export async function jePermanentkaPre(
  ticketEventId: string,
  scannedEventId: string,
): Promise<boolean> {
  if (ticketEventId === scannedEventId) return false;
  const m = await podujatia([ticketEventId, scannedEventId]);
  return platiPermanentka(m.get(ticketEventId), m.get(scannedEventId));
}

export function platiPermanentka(pass: Ev | undefined, ciel: Ev | undefined): boolean {
  return (
    !!pass &&
    !!ciel &&
    pass.permanentka === true &&
    pass.status !== "cancelled" &&
    !!pass.group_id &&
    pass.group_id === ciel.group_id
  );
}

/** Vstupenky permanentiek, ktoré platia na podujatie `eventId` (pre offline balík skenera). */
export async function permanentkyPrePodujatie(
  eventId: string,
): Promise<
  Array<{ id: string; qr_code: string; seat_label: string | null; refunded_at: string | null }>
> {
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("group_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev?.group_id) return [];
  const { data: passy } = await supabaseAdmin
    .from("events")
    .select("id")
    .eq("group_id", ev.group_id)
    .eq("permanentka", true)
    .neq("status", "cancelled")
    .neq("id", eventId);
  const ids = (passy ?? []).map((p) => p.id);
  if (ids.length === 0) return [];
  return vsetkyStrany((od, po) =>
    supabaseAdmin
      .from("tickets")
      .select("id, qr_code, seat_label, refunded_at")
      .in("event_id", ids)
      .order("id")
      .range(od, po),
  );
}
