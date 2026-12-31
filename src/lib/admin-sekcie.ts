// Sekcie administrácie a ktorá serverová funkcia patrí do ktorej.
//
// Admin bez záznamu v `admin_sekcie` má plný prístup (tak ostali všetci
// doterajší). Obmedzený admin smie volať len funkcie zo svojich sekcií —
// vynucuje to `requireSupabaseAuth` podľa `serverFnMeta` (súbor + názov),
// takže skrytie v menu nie je jediná ochrana.
//
// NOVÝ SÚBOR *.functions.ts S PRIHLÁSENÍM MUSÍ BYŤ TU — inak by ho obmedzený
// admin volal bez obmedzenia. Stráži to test `admin-sekcie.test.ts`.

export const SEKCIE = [
  { kluc: "prehlad", nazov: "Prehľad (dashboard)" },
  { kluc: "eticketo", nazov: "eticketo.eu — organizátori, vyúčtovanie, banka" },
  { kluc: "podujatia", nazov: "Podujatia, termíny, sály, kupóny" },
  { kluc: "predaj", nazov: "Predaj, platby, storno, zásielky" },
  { kluc: "pokladna", nazov: "POS / pokladňa" },
  { kluc: "data", nazov: "Dáta — kategórie, účinkujúci, obsah" },
  { kluc: "financie", nazov: "Financie" },
  { kluc: "marketing", nazov: "Marketing" },
  { kluc: "system", nazov: "Systém — používatelia, brány, šablóny" },
  { kluc: "reporty", nazov: "Reporty" },
] as const;

export type Sekcia = (typeof SEKCIE)[number]["kluc"];
export const KLUCE_SEKCII = SEKCIE.map((s) => s.kluc) as Sekcia[];

export function jeSekcia(v: string): v is Sekcia {
  return (KLUCE_SEKCII as string[]).includes(v);
}

/** Funkcia bez sekcie — smie ju každý prihlásený (vlastné údaje, číselníky). */
const VOLNE = null;

/** Jedna sekcia, viac sekcií (funkcia zdieľaná stránkami) alebo voľná. */
type Ciel = Sekcia | Sekcia[] | null;
type Mapovanie = Ciel | { [funkcia: string]: Ciel; "*": Ciel };

/** Súbor (relatívne k `src/lib/`) → sekcia, prípadne po funkciách. */
export const SEKCIA_SUBORU: Record<string, Mapovanie> = {
  // Vlastné údaje prihláseného / portál organizátora — bez admin sekcie.
  "account.functions.ts": VOLNE,
  "manualy.functions.ts": VOLNE,
  "organizer-vyplaty.functions.ts": VOLNE,
  "burza.functions.ts": VOLNE,
  // Kľúče organizátora sú jeho vlastné údaje; prehľad všetkých je Systém.
  "verejne-api.functions.ts": { adminApiPrehlad: "system", "*": VOLNE },
  "organizer-onboarding.functions.ts": VOLNE,
  "stripe-connect.functions.ts": VOLNE,
  "skener/skener.functions.ts": VOLNE,

  "admin-stats.functions.ts": {
    "*": "prehlad",
    listAdminOrders: "predaj",
    getFinanceStats: "financie",
  },
  "prehlad-podujati.functions.ts": "prehlad",
  "pritomnost/pritomnost.functions.ts": "prehlad",
  "statistiky-podujatia.functions.ts": "prehlad",

  "accounting-checks.functions.ts": "eticketo",
  "bank.functions.ts": "eticketo",
  "bank-ingest.functions.ts": "eticketo",
  // Terminály v pokladni sú pohľad na tie isté zariadenia.
  "devices.functions.ts": { "*": "eticketo", listDevices: ["eticketo", "pokladna"] },
  "om-mapovanie.functions.ts": "eticketo",
  "organizer-approvals.functions.ts": "eticketo",
  "organizer-costs.functions.ts": "eticketo",
  "organizer-finance.functions.ts": "eticketo",
  "organizers.functions.ts": "eticketo",
  "organizer-tickets.functions.ts": "eticketo",
  // Reporty predajov filtrujú podľa organizátora.
  "settlements.functions.ts": { "*": "eticketo", listOrganizerAccounts: ["eticketo", "reporty"] },
  "vratenia-prevodom.functions.ts": "eticketo",
  // Dôvody refundácie číta aj refundačný dialóg v Predaji.
  "refund-reasons.functions.ts": { "*": "eticketo", listRefundReasons: VOLNE },

  "coupons.functions.ts": "podujatia",
  "event-cancellation.functions.ts": "podujatia",
  "event-dates.functions.ts": "podujatia",
  "dizajn-vstupenky.functions.ts": "podujatia",
  "event-images.functions.ts": "podujatia",
  // Zoznam organizátorov a „moje podujatia" sú výbery vo formulároch a portál.
  "events.functions.ts": {
    "*": "podujatia",
    listOrganizers: VOLNE,
    listMyEvents: VOLNE,
    getMyEventById: VOLNE,
  },
  "layouts.functions.ts": "podujatia",
  "venues.functions.ts": "podujatia",
  "ticket-pdf.functions.ts": "podujatia",
  "waitlist.functions.ts": "podujatia",

  "cancellations.functions.ts": "predaj",
  "burza-admin.functions.ts": "predaj",
  "order-notes.functions.ts": "predaj",
  "posta/zasielky.functions.ts": "predaj",
  // Refund aj z párovania banky; faktúra aj z Financií → Online platby.
  "refunds.functions.ts": ["predaj", "eticketo"],
  "payments.functions.ts": {
    "*": "predaj",
    reissueInvoice: ["predaj", "financie"],
    reconcilePendingPayments: "system",
  },

  "pos.functions.ts": "pokladna",
  "pos-documents.functions.ts": "pokladna",
  "fiscal.functions.ts": "pokladna",

  "event-categories.functions.ts": "data",
  "event-groups.functions.ts": "data",
  "performers.functions.ts": "data",
  // Ceny zón na podujatie sa nastavujú vo formulári podujatia.
  "price-categories.functions.ts": { "*": "data", setEventZonePrices: "podujatia" },
  "site-pages.functions.ts": "data",

  "gateway-payments.functions.ts": ["financie", "predaj"],

  "marketing.functions.ts": "marketing",
  "event-marketing.functions.ts": "marketing",
  "marketing-auto/automacie.functions.ts": "marketing",
  "google-ads-api/google-ads.functions.ts": "marketing",
  "meta-ads-api/meta-ads.functions.ts": "marketing",
  "socialne/socialne.functions.ts": "marketing",

  "affiliate-admin.functions.ts": "system",
  "email-templates.functions.ts": "system",
  // Súhrn prevádzky je aj na dashboarde.
  "health.functions.ts": ["system", "prehlad"],
  "payment-settings.functions.ts": "system",
  "users.functions.ts": { "*": "system", mojeAdminSekcie: VOLNE },
  // Vlastnú dochádzku si zapisuje každý zamestnanec; prehľad a opravy len Systém.
  "dochadzka.functions.ts": {
    "*": VOLNE,
    prehladDochadzky: "system",
    upravZaznamDochadzky: "system",
  },
  "zmluvy.functions.ts": "eticketo",
  "google-disk.functions.ts": {
    "*": "eticketo",
    stavGoogleDisku: VOLNE,
    nastavGoogleDisk: "system",
    pripojGoogleDisk: "system",
    odpojGoogleDisk: "system",
    ulozExportNaDisk: ["eticketo", "reporty", "pokladna", "prehlad", "predaj"],
  },
  "newsletter/newsletter-admin.functions.ts": "marketing",
  "wallet-settings.functions.ts": "system",
  // Profily na sieťach sa upravujú v Marketingu.
  "socialne-siete.functions.ts": "marketing",
  "hlavna-stranka.functions.ts": "marketing",
  "partneri-predaja.functions.ts": "marketing",
  "whitelabel.functions.ts": "eticketo",
  // Tenanti (whitelabel) menia, kto smie predávať pod akou doménou — len Systém.
  "tenanty.functions.ts": "system",

  "sales-reports.functions.ts": "reporty",
};

