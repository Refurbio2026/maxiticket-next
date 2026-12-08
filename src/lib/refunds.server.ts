// Vrátenie peňazí za objednávku — jadro, ktoré používa aj refund z admina,
// aj hromadné zrušenie podujatia.
//
// Zavolá príslušnú platobnú bránu, upraví stav objednávky, platby, sedadiel
// a vstupeniek, zapíše do payment_logs a pošle oznam zákazníkovi.
//
// Brána, ktorá refund cez API nevie (GP webpay má na to len samostatné WS
// rozhranie), refund zapíše, ale vráti `manual_action_required` — peniaze
// treba poslať ručne z portálu brány.
import { errorMessage } from "./error-message";
import type { Json } from "@/integrations/supabase/types";

export type RefundOrderResult = {
  ok: true;
  order_id: string;
  refunded_amount: number;
  full: boolean;
  email_queued: boolean;
  email_skipped_reason?: string;
  /** Vyplnené, keď brána refund cez API nevie a peniaze treba vrátiť ručne. */
  manual_action_required?: string;
};

export type RefundVstup = {
  order_id: string;
  /** Bez sumy sa vráti celý zostatok. */
  amount?: number;
  reason?: string | null;
  notifyCustomer: boolean;
  /** Kto refund spustil — zapíše sa k objednávke. */
  userId: string;
  /** Dôvod úlohy na vrátenie pri platbe prevodom (`refund_tasks.reason`). */
  dovodUlohy?: "customer_request" | "event_cancelled";
};

/** Zámok refundu je platný najviac takto dlho — keby proces spadol uprostred. */
const ZAMOK_REFUNDU_MS = 10 * 60_000;

export async function vratPeniaze(vstup: RefundVstup): Promise<RefundOrderResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Dva súbežné refundy (dvojklik, ručný refund počas hromadného zrušenia)
  // by inak prešli kontrolou zostatku oba a brána by vrátila peniaze dvakrát.
  // Zámok je stĺpec na objednávke: UPDATE s podmienkou je v Postgrese
  // atomický, takže ho vyhrá práve jeden volajúci.
  const teraz = new Date();
  const { data: zamknute, error: chybaZamku } = await supabaseAdmin
    .from("orders")
    .update({ refund_lock_at: teraz.toISOString() })
    .eq("id", vstup.order_id)
    .or(
      `refund_lock_at.is.null,refund_lock_at.lt.${new Date(teraz.getTime() - ZAMOK_REFUNDU_MS).toISOString()}`,
    )
    .select("id");
  if (chybaZamku) throw new Error(chybaZamku.message);
  if (!zamknute || zamknute.length === 0) {
    throw new Error("Refund tejto objednávky už práve prebieha. Počkaj chvíľu a obnov stránku.");
  }
  try {
    return await vratPeniazeZamknute(vstup);
  } finally {
    await supabaseAdmin.from("orders").update({ refund_lock_at: null }).eq("id", vstup.order_id);
  }
}

