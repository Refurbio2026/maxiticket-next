// Konverzie Google Ads — jedna konfigurácia a jedna funkcia `track`.
//
// ID účtu (AW-…) a návestia konverzií NIE SÚ v kóde ani v gite: zadávajú sa
// v administrácii (Systém → Platobné brány → Meracie kódy), záloha je `.env`
// (`nastavenia.server.ts`). Tu je len zoznam, ktorá udalosť je ktorá
// konverzia a z ktorého nastavenia sa berie jej návestie.
//
// SÚHLAS: eticketo.eu nenačíta nič od Googlu, kým návštevník nesúhlasí
// (rozhodnutie z 20. 12. 2026, viď `suhlas.ts`). `gtag` preto existuje len
// po súhlase a konverzia sa bez súhlasu s marketingom nepošle — Google ju
// v tom prípade nemodeluje, a to je zámer.
import type { Merania } from "./kody";

/** Udalosť → nastavenie s návestím konverzie (časť za lomkou v `send_to`). */
export const KONVERZIE = {
  sign_up: "MERANIA_ADS_NAVESTIE_REGISTRACIA",
  purchase: "MERANIA_ADS_NAVESTIE",
} as const;
export type Konverzia = keyof typeof KONVERZIE;

/** Návestia z overených nastavení (`overMerania`), podľa udalosti. */
export function navestia(m: Merania): Partial<Record<Konverzia, string>> {
  const out: Partial<Record<Konverzia, string>> = {};
  if (m.navestieRegistracia) out.sign_up = m.navestieRegistracia;
  if (m.konverznaNavestie) out.purchase = m.konverznaNavestie;
  return out;
}

/** `AW-…/návestie` pre udalosť, alebo `null`, keď konverzia nie je nastavená. */
export function sendTo(m: Merania, udalost: string): string | null {
  if (!m.googleAds) return null;
  const n = navestia(m)[udalost as Konverzia];
  return n ? `${m.googleAds}/${n}` : null;
}

export type Okno = {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

export type Vlastnosti = {
  value?: number;
  currency?: string;
  transaction_id?: string;
  [k: string]: unknown;
};

/**
 * Udalosť do dataLayer a pri konverzii aj do Google Ads.
 *
 * - `dataLayer.push({event, ...props})` vždy — lokálne pole, bez súhlasu ho
 *   nikto nečíta; po súhlase ho spracuje GTM.
 * - `gtag('event','conversion', …)` len pre `sign_up` a `purchase`, len
 *   keď je konverzia nastavená, `gtag` existuje a je súhlas s marketingom.
 *
 * Vracia `send_to`, ak sa konverzia poslala.
 */
export function track(
  okno: Okno,
  m: Merania,
  udalost: string,
  props: Vlastnosti = {},
  marketing = false,
): string | null {
  okno.dataLayer = okno.dataLayer || [];
  okno.dataLayer.push({ event: udalost, ...props });

  const ciel = sendTo(m, udalost);
  if (!ciel || !marketing || typeof okno.gtag !== "function") return null;
  const parametre: Record<string, unknown> = {
    send_to: ciel,
    currency: (props.currency || "EUR").toUpperCase(),
  };
  if (typeof props.value === "number") parametre.value = Math.round(props.value * 100) / 100;
  if (props.transaction_id) parametre.transaction_id = props.transaction_id;
  okno.gtag("event", "conversion", parametre);
  return ciel;
}

// --- Nahlásenie nákupu najviac raz -----------------------------------------

/** Kľúč v localStorage so zoznamom už nahlásených objednávok. */
export const KLUC_NAHLASENYCH = "eticketo-ads-nahlasene";
/** Nákup sa hlási len krátko po zaplatení — nie pri návrate o týždeň neskôr. */
export const OKNO_NAKUPU_MS = 2 * 60 * 60 * 1000;
const MAX_ZAZNAMOV = 50;

/**
 * Smie sa nákup nahlásiť? Len zaplatená objednávka (stav zo servera),
 * zaplatená pred menej ako dvoma hodinami a ešte nenahlásená.
 */
export function smieNahlasitNakup(
  o: { id: string; stav: string; zaplatene: string | null | undefined },
  nahlasene: string[],
  teraz = Date.now(),
): boolean {
  if (o.stav !== "paid" || !o.zaplatene) return false;
  const kedy = Date.parse(o.zaplatene);
  if (!Number.isFinite(kedy)) return false;
  if (teraz - kedy > OKNO_NAKUPU_MS || kedy - teraz > 5 * 60_000) return false;
  return !nahlasene.includes(o.id);
}

export function precitajNahlasene(ulozene: string | null | undefined): string[] {
  try {
    const x = JSON.parse(ulozene || "[]");
    return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function pridajNahlasene(nahlasene: string[], id: string): string[] {
  return [...nahlasene.filter((x) => x !== id), id].slice(-MAX_ZAZNAMOV);
}
