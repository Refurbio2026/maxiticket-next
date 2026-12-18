// Protokol medzi mobilným skenerom (mobile/skener) a serverom (/api/skener/*).
//
// Mobilná appka má kópiu týchto typov v `mobile/skener/src/protokol.ts`.
// Keď tu niečo zmeníš, zmeň to aj tam — a zvýš `VERZIA_PROTOKOLU`, aby stará
// appka vedela povedať „aktualizuj ma“ namiesto tichého zlyhania.

export const VERZIA_PROTOKOLU = 1;

export type Smer = "in" | "out";

export type VysledokSkenu =
  | "valid" // prvý vstup
  | "reentry" // opakovaný vstup po výstupe
  | "duplicate" // je už vnútri
  | "exit" // odpípnutý pri odchode
  | "not_inside" // odchod so vstupenkou, ktorá nie je vnútri
  | "refunded"
  | "invalid";

/** Výsledky, pri ktorých človek prejde (dnu alebo von). */
export const PRESIEL: VysledokSkenu[] = ["valid", "reentry", "exit"];

export type TerminSkenera = {
  id: string;
  datum: string; // YYYY-MM-DD
  cas: string; // HH:MM:SS
  stav: string; // stav termínu (on_sale, sold_out, …)
  predane: number;
  vnutri: number;
};

export type PodujatieSkenera = {
  id: string;
  nazov: string;
  miesto: string;
  mesto: string;
  obrazok: string | null;
  terminy: TerminSkenera[];
};

/** Jedna vstupenka v offline balíku. Kód sa neposiela, len jeho odtlačok. */
export type VstupenkaBaliku = {
  /** Kľúč stavu: `T:<uuid>` alebo `OM:<id_seat>`. */
  k: string;
  /** SHA-256 vytlačeného kódu, hex, prvých 32 znakov. */
  h: string;
  /** Popis miesta (rad, sedadlo) alebo typ vstupenky. */
  m: string | null;
  /** Refundovaná alebo inak neplatná — neprejde. */
  x?: 1;
  /** Vnútri v čase stiahnutia. */
  v?: 1;
  /** Aspoň raz už vošla (ďalší vstup je opakovaný). */
  p?: 1;
};

export type OfflineBalik = {
  verzia: number;
  event_id: string;
  event_date_id: string;
  nazov: string;
  datum: string;
  cas: string;
  stiahnute: string; // ISO
  vstupenky: VstupenkaBaliku[];
};

/** Sken, ktorý posiela zariadenie (online hneď, offline pri synchronizácii). */
export type SkenZariadenia = {
  /** UUID, ktoré vytvorí zariadenie — vďaka nemu sa sken nezapíše dvakrát. */
  id: string;
  event_date_id: string;
  kod: string;
  smer: Smer;
  /** Čas skenu na zariadení (ISO). */
  cas: string;
  /** Rozhodnutie zariadenia v offline režime (len na porovnanie). */
  offline_vysledok?: VysledokSkenu;
  zariadenie?: string | null;
};

export type OdpovedSkenu = {
  id: string;
  ok: boolean;
  vysledok: VysledokSkenu;
  sprava: string;
  miesto: string | null;
  /** Kľúč stavu vstupenky, aby si zariadenie vedelo aktualizovať svoj zoznam. */
  k: string | null;
  /** Server rozhodol inak než zariadenie offline (napr. vstupenka prešla na inom zariadení). */
  rozpor?: boolean;
};

export type StavTerminuSkenera = {
  event_date_id: string;
  predane: number;
  vnutri: number;
  vstupov: number;
  vystupov: number;
  odmietnute: number;
  posledne: SkenVPrehlade[];
};

export type SkenVPrehlade = {
  id: string;
  cas: string;
  smer: Smer | null;
  vysledok: VysledokSkenu;
  miesto: string | null;
  zariadenie: string | null;
  offline: boolean;
  sprava: string | null;
};

export const TEXT_VYSLEDKU: Record<VysledokSkenu, string> = {
  valid: "Vstup povolený",
  reentry: "Opakovaný vstup",
  duplicate: "Už je vnútri",
  exit: "Odchod zaznamenaný",
  not_inside: "Nie je vnútri",
  refunded: "Vstupenka bola vrátená",
  invalid: "Neplatná vstupenka",
};
