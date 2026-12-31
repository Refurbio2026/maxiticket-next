// Server functions pre checkout: platobné brány + SuperFaktúra.
// Keep this file thin: only createServerFn declarations and their imports.
import { presnyLike } from "./like";
import { dovodMimoPredaja } from "./cenove-vlny";
import { overVlnyPredaja } from "./vlny-predaja.server";
import { cenaTypu } from "./typ-vstupenky";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { clientIp, ipBucket } from "./client-ip.server";
import { zabudni } from "./cache.server";
import { adresaPreHost, hostPoziadavky, siteUrl } from "./site-url.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signOrderAccess, signReturnUrl, verifyOrderAccess } from "./order-access.server";
import { sendTicketsEmail } from "./ticket-mail.server";
import {
  checkCoupon,
  couponErrorMessage,
  releaseCoupon,
  recordRedemption,
  cenyPoKusoch,
} from "./coupons.server";
import { loadSeatPricing } from "./seat-pricing.server";
import { chybaPredajaOnline } from "./stav-terminu";
import { errorMessage } from "./error-message";
import { pocetVstupeniek } from "./plural";
import { branaPodlaId, branyPreZakaznika } from "./payment-gateways/index.server";
import { GATEWAY_IDS, jeBrana, type GatewayId } from "./payment-gateways/types";
import {
  adresaNasehoPdf,
  dopytajCakajuce,
  polozkyFaktury,
  settleOrder,
} from "./order-settlement.server";
import { fakturacnySystem } from "./invoicing/index.server";
import { firemneUdaje } from "./invoicing/types";
import { lehotaPrevodu, nastaveniePrevodu, posliPlatobneUdaje } from "./prevod.server";
import { cenaPostovneho } from "./posta/eph.server";
import { cenaDorucenia, normalizujPsc, prvaChyba, skontrolujDorucenie } from "./posta/postovne";
import { stlpceZdroja } from "./zdroj/zdroj";
import { getRequest } from "@tanstack/react-start/server";
import { ulozSuhlasNewsletter } from "./brevo/odberatelia.server";
import { LANGS, nacitajJazyk, translate } from "./i18n";

/**
 * Súhlas a údaje na spárovanie nákupu s reklamou. Bez súhlasu sa neuloží
 * nič okrem samotného „nie" — ani user-agent, ani cookie.
 */
function stlpceKonverzie(
  suhlas: boolean | undefined,
  k: { fbp?: string | null; ttp?: string | null } | null | undefined,
) {
  if (!suhlas) return { marketing_consent: suhlas === false ? false : null };
  let ua: string | null = null;
  try {
    ua = getRequest()?.headers.get("user-agent")?.slice(0, 400) ?? null;
  } catch {
    ua = null;
  }
  const tvar = /^[A-Za-z0-9._-]{6,200}$/;
  return {
    marketing_consent: true,
    conversion_context: {
      fbp: k?.fbp && tvar.test(k.fbp) ? k.fbp : null,
      ttp: k?.ttp && tvar.test(k.ttp) ? k.ttp : null,
      user_agent: ua,
    },
  };
}

