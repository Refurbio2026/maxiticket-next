// Doúčtovanie objednávky po platbe — nezávisle od toho, ktorá brána ju
// spracovala. Doteraz existovala táto logika dvakrát (v payments.functions.ts
// a v GoPay webhooku) a s pribudnutím GP webpay a tatrapay+ by ju bolo treba
// štyrikrát; preto je tu raz.
//
// Celý postup musí byť idempotentný: brána vie notifikáciu poslať viackrát,
// zákazník vie stránku návratu obnoviť a dopytovací sken beží dokola.
import { dokoncBurzu } from "./burza.server";
import { posliWebhookZaplatenia } from "./verejne-api.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { branaPodlaId, pripravPristupy } from "./payment-gateways/index.server";
import { jeBrana, type GatewayId, type PaymentState } from "./payment-gateways/types";
import { fakturacnySystem } from "./invoicing/index.server";
import {
  dovodNefakturovania,
  firemneUdaje,
  maSaFakturovat,
  type FakturaPolozka,
} from "./invoicing/types";
import { newSignedTicket } from "./qr-token.server";
import { sendTicketsEmail } from "./ticket-mail.server";
import { posliKonverzieNakupu } from "./merania/konverzie.server";
import { releaseCouponForOrder } from "./coupons.server";
import { errorMessage } from "./error-message";
import { objednavkySVstupenkou } from "./tickets-by-order.server";
import { predvolenaSadzba, sadzbaPodujatia } from "./dph.server";
import { siteUrl } from "./site-url.server";
import { signOrderAccess } from "./order-access.server";

export type SettleResult = {
  changed: boolean;
  status: string;
  reason?: string;
};

/**
 * Ktorej platby sa doúčtovanie týka.
 *
 * Bez toho by sa platba pripísala tomu, na čo práve ukazuje
 * `orders.payment_ref` — a to nemusí byť tá istá platba, ktorá sa vrátila.
 * Zákazník totiž mohol medzitým skúsiť inú bránu.
 *
 * `state` sa vypĺňa iba vtedy, keď brána stav dopytovať nevie a výsledok
 * prišiel overeným návratom (GP webpay). Inak sa stav zistí dopytom.
 */
export type ZdrojStavu = {
  provider: GatewayId;
  ref: string;
  /** Vyplniť len pri stave, ktorého podpis už bol overený. */
  state?: PaymentState;
  raw?: Json;
};

/** @deprecated Ponechané pre staršie volania; použi ZdrojStavu. */
export type OverenyStav = ZdrojStavu;

/**
 * Zistí stav platby a dotiahne objednávku do zodpovedajúceho stavu.
 *
 * @param overeny Keď brána stav dopytovať nevie, dá sa jej výsledok podstrčiť —
 *   ale iba taký, ktorého podpis už bol overený. Nepodpísaný vstup sem nesmie.
 */
