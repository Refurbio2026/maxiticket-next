// Whitelabel — tenanti (izomorfné pravidlá pre admin formulár aj server).
//
// Tie isté pravidlá sú ešte raz v databáze (migrácia 20261228120000_tenanti),
// aby sa nedali obísť zápisom mimo servera.
import { REZERVOVANE_SUBDOMENY, TVAR_SUBDOMENY } from "./subdomena";

export const STAVY_TENANTA = ["navrh", "aktivny", "pozastaveny"] as const;
export type StavTenanta = (typeof STAVY_TENANTA)[number];

export const NAZOV_STAVU_TENANTA: Record<StavTenanta, string> = {
  navrh: "Návrh",
  aktivny: "Aktívny",
  pozastaveny: "Pozastavený",
};

export const ROLY_CLENA = ["admin", "spravca"] as const;
export type RolaClena = (typeof ROLY_CLENA)[number];

export const NAZOV_ROLY_CLENA: Record<RolaClena, string> = {
  admin: "Admin tenanta",
  spravca: "Správca",
};

/** Verejná IP servera, na ktorú musí doména tenanta smerovať (A záznam). */
export const IP_SERVERA = "116.202.234.209";

/** Slug eTicketa — jediný tenant, ktorý smie používať domény eticketo.*. */
export const SLUG_ETICKETO = "eticketo";

const DOMENY_ETICKETA = ["eticketo.eu", "eticketo.com"];

const TVAR_DOMENY = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/** Prečo slug nejde použiť, alebo `null`. */
export function chybaSlugu(slug: string): string | null {
  if (!TVAR_SUBDOMENY.test(slug)) {
    return "Slug: 3–32 znakov, malé písmená bez diakritiky, číslice a spojovník (nie na začiatku ani na konci).";
  }
  if (slug !== SLUG_ETICKETO && (REZERVOVANE_SUBDOMENY as readonly string[]).includes(slug)) {
    return `Slug „${slug}“ je rezervovaný.`;
  }
  return null;
}

/** Návrh slugu z názvu firmy (bez diakritiky, s pomlčkami). */
export function navrhSlugu(nazov: string): string {
  const s = nazov
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(s\.?\s?r\.?\s?o\.?|a\.?\s?s\.?|o\.?\s?z\.?|spol)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
  return s.length >= 3 ? s : `${s || "tenant"}-wl`.slice(0, 32);
}

/** Doména v tvare, ako sa ukladá: malé písmená, bez protokolu, cesty a bodky na konci. */
export function normalizujDomenu(vstup: string): string {
  return vstup
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
}

/** Prečo doménu nejde priradiť tenantovi so slugom `slugTenanta`, alebo `null`. */
export function chybaDomeny(domena: string, slugTenanta: string): string | null {
  if (!TVAR_DOMENY.test(domena) || domena.length > 253) {
    return "Doména musí byť v tvare napr. vstupenky.divadlo.sk (bez https:// a lomky).";
  }
  const jeEticketo = DOMENY_ETICKETA.some((d) => domena === d || domena.endsWith(`.${d}`));
  if (jeEticketo && slugTenanta !== SLUG_ETICKETO) {
    return "Domény eticketo.eu a eticketo.com (a ich subdomény) patria eTicketu.";
  }
  return null;
}