/**
 * Sekcia volanej funkcie. `undefined` = súbor nie je v zozname (pre
 * obmedzeného admina sa odmietne — radšej zablokovať, než pustiť), `null` =
 * voľná funkcia.
 */
export function sekciaFunkcie(subor: string, funkcia: string): Ciel | undefined {
  const kluc = subor.replace(/^.*?src\/lib\//, "");
  const m = SEKCIA_SUBORU[kluc];
  if (m === undefined) return undefined;
  if (m === null || typeof m === "string" || Array.isArray(m)) return m;
  return funkcia in m ? m[funkcia] : m["*"];
}

/** Cesty administrácie → sekcia (najdlhšia zhoda). Manuály sú pre všetkých. */
const CESTY: Array<[string, Sekcia | null]> = [
  ["/admin/manualy", null],
  ["/admin/dochadzka", null],
  ["/admin/zmluvy", "eticketo"],
  ["/admin/whitelabel/tenanti", "system"],
  ["/admin/whitelabel", "eticketo"],
  ["/admin/google-disk", "eticketo"],
  ["/admin/eticketo", "eticketo"],
  ["/admin/events/marketing", "marketing"],
  ["/admin/events/ticket-design", "podujatia"],
  ["/admin/events", "podujatia"],
  ["/admin/sales", "predaj"],
  ["/admin/pos", "pokladna"],
  ["/admin/data", "data"],
  ["/admin/finance", "financie"],
  ["/admin/marketing", "marketing"],
  ["/admin/google-analytics", "marketing"],
  ["/admin/google-ads", "marketing"],
  ["/admin/meta-ads", "marketing"],
  ["/admin/newsletter", "marketing"],
  ["/admin/partneri-predaja", "marketing"],
  ["/admin/system", "system"],
  ["/admin/reports", "reporty"],
  ["/admin", "prehlad"],
];

export function sekciaCesty(cesta: string): Sekcia | null {
  const c = cesta.replace(/\/+$/, "") || "/";
  for (const [prefix, s] of CESTY) {
    if (
      c === prefix ||
      c.startsWith(prefix + "/") ||
      (prefix === "/admin/marketing" && c.startsWith(prefix))
    ) {
      return s;
    }
  }
  return null;
}

/** Smie admin s týmito sekciami (`null` = plný prístup) do danej sekcie? */
export function smieDoSekcie(povolene: readonly string[] | null, s: Ciel): boolean {
  if (s === null || povolene === null) return true;
  return (Array.isArray(s) ? s : [s]).some((x) => povolene.includes(x));
}