export async function settleOrder(orderId: string, zdroj?: ZdrojStavu): Promise<SettleResult> {
  await pripravPristupy();
  const { data: order } = await supabaseAdmin.from("orders").select("*").eq("id", orderId).single();
  if (!order) throw new Error("Objednávka sa nenašla");

  // Brána a referencia platby, ktorej sa toto doúčtovanie týka. Pri overenom
  // návrate sú to údaje tej platby, ktorá sa vrátila — nie tie, čo má práve
  // objednávka. Zákazník totiž mohol medzitým založiť platbu inou bránou.
  const ulozeny = order.payment_provider || (order.gopay_payment_id ? "gopay" : null);
  const providerId: GatewayId | null = zdroj?.provider ?? (jeBrana(ulozeny) ? ulozeny : null);
  const providerRef = zdroj?.ref ?? order.payment_ref ?? order.gopay_payment_id;
  if (!providerId || !providerRef) {
    // Sem spadne aj objednávka platená prevodom: brána za ňou žiadna nie je,
    // takže sa nedá dopytovať na stav. Tú dokončí `dokonciZPrevodu()` na
    // základe bankového výpisu.
    return { changed: false, status: order.status, reason: "no_payment_id" };
  }

  let stav: { state: PaymentState; raw: Json } | undefined =
    zdroj?.state !== undefined ? { state: zdroj.state, raw: zdroj.raw ?? null } : undefined;
  if (!stav) {
    const brana = branaPodlaId(providerId);
    const zistene = await brana.getStatus(providerRef);
    if (!zistene) {
      // Brána sa dopytovať nedá a nikto nám overený stav nepodstrčil.
      return { changed: false, status: order.status, reason: "provider_has_no_status_api" };
    }
    stav = zistene;
  }

  await supabaseAdmin.from("payment_logs").insert({
    order_id: order.id,
    provider: providerId,
    endpoint: `status:${providerRef}`,
    request_payload: null,
    response_payload: stav.raw,
    status: "ok",
  });

  // Aktualizuje sa riadok tej platby, ktorá sa naozaj vrátila.
  const novyStavPlatby =
    stav.state === "paid"
      ? "paid"
      : stav.state === "cancelled"
        ? "cancelled"
        : stav.state === "failed"
          ? "failed"
          : stav.state === "refunded"
            ? "refunded"
            : "pending";

  let zapisPlatby = supabaseAdmin
    .from("payments")
    .update({ status: novyStavPlatby, raw_response: stav.raw })
    .eq("order_id", order.id)
    .eq("provider", providerId)
    .eq("provider_payment_id", String(providerRef));
  if (novyStavPlatby !== "paid" && novyStavPlatby !== "refunded") {
    // Prijatú platbu nesmie zhodiť neskorá alebo zopakovaná správa o zrušení.
    // Z „paid" sa smie ísť už len na „refunded".
    zapisPlatby = zapisPlatby.not("status", "eq", "paid");
  }
  await zapisPlatby;

  if (stav.state === "paid") {
    // Preklopenie na zaplatenú vyhrá práve jeden volajúci. Ostatní sa
    // vstupeniek, faktúry ani e-mailu nedotknú — inak by ich pri súbežných
    // návratoch z brány vzniklo toľko, koľko prišlo požiadaviek.
    const { data: vyhral, error: chybaClaim } = await supabaseAdmin.rpc("claim_order_paid", {
      p_order_id: order.id,
    });
    if (chybaClaim) throw new Error(chybaClaim.message);

    if (!vyhral) {
      // Preklápa sa len rozrobená objednávka. Keď prehráme, je buď už
      // zaplatená, alebo uzavretá (vypršaná, zrušená, refundovaná) — vtedy
      // peniaze prišli na objednávku, ktorej sedadlá už môže mať niekto iný,
      // a vstupenky sa vydať nesmú. Treba ich vrátiť.
      const { data: teraz } = await supabaseAdmin
        .from("orders")
        .select("status")
        .eq("id", order.id)
        .single();
      if (teraz && teraz.status !== "paid") {
        await supabaseAdmin.from("payment_logs").insert({
          order_id: order.id,
          provider: providerId,
          endpoint: `duplicitna_platba:uzavreta:${providerRef}`,
          response_payload: stav.raw,
          status: "error",
          error_message:
            `Platba prišla na objednávku v stave „${teraz.status}". Vstupenky sa nevydali ` +
            `(sedadlá mohli byť predané inému alebo podujatie zrušené). Platbu treba zákazníkovi vrátiť.`,
        });
        console.error("Platba na uzavretú objednávku", order.id, teraz.status, providerRef);
        return { changed: false, status: teraz.status, reason: "platba_na_uzavretu" };
      }
      // Objednávka už zaplatená bola. Ak to bola iná platba než táto, práve
      // sme prijali peniaze druhýkrát a treba ich vrátiť.
      const inaPlatba = String(order.payment_ref ?? "") !== String(providerRef);
      if (inaPlatba) {
        await supabaseAdmin.from("payment_logs").insert({
          order_id: order.id,
          provider: providerId,
          endpoint: `duplicitna_platba:${providerRef}`,
          response_payload: stav.raw,
          status: "error",
          error_message:
            `Objednávka už bola zaplatená iným zámerom (${order.payment_provider ?? "?"} ` +
            `${order.payment_ref ?? "?"}). Túto platbu treba zákazníkovi vrátiť.`,
        });
        console.error("Duplicitná platba pre objednávku", order.id, providerId, providerRef);
      }
      return {
        changed: false,
        status: "paid",
        reason: inaPlatba ? "duplicitna_platba" : undefined,
      };
    }

    await dokoncZaplatenu(order);
    return { changed: true, status: "paid" };
  }

  if (stav.state === "cancelled" || stav.state === "failed") {
    // Zaplatenú objednávku už nič nezhodí. Bez tejto podmienky by neskoré
    // „vypršalo" z opusteného zámeru zrušilo objednávku, za ktorú už prišli
    // peniaze, a uvoľnilo predané sedadlá.
    const { data: zmenene } = await supabaseAdmin
      .from("orders")
      .update({ status: stav.state })
      .eq("id", order.id)
      .in("status", ["pending", "awaiting_payment"])
      .select("id");
    if (!zmenene || zmenene.length === 0) {
      return { changed: false, status: order.status, reason: "objednavka_uz_uzavreta" };
    }

    await supabaseAdmin
      .from("seat_inventory")
      .update({ status: "available", reserved_until: null, order_id: null })
      .eq("order_id", order.id);
    // Za nezaplatenú objednávku kupón neprepadá.
    await releaseCouponForOrder(order.id);
    return { changed: true, status: stav.state };
  }

  return { changed: false, status: order.status };
}

