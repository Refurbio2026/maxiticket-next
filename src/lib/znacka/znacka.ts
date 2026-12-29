// Vzhľad webu podľa domény (whitelabel). Izomorfné: typ a skladanie CSS.
//
// Bez tenanta (eticketo.eu, subdomény organizátorov, localhost) je `null`
// a web vyzerá ako eTicketo.

export type Znacka = {
  slug: string;
  nazov: string;
  logoSvetle: string | null;
  logoTmave: string | null;
  favicon: string | null;
  farbaPrimarna: string | null;
  farbaAkcent: string | null;
  /** Náhľad na inej doméne (eticketo.eu?nahlad=slug), nie ostrá doména tenanta. */
  nahlad?: boolean;
};

export const COOKIE_NAHLADU = "znacka_nahlad";

const FARBA = /^#[0-9a-fA-F]{6}$/;
const URL_OBRAZKA = /^https:\/\/[^\s"'<>()]+$|^\/[^\s"'<>()]*$/;

/** Bezpečná adresa obrázka (https alebo cesta na našom webe), inak null. */
export function bezpecnaAdresa(u: string | null | undefined): string | null {
  const v = (u ?? "").trim();
  return v && URL_OBRAZKA.test(v) ? v : null;
}

/** Biely alebo tmavý text na danom pozadí (podľa jasu). */
export function textNaFarbe(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#111111" : "#ffffff";
}

/**
 * CSS, ktoré prepíše farby eTicketa farbami tenanta. Hodnoty sú overené
 * regulárnym výrazom, takže sa do štýlu nedá vložiť nič iné než farba.
 */
export function cssZnacky(z: Znacka | null): string {
  if (!z) return "";
  const p = z.farbaPrimarna && FARBA.test(z.farbaPrimarna) ? z.farbaPrimarna : null;
  if (!p) return "";
  const a = z.farbaAkcent && FARBA.test(z.farbaAkcent) ? z.farbaAkcent : p;
  const t = textNaFarbe(p);
  return (
    `:root,:root.dark,:root.light{` +
    `--primary:${p};--ring:${p};--accent:${a};--primary-foreground:${t};` +
    `--gradient-flame:linear-gradient(135deg,${p},${a});}`
  );
}
