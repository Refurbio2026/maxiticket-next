// Odkazy pri podujatí — video, sociálne siete a ľubovoľná stránka.
//
// Izomorfné: rovnaké pravidlá používa formulár (náhľad), server (validácia
// pred zápisom) aj verejná stránka podujatia (ikona, prehrávač). Povolené je
// len https — `javascript:` či `data:` odkaz by bol diera na verejnej stránke.

export type Platforma =
  | "youtube"
  | "vimeo"
  | "instagram"
  | "tiktok"
  | "facebook"
  | "spotify"
  | "soundcloud"
  | "x"
  | "web";

export type OdkazPodujatia = { url: string; nazov?: string | null };

export const MAX_ODKAZOV = 12;

export const NAZOV_PLATFORMY: Record<Platforma, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  spotify: "Spotify",
  soundcloud: "SoundCloud",
  x: "X",
  web: "Web",
};

const DOMENY: [Platforma, RegExp][] = [
  ["youtube", /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/],
  ["vimeo", /(^|\.)vimeo\.com$/],
  ["instagram", /(^|\.)(instagram\.com|instagr\.am)$/],
  ["tiktok", /(^|\.)tiktok\.com$/],
  ["facebook", /(^|\.)(facebook\.com|fb\.me|fb\.watch)$/],
  ["spotify", /(^|\.)spotify\.com$/],
  ["soundcloud", /(^|\.)soundcloud\.com$/],
  ["x", /(^|\.)(x\.com|twitter\.com)$/],
];

/** Platný https odkaz (bez hesla v adrese), inak null. */
export function normalizujOdkaz(vstup: string): string | null {
  const s = vstup.trim();
  if (!s || s.length > 500) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
  return u.toString();
}

export function platformaOdkazu(url: string): Platforma {
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const [p, re] of DOMENY) if (re.test(host)) return p;
  } catch {
    /* neplatná adresa = obyčajný odkaz */
  }
  return "web";
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** Id videa z ľubovoľnej podoby YouTube adresy, inak null. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (platformaOdkazu(url) !== "youtube") return null;
    let id: string | null = null;
    if (u.hostname.endsWith("youtu.be")) id = u.pathname.slice(1).split("/")[0];
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = /^\/(embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
      if (m) id = m[2];
    }
    return id && YT_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function vimeoId(url: string): string | null {
  try {
    if (platformaOdkazu(url) !== "vimeo") return null;
    const m = /^\/(?:video\/)?(\d{6,12})(?:\/|$)/.exec(new URL(url).pathname);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** Adresa na vloženie prehrávača (bez sledovacích cookies), alebo null. */
export function embedVidea(url: string): string | null {
  const yt = youtubeId(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`;
  const vm = vimeoId(url);
  if (vm) return `https://player.vimeo.com/video/${vm}?autoplay=1&dnt=1`;
  return null;
}

/** Vyčistí zoznam: neplatné a duplicitné vyhodí, názov oreže. */
export function vycistiOdkazy(vstup: OdkazPodujatia[]): OdkazPodujatia[] {
  const out: OdkazPodujatia[] = [];
  const videne = new Set<string>();
  for (const o of vstup) {
    const url = normalizujOdkaz(o.url ?? "");
    if (!url || videne.has(url)) continue;
    videne.add(url);
    const nazov = (o.nazov ?? "").trim().slice(0, 80);
    out.push(nazov ? { url, nazov } : { url });
    if (out.length >= MAX_ODKAZOV) break;
  }
  return out;
}