type Objednavka = { id: string; event_id: string; event_date_id: string } & Record<string, unknown>;

/**
 * Čo sa stane s objednávkou, ktorá práve prešla na zaplatenú.
 *
 * Volá sa **až po** tom, čo `claim_order_paid` vrátila `true` — teda presne
 * raz, nech sa na objednávku zbehne koľkokoľvek návratov z brány, notifikácií
 * a behov skenu.
 *
 * Je to jediné miesto, kde sa vydávajú vstupenky. Párovanie bankových výpisov
 * ani nič iné si to nesmie napísať nanovo, inak sa obe vetvy rozídu.
 */
async function dokoncZaplatenu(order: Objednavka): Promise<void> {
  await supabaseAdmin
    .from("seat_inventory")
    .update({ status: "sold", reserved_until: null })
    .eq("order_id", order.id);

  await vydajVstupenky(order);
  // Burza: pôvodnú vstupenku zneplatniť a predávajúcemu vrátiť peniaze.
  // Nesmie zhodiť doúčtovanie — kupujúci zaplatil a vstupenku má.
  try {
    await dokoncBurzu(order);
  } catch (e) {
    console.error("Burza: dokončenie zlyhalo pre objednávku", order.id, e);
  }
  await vystavFakturu(order);

  // Zlyhanie e-mailu nesmie zhodiť doúčtovanie — peniaze sú prijaté
  // a vstupenky vydané. Opakovanému odoslaniu bráni tickets_emailed_at.
  try {
    await sendTicketsEmail(order.id);
  } catch (e) {
    console.error("Odoslanie vstupeniek zlyhalo pre objednávku", order.id, e);
  }

  // Nákup do Meta / TikToku zo servera — len so súhlasom zákazníka. Rovnako
  // ako e-mail nesmie zhodiť doúčtovanie; chyby idú do conversion_logs.
  try {
    await posliKonverzieNakupu(order.id);
  } catch (e) {
    console.error("Hlásenie nákupu reklamným platformám zlyhalo", order.id, e);
  }
  // Webhook organizátora (verejné API) — mimo hlavnej cesty, chyby do webhooky.posledna_chyba.
  try {
    await posliWebhookZaplatenia(order.id);
  } catch (e) {
    console.error("Webhook organizátora zlyhal", order.id, e);
  }
}

export type VysledokPrevodu = {
  changed: boolean;
  status: string;
  reason?: "uz_zaplatena" | "objednavka_neexistuje" | "platba_na_uzavretu";
};

/**
 * Dokončí objednávku, ktorej platbu potvrdil bankový výpis.
 *
 * Prevod na účet nemá bránu: nedá sa jej dopytovať na stav, takže `settleOrder`
 * sa použiť nedá. Rozhodnutie, že peniaze prišli v správnej výške, urobil
 * párovací engine — tu sa už len zapíše platba a objednávka sa dotiahne
 * **tou istou cestou ako pri bráne**.
 *
 * Idempotencia stojí na `claim_order_paid`: kto prehrá, nevydá nič. Preto sa
 * opakované spárovanie tej istej transakcie nedá zneužiť na druhú sadu
 * vstupeniek a netreba k tomu žiadny ďalší zámok.
 */