/** Zaráta pokus; pri prekročení limitu vyhodí zrozumiteľnú chybu. */
async function enforceRateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
  message: string,
) {
  const { data: allowed, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  // Pri chybe počítadla radšej požiadavku pustíme, než aby výpadok limitu
  // zastavil predaj — limit je ochrana, nie kritická cesta.
  if (error) {
    console.error("rate limit zlyhal", bucket, error.message);
    return;
  }
  if (allowed === false) throw new Error(message);
}

// Server-side admin check for privileged operations.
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

/** Bežný strop v ticketingu; bráni aj skupovaniu celej sály jednou objednávkou. */
const MAX_TICKETS_PER_ORDER = 20;
/** Koľko nedoplatených objednávok smie jeden e-mail držať naraz. */
const MAX_OPEN_ORDERS_PER_EMAIL = 2;

const CustomerSchema = z.object({
  first_name: z.string().min(1).max(120),
  last_name: z.string().min(1).max(120),
  email: z.string().email(),
  phone: z.string().max(40).optional().nullable(),
});

/**
 * Firemné údaje na faktúru. Všetko nepovinné — kto nekupuje na firmu, nič
 * z toho nevypĺňa a faktúra ide na fyzickú osobu ako doteraz.
 */
const CompanySchema = z.object({
  name: z.string().max(200),
  ico: z.string().max(20).optional().nullable(),
  dic: z.string().max(20).optional().nullable(),
  ic_dph: z.string().max(20).optional().nullable(),
  street: z.string().max(200).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  zip: z.string().max(20).optional().nullable(),
  country: z.string().max(2).optional().nullable(),
});

/**
 * Kam majú vstupenky prísť. Predvolene e-mailom — tak to bolo vždy a tak to
 * zostane pre každého, kto si nič nevyberie.
 *
 * BEZPEČNOSŤ: cena poštovného tu NIE JE. Klient hovorí len „chcem poštou"
 * a adresu; sumu si server prečíta z nastavenia. Inak by stačilo poslať
 * poštovné 0 € a dať si vstupenky poslať zadarmo.
 */
const DeliverySchema = z.object({
  method: z.enum(["email", "posta"]).default("email"),
  name: z.string().max(100).optional().nullable(),
  street: z.string().max(100).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  zip: z.string().max(20).optional().nullable(),
});

// BEZPEČNOSŤ: klient posiela LEN to, ČO kupuje — nikdy za koľko. Cenu aj názov
// položky odvodí server z databázy. Predtým sem chodilo `unit_price` z
// prehliadača a total sa počítal z neho, takže stačilo poslať `unit_price: 0`
// a odísť s platnou vstupenkou zadarmo.
const ItemSchema = z.object({
  ticket_type_id: z.string().uuid().optional().nullable(),
  seat_id: z.string().max(120).optional().nullable(),
  seat_label: z.string().max(200).optional().nullable(),
  is_vip: z.boolean().optional().default(false),
  quantity: z.number().int().positive().max(50).default(1),
  // Menné vstupenky: meno držiteľa pre každý kus položky (v poradí).
  holder_names: z.array(z.string().trim().min(2).max(120)).max(50).optional().nullable(),
});

type PricedItem = {
  ticket_type_id: string | null;
  seat_id: string | null;
  label: string;
  unit_price: number;
  quantity: number;
  is_vip: boolean;
};

/**
 * Koľko kusov daného typu už drží nevypršaná alebo zaplatená objednávka.
 * Počíta sa v rámci TERMÍNU — vypredaná piatková repríza nesmie zavrieť predaj
 * na sobotu.
 */
async function committedQuantity(
  eventDateId: string,
  ticketTypeId: string | null,
): Promise<number> {
  let q = supabaseAdmin
    .from("order_items")
    .select("quantity, orders!inner(event_date_id, status)")
    .eq("orders.event_date_id", eventDateId)
    .in("orders.status", ["pending", "awaiting_payment", "paid"])
    // Predaj z burzy nahrádza už predanú vstupenku — kapacitu nemíňa.
    .neq("orders.channel", "burza");
  // Sedadlá bez typu si kapacitu strážia samy cez `seat_inventory` — do
  // kapacity na státie nepatria. Sedadlo s typom (ZŤP…) však míňa počet kusov
  // toho typu, rovnako ako v `assert_order_capacity`.
  q = ticketTypeId
    ? q.eq("ticket_type_id", ticketTypeId)
    : q.is("ticket_type_id", null).is("seat_id", null);
  const { data } = await q;
  return (data || []).reduce((s, r: { quantity: number }) => s + (r.quantity || 0), 0);
}

// 1) Submit order: create Supabase order + items + seat_inventory reservation.
export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        event_id: z.string().uuid(),
        // Ktorý termín sa kupuje. Bez neho vezmeme najbližší v predaji, aby
        // staršie odkazy a jednodňové podujatia fungovali ako doteraz.
        event_date_id: z.string().uuid().optional(),
        customer: CustomerSchema,
        company: CompanySchema.optional().nullable(),
        items: z.array(ItemSchema).min(1).max(100),
        // Kód zľavového kupónu. Zľavu počíta server — klient posiela len kód.
        coupon_code: z.string().max(40).optional().nullable(),
        // Nákupná relácia, ktorá si sedadlá podržala pri výbere. Bez nej by
        // objednávka narazila na vlastné držanie ako na cudzie a odmietla sa.
        cart_session: z.string().min(6).max(80).optional().nullable(),
        // `transfer` = zákazník zaplatí prevodom na účet. Objednávka vtedy
        // nejde cez bránu: dostane variabilný symbol, lehotu v pracovných
        // dňoch a dokončí ju až spárovanie bankového výpisu.
        payment_method: z.enum(["gateway", "transfer"]).default("gateway"),
        // Doručenie vstupeniek. Chýbajúce = e-mailom, ako doteraz.
        delivery: DeliverySchema.optional().nullable(),
        // Odkiaľ zákazník prišiel. Surové údaje — kanál si určí server.
        // Nepovinné a nikdy nezhodí objednávku: čo nesedí, zahodí sa.
        zdroj: z.unknown().optional().nullable(),
        // Súhlas s marketingovými cookies v čase nákupu. Len s ním server
        // nahlási nákup Meta a TikToku (merania/konverzie.server.ts).
        marketing_suhlas: z.boolean().optional(),
        // Výslovný súhlas s newsletterom (pole pri nákupe je predvolene
        // prázdne). Jazyk určuje, aké presné znenie súhlasu sa uloží.
        newsletter: z.boolean().optional(),
        jazyk: z.enum(LANGS).optional(),
        konverzia: z
          .object({
            fbp: z.string().max(200).nullable().optional(),
            ttp: z.string().max(200).nullable().optional(),
          })
          .optional()
          .nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    // Uvoľní sedadlá po nedokončených objednávkach, aby kontrola kapacity
    // aj rezervácia videli aktuálny stav.
    await supabaseAdmin.rpc("expire_stale_orders");

    // --- Ochrana pred zablokovaním sály ---
    // Rezervácia drží sedadlá 15 minút, takže bez limitu vie skript udržať celú
    // sálu obsadenú donekonečna. Limitujeme podľa IP aj e-mailu — samotný e-mail
    // by útočník menil, samotná IP by potrestala celú firemnú sieť za NAT-om.
    // Brzda na IP sa použije len vtedy, keď adresa vôbec rozlišuje volajúcich.
    // Kým perimeter prepisuje zdrojovú adresu (zistené 8. 10. 2026), bol by
    // z tohto limitu „20 objednávok za hodinu pre celý web" — pri spustení
    // predaja by 21. kupujúci dostal chybu. Strop na e-mail nižšie platí vždy
    // a práve ten rieši opakovaného útočníka.
    const email = data.customer.email.toLowerCase();
    const kluceIp = ipBucket("order:ip:");
    if (kluceIp) {
      await enforceRateLimit(
        kluceIp,
        20,
        3600,
        "Príliš veľa pokusov o objednávku. Skús to prosím o chvíľu.",
      );
    }
    await enforceRateLimit(
      `order:email:${email}`,
      10,
      3600,
      "Z tejto e-mailovej adresy prišlo priveľa objednávok. Skús to prosím neskôr.",
    );

    // Koľko vstupeniek je vôbec rozumné kúpiť naraz.
    const totalQuantity = data.items.reduce((s, it) => s + it.quantity, 0);
    if (totalQuantity > MAX_TICKETS_PER_ORDER) {
      throw new Error(`Naraz sa dá kúpiť najviac ${pocetVstupeniek(MAX_TICKETS_PER_ORDER)}.`);
    }

    // Koľko nedoplatených objednávok smie jeden kupujúci držať súčasne. Bez
    // toho by stačilo objednávať dokola a sedadlá by sa nikdy neuvoľnili.
    const { count: openOrders } = await supabaseAdmin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .ilike("customer_email", presnyLike(email))
      .in("status", ["pending", "awaiting_payment"])
      .gt("expires_at", new Date().toISOString());
    if ((openOrders ?? 0) >= MAX_OPEN_ORDERS_PER_EMAIL) {
      throw new Error(
        "Máš rozpracovanú objednávku, ktorá ešte čaká na platbu. Dokonči ju alebo počkaj, kým vyprší.",
      );
    }

    const { data: event } = await supabaseAdmin
      .from("events")
      .select(
        "id, status, base_price, vip_price, total_tickets, venue_layout_id, max_tickets_per_person, currency, menne_vstupenky",
      )
      .eq("id", data.event_id)
      .maybeSingle();
    if (!event) throw new Error("Podujatie sa nenašlo");
    if (event.status !== "published") throw new Error("Podujatie nie je v predaji");
    // Mena objednávky = mena podujatia; ceny v `ticket_types` sú v nej zadané.
    const mena = (event as { currency?: string | null }).currency || "EUR";

    // Strop na osobu za celé podujatie. Globálny limit na objednávku sám
    // nebráni tomu, aby si niekto kúpil dvadsať, zaplatil a hneď ďalších
    // dvadsať — pri vypredanom koncerte je to cesta k prekupníkom.
    if (event.max_tickets_per_person) {
      // Zámerne dva dotazy namiesto vnoreného filtra — ten sa v PostgREST
      // správa inak, než sa na prvý pohľad zdá, a limit, ktorý ticho nefunguje,
      // je horší než žiadny.
      const { data: mojeObjednavky } = await supabaseAdmin
        .from("orders")
        .select("id")
        .eq("event_id", data.event_id)
        .ilike("customer_email", presnyLike(email))
        .in("status", ["pending", "awaiting_payment", "paid"]);
      const ids = (mojeObjednavky || []).map((o) => o.id);
      let doteraz = 0;
      if (ids.length > 0) {
        const { data: uzKupene } = await supabaseAdmin
          .from("order_items")
          .select("quantity")
          .in("order_id", ids);
        doteraz = (uzKupene || []).reduce((s, r) => s + (r.quantity || 0), 0);
      }
      if (doteraz + totalQuantity > event.max_tickets_per_person) {
        const zostava = Math.max(0, event.max_tickets_per_person - doteraz);
        throw new Error(
          zostava > 0
            ? `Na toto podujatie si môže jeden človek kúpiť najviac ${pocetVstupeniek(event.max_tickets_per_person)}. Zostáva ti ${zostava}.`
            : `Na toto podujatie si už kúpil maximum ${pocetVstupeniek(event.max_tickets_per_person)}.`,
        );
      }
    }

    // --- Termín ---
    // Kupuje sa vždy konkrétny termín. Ten určuje obsadenosť sedadiel aj
    // kapacitu, takže si ho server overí sám — klient ho nesmie „prehodiť"
    // na cudzie podujatie.
    const today = new Date().toISOString().slice(0, 10);
    let eventDate: { id: string; total_tickets: number | null };
    if (data.event_date_id) {
      const { data: row } = await supabaseAdmin
        .from("event_dates")
        .select("id, event_id, status, total_tickets, event_date")
        .eq("id", data.event_date_id)
        .maybeSingle();
      if (!row || row.event_id !== data.event_id) throw new Error("Termín sa nenašiel");
      const mimoPredaja = chybaPredajaOnline(row.status);
      if (mimoPredaja) throw new Error(mimoPredaja);
      if (row.event_date < today) throw new Error("Tento termín už prebehol");
      eventDate = { id: row.id, total_tickets: row.total_tickets };
    } else {
      const { data: rows } = await supabaseAdmin
        .from("event_dates")
        .select("id, total_tickets, event_date, event_time")
        .eq("event_id", data.event_id)
        .eq("status", "on_sale")
        .gte("event_date", today)
        .order("event_date", { ascending: true })
        .order("event_time", { ascending: true })
        .limit(1);
      const nearest = rows?.[0];
      if (!nearest) throw new Error("Podujatie nemá žiadny termín v predaji");
      eventDate = { id: nearest.id, total_tickets: nearest.total_tickets };
    }

    const { data: ticketTypes } = await supabaseAdmin
      .from("ticket_types")
      .select(
        "id, name, price, quantity, sale_from, sale_to, discount_pct, discount_amount, for_seats, poradie_vlny",
      )
      .eq("event_id", data.event_id);
    const typeById = new Map((ticketTypes || []).map((t) => [t.id, t]));

    const basePrice = Number(event.base_price ?? 0);
    const vipPrice = event.vip_price === null ? basePrice : Number(event.vip_price);

    // Cenu sedadla určuje jeho zóna v rozložení sály, nie klient. Spoločné
    // ocenenie s pokladňou je v `seat-pricing.server.ts`.
    const pricing = await loadSeatPricing({
      eventId: data.event_id,
      venueLayoutId: event.venue_layout_id,
      basePrice,
      vipPrice,
    });

    // Miesto musí v sále naozaj existovať — inak by sa dalo predať sedadlo,
    // ktoré na mape nie je, alebo miesto plochy nad jej kapacitu.
    for (const it of data.items) {
      if (it.seat_id && !pricing.existuje(it.seat_id)) {
        throw new Error("Vybrané miesto v sále neexistuje. Obnov stránku a vyber ho znova.");
      }
    }

    // --- Ocenenie na serveri ---
    const priced: PricedItem[] = data.items.map((it) => {
      if (it.ticket_type_id) {
        const tt = typeById.get(it.ticket_type_id);
        if (!tt) throw new Error("Neplatný typ vstupenky");
        // Cenová vlna: mimo svojho okna sa typ nepredáva (ani starým odkazom).
        const mimo = dovodMimoPredaja(tt);
        if (mimo) throw new Error(mimo);
        // Typ pri sedadle (ZŤP, dôchodca…) len keď ho organizátor povolil —
        // inak by si kupujúci k VIP sedadlu poslal najlacnejší typ.
        if (it.seat_id && !tt.for_seats) {
          throw new Error(`Typ „${tt.name}“ sa pri sedadlách nepredáva.`);
        }
        // Percento sa počíta z ceny sedadla (jeho zóny), bez sedadla zo
        // základnej ceny podujatia. Spoločné s zobrazením: `cenaTypu`.
        const zaklad = it.seat_id ? pricing.priceFor(it.seat_id) : basePrice;
        return {
          ticket_type_id: tt.id,
          seat_id: it.seat_id || null,
          label: it.seat_id ? `${it.seat_label || it.seat_id} · ${tt.name}` : tt.name,
          unit_price: cenaTypu(tt, zaklad),
          quantity: it.seat_id ? 1 : it.quantity,
          is_vip: it.seat_id ? pricing.isVip(it.seat_id) : false,
        };
      }
      if (it.seat_id) {
        // Zónu aj cenu si server zisťuje sám z rozloženia sály. Príznak od
        // klienta sa ignoruje — inak by si kupujúci označil VIP sedadlo za
        // obyčajné a zaplatil základnú cenu.
        const vip = pricing.isVip(it.seat_id);
        return {
          ticket_type_id: null,
          seat_id: it.seat_id,
          label: it.seat_label || it.seat_id,
          unit_price: pricing.priceFor(it.seat_id),
          quantity: 1,
          is_vip: vip,
        };
      }
      return {
        ticket_type_id: null,
        seat_id: null,
        label: "Vstupenka",
        unit_price: basePrice,
        quantity: it.quantity,
        is_vip: false,
      };
    });

    if (priced.some((p) => p.unit_price <= 0)) {
      throw new Error("Podujatie nemá nastavenú cenu vstupenky");
    }

    // Menné vstupenky: pri takom podujatí musí mať každý kus meno držiteľa.
    // Meno ide na vstupenku a skener ho ukáže pri vstupe (proti priekupníkom).
    if (event.menne_vstupenky) {
      data.items.forEach((it, i) => {
        const mena = it.holder_names ?? [];
        if (mena.length !== priced[i].quantity) {
          throw new Error(
            "Na toto podujatie sú vstupenky menné — vyplňte meno pri každej vstupenke.",
          );
        }
      });
    }

    // Dynamická cena: z radu vĺn sa predáva len aktuálna (najlacnejšia nevypredaná).
    await overVlnyPredaja(
      eventDate.id,
      ticketTypes || [],
      priced.map((p) => p.ticket_type_id).filter(Boolean) as string[],
    );

    // --- Rýchla kontrola kapacity pre položky bez sedadla ---
    // Sedadlové položky si kapacitu strážia samy (jedno sedadlo = jeden riadok).
    // POZOR: toto je len zdvorilá kontrola vopred, aby zákazník dostal zrozumiteľnú
    // hlášku skôr, než mu vznikne objednávka. Záväzné slovo má `assert_order_capacity`
    // nižšie — tá kontrola je atómická a rozhodne aj dvoch súbežných kupujúcich.
    // Sedadlo s typom (ZŤP…) míňa aj počet kusov typu; sedadlo bez typu nie.
    const seatless = priced.filter((p) => !p.seat_id || p.ticket_type_id);
    const byType = new Map<string | null, number>();
    for (const p of seatless) {
      byType.set(p.ticket_type_id, (byType.get(p.ticket_type_id) || 0) + p.quantity);
    }
    for (const [typeId, requested] of byType) {
      // Kapacita termínu má prednosť pred kapacitou podujatia — matiné môže mať
      // otvorený menší sektor než večerné predstavenie.
      const capacity = typeId
        ? Number(typeById.get(typeId)?.quantity ?? 0)
        : Number(eventDate.total_tickets ?? event.total_tickets ?? 0);
      if (capacity <= 0) continue; // 0 = kapacita nie je nastavená, nelimitujeme
      const taken = await committedQuantity(eventDate.id, typeId);
      if (taken + requested > capacity) {
        const left = Math.max(0, capacity - taken);
        throw new Error(
          left === 0
            ? "Vstupenky sú vypredané."
            : `K dispozícii je už len ${left} ks. Uprav prosím počet.`,
        );
      }
    }

    // --- Doručenie ---
    // Rieši sa skôr než kupón: keby adresa neprešla až po uplatnení kupónu,
    // museli by sme použitie vracať. Takto sa chybná objednávka zastaví skôr,
    // než sa niečoho dotkne.
    const sposobDorucenia = data.delivery?.method === "posta" ? "posta" : "email";
    let poplatokDorucenia = 0;
    let adresaDorucenia: {
      delivery_name: string | null;
      delivery_street: string | null;
      delivery_city: string | null;
      delivery_zip: string | null;
      delivery_country: string | null;
    } = {
      delivery_name: null,
      delivery_street: null,
      delivery_city: null,
      delivery_zip: null,
      delivery_country: null,
    };

    if (sposobDorucenia === "posta") {
      // Cenu určuje nastavenie, nie klient. Keď nie je nastavená, doručovanie
      // poštou nie je spustené a objednávka sa nemá prijať — aj keby si
      // niekto poslal `method: "posta"` ručne.
      const cena = await cenaPostovneho();
      if (!cena) {
        throw new Error("Doručenie poštou nie je momentálne dostupné. Vstupenky pošleme e-mailom.");
      }
      const chyby = skontrolujDorucenie("posta", {
        meno: data.delivery?.name,
        ulica: data.delivery?.street,
        mesto: data.delivery?.city,
        psc: data.delivery?.zip,
        krajina: "SK",
      });
      const chyba = prvaChyba(chyby);
      if (chyba) throw new Error(chyba);

      poplatokDorucenia = cenaDorucenia("posta", cena);
      adresaDorucenia = {
        delivery_name: data.delivery!.name!.trim(),
        delivery_street: data.delivery!.street!.trim(),
        delivery_city: data.delivery!.city!.trim(),
        delivery_zip: normalizujPsc(data.delivery!.zip),
        delivery_country: "SK",
      };
    }

    const subtotal = priced.reduce((s, it) => s + it.unit_price * it.quantity, 0);

    // --- Zľavový kupón ---
    // Uplatňuje ho server: klient pošle iba kód, sumu ani percento nie.
    // `claim: true` zároveň zvýši počítadlo použití v tej istej transakcii,
    // takže dvaja súbežní kupujúci nemôžu minúť to isté posledné použitie.
    // Keď objednávka ďalej neprejde, použitie vrátime cez `releaseCoupon`.
    let couponId: string | null = null;
    let discount = 0;
    if (data.coupon_code?.trim()) {
      const result = await checkCoupon({
        code: data.coupon_code,
        eventId: data.event_id,
        amount: subtotal,
        email,
        claim: true,
        unitPrices: cenyPoKusoch(priced),
      });
      if (!result.ok) throw new Error(couponErrorMessage(result.error));
      couponId = result.coupon_id;
      discount = result.discount;
    }

    // Poštovné sa pripočítava až po zľave. Kupón je na vstupenky — keby sa
    // počítal zo sumy s poštovným, zľava by nám uhrádzala dopravu.
    const total = Math.round((subtotal - discount + poplatokDorucenia) * 100) / 100;

    // --- Platba prevodom ---
    // Drží sedadlá dni, nie minúty, takže sa kontroluje, či je kanál vôbec
    // zapnutý a či ho prevádzkovateľ povolil aj pri sedadlových podujatiach.
    const naPrevod = data.payment_method === "transfer";
    const prevod = naPrevod ? await nastaveniePrevodu() : null;
    if (naPrevod) {
      if (!prevod?.enabled) {
        if (couponId) await releaseCoupon(couponId, discount);
        throw new Error("Platba prevodom nie je momentálne dostupná. Zvoľ prosím platbu kartou.");
      }
      if (!prevod.povolenePriSedadlach && priced.some((p) => p.seat_id)) {
        if (couponId) await releaseCoupon(couponId, discount);
        throw new Error(
          "Pri podujatiach s výberom sedadiel sa platí kartou — miesta sa nedajú držať niekoľko dní.",
        );
      }
    }

    const expiresAt =
      naPrevod && prevod
        ? await lehotaPrevodu(prevod)
        : new Date(Date.now() + 15 * 60_000).toISOString();

    // Variabilný symbol treba hneď — zákazník ho dostane v e-maile a bez neho
    // sa platba nedá spárovať. Pri bráne ho prideľuje až `startPaymentForOrder`.
    let prevodVs: number | null = null;
    if (naPrevod) {
      const { data: cislo } = await supabaseAdmin.rpc("next_payment_ref");
      prevodVs = cislo != null ? Number(cislo) : null;
    }

    const { data: order, error: orderErr } = await supabaseAdmin
      .from("orders")
      .insert({
        event_id: data.event_id,
        event_date_id: eventDate.id,
        customer_name: `${data.customer.first_name} ${data.customer.last_name}`.trim(),
        customer_email: data.customer.email,
        customer_phone: data.customer.phone || null,
        customer_company: data.company?.name?.trim() || null,
        customer_ico: data.company?.ico?.trim() || null,
        customer_dic: data.company?.dic?.trim() || null,
        customer_ic_dph: data.company?.ic_dph?.trim() || null,
        customer_street: data.company?.street?.trim() || null,
        customer_city: data.company?.city?.trim() || null,
        customer_zip: data.company?.zip?.trim() || null,
        customer_country: data.company?.country?.trim()?.toUpperCase() || null,
        total_amount: total,
        discount_amount: discount,
        delivery_method: sposobDorucenia,
        delivery_fee: poplatokDorucenia,
        ...adresaDorucenia,
        coupon_id: couponId,
        promo_code: couponId ? data.coupon_code!.trim().toUpperCase() : null,
        currency: mena,
        // Pri prevode niet na čo čakať u brány — objednávka rovno čaká na peniaze.
        status: naPrevod ? "awaiting_payment" : "pending",
        payment_method: naPrevod ? "transfer" : undefined,
        payment_provider: naPrevod ? "prevod" : undefined,
        payment_vs: prevodVs,
        transfer_due_at: naPrevod ? expiresAt : null,
        expires_at: expiresAt,
        ...stlpceZdroja(data.zdroj),
        ...stlpceKonverzie(data.marketing_suhlas, data.konverzia),
        newsletter_consent: data.newsletter === true,
      })
      .select()
      .single();
    if (orderErr || !order) {
      if (couponId) await releaseCoupon(couponId, discount);
      throw new Error(orderErr?.message || "Nepodarilo sa vytvoriť objednávku");
    }

    const { error: itemsErr } = await supabaseAdmin.from("order_items").insert(
      priced.map((it, i) => ({
        order_id: order.id,
        ticket_type_id: it.ticket_type_id,
        seat_id: it.seat_id,
        label: it.label,
        unit_price: it.unit_price,
        quantity: it.quantity,
        mena_drzitelov: event.menne_vstupenky ? (data.items[i].holder_names ?? null) : null,
      })),
    );
    if (itemsErr) {
      if (couponId) await releaseCoupon(couponId, discount);
      throw new Error(itemsErr.message);
    }

    // --- Záväzná kontrola kapacity ---
    // Až tu, keď sú položky zapísané, vie databáza pod zámkom termínu povedať,
    // či sa objednávka ešte zmestí. Pri dvoch súbežných kupujúcich prejde tá
    // staršia a druhá sa dozvie, koľko naozaj zostalo.
    const { error: capErr } = await supabaseAdmin.rpc("assert_order_capacity", {
      p_order_id: order.id,
    });
    if (capErr) {
      await supabaseAdmin.from("order_items").delete().eq("order_id", order.id);
      await supabaseAdmin.from("orders").delete().eq("id", order.id);
      if (couponId) await releaseCoupon(couponId, discount);
      const zostava = capErr.message?.match(/CAPACITY_EXCEEDED:(\d+)/)?.[1];
      throw new Error(
        zostava && Number(zostava) > 0
          ? `K dispozícii je už len ${zostava} ks. Uprav prosím počet.`
          : "Vstupenky sú vypredané.",
      );
    }

    // Rezervácia sedadiel je jeden atómický príkaz v databáze (reserve_seats).
    // Kontrola obsadenosti a zápis sa už nedajú rozdeliť, takže dvaja súbežní
    // kupujúci nemôžu dostať to isté sedadlo.
    const seats = priced.filter((p) => p.seat_id);
    if (seats.length > 0) {
      const { error: seatErr } = await supabaseAdmin.rpc("reserve_seats", {
        p_event_id: data.event_id,
        p_event_date_id: eventDate.id,
        p_order_id: order.id,
        p_reserved_until: expiresAt,
        p_seats: seats.map((s) => ({
          seat_id: s.seat_id,
          label: s.label,
          price: s.unit_price,
          is_vip: s.is_vip,
        })),
        p_session: data.cart_session ?? null,
      });
      // Mapa sedadiel sa dve sekundy pamätá — po skutočnej rezervácii ju
      // zahodíme, nech ďalší kupujúci nevidí sedadlo, ktoré už niekto drží.
      zabudni(`dostupnost:${eventDate.id}`);
      if (seatErr) {
        // Objednávka ostala bez sedadiel — zmažeme ju, nech nezavadzia.
        await supabaseAdmin.from("order_items").delete().eq("order_id", order.id);
        await supabaseAdmin.from("orders").delete().eq("id", order.id);
        if (couponId) await releaseCoupon(couponId, discount);
        throw new Error(
          seatErr.message?.includes("SEATS_TAKEN")
            ? "Niektoré sedadlá si medzitým vzal iný kupujúci. Vyber prosím iné."
            : seatErr.message,
        );
      }
    }

    // Uplatnenie zapisujeme až keď je objednávka kompletná — z týchto riadkov
    // sa počíta limit na e-mail aj prehľad využitia kupónu.
    if (couponId) {
      await recordRedemption({ couponId, orderId: order.id, email, discount });
    }

    // Platobné údaje odchádzajú až keď je objednávka kompletná — inak by
    // zákazník dostal variabilný symbol k objednávke, ktorá sa ešte mohla
    // rozpadnúť na kapacite alebo sedadlách.
    if (naPrevod && prevod) {
      await posliPlatobneUdaje(order.id);
    }

    // Súhlas s newsletterom — až pri kompletnej objednávke. Zlyhanie zápisu
    // nesmie zhodiť nákup; súhlas sa vtedy radšej neuloží, než by zákazník
    // prišiel o vstupenky.
    if (data.newsletter === true) {
      try {
        await ulozSuhlasNewsletter({
          email: data.customer.email,
          first_name: data.customer.first_name.trim() || null,
          last_name: data.customer.last_name.trim() || null,
          consent_text: await nacitajJazyk(data.jazyk ?? "sk").then(
            () => translate(data.jazyk ?? "sk", "checkout.newsletterSuhlas"),
            () => translate(data.jazyk ?? "sk", "checkout.newsletterSuhlas"),
          ),
          orderId: order.id,
        });
      } catch (e) {
        console.error("Súhlas s newsletterom sa nepodarilo uložiť", order.id, e);
      }
    }

    return {
      order_id: order.id,
      total_amount: total,
      discount_amount: discount,
      // Pri prevode ich checkout ukáže rovno na stránke — e-mail sa môže
      // stratiť v spame a bez variabilného symbolu je platba nespárovateľná.
      transfer:
        naPrevod && prevod
          ? {
              iban: prevod.iban,
              holder: prevod.majitel,
              bank_name: prevod.banka,
              variable_symbol: prevodVs != null ? String(prevodVs).padStart(10, "0") : null,
              amount: total,
              currency: mena,
              due_at: expiresAt,
            }
          : null,
    };
  });

