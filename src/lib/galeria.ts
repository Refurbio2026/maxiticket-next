// Galéria obrázkov podujatia — spoločné pre server aj formulár.

/** Musí sedieť s obmedzením `events_gallery_tvar` v databáze. */
export const MAX_GALERIA = 12;

/** Len https odkazy, bez duplikátov, najviac `MAX_GALERIA`. */
export function vycistiGaleriu(obrazky: unknown): string[] {
  if (!Array.isArray(obrazky)) return [];
  const videne = new Set<string>();
  const out: string[] = [];
  for (const o of obrazky) {
    if (typeof o !== "string") continue;
    const url = o.trim();
    if (!/^https:\/\//i.test(url) || url.length > 1000 || videne.has(url)) continue;
    videne.add(url);
    out.push(url);
    if (out.length >= MAX_GALERIA) break;
  }
  return out;
}