export async function dokonciZPrevodu(
  orderId: string,
  tx: { id: string; amount: number; currency: string; booked_at: string },
): Promise<VysledokPrevodu> {
  const { data: order } = await supabaseAdmin.from("orders").select("*").eq("id", orderId).single();
  if (!order) return { changed: false, status: "unknown", reason: "objednavka_neexistuje" };

  // Platba sa zapíše pred preklopením: keby proces spadol medzi tým, ostane
  // stopa, z ktorej sa dá zistiť, čo prišlo.
  await supabaseAdmin.from("payments").upsert(
    {
      order_id: order.id,
      provider: "prevod",
      provider_payment_id: tx.id,
      amount: tx.amount,
      currency: tx.currency,
      status: "paid",
      raw_response: { zdroj: "bankovy_vypis", booked_at: tx.booked_at } as unknown as Json,
    },
    // zamer_kluc = provider_payment_id pre nezáporné riadky (generovaný stĺpec,
    // index payments_zamer_kluc_uq). Záporné riadky refundov ho nemajú.
    { onConflict: "order_id,provider,zamer_kluc", ignoreDuplicates: false },
  );

  const { data: vyhral, error } = await supabaseAdmin.rpc("claim_order_paid", {
    p_order_id: order.id,
  });
  if (error) throw new Error(error.message);
  if (!vyhral) {
    const { data: teraz } = await supabaseAdmin
      .from("orders")
      .select("status")
      .eq("id", order.id)
      .single();
    if (teraz && teraz.status !== "paid") {
      // Prevod prišiel na vypršanú / zrušenú objednávku — vstupenky sa
      // nevydajú, peniaze treba vrátiť (zobrazí sa v Prehľade prevádzky).
      // Spárovanie na kontrolu sa skúša každým behom — log stačí raz.
      const { count: uzZapisane } = await supabaseAdmin
        .from("payment_logs")
        .select("id", { count: "exact", head: true })
        .eq("order_id", order.id)
        .eq("endpoint", `duplicitna_platba:uzavreta:${tx.id}`);
      if (!uzZapisane)
        await supabaseAdmin.from("payment_logs").insert({
          order_id: order.id,
          provider: "prevod",
          endpoint: `duplicitna_platba:uzavreta:${tx.id}`,
          status: "error",
          error_message:
            `Prevod ${tx.amount} ${tx.currency} prišiel na objednávku v stave „${teraz.status}". ` +
            `Vstupenky sa nevydali, platbu treba vrátiť.`,
        });
      return { changed: false, status: teraz.status, reason: "platba_na_uzavretu" };
    }
    return { changed: false, status: "paid", reason: "uz_zaplatena" };
  }

  await supabaseAdmin
    .from("orders")
    .update({ payment_provider: "prevod", payment_method: "transfer" })
    .eq("id", order.id);

  await dokoncZaplatenu(order);
  return { changed: true, status: "paid" };
}

async function vydajVstupenky(order: Objednavka): Promise<number> {
  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("*")
    .eq("order_id", order.id);
  const tickets = (items || []).flatMap((it) =>
    Array.from({ length: it.quantity || 1 }).map((_, i) => {
      const { id, token } = newSignedTicket();
      return {
        id,
        event_id: order.event_id,
        event_date_id: order.event_date_id,
        seat_id: it.seat_id ?? "",
        seat_label: it.label + ((it.quantity || 1) > 1 ? ` #${i + 1}` : ""),
        qr_code: token,
        qr_token: token,
        holder_name: (it.mena_drzitelov as string[] | null)?.[i] ?? null,
      };
    }),
  );
  if (tickets.length === 0) return 0;

  // Kontrola aj zápis v jednej transakcii so zámkom na objednávke. Dva
  // súbežné volania tak nevydajú dvojnásobok — druhé dostane nulu.
  const { data: vydane, error } = await supabaseAdmin.rpc("issue_tickets", {
    p_order_id: order.id,
    p_tickets: tickets as unknown as Json,
  });
  if (error) throw new Error(error.message);
  return vydane ?? 0;
}

