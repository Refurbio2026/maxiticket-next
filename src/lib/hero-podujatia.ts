// Výber podujatí do hero sekcie titulky (čisté funkcie, bez Reactu).
//
// Pravidlá (zadanie 30. 12. 2026):
// - dve karty „Najbližšie podujatia“, skutočné podujatia majú prednosť pred
//   poukazmi,
// - poukazy, ktoré sa líšia len hodnotou („… 20€“, „… 30€“, „… 50€“), sú jedna
//   karta s cenou „od“,
// - sekcia „V predaji“ nižšie tie isté podujatia už neukazuje.
import type { EventRecord } from "@/hooks/use-events";

export function bezDiakritiky(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Hodnota poukazu v názve: „Darčekový poukaz 20€“ → 20. */
const HODNOTA = /\s*(\d+(?:[.,]\d+)?)\s*€\s*/;

/** Názov bez hodnoty — podľa neho sa poukazy zlučujú. */
export function nazovBezHodnoty(title: string): string {
  return title
    .replace(HODNOTA, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+-\s*$/, "")
    .trim();
}

function jePoukaz(title: string): boolean {
  return /poukaz|voucher|gutschein/i.test(title);
}

export type HeroKarta = {
  /** Všetky podujatia, ktoré karta zastupuje (pri zlúčených poukazoch viac). */
  ids: string[];
  /** Podujatie, na ktoré karta vedie (pri poukazoch najlacnejší). */
  podujatie: EventRecord;
  nazov: string;
  datum: string;
  mesto: string | null;
  cenaOd: number | null;
  /** Hodnoty zlúčených poukazov, vzostupne; pri obyčajnom podujatí prázdne. */
  hodnoty: number[];
};

function cenaPodujatia(e: EventRecord): number | null {
  const ceny = [e.base_price, ...(e.tickets ?? []).map((t) => t.price)].filter(
    (c): c is number => typeof c === "number" && Number.isFinite(c),
  );
  return ceny.length ? Math.min(...ceny) : null;
}

/**
 * Najbližšie budúce zverejnené podujatia pre hero: najprv skutočné podujatia
 * podľa dátumu, až potom (zlúčené) poukazy.
 */
export function kartyDoHero(podujatia: EventRecord[], dnes: string, pocet = 2): HeroKarta[] {
  const buduce = podujatia
    .filter((e) => e.event_date >= dnes)
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || a.title.localeCompare(b.title));

  // Skupiny podľa názvu bez hodnoty; poukaz = názov hovorí „poukaz“, alebo
  // skupina viacerých podujatí, ktoré sa líšia len hodnotou v názve.
  const skupiny = new Map<string, EventRecord[]>();
  for (const e of buduce) {
    const k = `${bezDiakritiky(nazovBezHodnoty(e.title))}|${e.city ?? ""}`;
    skupiny.set(k, [...(skupiny.get(k) ?? []), e]);
  }

  const skutocne: HeroKarta[] = [];
  const poukazy: HeroKarta[] = [];
  const hotove = new Set<string>();
  for (const e of buduce) {
    if (hotove.has(e.id)) continue;
    const k = `${bezDiakritiky(nazovBezHodnoty(e.title))}|${e.city ?? ""}`;
    const skupina = skupiny.get(k) ?? [e];
    const lisiaSaHodnotou = skupina.length > 1 && skupina.every((x) => HODNOTA.test(x.title));
    if (jePoukaz(e.title) || lisiaSaHodnotou) {
      const clenovia = lisiaSaHodnotou ? skupina : [e];
      clenovia.forEach((x) => hotove.add(x.id));
      const ceny = clenovia
        .map((x) => ({ x, c: cenaPodujatia(x) }))
        .sort((a, b) => (a.c ?? Infinity) - (b.c ?? Infinity));
      const hodnoty = lisiaSaHodnotou
        ? clenovia
            .map((x) => Number((x.title.match(HODNOTA)?.[1] ?? "").replace(",", ".")))
            .filter((n) => Number.isFinite(n))
            .sort((a, b) => a - b)
        : [];
      poukazy.push({
        ids: clenovia.map((x) => x.id),
        podujatie: ceny[0].x,
        nazov: lisiaSaHodnotou ? nazovBezHodnoty(e.title) : e.title,
        datum: e.event_date,
        mesto: e.city ?? null,
        cenaOd: ceny[0].c,
        hodnoty,
      });
      continue;
    }
    hotove.add(e.id);
    skutocne.push({
      ids: [e.id],
      podujatie: e,
      nazov: e.title,
      datum: e.event_date,
      mesto: e.city ?? null,
      cenaOd: cenaPodujatia(e),
      hodnoty: [],
    });
  }
  return [...skutocne, ...poukazy].slice(0, pocet);
}

/** Dni (YYYY-MM-DD), v ktoré sa hrá aspoň jedno budúce podujatie. */
export function dniSPodujatim(podujatia: EventRecord[], dnes: string): Set<string> {
  const dni = new Set<string>();
  for (const e of podujatia) {
    const terminy = e.dates?.length ? e.dates.map((d) => d.event_date) : [e.event_date];
    for (const d of terminy) if (d && d >= dnes) dni.add(d);
  }
  return dni;
}

/** Najbližšia sobota a nedeľa (v sobotu/nedeľu ten istý víkend). */
export function tentoVikend(dnes: Date): { od: string; do: string } {
  const d = new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate());
  const den = d.getDay(); // 0 = nedeľa
  const doSoboty = den === 0 ? -1 : 6 - den;
  const sobota = new Date(d.getFullYear(), d.getMonth(), d.getDate() + doSoboty);
  const nedela = new Date(sobota.getFullYear(), sobota.getMonth(), sobota.getDate() + 1);
  return { od: isoDen(sobota), do: isoDen(nedela) };
}

export function isoDen(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