// 2) Založenie platby pre existujúcu objednávku — cez ktorúkoľvek bránu.
export const startPaymentForOrder = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        order_id: z.string().uuid(),
        // Zo zoznamu brán, nie ručne: pri `comgate` to inak zod odmietol ešte
        // pred handlerom, takže v logu nebola ani stopa a zákazníkovi sa po
        // kliknutí na Zaplatiť nestalo nič.
        provider: z.enum(GATEWAY_IDS as unknown as [GatewayId, ...GatewayId[]]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", data.order_id)
      .single();
    if (error || !order) throw new Error("Objednávka sa nenašla");
    if (order.status !== "pending" && order.status !== "awaiting_payment") {
      throw new Error(`Objednávka má stav ${order.status}, nedá sa znovu zaplatiť`);
    }

    const { brany, predvolena } = await branyPreZakaznika();
    // Zákazník si môže vybrať len z brán, ktoré sú naozaj v ponuke — inak by
    // sa dalo podstrčiť id vypnutej brány.
    const brana = data.provider ? brany.find((b) => b.id === data.provider) || null : predvolena;
    if (!brana) {
      throw new Error(
        data.provider
          ? `Brána ${data.provider} nie je v ponuke — buď nemá prístupy, alebo je v admine vypnutá.`
          : "Nie je zapnutá ani jedna platobná brána. Pozri Systém → Integrácie.",
      );
    }
    // Rozrobenú platbu tej istej brány netreba zakladať znovu. Pri zmene brány
    // áno — každá si drží vlastný identifikátor.
    if (
      order.payment_url &&
      order.status === "awaiting_payment" &&
      order.payment_provider === brana.id
    ) {
      return {
        payment_url: order.payment_url,
        payment_id: order.payment_ref,
        provider: brana.id,
      };
    }

    // Prepnutie brány nesmie nechať dva živé odkazy na zaplatenie tej istej
    // objednávky — zákazník by mohol zaplatiť oba.
    // `jeBrana` tu nie je formalita: `prevod` je tiež poskytovateľ platby, ale
    // žiadny zámer u brány nemá, takže niet čo rušiť.
    if (
      jeBrana(order.payment_provider) &&
      order.payment_ref &&
      order.payment_provider !== brana.id
    ) {
      await zrusPredoslyZamer(order.id, order.payment_provider, order.payment_ref);
    }

    const { data: items } = await supabaseAdmin
      .from("order_items")
      .select("*")
      .eq("order_id", order.id);

    const origin = siteUrl();
    // Zákazník sa po zaplatení vráti na doménu, z ktorej nakupoval
    // (maxiticket.sk ostane maxiticket.sk). Notifikácia o zaplatení ide
    // vždy na hlavnú adresu. GP webpay a tatrapay+ majú návratovú adresu
    // zaregistrovanú v portáli banky, tie ostávajú na hlavnej adrese.
    const navratOrigin =
      brana.id === "gpwebpay" || brana.id === "tatrapayplus"
        ? origin
        : await adresaPreHost(hostPoziadavky(getRequest()?.headers)).catch(() => origin);
    // GP webpay chce číselné ORDERNUMBER, ktoré sa nesmie opakovať, tatrapay+
    // číselný variabilný symbol. UUID objednávky ani jedno nespĺňa, preto
    // sekvencia v databáze.
    const { data: cislo, error: cisloErr } = await supabaseAdmin.rpc("next_payment_ref");
    if (cisloErr || !cislo) throw new Error("Nepodarilo sa prideliť číslo platby");
    const reference = String(cislo);

    // Starý symbol si objednávka ponechá. Zákazník mohol medzitým odoslať
    // prevod so symbolom, ktorý mu prišiel v e-maile; bez tohto by platba
    // dorazila s VS, ktorý už nepatrí nikomu.
    if (order.payment_vs && Number(order.payment_vs) !== Number(cislo)) {
      const predosle = [...(order.previous_vs ?? []), Number(order.payment_vs)];
      await supabaseAdmin
        .from("orders")
        .update({ previous_vs: [...new Set(predosle)] })
        .eq("id", order.id);
    }

    let result;
    try {
      result = await brana.start({
        orderId: order.id,
        reference,
        amount: Number(order.total_amount),
        currency: order.currency || "EUR",
        description: `Vstupenky ${reference}`,
        customer: {
          firstName: (order.customer_name || "").split(" ")[0] || "",
          lastName: (order.customer_name || "").split(" ").slice(1).join(" ") || "",
          email: order.customer_email || "",
          phone: order.customer_phone || "",
        },
        items: (items || []).map((it) => ({
          name: it.label,
          unitPrice: Number(it.unit_price),
          quantity: it.quantity || 1,
        })),
        returnUrl: navratovaAdresa(brana.id, navratOrigin, order.id),
        notifyUrl: `${origin}/api/public/payments/${brana.id}/webhook?orderId=${order.id}`,
        // Bránam ide IP platiteľa (používajú ju na vyhodnocovanie rizika).
        // Kým perimeter prepisuje zdrojovú adresu, dostanú `192.168.1.1` —
        // nie je to chyba tohto kódu, ale stojí to za opravu perimetra.
        clientIp: clientIp(),
        lang: "sk",
      });
    } catch (e) {
      await supabaseAdmin.from("payment_logs").insert({
        order_id: order.id,
        provider: brana.id,
        endpoint: "start",
        request_payload: { order_id: order.id, reference },
        status: "error",
        error_message: errorMessage(e),
      });
      throw e;
    }

    await supabaseAdmin.from("payment_logs").insert({
      order_id: order.id,
      provider: brana.id,
      endpoint: "start",
      request_payload: { order_id: order.id, reference, total: order.total_amount },
      response_payload: result.raw,
      status: "ok",
    });

    await supabaseAdmin
      .from("orders")
      .update({
        payment_provider: brana.id,
        payment_ref: result.providerRef,
        payment_url: result.redirectUrl,
        payment_vs: Number(reference),
        // GoPay vetva zapisuje aj staré stĺpce, nech admin prehľad a refundy
        // fungujú na rozrobených objednávkach rovnako ako doteraz.
        ...(brana.id === "gopay"
          ? { gopay_payment_id: result.providerRef, gopay_payment_url: result.redirectUrl }
          : {}),
        status: "awaiting_payment",
      })
      .eq("id", order.id);

    await supabaseAdmin.from("payments").insert({
      order_id: order.id,
      provider: brana.id,
      provider_payment_id: result.providerRef,
      amount: order.total_amount,
      currency: order.currency || "EUR",
      status: "pending",
      raw_response: result.raw,
    });

    return {
      payment_url: result.redirectUrl,
      payment_id: result.providerRef,
      provider: brana.id,
    };
  });

