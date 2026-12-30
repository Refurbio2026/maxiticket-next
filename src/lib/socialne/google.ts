// Google pre marketing (Firemný profil, YouTube, Analytics 4) — čisté pomocníky
// bez sieťových volaní. Pripojenie je jeden firemný účet Google pre celú
// platformu; refresh token je zašifrovaný v `integration_credentials`
// (provider `google_marketing`) a do prehliadača sa nikdy nedostane.

export const PROVIDER_GOOGLE_MARKETING = "google_marketing";

export const KLUCE_GOOGLE = {
  clientId: "CLIENT_ID",
  clientSecret: "CLIENT_SECRET",
  refreshToken: "REFRESH_TOKEN",
  ucet: "UCET",
  lokacia: "GBP_LOCATION",
  ga4: "GA4_PROPERTY",
} as const;

/** Oprávnenia: Firemný profil, nahrávanie a čítanie YouTube, čítanie Analytics. */
export const SCOPES_GOOGLE = [
  "https://www.googleapis.com/auth/business.manage",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
  "openid",
  "email",
] as const;

/** `accounts/123/locations/456` z hodnoty zadanej v admine (aj s medzerami alebo URL). */
export function normalizujLokaciu(v: string | null | undefined): string | null {
  const m = /accounts\/(\d{3,30})\/locations\/(\d{3,30})/.exec((v ?? "").trim());
  return m ? `accounts/${m[1]}/locations/${m[2]}` : null;
}

/** Číslo GA4 vlastníctva z „123456789“, „properties/123456789“ alebo URL. */
export function normalizujGa4(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  const m = /(?:properties\/|^|p)(\d{6,15})(?:\b|$)/.exec(t);
  return m ? m[1] : null;
}

export type RiadokGa = {
  den: string;
  pouzivatelia: number;
  navstevy: number;
  zobrazenia: number;
  udalosti: number;
};
export type ZdrojGa = { kanal: string; navstevy: number; pouzivatelia: number };

type OdpovedGa = {
  rows?: Array<{
    dimensionValues?: Array<{ value?: string }>;
    metricValues?: Array<{ value?: string }>;
  }>;
};

const cislo = (v: string | undefined) => {
  const n = Number(v ?? "0");
  return Number.isFinite(n) ? n : 0;
};

/** Report po dňoch (dimenzia date = YYYYMMDD) → zoradené dni YYYY-MM-DD. */
export function spracujDniGa(o: OdpovedGa): RiadokGa[] {
  return (o.rows ?? [])
    .map((r) => {
      const d = r.dimensionValues?.[0]?.value ?? "";
      const m = r.metricValues ?? [];
      return {
        den: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
        pouzivatelia: cislo(m[0]?.value),
        navstevy: cislo(m[1]?.value),
        zobrazenia: cislo(m[2]?.value),
        udalosti: cislo(m[3]?.value),
      };
    })
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.den))
    .sort((a, b) => a.den.localeCompare(b.den));
}

export function spracujZdrojeGa(o: OdpovedGa): ZdrojGa[] {
  return (o.rows ?? [])
    .map((r) => ({
      kanal: r.dimensionValues?.[0]?.value || "(neurčené)",
      navstevy: cislo(r.metricValues?.[0]?.value),
      pouzivatelia: cislo(r.metricValues?.[1]?.value),
    }))
    .sort((a, b) => b.navstevy - a.navstevy);
}

/** Riadok všeobecného reportu GA4: hodnoty dimenzií a metrík v poradí dotazu. */
export type RiadokTabulkyGa = { d: string[]; m: number[] };

/** Všeobecný report (ľubovoľné dimenzie a metriky) → riadky. */
export function spracujTabulkuGa(o: OdpovedGa): RiadokTabulkyGa[] {
  return (o.rows ?? []).map((r) => ({
    d: (r.dimensionValues ?? []).map((v) => v.value || "(neurčené)"),
    m: (r.metricValues ?? []).map((v) => cislo(v.value)),
  }));
}

/** Kroky nákupného procesu v poradí (štandard GA4 e-commerce). */
export const KROKY_LIEVIKA = [
  { udalost: "view_item", nazov: "Zobrazenie podujatia" },
  { udalost: "add_to_cart", nazov: "Výber vstupeniek" },
  { udalost: "begin_checkout", nazov: "Začiatok objednávky" },
  { udalost: "add_payment_info", nazov: "Platba" },
  { udalost: "purchase", nazov: "Nákup" },
] as const;

export type KrokLievika = { udalost: string; nazov: string; pocet: number };

export function lievikZRiadkov(riadky: RiadokTabulkyGa[]): KrokLievika[] {
  const podla = new Map(riadky.map((r) => [r.d[0], r.m[0] ?? 0]));
  return KROKY_LIEVIKA.map((k) => ({ ...k, pocet: podla.get(k.udalost) ?? 0 }));
}
