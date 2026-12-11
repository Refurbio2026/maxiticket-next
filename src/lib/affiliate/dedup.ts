// Deduplikácia na úrovni zobrazenia: ten istý koncert môže prísť od
// Ticketmastera aj od Eventimu. Kľúč = normalizovaný názov + miesto + deň
// (v zóne miesta konania). Worker ho ukladá do `external_events.dedup_key`
// a zoznam vyberá z každej skupiny jeden záznam podľa priority
// (`AFFILIATE_PROVIDER_PRIORITY`) — SQL funkcia `external_events_zoznam`.
// `deduplikuj` nižšie je to isté v JS (testy, prípadné ďalšie použitie).
//
// Hranice heuristiky: rôzne pomenované turné toho istého interpreta
// („Coldplay" vs. „Coldplay – Music of the Spheres") sa nezlúčia. Radšej
// dva záznamy než zlúčenie dvoch rôznych podujatí.

import type { Env } from "./types.ts";
import { envList } from "./util.ts";

/** Slová, ktoré názov podujatia nerozlišujú („Tickets", „Live" …). */
const VATA = new Set([
  "tickets",
  "ticket",
  "live",
  "in",
  "concert",
  "konzert",
  "koncert",
  "the",
  "der",
  "die",
  "das",
  "tour",
  "tournee",
  "2026",
  "2027",
  "2028",
]);

/** Malé písmená bez diakritiky a interpunkcie, bez „vaty". */
export function normalizujText(s: string | null | undefined): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !VATA.has(w))
    .join(" ")
    .trim();
}

/** Deň začiatku v zóne miesta (koncert o 23:30 je ten istý deň aj u druhého predajcu). */
export function denVZone(startIso: string, zona: string | null): string {
  try {
    return new Date(startIso).toLocaleDateString("sv-SE", { timeZone: zona || "Europe/Berlin" });
  } catch {
    return startIso.slice(0, 10);
  }
}

/**
 * Kľúč deduplikácie. Z miesta berieme prvé dve slová — predajcovia píšu
 * „Wiener Stadthalle – Halle D" aj „Wiener Stadthalle". Bez miesta mesto.
 */
export function dedupKluc(e: {
  title: string;
  venue_name: string | null;
  city: string | null;
  start_at: string;
  timezone: string | null;
}): string | null {
  const nazov = normalizujText(e.title);
  const miesto =
    normalizujText(e.venue_name).split(" ").slice(0, 2).join(" ") || normalizujText(e.city);
  if (!nazov || !miesto) return null; // bez nich radšej nezlučovať
  return `${nazov}|${miesto}|${denVZone(e.start_at, e.timezone)}`.slice(0, 300);
}

export const DEFAULT_PRIORITA = ["awin:ticketio_de", "awin:eventim_de", "ticketmaster"];

/** Poradie providerov (vyššia provízia vyššie). Nevymenovaní idú za nimi. */
export function prioritaProviderov(env: Env): string[] {
  const z = envList(env, "AFFILIATE_PROVIDER_PRIORITY").map((x) => x.toLowerCase());
  return z.length ? z : DEFAULT_PRIORITA;
}

/** Z každej skupiny s rovnakým kľúčom ostane jeden záznam podľa priority. */
export function deduplikuj<T extends { provider: string; dedup_key: string | null }>(
  zaznamy: T[],
  priorita: string[],
): T[] {
  const rank = (p: string) => {
    const i = priorita.indexOf(p);
    return i < 0 ? priorita.length : i;
  };
  const najlepsi = new Map<string, T>();
  const vysledok: T[] = [];
  for (const z of zaznamy) {
    if (!z.dedup_key) {
      vysledok.push(z);
      continue;
    }
    const doteraz = najlepsi.get(z.dedup_key);
    if (!doteraz || rank(z.provider) < rank(doteraz.provider)) najlepsi.set(z.dedup_key, z);
  }
  // Zachová pôvodné poradie (podľa času), len vynechá prehratých.
  const vitazi = new Set(najlepsi.values());
  return zaznamy.filter((z) => !z.dedup_key || vitazi.has(z));
}
