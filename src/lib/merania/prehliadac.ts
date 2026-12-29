// Súhlas v prehliadači — čítanie, zápis a oznámenie zmeny.
//
// Oddelené od `suhlas.ts`, aby čistá logika zostala testovateľná bez
// prehliadača. Tu je všetko, čo sa dotýka `window`.
import { KLUC_SUHLASU, precitajSuhlas, smieSa, zapisSuhlas, type Suhlas } from "./suhlas";
import type { Merania as MeraniaIds } from "./kody";
import { track as trackCisto, type Vlastnosti } from "./google-ads";
import {
  metaUdalost,
  novyMetaStav,
  vyprazdniFrontu,
  type MetaParametre,
  type MetaUdalost as MetaUdalostNazov,
  type OknoSFbq,
} from "./meta-udalosti";

/** Udalosť, na ktorú čaká vkladanie meracích kódov. */
export const UDALOST_ZMENY = "eticketo:suhlas-zmeneny";
/** Udalosť, ktorou sa lišta dá otvoriť znova (odkaz v pätke). */
export const UDALOST_OTVOR = "eticketo:otvor-suhlas";

/**
 * Prečíta súhlas. `null` = nerozhodnuté.
 *
 * Prehliadač v anonymnom režime alebo so zakázanými dátami stránky môže pri
 * čítaní vyhodiť výnimku — vtedy je to tiež nerozhodnuté a nespúšťa sa nič.
 */
export function nacitajSuhlas(): Suhlas | null {
  if (typeof window === "undefined") return null;
  try {
    return precitajSuhlas(window.localStorage.getItem(KLUC_SUHLASU));
  } catch {
    return null;
  }
}

/**
 * Uloží rozhodnutie a oznámi ho zvyšku stránky.
 *
 * Keď sa uložiť nedá (zakázané dáta stránky), rozhodnutie aj tak oznámime —
 * platí pre toto načítanie stránky a návštevník nemusí klikať druhý raz.
 */
export function ulozSuhlas(volba: { analytika: boolean; marketing: boolean }): Suhlas | null {
  if (typeof window === "undefined") return null;
  const raw = zapisSuhlas(volba);
  try {
    window.localStorage.setItem(KLUC_SUHLASU, raw);
  } catch {
    // Pokračujeme — viď komentár vyššie.
  }
  const s = precitajSuhlas(raw);
  window.dispatchEvent(new CustomEvent(UDALOST_ZMENY, { detail: s }));
  return s;
}

/** Vloží skript do hlavičky. Vracia `false`, keď tam už taký je. */
export function vlozSkript(
  kluc: string,
  opts: { kod?: string; src?: string; async?: boolean },
): boolean {
  if (typeof document === "undefined") return false;
  const id = `eticketo-merania-${kluc}`;
  if (document.getElementById(id)) return false;

  const el = document.createElement("script");
  el.id = id;
  if (opts.src) {
    el.src = opts.src;
    el.async = opts.async ?? true;
  }
  if (opts.kod) el.textContent = opts.kod;
  document.head.appendChild(el);
  return true;
}

// --- Konverzie Google Ads (track) ------------------------------------------

let meraniaPreTrack: MeraniaIds = {};

/** Overené ID z `verejneMerania` — nastavuje ich komponent `Merania`. */
export function nastavMeraniaPreTrack(m: MeraniaIds): void {
  meraniaPreTrack = m;
}

/**
 * Udalosť do dataLayer; pri `sign_up` a `purchase` aj konverzia Google Ads
 * (len po súhlase s marketingom a len keď je gtag načítaný). Mimo http/https
 * (napr. vložené v appke) nerobí nič.
 */
export function track(udalost: string, props: Vlastnosti = {}): string | null {
  if (typeof window === "undefined") return null;
  if (!/^https?:$/.test(window.location.protocol)) return null;
  return trackCisto(
    window as unknown as Parameters<typeof trackCisto>[0],
    meraniaPreTrack,
    udalost,
    props,
    smieSa(nacitajSuhlas(), "marketing"),
  );
}

// --- Štandardné udalosti Meta Pixelu ---------------------------------------

const metaStav = novyMetaStav();

/**
 * ViewContent, AddToCart, InitiateCheckout a PageView pri prechode po webe.
 * Len po súhlase s marketingom a len keď je v admine nastavený Meta Pixel.
 * Opakovanie s rovnakým `kluc` sa za načítanie stránky nepošle druhý raz.
 */
export function metaPixelUdalost(
  nazov: MetaUdalostNazov,
  parametre: MetaParametre = {},
  opts: { kluc?: string; eventId?: string } = {},
): void {
  if (typeof window === "undefined") return;
  if (!/^https?:$/.test(window.location.protocol)) return;
  metaUdalost(
    window as unknown as OknoSFbq,
    metaStav,
    meraniaPreTrack.metaPixel,
    smieSa(nacitajSuhlas(), "marketing"),
    nazov,
    parametre,
    opts,
  );
}

/** Volá komponent `Merania` hneď po vložení Meta Pixelu. */
export function metaPixelNacitany(): void {
  if (typeof window === "undefined") return;
  vyprazdniFrontu(
    window as unknown as OknoSFbq,
    metaStav,
    meraniaPreTrack.metaPixel,
    smieSa(nacitajSuhlas(), "marketing"),
  );
}
