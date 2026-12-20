// Meracie kódy Google, Meta a TikTok — čisté skladanie a kontrola.
//
// BEZPEČNOSŤ JE TU HLAVNÁ VEC. Identifikátory zadáva človek v administrácii
// a končia vo vnútri `<script>` na každej stránke. Keby sa vkladali tak,
// ako prišli, stačilo by do poľa „GA4 ID" napísať
//     G-X");alert(document.cookie);("
// a útočník s prístupom do admina by mal vlastný JavaScript na celom webe,
// vrátane pokladne. Preto sa KAŽDÝ identifikátor overuje proti presnému
// tvaru a čokoľvek iné sa zahodí — nie escapuje, zahodí.
//
// Tvary sú dané poskytovateľmi:
//   GA4            G-XXXXXXXXXX        (G- a 8–12 znakov A–Z0–9)
//   Google Ads     AW-123456789        (AW- a 9–12 číslic)
//   konverzia      abcDEF_ghIJ         (návestie, A–Z a–z 0–9 _ -)
//   GTM            GTM-XXXXXXX
//   Meta Pixel     15 číslic (býva 15–16)
//   TikTok Pixel   20 znakov A–Z0–9 (napr. C4ABCDEFGHIJKLMNOPQR)

export const VZORY = {
  ga4: /^G-[A-Z0-9]{8,12}$/,
  googleAds: /^AW-[0-9]{9,12}$/,
  konverznaNavestie: /^[A-Za-z0-9_-]{6,40}$/,
  gtm: /^GTM-[A-Z0-9]{5,10}$/,
  metaPixel: /^[0-9]{10,20}$/,
  tiktokPixel: /^[A-Z0-9]{16,24}$/,
} as const;

export type TypKodu = keyof typeof VZORY;

/** Platný identifikátor, alebo `null`. Nič medzi tým. */
export function overId(typ: TypKodu, hodnota: string | null | undefined): string | null {
  const t = (hodnota ?? "").trim();
  if (!t) return null;
  return VZORY[typ].test(t) ? t : null;
}

export type Merania = {
  ga4?: string | null;
  gtm?: string | null;
  googleAds?: string | null;
  konverznaNavestie?: string | null;
  /** Návestie konverzie „registrácia" (sign_up) — `google-ads.ts`. */
  navestieRegistracia?: string | null;
  metaPixel?: string | null;
  tiktokPixel?: string | null;
};

/** Prefiltrované nastavenia — čo neprejde kontrolou, akoby nebolo. */
export function overMerania(m: Merania): Merania {
  return {
    ga4: overId("ga4", m.ga4),
    gtm: overId("gtm", m.gtm),
    googleAds: overId("googleAds", m.googleAds),
    konverznaNavestie: overId("konverznaNavestie", m.konverznaNavestie),
    navestieRegistracia: overId("konverznaNavestie", m.navestieRegistracia),
    metaPixel: overId("metaPixel", m.metaPixel),
    tiktokPixel: overId("tiktokPixel", m.tiktokPixel),
  };
}

/** Je vôbec čo spúšťať? */
export function maCoMerat(m: Merania): boolean {
  const o = overMerania(m);
  return !!(o.ga4 || o.gtm || o.googleAds || o.metaPixel || o.tiktokPixel);
}

/**
 * Úvodný skript Google Consent Mode v2.
 *
 * Musí byť PRED načítaním gtag.js, inak tag chvíľu beží s predvoleným
 * `granted` a uloží identifikátory ešte pred rozhodnutím návštevníka.
 */
export function googleZaklad(stav: Record<string, "granted" | "denied">): string {
  const predvolby = Object.entries(stav)
    .map(([k, v]) => `${k}:${JSON.stringify(v)}`)
    .join(",");
  return (
    "window.dataLayer=window.dataLayer||[];" +
    "function gtag(){dataLayer.push(arguments);}" +
    `gtag('consent','default',{${predvolby},wait_for_update:500});`
  );
}

/** Zmena súhlasu bez obnovenia stránky. */
export function googleAktualizacia(
  stav: Record<string, "granted" | "denied">,
  volba?: { analytics: boolean; marketing: boolean },
): string {
  // Súhlas ide cez `gtag` (objekt `arguments`) — obyčajné pole v dataLayer
  // by Google nespracoval ako zmenu súhlasu. Udalosť `consent_update` je
  // len pre GTM, aby vedel spustiť značky čakajúce na súhlas.
  const udalost = volba
    ? `dataLayer.push({event:'consent_update',analytics:${!!volba.analytics},marketing:${!!volba.marketing}});`
    : "";
  return `gtag('consent','update',${JSON.stringify(stav)});` + udalost;
}

/** Adresa gtag.js pre dané ID. Volá sa len s už overeným identifikátorom. */
export function gtagUrl(id: string): string {
  return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
}

