// Brevo — čisté pomocníky (atribúty kontaktu, odberateľ zo súhlasu).

/** Vlastné atribúty kontaktu v Brevo a ich typ. */
export const ATRIBUTY = {
  ETICKETO_NAKUPY: "float",
  ETICKETO_POSLEDNY_NAKUP: "date",
  ETICKETO_KATEGORIE: "text",
  ETICKETO_MESTA: "text",
  ETICKETO_SUHLAS: "date",
} as const;

export type Segment = {
  nakupy: number;
  posledny_nakup: string | null;
  kategorie: string | null;
  mesta: string | null;
};

/**
 * Atribúty kontaktu. Z nich si marketing v Brevo poskladá segmenty
 * („kupovali divadlo v Trenčíne", „nekúpili nič pol roka"…).
 */
export function atributyKontaktu(
  o: { first_name: string | null; last_name: string | null; consent_at: string },
  s: Segment | null,
): Record<string, string | number> {
  const a: Record<string, string | number> = {
    ETICKETO_SUHLAS: o.consent_at.slice(0, 10),
    ETICKETO_NAKUPY: s?.nakupy ?? 0,
  };
  if (o.first_name) a.FIRSTNAME = o.first_name;
  if (o.last_name) a.LASTNAME = o.last_name;
  if (s?.posledny_nakup) a.ETICKETO_POSLEDNY_NAKUP = s.posledny_nakup;
  if (s?.kategorie) a.ETICKETO_KATEGORIE = s.kategorie.slice(0, 250);
  if (s?.mesta) a.ETICKETO_MESTA = s.mesta.slice(0, 250);
  return a;
}

/** Udalosti webhooku Breva, ktoré znamenajú „už mu nepíš". */
export function jeOdhlasenie(udalost: unknown): boolean {
  return (
    typeof udalost === "string" &&
    ["unsubscribed", "unsubscribe", "spam", "complaint", "contact_deleted"].includes(
      udalost.toLowerCase(),
    )
  );
}
