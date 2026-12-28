// Poplatok burzy vstupeniek (ET-170) — spoločný výpočet pre server aj účet
// zákazníka, aby suma, ktorú predávajúci uvidí pred ponukou, sedela s tým,
// čo mu po predaji vrátime. Kupujúci platí vždy nominálnu cenu.

export type NastavenieBurzy = { pct: number; min: number };

export const PREDVOLENE_NASTAVENIE_BURZY: NastavenieBurzy = { pct: 5, min: 0.5 };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Poplatok zo sumy, ktorá sa má predávajúcemu vrátiť: percento, najmenej `min`, najviac celá suma. */
export function poplatokBurzy(suma: number, n: NastavenieBurzy): number {
  if (!Number.isFinite(suma) || suma <= 0) return 0;
  const pct = Math.max(0, n.pct);
  const min = Math.max(0, n.min);
  if (pct === 0 && min === 0) return 0;
  return r2(Math.min(suma, Math.max(min, (suma * pct) / 100)));
}

/** Rozpis pre predávajúceho: koľko sa strhne a koľko mu vrátime. */
export function vyplataZBurzy(suma: number, n: NastavenieBurzy) {
  const s = r2(Math.max(0, suma));
  const poplatok = poplatokBurzy(s, n);
  return { suma: s, poplatok, vyplata: r2(s - poplatok) };
}
