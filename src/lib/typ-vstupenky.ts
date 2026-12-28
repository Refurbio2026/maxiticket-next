// Cena typu vstupenky — spoločná pre server (web aj pokladňa) a zobrazenie.
//
// Typ má jednu z troch cien:
//   - pevnú cenu (`price`),
//   - zľavu v percentách (`discount_pct`),
//   - zľavu o pevnú sumu (`discount_amount`, napr. −3 €).
// Zľava sa počíta zo základu: pri sedadle z ceny jeho zóny, bez sedadla
// zo základnej ceny podujatia. Zobrazená cena tak sedí s účtovanou.

export type TypCeny = {
  price: number | string | null;
  discount_pct?: number | string | null;
  discount_amount?: number | string | null;
};

const zaokruhli = (n: number) => Math.round(n * 100) / 100;

const kladne = (v: number | string | null | undefined): number | null => {
  const n = v === null || v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Percento zľavy, alebo `null` pri type bez percentuálnej zľavy. */
export function percentoTypu(t: TypCeny): number | null {
  const p = kladne(t.discount_pct);
  return p === null ? null : Math.min(100, p);
}

/** Zľava o sumu, alebo `null` pri type bez nej. Percento má prednosť. */
export function sumaZlavyTypu(t: TypCeny): number | null {
  if (percentoTypu(t) !== null) return null;
  const s = kladne(t.discount_amount);
  return s === null ? null : zaokruhli(s);
}

/** Jednotková cena typu pri danom základe (cena sedadla / základná cena). */
export function cenaTypu(t: TypCeny, zaklad: number): number {
  const pct = percentoTypu(t);
  if (pct !== null) return zaokruhli(Math.max(0, zaklad) * (1 - pct / 100));
  const suma = sumaZlavyTypu(t);
  if (suma !== null) return zaokruhli(Math.max(0, Math.max(0, zaklad) - suma));
  return zaokruhli(Number(t.price ?? 0));
}

/** Krátky popis pre výber: „−50 %“, „−3,00 €“ alebo „5,00 €“. */
export function popisTypu(t: TypCeny): string {
  const pct = percentoTypu(t);
  if (pct !== null) return `−${pct.toLocaleString("sk-SK")} %`;
  const suma = sumaZlavyTypu(t);
  if (suma !== null) return `−${suma.toFixed(2)} €`;
  return `${Number(t.price ?? 0).toFixed(2)} €`;
}
