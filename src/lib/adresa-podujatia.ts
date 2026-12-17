// Verejná adresa podujatia.
//
// Od 17. 12. 2026 má podujatie textovú adresu `/podujatia/<slug>` (vytvára ju
// databáza — trigger `trg_events_slug`, migrácia 20261217160000). Stará adresa
// `/events/<uuid>` funguje ďalej a presmeruje (301) na novú, takže staré odkazy
// v e-mailoch, reklamách a u partnerov sa nerozbijú.
//
// Podujatie bez adresy (koncept pred migráciou, výpadok) ostáva na `/events/<id>`.

/** Povolený tvar adresy — rovnaké pravidlo stráži aj databáza (`events_slug_format`). */
export const SLUG_PODUJATIA = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_DLZKA_SLUGU = 100;

type SAdresou = { id: string; slug?: string | null };

/** Cesta na detail podujatia (bez domény). */
export function cestaPodujatia(e: SAdresou): string {
  return e.slug ? `/podujatia/${e.slug}` : `/events/${e.id}`;
}

/**
 * Parametre pre `<Link>`. Vracia jednu z dvoch typovo platných ciest, preto
 * sa dá rozbaliť priamo: `<Link {...odkazNaPodujatie(e)}>`.
 */
export function odkazNaPodujatie(
  e: SAdresou,
):
  | { to: "/podujatia/$slug"; params: { slug: string } }
  | { to: "/events/$id"; params: { id: string } } {
  return e.slug
    ? { to: "/podujatia/$slug", params: { slug: e.slug } }
    : { to: "/events/$id", params: { id: e.id } };
}

/**
 * Návrh adresy z textu — zrkadlo databázovej `slug_z_textu` pre náhľad
 * vo formulári. O konečnej (jedinečnej) adrese rozhoduje databáza.
 */
export function slugZTextu(text: string): string {
  return text
    .toLocaleLowerCase("sk")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đ]/g, "d")
    .replace(/[ł]/g, "l")
    .replace(/[ø]/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}
