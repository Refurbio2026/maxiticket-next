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
  /** Logá v pätke (napr. financovanie z EÚ). */
  pataLoga: { src: string; alt: string }[];
  /** Text práv v pätke (už s doplneným rokom), alebo null = text eTicketa. */
  pataText: string | null;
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

/** Logá do pätky z JSONB stĺpca — len bezpečné adresy, najviac 6. */
export function pataLogaZDb(v: unknown): { src: string; alt: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => {
      const o = (x ?? {}) as { src?: unknown; alt?: unknown };
      const src = bezpecnaAdresa(typeof o.src === "string" ? o.src : null);
      const alt = typeof o.alt === "string" ? o.alt.trim().slice(0, 120) : "";
      return src ? { src, alt } : null;
    })
    .filter((x): x is { src: string; alt: string } => x !== null)
    .slice(0, 6);
}

/** Text práv do pätky: orezaný, {rok} = aktuálny rok. */
export function pataTextZDb(v: unknown, rok = new Date().getFullYear()): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, 200);
  return t ? t.replaceAll("{rok}", String(rok)) : null;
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