async function vystavFakturu(order: Objednavka): Promise<void> {
  if (order.superfaktura_invoice_id) return;

  const system = await fakturacnySystem();
  if (!system) {
    // Bez nastaveného fakturačného systému sa nefakturuje. Nie je to dôvod
    // zhodiť doúčtovanie — peniaze sú prijaté a vstupenky vydané. Zapíšeme to
    // však, nech to nezmizne potichu.
    await supabaseAdmin.from("superfaktura_logs").insert({
      order_id: order.id,
      endpoint: "fakturacia",
      status: "error",
      error_message:
        "Nie je nastavený fakturačný systém — faktúra nebola vystavená. " +
        "Doplň prístupy v Systém → Platobné brány, sekcia Fakturácia.",
    });
    return;
  }

  // Fakturuje sa len firmám — fyzická osoba dostane vstupenku a e-mail.
  // Zapisuje sa to ako `ok`, nie ako chyba: je to zámer, nie zlyhanie, a log
  // chýb má zostať čitateľný.
  if (!maSaFakturovat(order as Record<string, unknown>)) {
    await supabaseAdmin.from("superfaktura_logs").insert({
      order_id: order.id,
      endpoint: "fakturacia",
      status: "ok",
      error_message: dovodNefakturovania(order as Record<string, unknown>),
    });
    return;
  }

  try {
    const result = await system.vystav({
      orderId: order.id,
      // Variabilný symbol je ten istý, aký šiel do banky — inak by sa platba
      // na výpise nedala spárovať s faktúrou.
      variableSymbol: order.payment_vs
        ? String(order.payment_vs)
        : order.id.slice(0, 8).toUpperCase(),
      customer: {
        name: (order.customer_name as string) || "Zákazník",
        email: (order.customer_email as string) || "",
        phone: (order.customer_phone as string) || undefined,

        company: firemneUdaje(order as Record<string, string | null>),
      },
      items: await polozkyFaktury(order),
      paymentType: "card",
      currency: (order.currency as string) || "EUR",
    });

    await supabaseAdmin
      .from("orders")
      .update({
        invoice_provider: system.id,
        superfaktura_invoice_id: result.invoice_id,
        superfaktura_invoice_number: result.invoice_number,
        // Systém, ktorý vydáva len krátkodobo platné odkazy, vráti prázdnu
        // adresu — vtedy ukladáme odkaz na seba a čerstvú si vypýtame až pri
        // kliknutí.
        superfaktura_invoice_pdf_url: result.pdf_url || adresaNasehoPdf(order.id),
      })
      .eq("id", order.id);
    await supabaseAdmin.from("superfaktura_logs").insert({
      order_id: order.id,
      invoice_id: result.invoice_id,
      endpoint: `${system.id}:vystav`,
      response_payload: result.raw,
      status: "ok",
    });
  } catch (e) {
    await supabaseAdmin.from("superfaktura_logs").insert({
      order_id: order.id,
      endpoint: `${system.id}:vystav`,
      status: "error",
      error_message: errorMessage(e),
    });
    // Nepadáme — platba je úspešná, faktúru vie admin vystaviť znovu.
    console.error("Fakturácia zlyhala pre objednávku", order.id, e);
  }
}

/**
 * Položky faktúry k objednávke — jediné miesto, odkiaľ ich berie doúčtovanie
 * aj opätovné vystavenie z admina. Súčet musí sedieť so zaplatenou sumou:
 * vstupenky + poštovné − zľava z kupónu.
 */
export async function polozkyFaktury(
  order: { id: string; event_id: string } & Record<string, unknown>,
): Promise<FakturaPolozka[]> {
  const { data: items, error } = await supabaseAdmin
    .from("order_items")
    .select("*")
    .eq("order_id", order.id);
  if (error) throw new Error(error.message);
  // Sadzba sa nedá odvodiť z kódu — vstup na divadlo a šport má 5 %,
  // hudobný koncert základnú. Berie sa z podujatia, inak predvolená.
  const dph = await sadzbaPodujatia(order.event_id as string);
  const polozky: FakturaPolozka[] = (items || []).map((it) => ({
    name: it.label,
    unit_price: Number(it.unit_price),
    quantity: it.quantity || 1,
    tax: dph,
  }));

  // Poštovné nie je položkou objednávky (z tých sa robia vstupenky), ale na
  // faktúre byť musí. Sadzba: základná, nie sadzba podujatia — znížená
  // sadzba patrí vstupnému, nie doprave.
  if (Number(order.delivery_fee ?? 0) > 0) {
    polozky.push({
      name: "Poštovné",
      unit_price: Number(order.delivery_fee),
      quantity: 1,
      tax: await predvolenaSadzba(),
    });
  }

  // Zľava z kupónu znižuje cenu vstupného, preto záporná položka so sadzbou
  // vstupného. Bez nej faktúra znela na vyššiu sumu, než firma zaplatila,
  // a DPH sa počítala z plnej ceny.
  const zlava = Number(order.discount_amount ?? 0);
  if (zlava > 0) {
    polozky.push({
      name: order.promo_code ? `Zľava (kód ${String(order.promo_code)})` : "Zľava",
      unit_price: -Math.round(zlava * 100) / 100,
      quantity: 1,
      tax: dph,
    });
  }
  // Ceny v eticketo sú konečné (s DPH) — tak ich vidí a platí zákazník.
  // Fakturačné systémy však `unit_price` berú BEZ DPH a daň pripočítajú,
  // takže faktúra na 25 € vstupenku pri 23 % znela na 30,75 €. Prepočet na
  // štyri desatinné miesta, aby súčet s DPH vyšiel na cent presne.
  return polozky.map((p) => ({
    ...p,
    unit_price: Math.round((p.unit_price / (1 + p.tax / 100)) * 10_000) / 10_000,
  }));
}

