// Travelpayouts — prístupy a volanie API partnerských odkazov (len server).
//
// Token, marker a trs (id projektu) sa zadávajú v admine (Systém → Platobné
// brány → Meracie kódy). Partnerský odkaz sa tvorí až pri kliku, s `sub_id` =
// naše click_id — tak sa dá konverzia spárovať s klikom. Odkaz vznikne len
// pre značku, ku ktorej je projekt v Travelpayouts pripojený.
import type { PolozkaKonfiguracie } from "../payment-gateways/types";
import { hodnota, polozka } from "../pristupy.server";
import { partnerskyOdkaz, type TypCestovania } from "./odkazy";

export const PROVIDER = "travelpayouts";
const API = "https://api.travelpayouts.com/links/v1/create";

const SABLONA: Record<TypCestovania, string> = {
  ubytovanie: "TRAVELPAYOUTS_UBYTOVANIE",
  vylety: "TRAVELPAYOUTS_VYLETY",
};

function pristupy() {
  const token = hodnota(PROVIDER, "TRAVELPAYOUTS_TOKEN");
  const marker = hodnota(PROVIDER, "TRAVELPAYOUTS_MARKER");
  const trs = hodnota(PROVIDER, "TRAVELPAYOUTS_TRS");
  if (!token || !marker || !trs) return null;
  return { token, marker, trs };
}

/** Šablóna adresy pre typ — len keď sú vyplnené aj prístupy. */
export function sablonaTypu(typ: TypCestovania): string | null {
  if (!pristupy()) return null;
  return hodnota(PROVIDER, SABLONA[typ])?.trim() || null;
}

/** Ktoré tlačidlá sa na stránke podujatia ukážu. */
export function dostupneTypy(): TypCestovania[] {
  return (Object.keys(SABLONA) as TypCestovania[]).filter((t) => sablonaTypu(t));
}

/**
 * Vytvorí partnerský odkaz. Pri chybe vráti null a dôvod — volajúci vtedy
 * pošle návštevníka na pôvodnú adresu (bez provízie, ale funkčne).
 */
export async function vytvorPartnerskyOdkaz(
  url: string,
  subId: string,
): Promise<{ url: string | null; chyba: string | null }> {
  const p = pristupy();
  if (!p) return { url: null, chyba: "nenastavené" };
  try {
    const r = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", "x-access-token": p.token },
      body: JSON.stringify({
        trs: Number(p.trs),
        marker: Number(p.marker),
        shorten: false,
        links: [{ url, sub_id: subId }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    const telo: unknown = await r.json().catch(() => null);
    const partner = r.ok ? partnerskyOdkaz(telo) : null;
    if (partner) return { url: partner, chyba: null };
    return { url: null, chyba: `HTTP ${r.status}: ${JSON.stringify(telo).slice(0, 200)}` };
  } catch (e) {
    return { url: null, chyba: e instanceof Error ? e.message : String(e) };
  }
}

export function travelpayoutsStav(): { pripravene: boolean; detail: string } {
  if (!pristupy()) {
    return {
      pripravene: false,
      detail: "Bez tokenu, markera a trs sa na stránke podujatia nič neukáže.",
    };
  }
  const t = dostupneTypy();
  return {
    pripravene: t.length > 0,
    detail: t.length
      ? `Na stránke podujatia: ${t.join(", ")}.`
      : "Prístupy sú, ale chýba šablóna adresy — tlačidlá sa neukážu.",
  };
}

export function travelpayoutsKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER, {
      premenna: "TRAVELPAYOUTS_TOKEN",
      nazov: "API token",
      popis: "Travelpayouts → Profil → API token.",
      povinna: true,
      tajna: true,
    }),
    polozka(PROVIDER, {
      premenna: "TRAVELPAYOUTS_MARKER",
      nazov: "Marker (partnerské id)",
      popis: "Číslo partnera z Travelpayouts (Profil).",
      povinna: true,
    }),
    polozka(PROVIDER, {
      premenna: "TRAVELPAYOUTS_TRS",
      nazov: "trs (id projektu)",
      popis: "Id projektu (zdroja návštevnosti) v Travelpayouts.",
      povinna: true,
    }),
    polozka(PROVIDER, {
      premenna: "TRAVELPAYOUTS_UBYTOVANIE",
      nazov: "Ubytovanie — šablóna adresy",
      popis:
        "Adresa vyhľadávania u značky, ku ktorej je projekt pripojený. Dosadí sa {mesto}, {od} (deň podujatia) a {do} (nasledujúci deň). Napr. https://www.booking.com/searchresults.html?ss={mesto}&checkin={od}&checkout={do}",
      povinna: false,
    }),
    polozka(PROVIDER, {
      premenna: "TRAVELPAYOUTS_VYLETY",
      nazov: "Výlety a atrakcie — šablóna adresy",
      popis: "Napr. https://www.getyourguide.com/s/?q={mesto}",
      povinna: false,
    }),
  ];
}
