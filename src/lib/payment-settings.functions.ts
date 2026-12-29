// Prehľad a nastavenie platobných brán pre administráciu.
//
// BEZPEČNOSŤ: hodnoty prístupov sa odtiaľto **nikdy** nevracajú — ani adminovi.
// Stránka ukazuje len to, či je premenná vyplnená. Kľúče zostávajú v secrets;
// v databáze je iba to, čo sa smie prepínať (zapnutá / vypnutá brána
// a ktorá je predvolená).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  branaPodlaId,
  nacitajNastaveniaBran,
  pripravPristupy,
  vsetkyBrany,
} from "./payment-gateways/index.server";
import { ulozPristupy } from "./pristupy.server";
import {
  GATEWAY_IDS,
  rezimZAdresy,
  type GatewayId,
  type PolozkaKonfiguracie,
} from "./payment-gateways/types";
import { systemPodlaId, vsetkyFakturacneSystemy } from "./invoicing/index.server";
import { finstatKonfiguracia, finstatStav } from "./firmy/firmy.server";
import { asistentKonfiguracia, asistentStav } from "./asistent/klient.server";
import { ephKonfiguracia, ephStav } from "./posta/eph.server";
import { meraniaKonfiguracia, meraniaStav } from "./merania/nastavenia.server";
import { brevoKonfiguracia, brevoStav } from "./brevo/nastavenia.server";
import { travelpayoutsKonfiguracia, travelpayoutsStav } from "./travelpayouts/nastavenia.server";
import { metaAdsKonfiguracia, metaAdsStav } from "./meta-ads-api/nastavenia.server";
import { metaSocialKonfiguracia, metaSocialStav } from "./socialne/meta.server";
import { turnstileKonfiguracia, turnstileStav } from "./turnstile/turnstile.server";
import { googleMarketingKonfiguracia, stavGoogleMarketing } from "./socialne/google.server";
import { siteUrl } from "./site-url.server";
import { errorMessage } from "./error-message";
import { jePovolenaSadzba, predvolenaSadzba, zabudniSadzbu } from "./dph.server";

// Z `GATEWAY_IDS`, nie ručný zoznam: pri pridaní brány sa tu inak zabudne
// a nedá sa nastaviť ako predvolená.
const ID_BRANY = z.enum(GATEWAY_IDS as unknown as [GatewayId, ...GatewayId[]]);
const ID_FAKTURACIE = z.enum(["superfaktura", "faktero"]);
// Registre firiem nie sú brána ani fakturácia, ale prístupy sa im ukladajú
// tým istým spôsobom.
const ID_REGISTRA = z.enum(["finstat"]);
// Asistent na webe. Nie je to brána, ale kľúč k modelu sa ukladá rovnako.
const ID_ASISTENTA = z.enum(["asistent"]);
// Doručenie poštou — ePodací hárok Slovenskej pošty.
const ID_DOPRAVY = z.enum(["posta"]);
// Meracie kódy Google a Meta. Tajné nie sú, ale ukladajú sa rovnako.
const ID_MERANI = z.enum([
  "merania",
  "brevo",
  "travelpayouts",
  "meta_ads",
  "meta_social",
  "google_marketing",
  "cloudflare_turnstile",
]);
const ID_SYSTEMU = z.union([
  ID_BRANY,
  ID_FAKTURACIE,
  ID_REGISTRA,
  ID_ASISTENTA,
  ID_DOPRAVY,
  ID_MERANI,
]);

/**
 * Polia, ktoré smie daný systém dostať.
 *
 * Bez tohto sa `savePaymentCredentials` pýtala na `branaPodlaId`, ktorá
 * o registri ani o asistentovi nevie — uloženie kľúčov k FinStatu preto
 * končilo chybou „Neznáma platobná brána 'finstat'".
 */