/**
 * Zruší rozrobený zámer u predošlej brány. Keď to brána nevie (GP webpay),
 * odkaz zostane u nej použiteľný — preto sa to zapíše, nech je pri prípadnej
 * dvojitej platbe jasné, odkiaľ sa vzala.
 */
async function zrusPredoslyZamer(
  orderId: string,
  // `GatewayId` a nie ručný zoznam: pri pridaní brány sa tu inak zabudne.
  provider: GatewayId,
  ref: string,
): Promise<void> {
  let zruseny = false;
  try {
    const brana = branaPodlaId(provider);
    zruseny = brana.zrus ? await brana.zrus(ref) : false;
  } catch (e) {
    console.error("Zrušenie predošlého zámeru zlyhalo", orderId, provider, ref, errorMessage(e));
  }

  await supabaseAdmin
    .from("payments")
    .update({ status: "cancelled" })
    .eq("order_id", orderId)
    .eq("provider", provider)
    .eq("provider_payment_id", ref)
    .eq("status", "pending");

  await supabaseAdmin.from("payment_logs").insert({
    order_id: orderId,
    provider,
    endpoint: `zrusenie_zameru:${ref}`,
    status: zruseny ? "ok" : "error",
    error_message: zruseny
      ? null
      : "Brána zrušenie nepodporuje — starý odkaz na zaplatenie môže zostať funkčný.",
  });
}

