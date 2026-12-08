/**
 * Hodnota pre `ilike` ako presná zhoda bez rozlíšenia veľkosti písmen.
 * `%`, `_` a `\` sú v LIKE zástupné znaky — e-mail `a_b@x.sk` by inak
 * zodpovedal aj `axb@x.sk` (cudzie vstupenky v „Moje vstupenky", obídený
 * limit na e-mail).
 */
export function presnyLike(hodnota: string): string {
  return hodnota.replace(/[\\%_]/g, (z) => `\\${z}`);
}
