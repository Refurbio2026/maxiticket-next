// Zobrazenie podujatia sa v jednej návšteve webu zaráta raz — prechod
// tam a späť v rámci stránky nie je ďalšia návšteva. Pamätá sa len v pamäti
// otvorenej stránky, nič sa neukladá do prehliadača.
const zapocitane = new Set<string>();

export function prvyRaz(eventId: string): boolean {
  if (zapocitane.has(eventId)) return false;
  zapocitane.add(eventId);
  return true;
}
