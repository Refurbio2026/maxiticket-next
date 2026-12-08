// Spoločné rozhranie platobných brán. Aplikácia nesmie vedieť, ktorá brána
// objednávku spracúva — vie len, že ju vie naštartovať, opýtať sa na stav
// a (niekedy) vrátiť peniaze.
import type { Json } from "@/integrations/supabase/types";

export type GatewayId = "gopay" | "gpwebpay" | "tatrapayplus" | "stripe" | "comgate";

export const GATEWAY_IDS: readonly GatewayId[] = [
  "gopay",
  "gpwebpay",
  "tatrapayplus",
  "stripe",
  "comgate",
];

/**
 * Je tento poskytovateľ platby brána?
 *
 * `orders.payment_provider` zahŕňa aj `prevod` — platbu, ktorá prišla na účet
 * a potvrdil ju bankový výpis. Tá žiadnu bránu nemá: nedá sa jej dopytovať na
 * stav, nedá sa cez ňu refundovať ani zrušiť zámer. Bez tejto kontroly by sa
 * `prevod` dostal do `branaPodlaId()` a spadol na neznámej bráne.
 */
export function jeBrana(id: string | null | undefined): id is GatewayId {
  return id != null && (GATEWAY_IDS as readonly string[]).includes(id);
}

/** Stav platby preložený do reči objednávky. */
export type PaymentState = "pending" | "paid" | "failed" | "cancelled" | "refunded";

export type StartPaymentInput = {
  orderId: string;
  /** Číselná referencia — GP webpay ORDERNUMBER, tatrapay+ variabilný symbol. */
  reference: string;
  /** Suma v eurách, nie v centoch. */
  amount: number;
  currency: string;
  description: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  items: Array<{ name: string; unitPrice: number; quantity: number }>;
  /** Kam sa vráti zákazník po zaplatení. */
  returnUrl: string;
  /** Kam brána pošle server-to-server notifikáciu (ak ju vie poslať). */
  notifyUrl: string;
  clientIp: string;
  lang: string;
};

export type StartPaymentResult = {
  /** Identifikátor platby u brány — ukladá sa do orders.payment_ref. */
  providerRef: string;
  redirectUrl: string;
  raw: Json;
};

export type GatewayStatus = { state: PaymentState; raw: Json };

export interface PaymentGateway {
  id: GatewayId;
  /** Názov pre zákazníka v checkoute. */
  label: string;
  /** Krátky popis pod názvom. */
  hint: string;
  /**
   * `false`, keď chýbajú prístupy. Brána sa vtedy zákazníkovi vôbec
   * neponúkne — radšej ju skryť, než ho poslať do slepej uličky.
   */
  isConfigured(): boolean;
  start(input: StartPaymentInput): Promise<StartPaymentResult>;
  /**
   * Dopyt na stav platby. `null` znamená, že brána takú otázku nevie
   * zodpovedať a stav sa dá zistiť len z overeného návratu zákazníka
   * (presne toto je prípad GP webpay cez HTTP rozhranie).
   */
  getStatus(providerRef: string): Promise<GatewayStatus | null>;
  /** `false` znamená, že refund sa robí ručne v portáli brány. */
  supportsRefund: boolean;
  /** `kluc` je jedinečný pre každý pokus o refund (idempotencia u brány). */
  refund(providerRef: string, amount: number, kluc?: string): Promise<{ raw: Json }>;

  /**
   * Zruší rozrobený zámer platby, aby po prepnutí brány neostali dva živé
   * odkazy na zaplatenie tej istej objednávky. Vracia `false`, keď to brána
   * nevie — vtedy starý odkaz zostáva použiteľný až do vypršania a druhú
   * prijatú platbu zachytí až doúčtovanie.
   */
  zrus?(providerRef: string): Promise<boolean>;

  /**
   * Čo brána potrebuje a či to má. Vracia **len** názvy premenných a či sú
   * vyplnené — hodnoty nikdy, aj keď ich číta admin.
   */
  konfiguracia(): PolozkaKonfiguracie[];
  /** Adresa, s ktorou sa bude komunikovať. Podľa nej sa pozná testovacia prevádzka. */
  endpoint(): string;
  /**
   * Keď sa testovacia prevádzka z adresy poznať nedá, povie to brána sama.
   *
   * Stripe má pre test aj ostro tú istú adresu (`api.stripe.com`) a rozhoduje
   * predpona kľúča (`sk_test_` oproti `sk_live_`). Bez tohto by admin pri
   * Stripe ukazoval „neznáma" a nikto by si nevšimol, že sa predáva do piesku.
   */
  rezim?(): "test" | "ostrá" | "neznáma";
  /** Skúsi sa spojiť s bránou. Nezakladá platbu. */
  test(): Promise<TestBrany>;
}

export type PolozkaKonfiguracie = {
  /** Názov premennej prostredia; zároveň kľúč, pod ktorým sa ukladá v admine. */
  premenna: string;
  /** Zrozumiteľný názov pre administráciu. */
  nazov: string;
  /** Načo to je — zobrazí sa adminovi vedľa názvu. */
  popis: string;
  povinna: boolean;
  vyplnena: boolean;
  /** Odkiaľ pochádza hodnota, ktorá sa práve používa. */
  zdroj: "admin" | "server" | null;
  /**
   * Tajná hodnota sa do prehliadača **nikdy** nevracia — ani adminovi.
   * Netajná (číslo obchodníka, adresa API) sa vrátiť smie, nech ju vidí.
   */
  tajna: boolean;
  /** Vyžaduje viacriadkové pole — napríklad PEM kľúč. */
  viacriadkova: boolean;
  /** Vyplnené len pri netajných položkách. */
  hodnota?: string;
  /** Pri tajných: „••••1234" alebo popis kľúča. Nikdy nie celá hodnota. */
  nahlad?: string;
};

export type TestBrany = { ok: boolean; detail: string };

/** Testovacia prevádzka sa pozná z adresy — inak sa dá ľahko predávať do piesku. */
export function rezimZAdresy(endpoint: string): "test" | "ostrá" | "neznáma" {
  const a = endpoint.toLowerCase();
  if (a.includes("sandbox") || a.includes("test.") || a.includes("/test")) return "test";
  if (
    a.includes("production") ||
    a.includes("3dsecure.gpwebpay.com") ||
    a.includes("gw.gopay.com")
  ) {
    return "ostrá";
  }
  return "neznáma";
}

export function nemaRefund(id: GatewayId): never {
  throw new Error(
    `Brána ${id} nevie vrátiť peniaze cez API — refund sprav v jej portáli ` +
      `a v eTicketo ho zapíš ako ručný.`,
  );
}
