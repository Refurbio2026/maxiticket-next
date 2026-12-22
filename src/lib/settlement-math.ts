// Peňažná matematika vyúčtovania organizátora.
//
// Vyčlenené z `settlements.functions.ts`, aby sa dala otestovať bez databázy —
// chyba tu znamená, že organizátor dostane zaplatené zle.
/** Zaokrúhlenie na centy. `Number.EPSILON` drží prípady ako 1.005. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type SettlementTotals = {
  gross_amount: number;
  refunded_amount: number;
  commission_amount: number;
  costs_amount: number;
  cash_amount: number;
  net_amount: number;
  /** Základ provízie z pokladne (tržba − vrátené z pokladne). */
  pos_base_amount: number;
};

/**
 * Súčty jedného vyúčtovania.
 *
 * Provízia sa počíta zo skutočnej tržby, teda až po odpočítaní vrátených
 * peňazí. Náklady (napr. tlač vstupeniek) idú až po provízii — platforma si
 * neberie podiel zo zisku, ale z predaja.
 */
export function computeSettlementTotals(opts: {
  gross: number;
  refunded: number;
  costsAmount: number;
  /** Sadzba provízie v percentách. */
  rate: number;
  /**
   * Hotovosť z pokladne (po stornách), ktorú organizátor už drží. Je v tržbe
   * aj v základe provízie, ale z výplaty sa odpočíta — nedostane ju dvakrát.
   * Záporná čistá suma = organizátor dlhuje platforme (províziu z hotovosti).
   */
  cashHeld?: number;
  /**
   * Časť tržby a vrátených peňazí, ktorá prišla z pokladne (sú už v `gross`
   * a `refunded`). Provízia sa z nej počíta sadzbou `ratePos`; zvyšok
   * (online) sadzbou `rate`. Bez `ratePos` platí pre všetko `rate`.
   */
  posGross?: number;
  posRefunded?: number;
  ratePos?: number | null;
}): SettlementTotals {
  const { gross, refunded, costsAmount, rate } = opts;
  const cash = round2(Math.max(0, opts.cashHeld ?? 0));
  const base = round2(gross - refunded);
  const posBase = round2((opts.posGross ?? 0) - (opts.posRefunded ?? 0));
  const ratePos = opts.ratePos ?? rate;
  const commission = round2(((base - posBase) * rate) / 100 + (posBase * ratePos) / 100);
  return {
    gross_amount: round2(gross),
    refunded_amount: round2(refunded),
    commission_amount: commission,
    costs_amount: round2(costsAmount),
    cash_amount: cash,
    net_amount: round2(base - commission - costsAmount - cash),
    pos_base_amount: posBase,
  };
}
