// Dizajn vstupenky — spoločný tvar pre PDF (e-mail), tri tlačové formáty
// pokladne a editor s náhľadom. Izomorfné: bez prístupu k databáze.
//
// Skladá sa z nastavenia organizátora (platí pre všetky jeho podujatia)
// a doplnku podujatia: logá partnerov podujatia sa pridajú za logá
// organizátora, text pod názvom podujatia prebije text organizátora.

export const MAX_LOG = 6;
export const MAX_TEXT_HORE = 200;
export const MAX_TEXT_DOLE = 300;

export type DizajnVstupenky = {
  /** Meno organizátora do hlavičky; prázdne = eticketo.eu. */
  nazov: string | null;
  /** Hlavné logo do hlavičky (adresa v úložisku). */
  logo: string | null;
  /** Akcentová farba `#RRGGBB`. */
  farba: string | null;
  /** Logá partnerov (adresy v úložisku), najviac 6 spolu. */
  loga: string[];
  /** Text pod názvom podujatia (napr. „Vstup od 18:00“). */
  textHore: string | null;
  /** Text nad pätkou (kontakt, pokyny). */
  textDole: string | null;
  /** „Usporiadateľ: …“ alebo null, keď ho organizátor nechce. */
  usporiadatel: string | null;
};

export const PRAZDNY_DIZAJN: DizajnVstupenky = {
  nazov: null,
  logo: null,
  farba: null,
  loga: [],
  textHore: null,
  textDole: null,
  usporiadatel: null,
};

const orez = (t: string | null | undefined, max: number): string | null => {
  const v = (t ?? "").replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : null;
};

/** Zloží dizajn organizátora a doplnok podujatia do výsledného dizajnu. */
export function zlozDizajn(
  org: Partial<DizajnVstupenky> | null | undefined,
  podujatie?: { loga?: string[] | null; textHore?: string | null } | null,
): DizajnVstupenky {
  const loga = [...(org?.loga ?? []), ...(podujatie?.loga ?? [])]
    .map((u) => u.trim())
    .filter(Boolean);
  return {
    nazov: orez(org?.nazov, 120),
    logo: org?.logo?.trim() || null,
    farba: /^#[0-9a-fA-F]{6}$/.test(org?.farba ?? "") ? (org?.farba as string) : null,
    loga: [...new Set(loga)].slice(0, MAX_LOG),
    textHore: orez(podujatie?.textHore, MAX_TEXT_HORE) ?? orez(org?.textHore, MAX_TEXT_HORE),
    textDole: orez(org?.textDole, MAX_TEXT_DOLE),
    usporiadatel: orez(org?.usporiadatel, 300),
  };
}
