// Označenie kampane (utm_campaign) a odkaz do reklamy. Čistá logika.
//
// Odkaz, ktorý sa vloží do reklamy, nesie utm_source / utm_medium /
// utm_campaign. Objednávka si ich zapamätá (zdroj.ts) a vyhodnotenie
// kampane potom spočíta nákupy podľa utm_campaign — žiadne ručné prepisovanie.

export type Platforma = "google" | "meta" | "tiktok";

export const PLATFORMY: Record<Platforma, string> = {
  google: "Google Ads",
  meta: "Meta (Facebook, Instagram)",
  tiktok: "TikTok",
};

/** Povolený tvar — zhodný s kontrolou v databáze. */
export const TVAR_UTM = /^[a-z0-9][a-z0-9._-]{0,99}$/;

/** Názov → označenie bez diakritiky a medzier: „Jarné turné 2027" → „jarne-turne-2027". */
export function slugKampane(nazov: string): string {
  const s = nazov
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return s || "kampan";
}

/**
 * Označenie novej kampane: slug z názvu a krátka náhodná prípona, aby dve
 * kampane s rovnakým názvom (napr. reprízy) nesplynuli.
 */
export function novaUtmKampane(nazov: string, nahodne: string): string {
  const pripona = nahodne
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 6);
  return `${slugKampane(nazov)}-${pripona || "x"}`;
}

/**
 * Odkaz na podujatie pre reklamu na danej platforme.
 *
 * Meta: `{{site_source_name}}` si systém Meta pri zobrazení nahradí za `fb`
 * alebo `ig`, takže sa nákupy rozdelia na Facebook a Instagram bez dvoch
 * kampaní. Google a TikTok majú zdroj pevný.
 */
export function odkazDoReklamy(
  origin: string,
  eventId: string | null,
  platforma: Platforma,
  utmCampaign: string,
): string {
  const cesta = eventId ? `/events/${eventId}` : "/";
  const zdroj =
    platforma === "google"
      ? { utm_source: "google", utm_medium: "cpc" }
      : platforma === "meta"
        ? { utm_source: "{{site_source_name}}", utm_medium: "paid_social" }
        : { utm_source: "tiktok", utm_medium: "paid_social" };
  // Zložené zátvorky Meta nesmú byť zakódované, inak ich nenahradí.
  const q = [
    `utm_source=${zdroj.utm_source === "{{site_source_name}}" ? zdroj.utm_source : encodeURIComponent(zdroj.utm_source)}`,
    `utm_medium=${encodeURIComponent(zdroj.utm_medium)}`,
    `utm_campaign=${encodeURIComponent(utmCampaign)}`,
  ].join("&");
  return `${origin.replace(/\/+$/, "")}${cesta}?${q}`;
}

/** Návratnosť reklamy: tržba / výdavky. `null` bez výdavkov. */
export function roas(trzba: number, vydavky: number): number | null {
  return vydavky > 0 ? trzba / vydavky : null;
}

/** Počet dní kampane vrátane prvého a posledného. `null` bez dátumov. */
export function trvanieDni(od: string | null | undefined, doDna: string | null | undefined) {
  if (!od || !doDna) return null;
  const a = Date.parse(`${od}T12:00:00Z`);
  const b = Date.parse(`${doDna}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / 86_400_000) + 1;
}

/**
 * Celkový rozpočet kampane. Pri dennom rozpočte = denná suma × počet dní;
 * bez dátumov sa celkový nedá určiť (`null`).
 */
export function celkovyRozpocet(
  typ: "daily" | "total",
  suma: number,
  od?: string | null,
  doDna?: string | null,
): number | null {
  if (typ === "total") return suma;
  const dni = trvanieDni(od, doDna);
  return dni === null ? null : Math.round(suma * dni * 100) / 100;
}

/** Stav kampane podľa dátumov voči dnešku (YYYY-MM-DD). */
export function stavTrvania(
  od: string | null | undefined,
  doDna: string | null | undefined,
  dnes: string,
): { faza: "pred" | "bezi" | "skoncila" | "nezname"; zostavaDni: number | null } {
  if (!od || !doDna) return { faza: "nezname", zostavaDni: null };
  if (dnes < od) return { faza: "pred", zostavaDni: trvanieDni(od, doDna) };
  if (dnes > doDna) return { faza: "skoncila", zostavaDni: 0 };
  return { faza: "bezi", zostavaDni: trvanieDni(dnes, doDna) };
}
