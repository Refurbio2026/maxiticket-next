// Kto je práve na webe — anonymne, bez cookies, IP adresy aj uloženého
// identifikátora. Prehliadač raz za 30 s nahlási, akú stránku má otvorenú;
// server si to drží len v pamäti procesu (nič sa neukladá do databázy) a po
// 75 s bez hlásenia návštevníka zabudne.

export type StavNavstevnika = "prehliada" | "vyber" | "pokladna";

export const INTERVAL_HLASENIA_MS = 30_000;
export const PLATNOST_MS = 75_000;

/** Čo návštevník robí, podľa cesty v adrese. */
export function stavZCesty(cesta: string): StavNavstevnika {
  if (/^\/checkout(\/|$)/.test(cesta)) return "pokladna";
  if (/^\/(podujatia|events)\/[^/]+/.test(cesta)) return "vyber";
  return "prehliada";
}

/** Zdieľaný kľúč podujatia z cesty („/podujatia/<slug>“ alebo „/events/<id>“). */
export function podujatieZCesty(cesta: string): string | null {
  const m = cesta.match(/^\/(podujatia|events)\/([^/?#]+)/);
  return m ? `${m[1]}/${decodeURIComponent(m[2])}`.slice(0, 160) : null;
}

/** Cesty, ktoré sa nehlásia (administrácia, pokladňa organizátora, skener). */
export function nehlasit(cesta: string): boolean {
  return /^\/(admin|organizer|scanner|api)(\/|$)/.test(cesta);
}