/**
 * Trvalý odkaz na PDF cez nás. Podpísané adresy z Faktera platia päť minút,
 * takže sa nedajú uložiť ani poslať e-mailom — čerstvú si vypýtame až pri
 * kliknutí. Token je ten istý, ktorým sa chráni prístup k objednávke.
 */
export function adresaNasehoPdf(orderId: string): string {
  return `${siteUrl()}/api/public/invoices/${orderId}/pdf?t=${signOrderAccess(orderId)}`;
}

/**
 * Dopýta sa brány na objednávky, ktoré zostali visieť v `awaiting_payment`.
 *
 * Ani GP webpay, ani tatrapay+ nemajú webhook — výsledok chodí len návratom
 * zákazníka. Kto po zaplatení zavrie prehliadač, ostal by bez vstupeniek.
 * Toto je záchranná sieť a patrí do cronu.
 */
export async function dopytajCakajuce(maxAgeHours: number): Promise<{
  checked: number;
  results: Array<{ order_id: string; status: string; changed: boolean }>;
  opravene: { bezVstupeniek: number; vydanych: number };
}> {
  const od = new Date(Date.now() - maxAgeHours * 3600_000).toISOString();
  const { data: orders } = await supabaseAdmin
    .from("orders")
    .select("id")
    .eq("status", "awaiting_payment")
    .not("payment_ref", "is", null)
    .gte("created_at", od)
    .limit(200);

  const results: Array<{ order_id: string; status: string; changed: boolean }> = [];
  for (const o of orders || []) {
    try {
      const r = await settleOrder(o.id);
      results.push({ order_id: o.id, status: r.status, changed: r.changed });
    } catch (e) {
      console.error("Dopyt stavu zlyhal pre objednávku", o.id, errorMessage(e));
    }
  }
  const opravene = await dopravZaplatene(maxAgeHours);
  return { checked: orders?.length ?? 0, results, opravene };
}

/**
 * Dorobí, čo zostalo nedokončené na už zaplatených objednávkach.
 *
 * Vstupenky, faktúru a e-mail vybavuje ten, kto objednávku preklopil na
 * zaplatenú. Keby proces medzi preklopením a vydaním spadol (reštart,
 * výpadok siete), objednávka by zostala zaplatená a bez vstupeniek — a nič
 * by ju už nezachránilo, lebo dopyt na stav sa pozerá len na `awaiting_payment`.
 *
 * Každý krok je idempotentný, takže opakovaný beh nič nezduplikuje.
 */
async function dopravZaplatene(maxAgeHours: number): Promise<{
  bezVstupeniek: number;
  vydanych: number;
}> {
  const od = new Date(Date.now() - maxAgeHours * 3600_000).toISOString();
  const { data: zaplatene } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("status", "paid")
    .gte("created_at", od)
    .limit(200);

  let bezVstupeniek = 0;
  let vydanych = 0;

  // Ktoré objednávky vstupenky majú, sa zistí hromadne — inak by sken pri
  // dvesto objednávkach spravil dvesto dotazov len na to, že je všetko v poriadku.
  const maju = await objednavkySVstupenkou((zaplatene || []).map((o) => o.id));

  for (const order of zaplatene || []) {
    try {
      if (maju.has(order.id)) continue;

      bezVstupeniek++;
      const pocet = await vydajVstupenky(order);
      vydanych += pocet;
      if (pocet === 0) continue;

      console.error(
        "Zaplatená objednávka bola bez vstupeniek, dorobené skenom:",
        order.id,
        `${pocet} ks`,
      );
      await supabaseAdmin.from("payment_logs").insert({
        order_id: order.id,
        provider: (order.payment_provider ?? "gopay") as GatewayId,
        endpoint: "dorobene_vstupenky",
        status: "ok",
        error_message: `Objednávka bola zaplatená bez vstupeniek; sken vydal ${pocet} ks.`,
      });

      await vystavFakturu(order);
      try {
        await sendTicketsEmail(order.id);
      } catch (e) {
        console.error("Odoslanie dorobených vstupeniek zlyhalo", order.id, e);
      }
    } catch (e) {
      console.error("Doprava zaplatenej objednávky zlyhala", order.id, errorMessage(e));
    }
  }

  return { bezVstupeniek, vydanych };
}
