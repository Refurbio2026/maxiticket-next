// Burza vstupeniek za nominálnu cenu.
//
// Predávajúci ponúkne svoju zaplatenú vstupenku; kupujúci ju kúpi bežnou
// objednávkou (channel = 'burza', cena = nominálna cena z pôvodnej objednávky,
// nikdy od klienta). Až keď je objednávka zaplatená (`claim_order_paid`),
// `dokoncBurzu` zneplatní pôvodnú vstupenku, presunie sedadlo a predávajúcemu
// vráti peniaze cez `vratPeniaze` — rovnakú cestu ako bežný refund.
// Kapacitu predaj z burzy nemíňa (assert_order_capacity aj committedQuantity
// ho vynechávajú), nahrádza už predanú vstupenku.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { vratPeniaze } from "./refunds.server";
import { PREDVOLENE_NASTAVENIE_BURZY, poplatokBurzy, type NastavenieBurzy } from "./burza-poplatok";

export const REZERVACIA_MIN = 15;

const r2 = (n: number) => Math.round(n * 100) / 100;

export type PonukaVerejna = {
  id: string;
  event_date_id: string;
  datum: string;
  cas: string | null;
  label: string;
  cena: number;
  mena: string;
};

/** Poplatok burzy z nastavení platformy (Admin → Predaj → Burza). */
export async function nastavenieBurzy(): Promise<NastavenieBurzy> {
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("burza_poplatok_pct, burza_poplatok_min")
    .eq("id", true)
    .maybeSingle();
  const pct = Number(data?.burza_poplatok_pct);
  const min = Number(data?.burza_poplatok_min);
  return {
    pct: Number.isFinite(pct) ? pct : PREDVOLENE_NASTAVENIE_BURZY.pct,
    min: Number.isFinite(min) ? min : PREDVOLENE_NASTAVENIE_BURZY.min,
  };
}

/** Nominálna cena vstupenky = cena jej položky v pôvodnej objednávke. */
export async function nominalnaCena(ticket: {
  order_id: string;
  seat_id: string | null;
  seat_label: string | null;
}): Promise<{ cena: number; ticket_type_id: string | null; label: string } | null> {
  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("ticket_type_id, seat_id, label, unit_price, quantity")
    .eq("order_id", ticket.order_id);
  const zoznam = items ?? [];
  const it = ticket.seat_id
    ? zoznam.find((i) => i.seat_id === ticket.seat_id)
    : zoznam.find(
        (i) =>
          !i.seat_id &&
          (ticket.seat_label === i.label || (ticket.seat_label ?? "").startsWith(`${i.label} #`)),
      );
  if (!it) return null;
  return {
    cena: r2(Number(it.unit_price || 0)),
    ticket_type_id: it.ticket_type_id,
    label: it.label,
  };
}

/** Koľko vrátiť predávajúcemu: čo za vstupenku naozaj zaplatil (po zľave), najviac zostatok. */
export async function sumaPrePredavajuceho(orderId: string, cena: number): Promise<number> {
  const { data: o } = await supabaseAdmin
    .from("orders")
    .select("total_amount, refunded_amount, delivery_fee, discount_amount")
    .eq("id", orderId)
    .maybeSingle();
  if (!o) return 0;
  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("unit_price, quantity")
    .eq("order_id", orderId);
  const medzisucet = (items ?? []).reduce(
    (s, i) => s + Number(i.unit_price || 0) * (i.quantity || 1),
    0,
  );
  const zaplatenePolozky = Number(o.total_amount || 0) - Number(o.delivery_fee || 0);
  const podiel = medzisucet > 0 ? Math.min(1, Math.max(0, zaplatenePolozky / medzisucet)) : 1;
  const zostatok = Number(o.total_amount || 0) - Number(o.refunded_amount || 0);
  return r2(Math.max(0, Math.min(cena * podiel, zostatok)));
}

/**
 * Po zaplatení objednávky z burzy: pôvodnú vstupenku zneplatní, sedadlo
 * presunie na kupujúceho a predávajúcemu vráti peniaze. Volá sa raz
 * (z `dokoncZaplatenu` po `claim_order_paid`); zlyhanie refundu sa zapíše
 * k ponuke a zobrazí v Prehľade prevádzky, predaj kupujúcemu neruší.
 */