/** Spustenie GA4 a Google Ads nad už načítaným gtag.js. */
export function googleKonfig(m: Merania): string {
  const o = overMerania(m);
  const riadky: string[] = ["gtag('js',new Date());"];
  // `anonymize_ip` nie je v GA4 nastaviteľné (robí sa vždy), ale
  // `ads_data_redaction` pri odmietnutej reklame áno — nastavuje ho
  // Consent Mode sám, tu netreba nič.
  if (o.ga4) riadky.push(`gtag('config',${JSON.stringify(o.ga4)});`);
  if (o.googleAds) riadky.push(`gtag('config',${JSON.stringify(o.googleAds)});`);
  return riadky.join("");
}

/** Skript Google Tag Manageru. */
export function gtmSkript(id: string): string {
  const bezpecne = overId("gtm", id);
  if (!bezpecne) return "";
  return (
    "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});" +
    "var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';" +
    "j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;" +
    `f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(bezpecne)});`
  );
}

/** Načítanie knižnice fbq — bez inicializácie pixelu; opakovane neškodí. */
const META_ZAKLAD =
  "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?" +
  "n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;" +
  "n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;" +
  "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}" +
  "(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');";

/**
 * Skript Meta Pixelu. Spúšťa sa len po súhlase s marketingom.
 *
 * `trackSingle`, nie `track`: na stránke podujatia môže bežať aj pixel
 * organizátora a `track` by poslal udalosť VŠETKÝM inicializovaným pixelom —
 * organizátor by tak dostával údaje o návštevách cudzích podujatí.
 */
export function metaSkript(id: string): string {
  const bezpecne = overId("metaPixel", id);
  if (!bezpecne) return "";
  const i = JSON.stringify(bezpecne);
  return META_ZAKLAD + `fbq('init',${i});fbq('trackSingle',${i},'PageView');`;
}

/** Skript TikTok Pixelu. Spúšťa sa len po súhlase s marketingom. */
export function tiktokSkript(id: string): string {
  const bezpecne = overId("tiktokPixel", id);
  if (!bezpecne) return "";
  return (
    "!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];" +
    'ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];' +
    "ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};" +
    "for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);" +
    "ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};" +
    'ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";' +
    "ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};" +
    'n=d.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;' +
    'e=d.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};' +
    `ttq.load(${JSON.stringify(bezpecne)});ttq.page();}(window,document,'ttq');`
  );
}

export type Nakup = {
  /** Číslo objednávky — bez neho by sa konverzia počítala viackrát. */
  objednavka: string;
  suma: number;
  mena?: string;
};

/**
 * Konverzia „nákup".
 *
 * `transaction_id` aj `eventID` sú tam zámerne: podľa nich Google aj Meta
 * rozpoznajú, že ide o tú istú objednávku, keby sa stránka s potvrdením
 * obnovila. Bez nich by jeden nákup vyšiel ako tri.
 */
export function kodNakupu(m: Merania, n: Nakup): string {
  const o = overMerania(m);
  const mena = (n.mena || "EUR").toUpperCase();
  const suma = Math.round(n.suma * 100) / 100;
  const riadky: string[] = [];

  if (o.ga4) {
    riadky.push(
      `gtag('event','purchase',{transaction_id:${JSON.stringify(n.objednavka)},` +
        `value:${suma},currency:${JSON.stringify(mena)},send_to:${JSON.stringify(o.ga4)}});`,
    );
  }
  // Google Ads konverzia potrebuje okrem ID aj návestie; bez neho by sa
  // zaznamenala do nesprávnej akcie, tak sa radšej nepošle nič.
  if (o.googleAds && o.konverznaNavestie) {
    riadky.push(
      `gtag('event','conversion',{send_to:${JSON.stringify(`${o.googleAds}/${o.konverznaNavestie}`)},` +
        `value:${suma},currency:${JSON.stringify(mena)},transaction_id:${JSON.stringify(n.objednavka)}});`,
    );
  }
  if (o.metaPixel) {
    riadky.push(
      `if(window.fbq){fbq('trackSingle',${JSON.stringify(o.metaPixel)},'Purchase',` +
        `{value:${suma},currency:${JSON.stringify(mena)}},` +
        `{eventID:${JSON.stringify(n.objednavka)}});}`,
    );
  }
  // event_id = číslo objednávky — ten istý, aký posiela server (Events API),
  // takže TikTok oba záznamy spojí do jedného nákupu.
  if (o.tiktokPixel) {
    riadky.push(
      `if(window.ttq){ttq.track('CompletePayment',{value:${suma},currency:${JSON.stringify(mena)},` +
        `content_type:'product'},{event_id:${JSON.stringify(n.objednavka)}});}`,
    );
  }
  return riadky.join("");
}

// --- Meracie kódy organizátora --------------------------------------------
//
// Organizátor si v Marketingu vyplní vlastné GA4, Google Ads a Meta Pixel
// (`pixel_settings`). Vkladajú sa LEN na stránku jeho podujatia a na
// potvrdenie nákupu jeho podujatia, a LEN po súhlase s cookies — je to
// meranie treťou stranou a lišta súhlasu ho výslovne spomína.
//
// ZÁMERNE BEZ TAG MANAGERA: kontajner GTM vie spustiť ľubovoľný JavaScript
// a organizátor by ho mal na našom webe vrátane platby. Tvar ID sa overuje
// rovnako ako pri platformových kódoch.
//
// Udalosti sa posielajú cielene (`send_to`, `trackSingle`), aby kód
// organizátora nedostával návštevy cudzích podujatí.

