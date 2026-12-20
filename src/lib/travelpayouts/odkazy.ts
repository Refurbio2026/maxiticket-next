// Travelpayouts — skladanie cieľových adries (čisté funkcie, bez sietí).
//
// Šablónu adresy zadáva admin (napr. Booking alebo GetYourGuide), my do nej
// dosadíme mesto a dátumy podujatia. Do šablóny sa dosádza LEN text
// (zakódovaný), nikdy adresa — a výsledok musí byť https, inak sa nepoužije.

export const TYPY_CESTOVANIA = ["ubytovanie", "vylety"] as const;
export type TypCestovania = (typeof TYPY_CESTOVANIA)[number];

export function jeTypCestovania(x: string): x is TypCestovania {
  return (TYPY_CESTOVANIA as readonly string[]).includes(x);
}

/** Popisky tlačidiel na stránke podujatia. */
export const POPIS_TYPU: Record<TypCestovania, string> = {
  ubytovanie: "Ubytovanie",
  vylety: "Výlety a atrakcie",
};

export type HodnotySablony = {
  mesto: string;
  /** YYYY-MM-DD — deň podujatia. */
  od: string;
  /** YYYY-MM-DD — nasledujúci deň (odchod z ubytovania). */
  do: string;
};

/** Nasledujúci deň v tvare YYYY-MM-DD (bez časových zón — len kalendár). */
export function dalsiDen(datum: string): string {
  const [r, m, d] = datum.split("-").map(Number);
  const x = new Date(Date.UTC(r, m - 1, d + 1));
  return x.toISOString().slice(0, 10);
}

/**
 * Dosadí {mesto}, {od}, {do} do šablóny. Vráti null, keď šablóna chýba
 * alebo výsledok nie je platná https adresa.
 */
export function doplnSablonu(sablona: string | undefined | null, h: HodnotySablony): string | null {
  const s = (sablona ?? "").trim();
  if (!s) return null;
  const url = s
    .replaceAll("{mesto}", encodeURIComponent(h.mesto))
    .replaceAll("{od}", encodeURIComponent(h.od))
    .replaceAll("{do}", encodeURIComponent(h.do));
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Mesto bez mestskej časti („Bratislava - Rača“ → „Bratislava“) — pre vyhľadávanie hotelov. */
export function mestoNaHladanie(city: string): string {
  return city.split(/\s+-\s+/)[0].trim();
}

/**
 * Partnerský odkaz z odpovede `links/v1/create`. Tvar odpovede sa číta
 * defenzívne: hľadá sa prvé `partner_url` s kódom úspechu (alebo bez kódu).
 */
export function partnerskyOdkaz(odpoved: unknown): string | null {
  const najdi = (x: unknown): string | null => {
    if (!x || typeof x !== "object") return null;
    if (Array.isArray(x)) {
      for (const y of x) {
        const r = najdi(y);
        if (r) return r;
      }
      return null;
    }
    const o = x as Record<string, unknown>;
    const kod = o.code;
    const ok = kod === undefined || kod === "success" || kod === 200 || kod === "200";
    if (typeof o.partner_url === "string" && ok && /^https:\/\//.test(o.partner_url)) {
      return o.partner_url;
    }
    for (const v of Object.values(o)) {
      const r = najdi(v);
      if (r) return r;
    }
    return null;
  };
  return najdi(odpoved);
}
