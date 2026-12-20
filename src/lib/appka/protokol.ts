// Protokol zákazníckej appky eTicketo (mobile/appka). Tú istú kópiu drží appka
// v mobile/appka/src/lib/protokol.ts — pri zmene zvýš VERZIA_PROTOKOLU v oboch.

export const VERZIA_PROTOKOLU = 1;

export type TerminAppky = {
  id: string;
  datum: string; // YYYY-MM-DD
  cas: string; // HH:MM alebo ""
  /** on_sale | box_office | coming_soon | sold_out */
  stav: string;
};

export type PodujatieAppky = {
  id: string;
  /** Cesta na webe, kde sa kupuje: /podujatia/<slug> */
  cesta: string;
  nazov: string;
  kategoria: string;
  mesto: string;
  miesto: string;
  obrazok: string | null;
  /** Najnižšia cena v eurách, null = neuvedená. */
  cenaOd: number | null;
  terminy: TerminAppky[];
  /** Súradnice miesta konania; null = nevieme (vzdialenosť sa neukáže). */
  lat: number | null;
  lng: number | null;
};

export type OdpovedPodujatia = {
  verzia: number;
  aktualizovane: string;
  podujatia: PodujatieAppky[];
};

export type VstupenkaAppky = {
  id: string;
  /** Podpísaný kód MT2.* — to isté, čo je na PDF. */
  kod: string;
  sedadlo: string | null;
  nazov: string;
  datum: string;
  cas: string;
  miesto: string;
  mesto: string;
  cesta: string | null;
  pouzita: boolean;
};

export type OdpovedVstupenky = { verzia: number; vstupenky: VstupenkaAppky[] };