export type MeraniaOrganizatora = Pick<
  Merania,
  "ga4" | "googleAds" | "konverznaNavestie" | "metaPixel"
>;

export function overMeraniaOrganizatora(m: MeraniaOrganizatora): MeraniaOrganizatora {
  return {
    ga4: overId("ga4", m.ga4),
    googleAds: overId("googleAds", m.googleAds),
    konverznaNavestie: overId("konverznaNavestie", m.konverznaNavestie),
    metaPixel: overId("metaPixel", m.metaPixel),
  };
}

/**
 * Zobrazenie stránky podujatia pre kódy organizátora. Predpokladá, že
 * `gtag` (Consent Mode) je už pripravený — komponent ho vloží pred týmto.
 */
export function kodZobrazeniaOrganizatora(
  m: MeraniaOrganizatora,
  povolene: { analytika: boolean; marketing: boolean },
): string {
  const o = overMeraniaOrganizatora(m);
  const r: string[] = [];
  // `send_page_view: false` + vlastná udalosť so `send_to`: bez toho by
  // config posielal zobrazenia aj pri ďalších prechodoch po webe.
  if (povolene.analytika && o.ga4) {
    r.push(`gtag('config',${JSON.stringify(o.ga4)},{send_page_view:false});`);
    r.push(`gtag('event','page_view',{send_to:${JSON.stringify(o.ga4)}});`);
  }
  if (povolene.marketing && o.googleAds) {
    r.push(`gtag('config',${JSON.stringify(o.googleAds)},{send_page_view:false});`);
  }
  if (povolene.marketing && o.metaPixel) {
    const i = JSON.stringify(o.metaPixel);
    r.push(META_ZAKLAD + `fbq('init',${i});fbq('trackSingle',${i},'PageView');`);
  }
  return r.join("");
}

/** Nákup pre kódy organizátora — rovnaké číslo objednávky ako platforma. */
export function kodNakupuOrganizatora(
  m: MeraniaOrganizatora,
  n: Nakup,
  povolene: { analytika: boolean; marketing: boolean },
): string {
  const o = overMeraniaOrganizatora(m);
  const mena = JSON.stringify((n.mena || "EUR").toUpperCase());
  const suma = Math.round(n.suma * 100) / 100;
  const obj = JSON.stringify(n.objednavka);
  const r: string[] = [];
  // Po návrate z platobnej brány je stránka načítaná nanovo a cieľ ešte nie
  // je nakonfigurovaný — bez configu by sa udalosť so `send_to` stratila.
  if (povolene.marketing && o.ga4) {
    r.push(`gtag('config',${JSON.stringify(o.ga4)},{send_page_view:false});`);
  }
  if (povolene.marketing && o.googleAds) {
    r.push(`gtag('config',${JSON.stringify(o.googleAds)},{send_page_view:false});`);
  }
  if (povolene.marketing && o.ga4) {
    r.push(
      `gtag('event','purchase',{transaction_id:${obj},value:${suma},currency:${mena},` +
        `send_to:${JSON.stringify(o.ga4)}});`,
    );
  }
  if (povolene.marketing && o.googleAds && o.konverznaNavestie) {
    r.push(
      `gtag('event','conversion',{send_to:${JSON.stringify(`${o.googleAds}/${o.konverznaNavestie}`)},` +
        `value:${suma},currency:${mena},transaction_id:${obj}});`,
    );
  }
  if (povolene.marketing && o.metaPixel) {
    const i = JSON.stringify(o.metaPixel);
    r.push(
      META_ZAKLAD +
        `fbq('init',${i});fbq('trackSingle',${i},'Purchase',{value:${suma},currency:${mena}},{eventID:${obj}});`,
    );
  }
  return r.join("");
}

/**
 * Impact (impact.com) — affiliate meranie platformy eticketo. Účet je
 * jeden pre celý web, preto je identifikátor natvrdo, nie v nastaveniach.
 * Kategória `marketing`: `transformLinks` prepisuje odkazy partnerov
 * a `trackImpression` ukladá identifikátor kliknutia.
 */
export const IMPACT_UTT_URL =
  "https://utt.impactcdn.com/P-A8429334-13bf-482b-946b-33f3aa1f90161.js";

export function impactSkript(): string {
  return (
    "(function(i,m,p,a,c,t){c.ire_o=p;c[p]=c[p]||function(){(c[p].a=c[p].a||[]).push(arguments)};" +
    "t=a.createElement(m);var z=a.getElementsByTagName(m)[0];t.async=1;t.src=i;z.parentNode.insertBefore(t,z)})" +
    `(${JSON.stringify(IMPACT_UTT_URL)},'script','impactStat',document,window);` +
    "impactStat('transformLinks');impactStat('trackImpression');"
  );
}
