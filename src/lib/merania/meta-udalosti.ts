// Štandardné udalosti Meta Pixelu platformy (ViewContent, AddToCart,
// InitiateCheckout, PageView pri prechode po webe).
//
// Čistá logika bez `window` — prehliadač ju volá cez `prehliadac.ts`.
//
// Pravidlá:
// - nič sa nepošle bez súhlasu s marketingom a bez nastaveného ID pixelu,
// - `trackSingle`, nie `track`: na stránke podujatia môže bežať aj pixel
//   organizátora a nesmie dostávať udalosti platformy,
// - každá udalosť s kľúčom ide najviac raz za načítanie stránky (React
//   efekty sa môžu spustiť opakovane, človek môže kliknúť dvakrát),
// - kým sa knižnica fbq nenačíta, udalosti čakajú vo fronte.
export type MetaUdalost = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout";

export type MetaParametre = Record<string, string | number | string[] | undefined>;

type Fbq = (...args: unknown[]) => void;
export type OknoSFbq = { fbq?: Fbq };

type Cakajuca = { nazov: MetaUdalost; parametre: MetaParametre; eventId?: string };

export type MetaStav = {
  odoslane: Set<string>;
  fronta: Cakajuca[];
};

export function novyMetaStav(): MetaStav {
  return { odoslane: new Set(), fronta: [] };
}

/** Parametre bez prázdnych hodnôt; suma zaokrúhlená na centy. */
export function vycistiParametre(p: MetaParametre): MetaParametre {
  const r: MetaParametre = {};
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    r[k] = typeof v === "number" ? Math.round(v * 100) / 100 : v;
  }
  return r;
}

function posli(fbq: Fbq, pixel: string, u: Cakajuca): void {
  const parametre = vycistiParametre(u.parametre);
  if (u.eventId) fbq("trackSingle", pixel, u.nazov, parametre, { eventID: u.eventId });
  else fbq("trackSingle", pixel, u.nazov, parametre);
}

/**
 * Pošle udalosť alebo ju zaradí do fronty. Vracia, čo sa stalo.
 *
 * `kluc` = podľa čoho sa pozná opakovanie (napr. `ViewContent:<id podujatia>`).
 * Bez kľúča sa udalosť neodfiltruje.
 */
export function metaUdalost(
  okno: OknoSFbq,
  stav: MetaStav,
  pixel: string | null | undefined,
  smie: boolean,
  nazov: MetaUdalost,
  parametre: MetaParametre = {},
  opts: { kluc?: string; eventId?: string } = {},
): "odoslane" | "vo-fronte" | "duplicita" | "bez-suhlasu" {
  if (!smie) return "bez-suhlasu";
  if (opts.kluc) {
    if (stav.odoslane.has(opts.kluc)) return "duplicita";
    stav.odoslane.add(opts.kluc);
  }
  const u: Cakajuca = { nazov, parametre, eventId: opts.eventId };
  if (!pixel || typeof okno.fbq !== "function") {
    stav.fronta.push(u);
    return "vo-fronte";
  }
  posli(okno.fbq, pixel, u);
  return "odoslane";
}

/** Po načítaní pixelu odošle čakajúce udalosti. Vracia ich počet. */
export function vyprazdniFrontu(
  okno: OknoSFbq,
  stav: MetaStav,
  pixel: string | null | undefined,
  smie: boolean,
): number {
  if (!pixel || !smie || typeof okno.fbq !== "function") return 0;
  const cakajuce = stav.fronta.splice(0);
  for (const u of cakajuce) posli(okno.fbq, pixel, u);
  return cakajuce.length;
}