/**
 * Kam sa má zákazník vrátiť. GP webpay adresy s parametrami blokuje, preto
 * dostane holú cestu a objednávku si nesie v poli MD.
 */
function navratovaAdresa(brana: string, origin: string, orderId: string): string {
  if (brana === "gpwebpay") return `${origin}/api/public/payments/gpwebpay/return`;
  if (brana === "tatrapayplus") {
    return `${origin}/api/public/payments/tatrapayplus/return?orderId=${orderId}&s=${signReturnUrl(orderId)}`;
  }
  return `${origin}/checkout/return?orderId=${orderId}&t=${signOrderAccess(orderId)}`;
}

/** Brány, ktoré sa dajú zákazníkovi ponúknuť. Bez tajomstiev — ide na klienta. */
export const listPaymentGateways = createServerFn({ method: "POST" }).handler(async () => {
  const { brany, predvolena } = await branyPreZakaznika();
  const prevod = await nastaveniePrevodu();
  return {
    gateways: brany.map((b) => ({ id: b.id, label: b.label, hint: b.hint })),
    default: predvolena?.id ?? null,
    // Prevod nie je brána, preto je zvlášť. Klient sa nedozvie IBAN ani
    // nastavenie — len to, či si ho môže vybrať a za akých podmienok.
    transfer: prevod.enabled
      ? {
          label: "Prevodom na účet",
          hint: "Platobné údaje pošleme e-mailom, vstupenky prídu po pripísaní platby.",
          seatedAllowed: prevod.povolenePriSedadlach,
        }
      : null,
  };
});

