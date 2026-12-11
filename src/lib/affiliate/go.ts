// Odkazy na /go (zápis kliku + presmerovanie). Čisté funkcie, idú aj do
// prehliadača. Provider `awin:<slug>` má v ceste dvojbodku — kóduje sa.

export function goHref(provider: string, id: string): string {
  return `/go/${encodeURIComponent(provider)}/${encodeURIComponent(id)}`;
}

/** Vyhľadávanie u partnera (zážitky v meste, sekundárny trh). */
export function goHladaj(provider: string, q: string): string {
  return `/go/${encodeURIComponent(provider)}/hladaj?q=${encodeURIComponent(q)}`;
}

/** Atribúty každého affiliate odkazu. */
export const AFFILIATE_REL = "sponsored nofollow noopener";
