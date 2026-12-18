// Rozhodnutie skenu bez internetu — z balíka stiahnutého pred podujatím.
// Pravidlá sú rovnaké ako v databázovej funkcii `skener_zapis` na serveri:
//   vstup:  vnútri → už je vnútri; inak prvý alebo opakovaný vstup
//   výstup: vonku → nie je vnútri; inak odchod
// Server po synchronizácii rozhodne znova; keď sa líši (vstupenka prešla na
// inom zariadení), sken sa označí ako rozpor.
import type { Smer, VysledokSkenu } from "./protokol";

export type StavVstupenky = {
  /** neplatná (vrátená, stornovaná) */
  x: boolean;
  /** vnútri */
  v: boolean;
  /** aspoň raz vošla */
  p: boolean;
};

export type OfflineRozhodnutie = {
  vysledok: VysledokSkenu;
  sprava: string;
  /** Nový stav vstupenky, keď sa sken prijme. */
  novy: StavVstupenky | null;
};

export function rozhodniOffline(stav: StavVstupenky | null, smer: Smer): OfflineRozhodnutie {
  if (!stav) {
    return {
      vysledok: "invalid",
      sprava: "Vstupenka nie je v stiahnutom zozname tohto termínu.",
      novy: null,
    };
  }
  if (stav.x) {
    return {
      vysledok: "refunded",
      sprava: "Vstupenka neplatí (vrátená alebo stornovaná).",
      novy: null,
    };
  }
  if (smer === "in") {
    if (stav.v)
      return { vysledok: "duplicate", sprava: "Už je vnútri — najprv treba odchod.", novy: null };
    return {
      vysledok: stav.p ? "reentry" : "valid",
      sprava: stav.p ? "Opakovaný vstup" : "Vstup povolený",
      novy: { x: false, v: true, p: true },
    };
  }
  if (!stav.v) return { vysledok: "not_inside", sprava: "Vstupenka nie je vnútri.", novy: null };
  return { vysledok: "exit", sprava: "Odchod zaznamenaný", novy: { x: false, v: false, p: true } };
}

/** Prešiel človek (dnu alebo von)? */
export const presiel = (v: VysledokSkenu) => v === "valid" || v === "reentry" || v === "exit";

/** Server potvrdil výsledok skenu → nový stav vstupenky v miestnom zozname. */
export function stavPoServeri(
  stary: StavVstupenky | null,
  vysledok: VysledokSkenu,
): StavVstupenky | null {
  const x = stary?.x ?? false;
  switch (vysledok) {
    case "valid":
    case "reentry":
    case "duplicate":
      return { x, v: true, p: true };
    case "exit":
    case "not_inside":
      return { x, v: false, p: stary?.p ?? true };
    case "refunded":
      return { x: true, v: false, p: stary?.p ?? false };
    default:
      return stary;
  }
}
