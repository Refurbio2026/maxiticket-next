// Kategórie nákladov organizátora (pripomienka Lenky, 17. 11. 2026).
// Kľúč sa ukladá do `organizer_costs.category`; nový kľúč stačí pridať sem.
// Kľúč, ktorý odtiaľto zmizne, sa pri starých nákladoch ukáže tak, ako je.
export const KATEGORIE_NAKLADOV = {
  tlac: "Tlač vstupeniek a materiálov",
  citacky: "Prenájom čítačiek a techniky",
  reklama: "Reklama a propagácia",
  personal: "Personál",
  priestory: "Prenájom priestorov",
  doprava: "Doprava",
  poplatky: "Poplatky a služby",
  ine: "Iné",
} as const;

export type KategoriaNakladu = keyof typeof KATEGORIE_NAKLADOV;

export function nazovKategorie(k: string | null | undefined): string {
  if (!k) return "Nezaradené";
  return (KATEGORIE_NAKLADOV as Record<string, string>)[k] ?? k;
}