/**
 * Platobné údaje k objednávke na prevod.
 *
 * Vracia **iba** to, čo zákazník potrebuje na zadanie príkazu — žiadne meno,
 * e-mail ani telefón. Prístup k PII vyžaduje podpísaný token (`getOrderSummary`)
 * a tu by bol zbytočný: IBAN a variabilný symbol nie sú tajomstvo, sú to údaje,
 * ktoré aj tak odchádzajú e-mailom.
 */
export const getTransferDetails = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ order_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, status, payment_method, payment_vs, total_amount, currency, transfer_due_at")
      .eq("id", data.order_id)
      .maybeSingle();
    if (!order || order.payment_method !== "transfer") return null;

    const prevod = await nastaveniePrevodu();
    return {
      status: order.status,
      iban: prevod.iban,
      holder: prevod.majitel,
      bank_name: prevod.banka,
      variable_symbol: order.payment_vs ? String(order.payment_vs).padStart(10, "0") : null,
      amount: Number(order.total_amount),
      currency: order.currency || "EUR",
      due_at: order.transfer_due_at,
    };
  });

// Vnútorný pomocník — doúčtovanie žije v order-settlement.server.ts, aby ho
// vedeli použiť aj návratové routy jednotlivých brán.
async function settleOrderIfPaid(orderId: string) {
  return settleOrder(orderId);
}