function systemNaUlozenie(provider: string): { label: string; kluce: Set<string> } {
  if (provider === "finstat") {
    return { label: "FinStat", kluce: new Set(finstatKonfiguracia().map((k) => k.premenna)) };
  }
  if (provider === "asistent") {
    return {
      label: "Asistent na webe",
      kluce: new Set(asistentKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "posta") {
    return {
      label: "Slovenská pošta (ePodací hárok)",
      kluce: new Set(ephKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "merania") {
    return {
      label: "Meracie kódy (Google, Meta, TikTok)",
      kluce: new Set(meraniaKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "travelpayouts") {
    return {
      label: "Travelpayouts (cestovanie k podujatiu)",
      kluce: new Set(travelpayoutsKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "meta_ads") {
    return {
      label: "Meta Ads (výsledky kampaní)",
      kluce: new Set(metaAdsKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "cloudflare_turnstile") {
    return {
      label: "Cloudflare Turnstile (overenie pri prihlásení)",
      kluce: new Set(turnstileKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "meta_social") {
    return {
      label: "Meta — zverejňovanie príspevkov",
      kluce: new Set(metaSocialKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "google_marketing") {
    return {
      label: "Google — marketing (Firemný profil, YouTube, Analytics)",
      kluce: new Set(googleMarketingKonfiguracia().map((k) => k.premenna)),
    };
  }
  if (provider === "brevo") {
    return {
      label: "Brevo (newsletter)",
      kluce: new Set(brevoKonfiguracia().map((k) => k.premenna)),
    };
  }
  const system = jeFakturacia(provider) ? systemPodlaId(provider) : branaPodlaId(provider);
  return { label: system.label, kluce: new Set(system.konfiguracia().map((k) => k.premenna)) };
}

export type PrehladBrany = {
  id: string;
  label: string;
  hint: string;
  /** Má vyplnené všetky povinné prístupy. */
  nakonfigurovana: boolean;
  /** Prepínač v admine. */
  zapnuta: boolean;
  /** Naozaj sa ponúkne zákazníkovi (nakonfigurovaná aj zapnutá). */
  vPonuke: boolean;
  predvolena: boolean;
  endpoint: string;
  rezim: "test" | "ostrá" | "neznáma";
  konfiguracia: PolozkaKonfiguracie[];
  chybaju: string[];
  /** Adresa, ktorú treba brány zaregistrovať / nastaviť. */
  navratovaAdresa: string;
  /** `null` znamená, že brána server-to-server notifikáciu nemá. */
  notifikacnaAdresa: string | null;
  vieRefundovat: boolean;
  vieDopytStavu: boolean;
};

export type PrehladFakturacie = {
  id: string;
  label: string;
  hint: string;
  nakonfigurovana: boolean;
  pouziva: boolean;
  endpoint: string;
  rezim: "test" | "ostrá" | "neznáma";
  konfiguracia: PolozkaKonfiguracie[];
  chybaju: string[];
};

export type PrehladRegistra = {
  id: string;
  label: string;
  hint: string;
  nakonfigurovana: boolean;
  stav: string;
  konfiguracia: PolozkaKonfiguracie[];
  chybaju: string[];
};

export type PrehladPlatobnychBran = {
  brany: PrehladBrany[];
  fakturacia: PrehladFakturacie[];
  registre: PrehladRegistra[];
  /** Asistent na webe — tá istá karta, iný druh systému. */
  asistent: PrehladRegistra[];
  /** Doručenie poštou. */
  doprava: PrehladRegistra[];
  /** Meracie kódy Google a Meta. */
  merania: PrehladRegistra[];
  /** Systém, ktorý práve vystavuje faktúry. */
  fakturacnySystem: string | null;
  /** Predvolená sadzba DPH v percentách. */
  sadzbaDph: number;
  /** Základ všetkých návratových adries — bez neho nefunguje žiadna brána. */
  adresaWebu: string | null;
  adresaWebuChyba: string | null;
  predvolena: string | null;
  /** Predvolená brána z premennej prostredia; nastavenie v admine ju prebije. */
  predvolenaZPremennej: string | null;
  updated_at: string | null;
  /** Koľko objednávok čaká na doplatenie — dôvod, prečo treba cron. */
  cakajuceObjednavky: number;
};

function jeFakturacia(id: string): boolean {
  return id === "superfaktura" || id === "faktero";
}

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

/** Adresy sa dajú poskladať len vtedy, keď je nastavená adresa webu. */
function adresyBrany(id: string, origin: string | null) {
  if (!origin) return { navratovaAdresa: "", notifikacnaAdresa: null };

  // Vypisuje sa adminovi na prepísanie do portálu brány, takže tu nesmie byť
  // odhad: každá brána výslovne. Predtým tu bola spoločná vetva s adresou
  // GoPay a pri Stripe aj ComGate by sa do ich portálu vložila adresa, na
  // ktorej ich notifikáciu nikto nespracuje.
  switch (id) {
    case "gpwebpay":
      return {
        navratovaAdresa: `${origin}/api/public/payments/gpwebpay/return`,
        notifikacnaAdresa: null,
      };
    case "tatrapayplus":
      return {
        navratovaAdresa: `${origin}/api/public/payments/tatrapayplus/return`,
        notifikacnaAdresa: null,
      };
    case "stripe":
      return {
        // Stripe návratovú adresu berie z každej platby zvlášť; v jeho
        // nastaveniach sa nezadáva.
        navratovaAdresa: `${origin}/checkout/return`,
        notifikacnaAdresa: `${origin}/api/public/payments/stripe/webhook`,
      };
    case "comgate":
      return {
        navratovaAdresa: `${origin}/checkout/return`,
        notifikacnaAdresa: `${origin}/api/public/payments/comgate/notify`,
      };
    case "gopay":
      return {
        navratovaAdresa: `${origin}/checkout/return`,
        notifikacnaAdresa: `${origin}/api/public/payments/gopay/webhook`,
      };
    default:
      // Nová brána bez zápisu tu: radšej nič než cudzia adresa.
      return { navratovaAdresa: `${origin}/checkout/return`, notifikacnaAdresa: null };
  }
}

export const getPaymentGatewayOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PrehladPlatobnychBran> => {
    await assertAdmin(context.userId);
    await pripravPristupy();

    let adresaWebu: string | null = null;
    let adresaWebuChyba: string | null = null;
    try {
      adresaWebu = siteUrl();
    } catch (e) {
      adresaWebuChyba = errorMessage(e);
    }

    const nastavenia = await nacitajNastaveniaBran();
    const { count } = await supabaseAdmin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "awaiting_payment");

    const brany = vsetkyBrany().map((b): PrehladBrany => {
      const konfiguracia = b.konfiguracia();
      const chybaju = konfiguracia.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna);
      const nakonfigurovana = b.isConfigured();
      const zapnuta = nastavenia.zapnute[b.id];
      const endpoint = b.endpoint();
      return {
        id: b.id,
        label: b.label,
        hint: b.hint,
        nakonfigurovana,
        zapnuta,
        vPonuke: nakonfigurovana && zapnuta,
        predvolena: false,
        endpoint,
        rezim: rezimZAdresy(endpoint),
        konfiguracia,
        chybaju,
        ...adresyBrany(b.id, adresaWebu),
        vieRefundovat: b.supportsRefund,
        // GP webpay stav dopytovať nevie — pre admina je to dôležité,
        // lebo z toho vyplýva potreba cronu.
        vieDopytStavu: b.id !== "gpwebpay",
      };
    });

    const { data: nastavenieFakturacie } = await supabaseAdmin
      .from("payment_settings")
      .select("invoice_provider")
      .eq("id", true)
      .maybeSingle();
    const zvolenaFakturacia =
      nastavenieFakturacie?.invoice_provider || process.env.INVOICE_PROVIDER?.trim() || null;

    const fakturacia = vsetkyFakturacneSystemy().map((f): PrehladFakturacie => {
      const konfiguracia = f.konfiguracia();
      const endpoint = f.endpoint();
      return {
        id: f.id,
        label: f.label,
        hint: f.hint,
        nakonfigurovana: f.isConfigured(),
        pouziva: false,
        endpoint,
        // Faktero rozlišuje režim prefixom kľúča, nie adresou.
        rezim: f.rezim(),
        konfiguracia,
        chybaju: konfiguracia.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      };
    });

    // Registre firiem — zatiaľ len FinStat. Nie je to brána ani fakturácia,
    // ale prístupy sa ukladajú tým istým spôsobom, tak aj karta vyzerá rovnako.
    const stavFinstatu = finstatStav();
    const konfiguraciaFinstatu = finstatKonfiguracia();
    const registre: PrehladRegistra[] = [
      {
        id: "finstat",
        label: "FinStat (register firiem)",
        hint: "Dopĺňa DIČ a IČ DPH pri nákupe na firmu. Bez neho sa hľadá v bezplatnom RPO, ktoré daňové čísla nedáva.",
        nakonfigurovana: stavFinstatu.pripravene,
        stav: stavFinstatu.detail,
        konfiguracia: konfiguraciaFinstatu,
        chybaju: konfiguraciaFinstatu
          .filter((k) => k.povinna && !k.vyplnena)
          .map((k) => k.premenna),
      },
    ];
    const stavAsistenta = asistentStav();
    const konfiguraciaAsistenta = asistentKonfiguracia();
    const asistent: PrehladRegistra[] = [
      {
        id: "asistent",
        label: "Asistent na webe (Claude)",
        hint: "Bublina s otázkami na verejnom webe. Bez kľúča odpovedá z vlastnej znalostnej bázy — rozumie bežným otázkam, ale nie voľne položenej.",
        nakonfigurovana: stavAsistenta.pripravene,
        stav: stavAsistenta.detail,
        konfiguracia: konfiguraciaAsistenta,
        chybaju: konfiguraciaAsistenta
          .filter((k) => k.povinna && !k.vyplnena)
          .map((k) => k.premenna),
      },
    ];

    const stavMerani = meraniaStav();
    const stavBreva = await brevoStav();
    const konfiguraciaBreva = brevoKonfiguracia();
    const konfiguraciaMerani = meraniaKonfiguracia();
    const stavTp = travelpayoutsStav();
    const stavMetaAds = metaAdsStav();
    const konfiguraciaMetaAds = metaAdsKonfiguracia();
    const stavMetaSocial = metaSocialStav();
    const konfiguraciaMetaSocial = metaSocialKonfiguracia();
    const stavTurnstile = turnstileStav();
    const konfiguraciaTurnstile = turnstileKonfiguracia();
    const stavGoogle = await stavGoogleMarketing();
    const konfiguraciaGoogle = googleMarketingKonfiguracia();
    const konfiguraciaTp = travelpayoutsKonfiguracia();
    const merania: PrehladRegistra[] = [
      {
        id: "merania",
        label: "Meracie kódy — Google, Meta a TikTok",
        hint: "Analytics, Google Ads, Tag Manager, Meta Pixel a TikTok Pixel. Na web sa vkladajú až po súhlase návštevníka s cookies — bez neho sa nespustí nič. S tokenmi Conversions API / Events API hlási nákupy aj server.",
        nakonfigurovana: stavMerani.pripravene,
        stav: stavMerani.detail,
        konfiguracia: konfiguraciaMerani,
        chybaju: konfiguraciaMerani.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
      {
        id: "meta_ads",
        label: "Meta Ads — výsledky kampaní (Facebook, Instagram)",
        hint: "Len čítanie cez Meta Marketing API: útrata, zobrazenia, kliky a nákupy kampaní na stránke Marketing → Meta Ads. Kampane sa odtiaľto nemenia. Stačí token systémového používateľa s oprávnením ads_read.",
        nakonfigurovana: stavMetaAds.pripravene,
        stav: stavMetaAds.detail,
        konfiguracia: konfiguraciaMetaAds,
        chybaju: konfiguraciaMetaAds.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
      {
        id: "meta_social",
        label: "Meta — zverejňovanie príspevkov (Facebook, Instagram)",
        hint: "Príspevky z Marketing → Príspevky na Facebook stránku a Instagram eTicketa. Zverejní sa len príspevok, ktorý schváli človek. Token stránky systémového používateľa s oprávneniami pages_manage_posts, pages_read_engagement, instagram_basic a instagram_content_publish.",
        nakonfigurovana: stavMetaSocial.pripravene,
        stav: stavMetaSocial.detail,
        konfiguracia: konfiguraciaMetaSocial,
        chybaju: konfiguraciaMetaSocial
          .filter((k) => k.povinna && !k.vyplnena)
          .map((k) => k.premenna),
      },
      {
        id: "cloudflare_turnstile",
        label: "Cloudflare Turnstile — overenie „nie som robot“",
        hint: "Overenie pri prihlásení a registrácii na webe proti robotom. Kým nie sú zadané oba kľúče, prihlásenie funguje bez overenia. Mobilné appky ním neprechádzajú.",
        nakonfigurovana: stavTurnstile.pripravene,
        stav: stavTurnstile.detail,
        konfiguracia: konfiguraciaTurnstile,
        chybaju: konfiguraciaTurnstile
          .filter((k) => k.povinna && !k.vyplnena)
          .map((k) => k.premenna),
      },
      {
        id: "google_marketing",
        label: "Google — marketing (Firemný profil, YouTube, Analytics)",
        hint: "OAuth klient firemného účtu Google. Po uložení kliknite v Marketing → Príspevky na „Pripojiť Google“. Príspevky do Firemného profilu a videá na YouTube idú len po schválení človekom; Analytics sa len číta.",
        nakonfigurovana: stavGoogle.pripojeny,
        stav: stavGoogle.pripojeny
          ? `Pripojené${stavGoogle.ucet ? ` (${stavGoogle.ucet})` : ""}.`
          : stavGoogle.klientNastaveny
            ? "OAuth klient je zadaný, účet ešte nie je pripojený."
            : "Nenastavené.",
        konfiguracia: konfiguraciaGoogle,
        chybaju: konfiguraciaGoogle.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
      {
        id: "brevo",
        label: "Brevo — newsletter",
        hint: "Odberatelia so súhlasom z pokladne sa raz za 10 minút prenesú do zvoleného zoznamu aj so segmentmi (počet nákupov, posledný nákup, kategórie a mestá podujatí). Odhlásenie sa vracia webhookom.",
        nakonfigurovana: stavBreva.pripravene,
        stav: stavBreva.detail,
        konfiguracia: konfiguraciaBreva,
        chybaju: konfiguraciaBreva.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
      {
        id: "travelpayouts",
        label: "Travelpayouts — ubytovanie a výlety k podujatiu",
        hint: "Na stránke podujatia tlačidlá Ubytovanie a Výlety v meste podujatia. Odkaz sa pri kliku zmení cez Travelpayouts na partnerský (sub_id = id kliku) a klik sa zapíše. Funguje len pre značky, ku ktorým je projekt v Travelpayouts pripojený.",
        nakonfigurovana: stavTp.pripravene,
        stav: stavTp.detail,
        konfiguracia: konfiguraciaTp,
        chybaju: konfiguraciaTp.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
    ];

    const stavPosty = ephStav();
    const konfiguraciaPosty = ephKonfiguracia();
    const doprava: PrehladRegistra[] = [
      {
        id: "posta",
        label: "Slovenská pošta — ePodací hárok",
        hint: "Zásielky, podacie hárky a adresné štítky. Prístup sa zapína v mojezasielky.posta.sk (Viac → Notifikácie a API).",
        nakonfigurovana: stavPosty.pripravene,
        stav: stavPosty.detail,
        konfiguracia: konfiguraciaPosty,
        chybaju: konfiguraciaPosty.filter((k) => k.povinna && !k.vyplnena).map((k) => k.premenna),
      },
    ];

    const pouzivaSa =
      fakturacia.find((f) => f.id === zvolenaFakturacia && f.nakonfigurovana)?.id ??
      fakturacia.find((f) => f.nakonfigurovana)?.id ??
      null;
    for (const f of fakturacia) f.pouziva = f.id === pouzivaSa;

    const vPonuke = brany.filter((b) => b.vPonuke);
    const zvolena = nastavenia.predvolena || process.env.PAYMENT_PROVIDER?.trim() || null;
    const predvolena = vPonuke.find((b) => b.id === zvolena)?.id ?? vPonuke[0]?.id ?? null;
    for (const b of brany) b.predvolena = b.id === predvolena;

    return {
      brany,
      fakturacia,
      registre,
      asistent,
      doprava,
      merania,
      fakturacnySystem: pouzivaSa,
      sadzbaDph: await predvolenaSadzba(),
      adresaWebu,
      adresaWebuChyba,
      predvolena,
      predvolenaZPremennej: process.env.PAYMENT_PROVIDER?.trim() || null,
      updated_at: nastavenia.updated_at,
      cakajuceObjednavky: count ?? 0,
    };
  });

export const updatePaymentGatewaySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        gopay_enabled: z.boolean(),
        gpwebpay_enabled: z.boolean(),
        tatrapayplus_enabled: z.boolean(),
        // Voliteľné, nech staršia verzia klienta po nasadení nespadne.
        stripe_enabled: z.boolean().optional(),
        comgate_enabled: z.boolean().optional(),
        default_provider: ID_BRANY.nullable(),
        invoice_provider: ID_FAKTURACIE.nullable(),
        default_vat_rate: z.number().nonnegative().max(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await pripravPristupy();

    // Predvolená brána, ktorá je vypnutá alebo bez prístupov, by znamenala
    // checkout bez možnosti zaplatiť. Radšej to odmietneme hneď.
    if (data.default_provider) {
      const zapnute: Record<GatewayId, boolean> = {
        gopay: data.gopay_enabled,
        gpwebpay: data.gpwebpay_enabled,
        tatrapayplus: data.tatrapayplus_enabled,
        stripe: data.stripe_enabled ?? true,
        comgate: data.comgate_enabled ?? true,
      };
      const brana = branaPodlaId(data.default_provider);
      if (!zapnute[data.default_provider]) {
        throw new Error(`${brana.label} nemôže byť predvolená, keď je vypnutá.`);
      }
      if (!brana.isConfigured()) {
        throw new Error(`${brana.label} nemá vyplnené prístupy, nedá sa nastaviť ako predvolená.`);
      }
    }

    if (!jePovolenaSadzba(data.default_vat_rate)) {
      throw new Error(`Sadzba ${data.default_vat_rate} % nie je platná sadzba DPH.`);
    }
    const { error: chybaDph } = await supabaseAdmin
      .from("platform_settings")
      .update({ default_vat_rate: data.default_vat_rate })
      .eq("id", true);
    if (chybaDph) throw new Error(chybaDph.message);
    zabudniSadzbu();

    const { error } = await supabaseAdmin
      .from("payment_settings")
      .update({
        gopay_enabled: data.gopay_enabled,
        gpwebpay_enabled: data.gpwebpay_enabled,
        tatrapayplus_enabled: data.tatrapayplus_enabled,
        default_provider: data.default_provider,
        invoice_provider: data.invoice_provider,
        updated_by: context.userId,
      })
      .eq("id", true);
    if (error) throw new Error(error.message);

    // Prepínače nových brán zvlášť: kým nie sú prehrané ich migrácie, tie
    // stĺpce neexistujú a jeden spoločný update by zhodil ukladanie všetkého
    // ostatného. Brána sa bez prístupov aj tak neponúkne.
    const { error: chybaNovych } = await supabaseAdmin
      .from("payment_settings")
      .update({
        stripe_enabled: data.stripe_enabled ?? true,
        comgate_enabled: data.comgate_enabled ?? true,
      })
      .eq("id", true);
    if (chybaNovych) {
      console.error(
        "Prepínače Stripe/ComGate sa neuložili — prehraj ich migrácie:",
        chybaNovych.message,
      );
    }
    return { ok: true };
  });

export const testPaymentGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ provider: ID_SYSTEMU }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: boolean; detail: string }> => {
    await assertAdmin(context.userId);
    await pripravPristupy();
    if (data.provider === "finstat" || data.provider === "asistent" || data.provider === "posta") {
      // Tieto nemajú „skúšobné spojenie" — stav vidno priamo na karte.
      const stav =
        data.provider === "finstat"
          ? finstatStav()
          : data.provider === "asistent"
            ? asistentStav()
            : ephStav();
      return { ok: stav.pripravene, detail: stav.detail };
    }
    const brana = jeFakturacia(data.provider)
      ? systemPodlaId(data.provider)
      : branaPodlaId(data.provider);
    if (!brana.isConfigured()) {
      return { ok: false, detail: "Brána nemá vyplnené všetky povinné prístupy." };
    }
    try {
      return await brana.test();
    } catch (e) {
      return { ok: false, detail: errorMessage(e) };
    }
  });

/**
 * Uloží prístupy k jednej bráne.
 *
 * Hodnota `null` znamená zmazať — brána sa vtedy vráti k tomu, čo je
 * prípadne v prostredí. Kľúč, ktorý v požiadavke nie je, sa nemení; vďaka
 * tomu sa dá formulár odoslať bez toho, aby doň bolo treba znovu opisovať
 * heslá, ktoré sa v ňom aj tak nezobrazujú.
 *
 * Odpoveď zámerne neobsahuje uložené hodnoty.
 */
export const savePaymentCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        provider: ID_SYSTEMU,
        // Hodnoty môžu byť dlhé — PEM kľúč má aj pár tisíc znakov.
        values: z.record(z.string(), z.string().max(20000).nullable()),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; ulozene: string[] }> => {
    await assertAdmin(context.userId);
    await pripravPristupy();

    const system = systemNaUlozenie(data.provider);
    // Prijmeme len kľúče, o ktorých systém naozaj vie. Inak by sa do tabuľky
    // dalo napchať čokoľvek.
    const zmeny: Record<string, string | null> = {};
    for (const [kluc, v] of Object.entries(data.values)) {
      if (!system.kluce.has(kluc)) throw new Error(`${system.label} nepozná pole '${kluc}'.`);
      zmeny[kluc] = v;
    }

    await ulozPristupy(data.provider, zmeny, context.userId);
    return { ok: true, ulozene: Object.keys(zmeny) };
  });

// --- Platba prevodom na účet -------------------------------------------
// Nie je to brána, takže nemá prístupy ani test spojenia. Je to účet, na
// ktorý zákazník pošle peniaze, a lehota, dokedy to má stihnúť.

export type NastaveniePrevoduAdmin = {
  enabled: boolean;
  days_to_reminder: number;
  days_to_cancel: number;
  seated_allowed: boolean;
  iban: string | null;
  holder: string | null;
  bank_name: string | null;
};

export const getTransferSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NastaveniePrevoduAdmin> => {
    await assertAdmin(context.userId);
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select(
        "transfer_enabled, transfer_days_to_reminder, transfer_days_to_cancel, transfer_seated_allowed, transfer_iban, transfer_holder, transfer_bank_name",
      )
      .eq("id", true)
      .maybeSingle();
    return {
      enabled: Boolean(data?.transfer_enabled),
      days_to_reminder: data?.transfer_days_to_reminder ?? 2,
      days_to_cancel: data?.transfer_days_to_cancel ?? 2,
      seated_allowed: Boolean(data?.transfer_seated_allowed),
      iban: data?.transfer_iban ?? null,
      holder: data?.transfer_holder ?? null,
      bank_name: data?.transfer_bank_name ?? null,
    };
  });

export const updateTransferSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        enabled: z.boolean(),
        days_to_reminder: z.number().int().min(1).max(30),
        days_to_cancel: z.number().int().min(1).max(30),
        seated_allowed: z.boolean(),
        iban: z.string().max(50).optional().nullable(),
        holder: z.string().max(200).optional().nullable(),
        bank_name: z.string().max(200).optional().nullable(),
      })
      // Bez účtu nemá zákazník kam poslať peniaze a objednávka by len držala
      // sedadlá, kým nevyprší. Preto sa kanál bez IBAN-u nedá zapnúť.
      .refine((d) => !d.enabled || !!d.iban?.trim(), {
        message: "Platbu prevodom sa nedá zapnúť bez IBAN-u účtu.",
        path: ["iban"],
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .update({
        transfer_enabled: data.enabled,
        transfer_days_to_reminder: data.days_to_reminder,
        transfer_days_to_cancel: data.days_to_cancel,
        transfer_seated_allowed: data.seated_allowed,
        transfer_iban: data.iban?.replace(/\s+/g, "").toUpperCase() || null,
        transfer_holder: data.holder?.trim() || null,
        transfer_bank_name: data.bank_name?.trim() || null,
      })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
