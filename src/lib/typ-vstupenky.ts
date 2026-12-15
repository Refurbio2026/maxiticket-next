// Cena typu vstupenky — spoločná pre server (web aj pokladňa) a zobrazenie.
//
// Typ má buď pevnú cenu (`price`), alebo zľavu v percentách (`discount_pct`).
// Percento sa počíta zo základu: pri sedadle z ceny jeho zóny, bez sedadla
// zo základnej ceny podujatia. Zobrazená cena tak sedí s účtovanou.

export type TypCeny = {
  price: number | string | null;
  discount_pct?: number | string | null;
};

const zaokruhli = (n: number) => Math.round(n * 100) / 100;

/** Percento zľavy, alebo `null` pri type s pevnou cenou. */
export function percentoTypu(t: TypCeny): number | null {
  const p = t.discount_pct === null || t.discount_pct === undefined ? NaN : Number(t.discount_pct);
  return Number.isFinite(p) && p > 0 ? Math.min(100, p) : null;
}

/** Jednotková cena typu pri danom základe (cena sedadla / základná cena). */
export function cenaTypu(t: TypCeny, zaklad: number): number {
  const pct = percentoTypu(t);
  if (pct !== null) return zaokruhli(Math.max(0, zaklad) * (1 - pct / 100));
  return zaokruhli(Number(t.price ?? 0));
}

/** Krátky popis pre výber: „−50 %“ alebo „5,00 €“. */
export function popisTypu(t: TypCeny): string {
  const pct = percentoTypu(t);
  if (pct !== null) return `−${pct.toLocaleString("sk-SK")} %`;
  return `${Number(t.price ?? 0).toFixed(2)} €`;
}