export const settleGoPayOrder = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ order_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    return settleOrderIfPaid(data.order_id);
  });

/**
 * Dopýta sa brány na objednávky, ktoré zostali visieť v `awaiting_payment`.
 *
 * Ani GP webpay, ani tatrapay+ nemajú webhook — výsledok chodí len návratom
 * zákazníka. Kto po zaplatení zavrie prehliadač, ostal by bez vstupeniek.
 * Toto je záchranná sieť; patrí do cronu.
 */
export const reconcilePendingPayments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ max_age_hours: z.number().min(1).max(168).default(48) }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    // Sken púšťa dopyty do banky pre desiatky objednávok — nesmie to vedieť
    // spustiť ktokoľvek. Z cronu sa volá cez /api/public/payments/reconcile
    // s tajomstvom v hlavičke.
    const { data: role } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Forbidden: vyžaduje sa rola admin");
    return dopytajCakajuce(data.max_age_hours);
  });

// Read shape for /checkout/return and /checkout/success.
// SECURITY: personal data (customer name/email/phone) is only returned when the
// caller presents a valid per-order access token (issued in the GoPay return
// URL). Without it we still return the event/items/tickets so the QR renders,
// but strip PII — so a stranger who only knows the order id can't harvest it.
const VEREJNE_POLIA_OBJEDNAVKY = new Set([
  "id",
  "status",
  "event_id",
  "event_date_id",
  "total_amount",
  "currency",
  "created_at",
  "paid_at",
  "expires_at",
  "payment_method",
]);

