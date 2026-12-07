// Zdroj nákupu — odkiaľ zákazník prišiel. Čistá logika, bez prehliadača.
//
// PREČO TO MUSÍ BYŤ PRVÉ: nákup, pri ktorom sme si zdroj nezapamätali, sa
// už nikdy nedá dodatočne priradiť kanálu. Štatistiky podľa zdroja aj
// návratnosť kampaní stoja na tom, že objednávka si zdroj nesie so sebou.
//
// Pravidlo je „posledný nepriamy zdroj" (rovnako ako v GA4): keď človek
// príde z Facebooku a o hodinu sa vráti napísaním adresy, nákup patrí
// Facebooku. Priamy príchod nikdy neprepíše zdroj, ktorý už poznáme.
//
// Tá istá funkcia beží aj na serveri: klient posiela surové údaje (UTM,
// doménu odkazujúcej stránky, typ kliknutia) a kanál si server určí sám.
// Kanál teda nevie nikto podstrčiť ako ľubovoľný text.

export const KANALY = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  google: "Google",
  youtube: "YouTube",
  vyhladavac: "Iný vyhľadávač",
  newsletter: "Newsletter",
  email: "E-mail",
  odkaz: "Odkaz z iného webu",
  ine: "Iné (UTM)",
  priamo: "Priamo",
} as const;
export type Kanal = keyof typeof KANALY;

/** Kliknutia z reklám, ktoré platforma pripisuje do adresy. */
export const TYPY_KLIKNUTI = ["gclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid"] as const;
export type TypKliknutia = (typeof TYPY_KLIKNUTI)[number];

/** Surové údaje, ktoré si prehliadač zapamätá a pošle s objednávkou. */
export type SurovyZdroj = {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  /** Len doména odkazujúcej stránky — cesta môže niesť osobné údaje. */
  referrer_host?: string | null;
  click_id_type?: TypKliknutia | null;
  /**
   * Samotný identifikátor kliknutia. Ide s objednávkou len so súhlasom
   * s marketingovými cookies — je to údaj, ktorým reklamná platforma
   * spáruje konkrétneho človeka.
   */
  click_id?: string | null;
};

export type Zdroj = SurovyZdroj & { kanal: Kanal; platene: boolean };

const MAX_DLZKA = 150;

