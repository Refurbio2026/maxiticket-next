// Meny, v ktorých môže podujatie predávať. Obmedzené na tie, ktoré podporujú
// naše platobné brány (ComGate a GP webpay: EUR, CZK) — mena podujatia ide
// do objednávky, platobnej brány, faktúry aj vyúčtovania.
export const MENY_PODUJATIA = ["EUR", "CZK"] as const;
export type MenaPodujatia = (typeof MENY_PODUJATIA)[number];

export const NAZOV_MENY: Record<MenaPodujatia, string> = {
  EUR: "Euro (€)",
  CZK: "Česká koruna (Kč)",
};

/** Cena v mene podujatia, napr. „12,50 €“ alebo „350 Kč“. */
export function formatCena(suma: number, mena: string | null | undefined, jazyk = "sk-SK"): string {
  const m = (mena || "EUR").toUpperCase();
  return new Intl.NumberFormat(jazyk, {
    style: "currency",
    currency: m,
    minimumFractionDigits: m === "CZK" && Number.isInteger(suma) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(suma);
}
