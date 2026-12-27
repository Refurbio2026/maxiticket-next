// Partneri predaja (vlastný affiliate program eTicketa) — izomorfné pomocníky.
//
// Partner (blog, médium, kino, influencer) dostane odkaz s UTM značkami
// `utm_source=partner&utm_medium=affiliate&utm_campaign=p_<kód>`. Zachytávanie
// zdroja nákupu (lib/zdroj) ich už ukladá do objednávky, takže predaj sa
// partnerovi pripíše bez zmeny v nákupnom procese. Pravidlo je to isté ako
// pri zdroji: posledný nepriamy zdroj pred nákupom.

export const UTM_SOURCE_PARTNER = "partner";
export const UTM_MEDIUM_PARTNER = "affiliate";
export const PREFIX_KAMPANE = "p_";

/** Kód partnera: malé písmená, číslice a pomlčka, 3–40 znakov. */
export function normalizujKod(kod: string): string {
  return kod
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function jePlatnyKod(kod: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(kod);
}

/** Hodnota `utm_campaign`, podľa ktorej sa objednávka pripíše partnerovi. */
export function kampanPartnera(kod: string): string {
  return `${PREFIX_KAMPANE}${kod}`;
}

/** Kód partnera z `utm_campaign`, alebo null, ak to nie je partnerská kampaň. */
export function kodZKampane(utmCampaign: string | null | undefined): string | null {
  if (!utmCampaign || !utmCampaign.startsWith(PREFIX_KAMPANE)) return null;
  const kod = utmCampaign.slice(PREFIX_KAMPANE.length);
  return jePlatnyKod(kod) ? kod : null;
}

/** Odkaz pre partnera — na hlavnú stránku alebo na konkrétnu cestu (napr. podujatie). */
export function odkazPartnera(zaklad: string, kod: string, cesta = "/"): string {
  const u = new URL(cesta.startsWith("/") ? cesta : `/${cesta}`, zaklad);
  u.searchParams.set("utm_source", UTM_SOURCE_PARTNER);
  u.searchParams.set("utm_medium", UTM_MEDIUM_PARTNER);
  u.searchParams.set("utm_campaign", kampanPartnera(kod));
  return u.toString();
}

/** Provízia z tržby (po refundáciách), zaokrúhlená na centy. */
export function proviziaZ(trzba: number, percento: number): number {
  return Math.round(Math.max(0, trzba) * Math.max(0, percento)) / 100;
}
