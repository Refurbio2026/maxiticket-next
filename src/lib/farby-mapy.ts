// Zákaznícky vzhľad mapy sály v okne výberu miest (30. 12. 2026).
//
// Farby kategórií sa určujú tu, aby legenda v okne a sedadlá na mape boli
// vždy rovnaké. Kategória sedadla sa odvodzuje rovnako ako jeho cena
// (`seatPrice`): cena zóny pre podujatie → VIP → základná cena.
import type { Shape } from "@/lib/layout-types";

/** Farby kategórií — bez oranžovej/žltej (vybrané miesto) a sivej (obsadené). */
export const PALETA_ZON = [
  "#22b45a",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#6366f1",
  "#84cc16",
];

export const KLUC_ZAKLADNE = "__zakladne";
export const KLUC_VIP = "vip";

export type VzhladMapy = {
  tmavy: boolean;
  /** Farba voľného miesta podľa kľúča kategórie (`klucZony`). */
  farbyZon: Record<string, string>;
};

export function farbyVzhladu(tmavy: boolean) {
  return {
    plocha: tmavy ? "#0b0c16" : "#eef0f6",
    obsadene: tmavy ? "#4a4d5e" : "#b4b8c7",
    vybrane: "#ffb020",
    okrajVybraneho: tmavy ? "#ffffff" : "#140a02",
    cisloVybraneho: "#140a02",
    text: tmavy ? "#e4e3ec" : "#1f2433",
    textSlaby: tmavy ? "#9a98aa" : "#5b6072",
    okrajVolneho: tmavy ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.18)",
  };
}

/** Kľúč kategórie sedadla — rovnaké poradie rozhodovania ako pri cene. */
export function klucZony(
  priceCategory: string | undefined,
  isVip: boolean,
  zonePrices: Record<string, number> | undefined,
): string {
  const z = priceCategory?.trim().toLowerCase();
  if (z && zonePrices?.[z] !== undefined) return z;
  if (isVip) return KLUC_VIP;
  return KLUC_ZAKLADNE;
}

export type ZonaLegendy = { kluc: string; nazov: string; cena: number; farba: string };

/**
 * Kategórie, ktoré sa v sále naozaj predávajú, s cenou a farbou. VIP je v zozname
 * len vtedy, keď v sále VIP miesta sú. Jediná kategória dostane zelenú.
 */
export function zonyLegendy(
  shapes: Shape[],
  zonePrices: Record<string, number> | undefined,
  basePrice: number,
  vipPrice: number,
  nazovZakladne: string,
): ZonaLegendy[] {
  const m = new Map<string, { nazov: string; cena: number }>();
  for (const s of shapes) {
    if (s.kind !== "seats" && s.kind !== "standing" && s.kind !== "vip") continue;
    const jeVip = s.kind === "vip" || s.priceCategory?.trim().toLowerCase() === "vip";
    const kluc = klucZony(s.priceCategory, jeVip, zonePrices);
    if (m.has(kluc)) continue;
    const cena =
      kluc === KLUC_ZAKLADNE
        ? basePrice
        : kluc === KLUC_VIP
          ? vipPrice
          : (zonePrices?.[kluc] ?? basePrice);
    const nazov =
      kluc === KLUC_ZAKLADNE
        ? nazovZakladne
        : kluc === KLUC_VIP
          ? "VIP"
          : (s.priceCategory ?? kluc).trim();
    m.set(kluc, { nazov, cena });
  }
  return [...m.entries()]
    .sort((a, b) => b[1].cena - a[1].cena || a[1].nazov.localeCompare(b[1].nazov, "sk"))
    .map(([kluc, z], i) => ({ kluc, ...z, farba: PALETA_ZON[i % PALETA_ZON.length] }));
}

/** Slovenské (a podobné) skloňovanie: 1 / 2–4 / 5+. */
export function tvarPoctu(n: number): "1" | "2_4" | "5" {
  if (n === 1) return "1";
  if (n >= 2 && n <= 4) return "2_4";
  return "5";
}