export const getOrderSummary = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ order_id: z.string().uuid(), access_token: z.string().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", data.order_id)
      .single();
    if (error || !order) return { order: null, items: [], tickets: [], event: null };
    const [{ data: items }, { data: tickets }, { data: event }, { data: eventDate }] =
      await Promise.all([
        supabaseAdmin.from("order_items").select("*").eq("order_id", order.id),
        // BEZPEČNOSŤ: nie select("*") — vstupenka nesie aj `qr_token` a stopy po
        // skenovaní. Stránka potrebuje len týchto šesť polí.
        supabaseAdmin
          .from("tickets")
          .select("id, order_id, event_id, seat_label, qr_code, issued_at")
          .eq("order_id", order.id),
        // BEZPEČNOSŤ: nie select("*") — ten by kupujúcemu poslal aj `scanner_token`,
        // teda tajomstvo, ktorým sa autorizuje označovanie vstupeniek za použité.
        supabaseAdmin
          .from("events")
          .select("id, title, category, event_date, event_time, venue, city, address, image_url")
          .eq("id", order.event_id)
          .maybeSingle(),
        supabaseAdmin
          .from("event_dates")
          .select("event_date, event_time")
          .eq("id", order.event_date_id)
          .maybeSingle(),
      ]);

    // Zákazník musí vidieť termín, ktorý si kúpil — `events.event_date` je len
    // najbližší termín podujatia a po pridaní reprízy by ukázal iný deň.
    const eventForOrder =
      event && eventDate
        ? { ...event, event_date: eventDate.event_date, event_time: eventDate.event_time }
        : event;

    const authorized = verifyOrderAccess(order.id, data.access_token);
    // Bez tokenu len stav a suma. Predtým sa strippovalo len meno, e-mail a
    // telefón — adresa doručenia, firemné údaje, odkaz na PDF faktúry či
    // kupón išli von každému, kto poznal id objednávky.
    const safeOrder = authorized
      ? order
      : (Object.fromEntries(
          Object.entries(order).map(([k, v]) => [k, VEREJNE_POLIA_OBJEDNAVKY.has(k) ? v : null]),
        ) as typeof order);

    // BEZPEČNOSŤ: QR kód je to, čím sa vchádza na podujatie — je teda cennejší
    // než meno kupujúceho a nesmie visieť len na uhádnutí `order_id`. Bez
    // podpísaného tokenu vraciame zhrnutie bez vstupeniek. Obe legitímne cesty
    // token nesú: návrat z GoPay aj odkaz v potvrdzovacom e-maile.
    return {
      order: safeOrder,
      items: items || [],
      tickets: authorized ? tickets || [] : [],
      event: eventForOrder || null,
    };
  });

// Admin: re-issue invoice manually
export const reissueInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        order_id: z.string().uuid(),
        /** Admin potvrdil, že pôvodnú faktúru stornoval vo fakturačnom systéme. */
        povodna_stornovana: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", data.order_id)
      .single();
    if (!order) throw new Error("Objednávka sa nenašla");
    // Druhá faktúra k tej istej objednávke je duplicitný daňový doklad.
    // Pustíme ju len vtedy, keď admin potvrdí, že pôvodnú stornoval.
    if (order.superfaktura_invoice_id && !data.povodna_stornovana) {
      throw new Error(
        `FAKTURA_EXISTUJE: K objednávke už patrí faktúra ${order.superfaktura_invoice_number ?? order.superfaktura_invoice_id}. ` +
          "Novú vystav až po jej stornovaní (dobropise) vo fakturačnom systéme.",
      );
    }
    // Rovnaká cesta ako pri doúčtovaní: systém podľa nastavenia a sadzba
    // podľa podujatia, nie natvrdo SuperFaktúra a 20 %.
    const system = await fakturacnySystem();
    if (!system) {
      throw new Error(
        "Nie je nastavený fakturačný systém. Doplň prístupy v Systém → Integrácie, sekcia Fakturácia.",
      );
    }
    const result = await system.vystav({
      orderId: order.id,
      variableSymbol: order.payment_vs
        ? String(order.payment_vs)
        : order.id.slice(0, 8).toUpperCase(),
      customer: {
        name: order.customer_name || "Zákazník",
        email: order.customer_email || "",
        phone: order.customer_phone || undefined,

        company: firemneUdaje(order),
      },
      // Tie isté položky ako pri doúčtovaní — vrátane poštovného a zľavy.
      items: await polozkyFaktury(order),
      paymentType: "card",
    });
    await supabaseAdmin
      .from("orders")
      .update({
        invoice_provider: system.id,
        superfaktura_invoice_id: result.invoice_id,
        superfaktura_invoice_number: result.invoice_number,
        superfaktura_invoice_pdf_url: result.pdf_url || adresaNasehoPdf(order.id),
      })
      .eq("id", order.id);
    await supabaseAdmin.from("superfaktura_logs").insert({
      order_id: order.id,
      invoice_id: result.invoice_id,
      endpoint: order.superfaktura_invoice_id
        ? `${system.id}:nahrada:${order.superfaktura_invoice_number ?? order.superfaktura_invoice_id}`
        : `${system.id}:vystav`,
      response_payload: result.raw,
      status: "ok",
    });
    return { invoice_number: result.invoice_number, pdf_url: result.pdf_url };
  });

// Admin: poslať vstupenky e-mailom znovu (napr. keď zákazníkovi neprišli).
export const resendTicketsEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ order_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const result = await sendTicketsEmail(data.order_id, { force: true });
    if (!result.sent) {
      const reasons: Record<string, string> = {
        not_configured: "Odosielanie e-mailov nie je aktivované (chýba RESEND_API_KEY).",
        order_not_found: "Objednávka sa nenašla.",
        not_paid: "Objednávka nie je zaplatená.",
        no_email: "Objednávka nemá e-mailovú adresu.",
        no_tickets: "K objednávke nie sú vydané žiadne vstupenky.",
      };
      throw new Error(reasons[result.reason ?? ""] || "Odoslanie zlyhalo, pozri email_logs.");
    }
    return { ok: true };
  });
