// Príspevky na sociálne siete eTicketa — čisté pravidlá bez sieťových volaní.
//
// Príspevok sa zverejní len po schválení človekom. Návrh môže pripraviť admin
// alebo AI asistent v marketingovej Telegram skupine; schváliť ho smie admin
// v admine, alebo v skupine odpoveďou „schvaľujem“ od niekoho zo zoznamu
// `SCHVALOVATELIA_TELEGRAM` (zapisuje ho asistent skriptom, nie bot sám).

export const PLATFORMY = ["facebook", "instagram", "google_profil", "youtube"] as const;
export type Platforma = (typeof PLATFORMY)[number];

export const NAZVY_PLATFORIEM: Record<Platforma, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  google_profil: "Google Firemný profil",
  youtube: "YouTube",
};

export const STAVY = [
  "navrh",
  "schvaleny",
  "zverejnuje_sa",
  "zverejneny",
  "chyba",
  "zruseny",
] as const;
export type StavPrispevku = (typeof STAVY)[number];

export const NAZVY_STAVOV: Record<StavPrispevku, string> = {
  navrh: "Návrh",
  schvaleny: "Schválený, čaká na zverejnenie",
  zverejnuje_sa: "Zverejňuje sa",
  zverejneny: "Zverejnený",
  chyba: "Chyba pri zverejnení",
  zruseny: "Zrušený",
};

/** Limity textu platforiem (znaky). */
export const LIMITY_TEXTU: Record<Platforma, number> = {
  facebook: 63206,
  instagram: 2200,
  google_profil: 1500,
  youtube: 5000,
};

export type VysledokPlatformy = {
  ok: boolean;
  id?: string;
  url?: string;
  chyba?: string;
  at: string;
};

export type Prispevok = {
  id: string;
  text: string;
  odkaz: string | null;
  obrazok_url: string | null;
  video_cesta: string | null;
  video_nazov: string | null;
  platformy: Platforma[];
  stav: StavPrispevku;
  naplanovane_na: string | null;
  schvalil: string | null;
  schvalene_at: string | null;
  vysledky: Partial<Record<Platforma, VysledokPlatformy>>;
  chyba: string | null;
  zdroj: "admin" | "telegram";
  event_id: string | null;
  vytvoril: string | null;
  zverejnene_at: string | null;
  created_at: string;
};

/** Kto smie v marketingovej skupine schváliť príspevok (meno autora v Telegrame). */
export const SCHVALOVATELIA_TELEGRAM = ["Paco", "Tony", "Jana"] as const;

export function jeSchvalovatel(menoAutora: string | null | undefined): boolean {
  const m = (menoAutora ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return SCHVALOVATELIA_TELEGRAM.some((s) => s.toLowerCase() === m);
}

/** Je text odpovede schválením? („schvaľujem“, aj bez diakritiky a s bodkou.) */
export function jeSchvalenie(text: string | null | undefined): boolean {
  const t = (text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .trim();
  return /^schvalujem\b/.test(t);
}

/**
 * Chyby príspevku, ktoré bránia zverejneniu na zvolených platformách. Prázdne
 * pole = dá sa zverejniť.
 */
export function chybyPrispevku(p: {
  text: string;
  odkaz?: string | null;
  obrazok_url?: string | null;
  video_cesta?: string | null;
  video_nazov?: string | null;
  platformy: readonly string[];
}): string[] {
  const chyby: string[] = [];
  const platformy = p.platformy.filter((x): x is Platforma =>
    (PLATFORMY as readonly string[]).includes(x),
  );
  if (!platformy.length) chyby.push("Vyberte aspoň jednu sieť.");
  if (platformy.length !== p.platformy.length) chyby.push("Neznáma sieť.");
  const text = p.text.trim();
  for (const pl of platformy) {
    if (text.length > LIMITY_TEXTU[pl])
      chyby.push(
        `${NAZVY_PLATFORIEM[pl]}: text má ${text.length} znakov, najviac ${LIMITY_TEXTU[pl]}.`,
      );
  }
  if (platformy.includes("instagram") && !p.obrazok_url)
    chyby.push("Instagram: príspevok potrebuje obrázok.");
  if (platformy.includes("youtube") && !p.video_cesta)
    chyby.push("YouTube: príspevok potrebuje video.");
  if (platformy.includes("youtube") && !(p.video_nazov ?? "").trim())
    chyby.push("YouTube: video potrebuje názov.");
  if (
    (platformy.includes("facebook") || platformy.includes("google_profil")) &&
    !text &&
    !p.obrazok_url
  )
    chyby.push("Príspevok potrebuje text alebo obrázok.");
  if (p.odkaz && !jeBezpecnyOdkaz(p.odkaz)) chyby.push("Odkaz musí začínať https://.");
  if (p.obrazok_url && !jeBezpecnyOdkaz(p.obrazok_url))
    chyby.push("Obrázok musí mať adresu https://.");
  return chyby;
}

export function jeBezpecnyOdkaz(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

/** Názov videa na YouTube: najviac 100 znakov, bez < a >. */
export function nazovVidea(nazov: string): string {
  return nazov.replace(/[<>]/g, "").trim().slice(0, 100);
}

/** Text príspevku s odkazom na konci (Instagram odkaz v texte neprekliká, aj tak ho uvedieme). */
export function textSOdkazom(text: string, odkaz: string | null | undefined): string {
  const t = text.trim();
  if (!odkaz) return t;
  return t.includes(odkaz) ? t : `${t}\n\n${odkaz}`.trim();
}

/** Ktoré platformy ešte treba zverejniť (opakovaný beh preskočí úspešné). */
export function zostavajuce(
  platformy: readonly Platforma[],
  vysledky: Partial<Record<Platforma, VysledokPlatformy>>,
): Platforma[] {
  return platformy.filter((p) => !vysledky[p]?.ok);
}