async function vratPeniazeZamknute(vstup: RefundVstup): Promise<RefundOrderResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { branaPodlaId, pripravPristupy } = await import("./payment-gateways/index.server");
  const { jeBrana } = await import("./payment-gateways/types");
  await pripravPristupy();

  // Objednávka sa číta až pod zámkom — zostatok musí byť po predošlom refunde.
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("id", vstup.order_id)
    .single();
  if (error || !order) throw new Error("Objednávka sa nenašla");
  if (order.status !== "paid") {
    throw new Error(`Nemožno refundovať — objednávka má stav '${order.status}'.`);
  }

  const total = Number(order.total_amount);
  // Čiastočný refund necháva objednávku v stave `paid`, takže bez súčtu už
  // vrátenej sumy by sa dala vrátiť aj viackrát dokola.
  const alreadyRefunded = Number(order.refunded_amount || 0);
  const remaining = total - alreadyRefunded;
  const amount = vstup.amount ?? remaining;
  if (amount <= 0 || amount > remaining + 0.01) {
    throw new Error(
      alreadyRefunded > 0
        ? `Z objednávky už bolo vrátených ${alreadyRefunded.toFixed(2)} ${order.currency} — vrátiť sa dá najviac ${remaining.toFixed(2)}.`
        : `Neplatná suma refundu (max ${total.toFixed(2)} ${order.currency}).`,
    );
  }
  // „Plný" znamená, že objednávka je po tomto refunde vrátená celá — aj keď
  // sa k tomu prišlo dvoma čiastočnými.
  const full = Math.abs(alreadyRefunded + amount - total) < 0.01;

  // 1) Vrátenie peňazí cez bránu, ktorou sa platilo. Keď brána chýba alebo
  //    refund cez API nevie, zostáva len ručné vrátenie. Platba prevodom
  //    („prevod") bránu nemá — vznikne úloha na vrátenie prevodom.
  const providerId = order.payment_provider || (order.gopay_payment_id ? "gopay" : null);
  const providerRef = order.payment_ref || order.gopay_payment_id;
  const brana = jeBrana(providerId) ? branaPodlaId(providerId) : null;

  let providerRaw: Json = null;
  let manualAction: string | undefined;
  // Každý pokus o refund má vlastný kľúč. Stripe podľa idempotentného kľúča
  // druhý čiastočný refund rovnakej sumy inak vôbec nevykoná.
  const kluc = crypto.randomUUID();

  if (brana && providerRef && brana.supportsRefund) {
    try {
      const res = await brana.refund(providerRef, amount, kluc);
      providerRaw = res.raw;
      await supabaseAdmin.from("payment_logs").insert({
        order_id: order.id,
        provider: brana.id,
        endpoint: `refund:${providerRef}`,
        request_payload: { amount, full, reason: vstup.reason || null, by: vstup.userId },
        response_payload: providerRaw,
        status: "ok",
      });
    } catch (e) {
      await supabaseAdmin.from("payment_logs").insert({
        order_id: order.id,
        provider: brana.id,
        endpoint: `refund:${providerRef}`,
        request_payload: { amount, full, reason: vstup.reason || null, by: vstup.userId },
        status: "error",
        error_message: errorMessage(e),
      });
      throw e;
    }
  } else if (providerId === "prevod" || order.payment_method === "transfer") {
    // Zaplatené prevodom: peniaze treba poslať späť na účet, z ktorého prišli.
    // Úloha sa objaví v Banke a párovanie výpisu ju po odoslaní uzavrie.
    const { data: prijata } = await supabaseAdmin
      .from("bank_transactions")
      .select("id, counterparty_iban, counterparty_name")
      .eq("matched_order_id", order.id)
      .gt("amount", 0)
      .order("booked_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error: chybaUlohy } = await supabaseAdmin.from("refund_tasks").insert({
      order_id: order.id,
      amount: Number(amount.toFixed(2)),
      currency: order.currency || "EUR",
      iban: prijata?.counterparty_iban ?? null,
      holder_name: prijata?.counterparty_name ?? order.customer_name ?? null,
      reason: vstup.dovodUlohy ?? "customer_request",
      note: vstup.reason || null,
      created_by: vstup.userId,
    });
    if (chybaUlohy)
      throw new Error(`Úlohu na vrátenie prevodom sa nepodarilo založiť: ${chybaUlohy.message}`);
    manualAction = prijata?.counterparty_iban
      ? `Objednávka bola zaplatená prevodom — založená úloha na vrátenie ${amount.toFixed(2)} ${order.currency || "EUR"} na ${prijata.counterparty_iban}. Peniaze pošli z účtu.`
      : `Objednávka bola zaplatená prevodom — založená úloha na vrátenie, ale IBAN zákazníka nepoznáme. Vypýtaj si ho a peniaze pošli z účtu.`;
    await supabaseAdmin.from("payment_logs").insert({
      order_id: order.id,
      provider: "prevod",
      endpoint: "manual_refund",
      request_payload: {
        amount,
        full,
        reason: vstup.reason || null,
        by: vstup.userId,
        note: manualAction,
      },
      status: "ok",
    });
  } else {
    manualAction = brana
      ? `Brána ${brana.label} vrátenie cez API nepodporuje — peniaze pošli z jej portálu.`
      : "Objednávka nemá online platbu — refund je zapísaný ako ručný.";
    await supabaseAdmin.from("payment_logs").insert({
      order_id: order.id,
      provider: providerId || "gopay",
      endpoint: "manual_refund",
      request_payload: {
        amount,
        full,
        reason: vstup.reason || null,
        by: vstup.userId,
        note: manualAction,
      },
      status: "ok",
    });
  }

  // Od tohto bodu sú peniaze (alebo záväzok ich vrátiť) preč. Chyba zápisu
  // sa nesmie zamlčať — objednávka by sa tvárila nevrátená a dala by sa
  // vrátiť znova. Preto každý zápis kontrolujeme a chybu hlásime nahlas.
  const chyby: string[] = [];

  // 2) Insert a payment row marking the refund.
  const { error: e2 } = await supabaseAdmin.from("payments").insert({
    order_id: order.id,
    provider: providerId || "gopay",
    provider_payment_id: providerRef || null,
    amount: -Math.abs(amount),
    currency: order.currency || "EUR",
    status: "refunded",
    raw_response: providerRaw,
  });
  if (e2) chyby.push(`platba: ${e2.message}`);

  // 3) Zápis refundu na objednávku. Bez toho by sa dôvod aj čas dali zistiť
  // len z ladiaceho logu platby a prehľad Storno by nemal z čoho čítať.
  const refundedAt = new Date().toISOString();
  const { error: e3 } = await supabaseAdmin
    .from("orders")
    .update({
      refunded_at: refundedAt,
      refunded_amount: Number((alreadyRefunded + amount).toFixed(2)),
      refund_reason: vstup.reason || order.refund_reason || null,
      refunded_by: vstup.userId,
      ...(full ? { status: "refunded" as const } : {}),
    })
    .eq("id", order.id);
  if (e3) chyby.push(`objednávka: ${e3.message}`);

  // 4) Stav mení len plný refund. Čiastočný necháva objednávku zaplatenú.
  if (full) {
    // Free seats and invalidate tickets
    const { error: e4 } = await supabaseAdmin
      .from("seat_inventory")
      .update({ status: "available", order_id: null, reserved_until: null })
      .eq("order_id", order.id);
    if (e4) chyby.push(`sedadlá: ${e4.message}`);
    // Označíme ich ako refundované, nie ako použité. Skener podľa toho
    // personálu povie „refundovaná" namiesto zavádzajúceho „už bola použitá",
    // a štatistika skenov nezapočíta refundy medzi vstupy.
    const { error: e5 } = await supabaseAdmin
      .from("tickets")
      .update({ refunded_at: new Date().toISOString() })
      .eq("order_id", order.id)
      .is("refunded_at", null);
    if (e5) chyby.push(`vstupenky: ${e5.message}`);
  }

  if (chyby.length > 0) {
    const sprava =
      `Peniaze ${manualAction ? "treba vrátiť" : "boli vrátené"} (${amount.toFixed(2)} ${order.currency || "EUR"}), ` +
      `ale zápis do databázy zlyhal — ${chyby.join("; ")}. Objednávku NErefunduj znova, oprav ju ručne.`;
    await supabaseAdmin.from("payment_logs").insert({
      order_id: order.id,
      provider: providerId || "gopay",
      endpoint: "refund_zapis",
      status: "error",
      error_message: sprava,
    });
    throw new Error(sprava);
  }

  // 5) Notify customer — try the queue if email infra is set up, else skip.
  let email_queued = false;
  let email_skipped_reason: string | undefined;
  if (vstup.notifyCustomer && order.customer_email && manualAction) {
    // E-mail „peniaze sme vrátili" by klamal — peniaze ešte nikto neposlal.
    email_skipped_reason =
      "Peniaze treba vrátiť ručne, preto zákazníkovi neodišiel e-mail o vrátení. Napíš mu po odoslaní.";
  } else if (vstup.notifyCustomer && order.customer_email) {
    try {
      const orderShort = order.id.slice(0, 8).toUpperCase();

      // Znenie je šablóna `refund` v databáze; keď chýba, použije sa vstavaná.
      const { renderEmail } = await import("./email-templates.server");
      const rendered = await renderEmail("refund", {
        customer_name: order.customer_name || "",
        order_short: orderShort,
        amount: amount.toFixed(2),
        currency: order.currency || "EUR",
        refund_type: full ? "Plný refund" : "Čiastočný refund",
        reason: vstup.reason || "",
      });
      const subject = full
        ? rendered.subject
        : rendered.subject.replace("refund objednávky", "čiastočný refund objednávky");

      // Pôvodne to volalo RPC `enqueue_email` do fronty `transactional_emails`.
      // Tá funkcia v databáze neexistuje (ani schéma pgmq), takže oznámenie
      // o refunde nikdy neodišlo — chyba sa len ticho zapísala do dôvodu a
      // admin videl „ok". Ide to cez ten istý mailer ako vstupenky.
      const { sendMail } = await import("./mailer.server");
      const sent = await sendMail({
        to: order.customer_email,
        subject,
        html: rendered.html,
        text: rendered.text,
      });
      await supabaseAdmin.from("email_logs").insert({
        order_id: order.id,
        recipient: order.customer_email,
        subject,
        provider: "resend",
        provider_message_id: sent.ok ? sent.id : null,
        status: sent.ok ? "ok" : "error",
        error_message: sent.ok ? null : sent.message,
      });
      if (sent.ok) {
        email_queued = true;
      } else {
        email_skipped_reason = sent.message;
      }
    } catch (e) {
      email_skipped_reason = errorMessage(e);
    }
  } else if (!order.customer_email) {
    email_skipped_reason = "Objednávka nemá email zákazníka.";
  }

  return {
    ok: true,
    order_id: order.id,
    refunded_amount: amount,
    full,
    email_queued,
    email_skipped_reason,
    manual_action_required: manualAction,
  };
}