export async function dokoncBurzu(order: { id: string; channel?: unknown }): Promise<void> {
  if (order.channel !== "burza") return;
  const { data: p } = await supabaseAdmin
    .from("burza_ponuky")
    .select("*")
    .eq("kupujuca_objednavka", order.id)
    .maybeSingle();
  if (!p || p.stav === "sold") return;

  const teraz = new Date().toISOString();
  await supabaseAdmin.from("burza_ponuky").update({ stav: "sold", sold_at: teraz }).eq("id", p.id);
  await supabaseAdmin
    .from("tickets")
    .update({ refunded_at: teraz })
    .eq("id", p.ticket_id)
    .is("refunded_at", null);
  if (p.seat_id) {
    await supabaseAdmin
      .from("seat_inventory")
      .update({ order_id: order.id })
      .eq("event_date_id", p.event_date_id)
      .eq("seat_id", p.seat_id)
      .eq("order_id", p.order_id);
  }

  try {
    if (!p.predavajuci_id)
      throw new Error("Účet predávajúceho už neexistuje — vráťte peniaze ručne.");
    const suma = await sumaPrePredavajuceho(p.order_id, Number(p.cena));
    // Poplatok sa zafixoval pri ponuke (predávajúci ho videl a odsúhlasil);
    // staršie ponuky bez neho dostanú výpočet podľa dnešného nastavenia.
    const ulozeny = p.poplatok == null ? null : Number(p.poplatok);
    const poplatok = r2(Math.min(suma, ulozeny ?? poplatokBurzy(suma, await nastavenieBurzy())));
    const vyplata = r2(suma - poplatok);
    await supabaseAdmin.from("burza_ponuky").update({ poplatok, vyplata }).eq("id", p.id);
    if (vyplata > 0) {
      await vratPeniaze({
        order_id: p.order_id,
        amount: vyplata,
        reason: "Vstupenka predaná cez burzu vstupeniek",
        notifyCustomer: true,
        // refunded_by je cudzí kľúč na účet — refund „spustil“ predávajúci ponukou.
        userId: p.predavajuci_id,
        dovodUlohy: "customer_request",
      });
    }
    if (poplatok > 0) await zapisPoplatokOrganizatorovi(p, poplatok);
  } catch (e) {
    const sprava = e instanceof Error ? e.message : String(e);
    console.error("Burza: vrátenie predávajúcemu zlyhalo", p.id, sprava);
    await supabaseAdmin
      .from("burza_ponuky")
      .update({ refund_chyba: sprava.slice(0, 500) })
      .eq("id", p.id);
  }
}

/**
 * Poplatok ostane v pôvodnej objednávke ako nevrátená suma, ktorú by
 * vyúčtovanie pripísalo organizátorovi. Náklad organizátora (odpočíta sa
 * z výplaty) ho presunie platforme — organizátor dostane rovnako ako pri
 * predaji z burzy bez poplatku.
 */
async function zapisPoplatokOrganizatorovi(
  p: { id: string; event_id: string; order_id: string },
  poplatok: number,
): Promise<void> {
  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("organizer_id")
    .eq("id", p.event_id)
    .maybeSingle();
  if (!ev?.organizer_id) throw new Error("Podujatie nemá organizátora — poplatok zapíšte ručne.");
  const { data: naklad, error } = await supabaseAdmin
    .from("organizer_costs")
    .insert({
      organizer_id: ev.organizer_id,
      event_id: p.event_id,
      title: "Poplatok burzy vstupeniek",
      amount: poplatok,
      category: "burza",
      note: `Zrazený predávajúcemu z vrátenej sumy. Ponuka ${p.id.slice(0, 8)}, objednávka ${p.order_id.slice(0, 8)}.`,
    })
    .select("id")
    .single();
  if (error || !naklad) throw new Error(`Poplatok sa nepodarilo zapísať: ${error?.message ?? ""}`);
  await supabaseAdmin.from("burza_ponuky").update({ poplatok_naklad_id: naklad.id }).eq("id", p.id);
}