/** Orezaná hodnota bez riadiacich znakov, alebo `null`. */
export function cistaHodnota(v: unknown, max = MAX_DLZKA): string | null {
  if (typeof v !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return s ? s.slice(0, max) : null;
}

const PLATENE_MEDIUM = new Set([
  "cpc",
  "ppc",
  "cpm",
  "cpv",
  "paid",
  "paid_social",
  "paidsocial",
  "paid-social",
  "social_paid",
  "ads",
  "ad",
  "display",
  "banner",
  "retargeting",
  "remarketing",
]);

const NEWSLETTER_ZDROJE = [
  "newsletter",
  "brevo",
  "sendinblue",
  "mailchimp",
  "ecomail",
  "smartemailing",
  "mailerlite",
];

/** Zdroj z UTM parametra → kanál. `null`, keď ho nepoznáme. */
function kanalZUtm(source: string, medium: string): Kanal | null {
  if (medium === "email" || medium === "e-mail" || medium === "newsletter") return "newsletter";
  if (NEWSLETTER_ZDROJE.some((n) => source.includes(n))) return "newsletter";
  if (source.includes("instagram") || source === "ig") return "instagram";
  if (source.includes("facebook") || source === "fb" || source === "meta") return "facebook";
  if (source.includes("tiktok")) return "tiktok";
  if (source.includes("youtube") || source === "yt") return "youtube";
  if (source.includes("google")) return "google";
  return null;
}

/** Doména odkazujúcej stránky → kanál. */
export function kanalZDomeny(host: string): Kanal {
  const h = host.toLowerCase().replace(/^www\./, "");
  const je = (d: string) => h === d || h.endsWith(`.${d}`);
  if (je("facebook.com") || je("fb.com") || je("fb.me")) return "facebook";
  if (je("instagram.com")) return "instagram";
  if (je("tiktok.com")) return "tiktok";
  if (je("youtube.com") || je("youtu.be")) return "youtube";
  if (h === "mail.google.com") return "email";
  if (/(^|\.)google\.[a-z.]+$/.test(h)) return "google";
  if (
    je("bing.com") ||
    je("seznam.cz") ||
    je("duckduckgo.com") ||
    je("yahoo.com") ||
    je("ecosia.org") ||
    je("search.brave.com")
  )
    return "vyhladavac";
  if (
    je("outlook.live.com") ||
    je("outlook.office.com") ||
    je("mail.yahoo.com") ||
    je("email.seznam.cz") ||
    je("posta.sk") ||
    je("azet.sk")
  )
    return "email";
  return "odkaz";
}

/**
 * Určí kanál zo surových údajov. Poradie: UTM → kliknutie z reklamy →
 * odkazujúca doména → priamo. UTM má prednosť, lebo ho vedome nastavil
 * ten, kto odkaz zverejnil.
 */
export function urciKanal(z: SurovyZdroj): { kanal: Kanal; platene: boolean } {
  const source = (z.utm_source || "").toLowerCase();
  const medium = (z.utm_medium || "").toLowerCase();
  const klik = z.click_id_type ?? null;
  // fbclid pridáva Facebook ku KAŽDÉMU odkazu, nielen reklame — platené nie je.
  const platenyKlik = klik !== null && klik !== "fbclid";
  const platene = PLATENE_MEDIUM.has(medium) || platenyKlik;

  if (source) {
    return { kanal: kanalZUtm(source, medium) ?? "ine", platene };
  }
  if (klik === "gclid" || klik === "gbraid" || klik === "wbraid") {
    return { kanal: "google", platene: true };
  }
  if (klik === "ttclid") return { kanal: "tiktok", platene: true };
  if (klik === "msclkid") return { kanal: "vyhladavac", platene: true };
  if (z.referrer_host) {
    const kanal = kanalZDomeny(z.referrer_host);
    // fbclid bez odkazujúcej domény (aplikácia Facebooku ju nepošle)
    return { kanal, platene };
  }
  if (klik === "fbclid") return { kanal: "facebook", platene: false };
  return { kanal: "priamo", platene: false };
}

/**
 * Zdroj z adresy, na ktorú človek prišiel, a z `document.referrer`.
 *
 * `vlastnaDomena` sa neráta ako odkazujúca stránka — inak by každý prechod
 * v rámci webu vyzeral ako príchod z iného webu. Platobné brány sa vracajú
 * späť na nás, ich doména tiež nie je zdroj.
 */
export function zdrojZAdresy(
  url: string,
  referrer: string | null | undefined,
  vlastnaDomena: string,
): Zdroj {
  let params: URLSearchParams;
  try {
    params = new URL(url).searchParams;
  } catch {
    params = new URLSearchParams();
  }

  let klikTyp: TypKliknutia | null = null;
  let klikId: string | null = null;
  for (const t of TYPY_KLIKNUTI) {
    const v = cistaHodnota(params.get(t), 255);
    if (v) {
      klikTyp = t;
      klikId = v;
      break;
    }
  }

  let referrerHost: string | null = null;
  if (referrer) {
    try {
      const h = new URL(referrer).hostname.toLowerCase();
      const vlastna = vlastnaDomena.toLowerCase().replace(/^www\./, "");
      const jeVlastna = h === vlastna || h.endsWith(`.${vlastna}`);
      if (h && !jeVlastna && !jeBrana(h)) referrerHost = h.slice(0, 120);
    } catch {
      // poškodený referrer = žiadny
    }
  }

  const surovy: SurovyZdroj = {
    utm_source: cistaHodnota(params.get("utm_source")),
    utm_medium: cistaHodnota(params.get("utm_medium")),
    utm_campaign: cistaHodnota(params.get("utm_campaign")),
    utm_content: cistaHodnota(params.get("utm_content")),
    utm_term: cistaHodnota(params.get("utm_term")),
    referrer_host: referrerHost,
    click_id_type: klikTyp,
    click_id: klikId,
  };
  return { ...surovy, ...urciKanal(surovy) };
}

/** Domény platobných brán — návrat z platby nie je nový zdroj. */
function jeBrana(h: string): boolean {
  return (
    h.endsWith("gopay.com") ||
    h.endsWith("gopay.cz") ||
    h.endsWith("gpwebpay.com") ||
    h.endsWith("tatrabanka.sk") ||
    h.endsWith("comgate.cz") ||
    h.endsWith("3dsecure.cz") ||
    h.endsWith("tatrapayplus.sk")
  );
}

/**
 * Posledný nepriamy zdroj: nový príchod prepíše uložený, len keď niečo
 * hovorí. Priamy príchod (napísaná adresa, záložka) uložený zdroj nechá.
 */
export function zlucZdroj(ulozeny: Zdroj | null, novy: Zdroj): Zdroj {
  if (novy.kanal === "priamo" && ulozeny) return ulozeny;
  return novy;
}

/** Popis kanála pre človeka, s rozlíšením platenej reklamy. */
export function popisKanala(kanal: string | null | undefined, platene?: boolean | null): string {
  if (!kanal) return "Neznámy";
  const nazov = (KANALY as Record<string, string>)[kanal] ?? kanal;
  return platene ? `${nazov} — reklama` : nazov;
}

/**
 * Stĺpce objednávky zo surového zdroja, ktorý poslal prehliadač.
 *
 * Vstup je nedôveryhodný a nepovinný: čo nemá správny tvar, zahodí sa, a
 * nikdy to nezhodí objednávku — horšie by bolo prísť o nákup než o údaj
 * o tom, odkiaľ zákazník prišiel. Kanál sa vždy počíta tu, nie u klienta.
 */
export function stlpceZdroja(vstup: unknown): Record<string, string | boolean | null> {
  if (!vstup || typeof vstup !== "object") return {};
  const v = vstup as Record<string, unknown>;
  const typ = (TYPY_KLIKNUTI as readonly string[]).includes(v.click_id_type as string)
    ? (v.click_id_type as TypKliknutia)
    : null;
  const host = cistaHodnota(v.referrer_host, 120)?.toLowerCase() ?? null;
  const surovy: SurovyZdroj = {
    utm_source: cistaHodnota(v.utm_source),
    utm_medium: cistaHodnota(v.utm_medium),
    utm_campaign: cistaHodnota(v.utm_campaign),
    utm_content: cistaHodnota(v.utm_content),
    utm_term: cistaHodnota(v.utm_term),
    // Len doména — ak by prišlo niečo s cestou, nepoužije sa.
    referrer_host: host && /^[a-z0-9.-]+$/.test(host) ? host : null,
    click_id_type: typ,
    click_id: typ ? cistaHodnota(v.click_id, 255) : null,
  };
  const { kanal, platene } = urciKanal(surovy);
  return {
    source_channel: kanal,
    source_paid: platene,
    utm_source: surovy.utm_source ?? null,
    utm_medium: surovy.utm_medium ?? null,
    utm_campaign: surovy.utm_campaign ?? null,
    utm_content: surovy.utm_content ?? null,
    utm_term: surovy.utm_term ?? null,
    referrer_host: surovy.referrer_host ?? null,
    click_id_type: surovy.click_id_type ?? null,
    click_id: surovy.click_id ?? null,
  };
}
