// Výrez obrázka — čistá matematika, bez prehliadača.
//
// PREČO VÔBEC: karta podujatia aj náhľad pri zdieľaní majú pomer 16:9,
// ale organizátor nahráva, čo má — plagát na výšku, fotku z telefónu,
// skenovaný leták. Doteraz sa obrázok len vložil a prehliadač ho oreza
// podľa `object-fit`, takže na karte skončila hlava bez tváre. Toto dáva
// organizátorovi rozhodnúť, ktorá časť obrázka to bude.
//
// Model: obrázok sa v okienku priblíži (`zoom`) a posunie (`posunX/Y`
// v pixeloch okienka). Z toho sa spočíta, ktorý kus pôvodného obrázka
// sa má vykresliť. Posun je vždy zarazený tak, aby v okienku nezostal
// prázdny pás — to je jediné pravidlo, ktoré tu naozaj niečo drží.

export type Rozmer = { sirka: number; vysoka: number };

export type Stav = {
  /** 1 = obrázok práve vyplní okienko. Väčšie čísla približujú. */
  zoom: number;
  posunX: number;
  posunY: number;
};

export type Vyrez = { sx: number; sy: number; sw: number; sh: number };

export const VYCHODZI_STAV: Stav = { zoom: 1, posunX: 0, posunY: 0 };

/** Dokedy sa dá približovať. Nad tým už z plagátu nie je čo spoznať. */
export const MAX_ZOOM = 4;

/**
 * Mierka, pri ktorej obrázok práve vyplní okienko (žiadny prázdny pás).
 * Toto je `zoom = 1`; pri menšom čísle by vznikli pruhy, preto sa nedá.
 */
export function zakladnaMierka(obrazok: Rozmer, okienko: Rozmer): number {
  if (obrazok.sirka <= 0 || obrazok.vysoka <= 0) return 1;
  return Math.max(okienko.sirka / obrazok.sirka, okienko.vysoka / obrazok.vysoka);
}

/** Zoom zarazený do rozsahu, v akom má zmysel. */
export function obmedzZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(1, zoom));
}

/**
 * Posun zarazený tak, aby okienko zostalo celé prekryté obrázkom.
 *
 * Bez tohto by sa dal obrázok odtiahnuť a na karte by svietil biely pás —
 * čo je presne ten druh chyby, ktorú si nikto nevšimne pri nahrávaní,
 * ale uvidí ju každý návštevník katalógu.
 */
export function obmedzPosun(
  stav: Stav,
  obrazok: Rozmer,
  okienko: Rozmer,
): { posunX: number; posunY: number } {
  const zoom = obmedzZoom(stav.zoom);
  const mierka = zakladnaMierka(obrazok, okienko) * zoom;
  const sirkaNaPlatne = obrazok.sirka * mierka;
  const vysokaNaPlatne = obrazok.vysoka * mierka;

  // Koľko sa dá hýbať do každej strany od stredu.
  const vôlaX = Math.max(0, (sirkaNaPlatne - okienko.sirka) / 2);
  const vôlaY = Math.max(0, (vysokaNaPlatne - okienko.vysoka) / 2);

  const x = Number.isFinite(stav.posunX) ? stav.posunX : 0;
  const y = Number.isFinite(stav.posunY) ? stav.posunY : 0;
  return {
    posunX: Math.min(vôlaX, Math.max(-vôlaX, x)),
    posunY: Math.min(vôlaY, Math.max(-vôlaY, y)),
  };
}

/** Stav po zarazení zoomu aj posunu — to, čo sa ukladá a vykresľuje. */
export function platnyStav(stav: Stav, obrazok: Rozmer, okienko: Rozmer): Stav {
  const zoom = obmedzZoom(stav.zoom);
  const { posunX, posunY } = obmedzPosun({ ...stav, zoom }, obrazok, okienko);
  return { zoom, posunX, posunY };
}

/**
 * Ktorý kus pôvodného obrázka patrí do okienka.
 *
 * Výsledok ide priamo do `drawImage(obr, sx, sy, sw, sh, 0, 0, w, h)`.
 * Vracia súradnice v pixeloch PÔVODNÉHO obrázka, takže kvalita nezávisí
 * od toho, aké veľké bolo okienko na obrazovke.
 */
export function vyrez(stav: Stav, obrazok: Rozmer, okienko: Rozmer): Vyrez {
  if (obrazok.sirka <= 0 || obrazok.vysoka <= 0 || okienko.sirka <= 0 || okienko.vysoka <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(0, obrazok.sirka), sh: Math.max(0, obrazok.vysoka) };
  }
  const s = platnyStav(stav, obrazok, okienko);
  const mierka = zakladnaMierka(obrazok, okienko) * s.zoom;

  // Veľkosť výrezu v pixeloch pôvodného obrázka.
  const sw = okienko.sirka / mierka;
  const sh = okienko.vysoka / mierka;

  // Stred výrezu: stred obrázka, posunutý proti posunu okienka.
  const stredX = obrazok.sirka / 2 - s.posunX / mierka;
  const stredY = obrazok.vysoka / 2 - s.posunY / mierka;

  const sx = Math.max(0, Math.min(obrazok.sirka - sw, stredX - sw / 2));
  const sy = Math.max(0, Math.min(obrazok.vysoka - sh, stredY - sh / 2));
  return { sx, sy, sw, sh };
}

/**
 * Rozmer, do ktorého sa výrez vykreslí.
 *
 * Nikdy nie väčší než `maxSirka`, a nikdy nie väčší, než aký je výrez
 * v pôvodnom obrázku — zväčšovať obrázok nad jeho rozlíšenie nemá cenu,
 * len nafúkne súbor.
 */
export function cielovyRozmer(v: Vyrez, pomer: number, maxSirka: number): Rozmer {
  const sirka = Math.max(1, Math.round(Math.min(maxSirka, v.sw)));
  return { sirka, vysoka: Math.max(1, Math.round(sirka / pomer)) };
}
