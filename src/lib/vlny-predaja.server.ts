// Počty predaných kusov typov z radu vĺn v rámci termínu — jedným dotazom.
// Rovnaké pravidlo ako `committedQuantity` v submitOrder: rozpracované aj
// zaplatené objednávky, burza kapacitu nemíňa.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { dovodMimoVlny, type TypVlny } from "./cenove-vlny";

export async function predaneVTermine(
  eventDateId: string,
  typeIds: string[],
): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  if (typeIds.length === 0) return m;
  const { data, error } = await supabaseAdmin
    .from("order_items")
    .select("ticket_type_id, quantity, orders!inner(event_date_id, status, channel)")
    .eq("orders.event_date_id", eventDateId)
    .in("orders.status", ["pending", "awaiting_payment", "paid"])
    .neq("orders.channel", "burza")
    .in("ticket_type_id", typeIds);
  if (error) throw new Error(error.message);
  for (const r of (data || []) as { ticket_type_id: string; quantity: number }[]) {
    m.set(r.ticket_type_id, (m.get(r.ticket_type_id) ?? 0) + (r.quantity || 0));
  }
  return m;
}

/**
 * Overí, že každý kupovaný typ z radu vĺn je práve ten, ktorý sa predáva.
 * Hodí chybu so slovenskou hláškou; typy bez poradia preskočí.
 */
export async function overVlnyPredaja(
  eventDateId: string,
  typy: (TypVlny & { name: string })[],
  kupovaneIds: string[],
): Promise<void> {
  const rad = typy.filter((t) => t.poradie_vlny != null);
  if (rad.length === 0) return;
  const kupovane = rad.filter((t) => kupovaneIds.includes(t.id));
  if (kupovane.length === 0) return;
  const predane = await predaneVTermine(
    eventDateId,
    rad.map((t) => t.id),
  );
  for (const t of kupovane) {
    const d = dovodMimoVlny(t, rad, predane);
    if (d) throw new Error(d);
  }
}
