// Upozornenie „slabý predaj" v prehľade podujatí (pripomienka Lenky, 17. 11.).
//
// Podujatie je v ohrození, keď sa blíži a je predaná malá časť kapacity.
// Bez kapacity (neobmedzené) sa obsadenosť nedá posúdiť, takže sa neupozorňuje.

/** Do termínu zostáva najviac toľko dní. */
export const SLABY_PREDAJ_DNI = 14;
/** Obsadenosť pod týmto podielom. */
export const SLABY_PREDAJ_PODIEL = 0.3;

function dniMedzi(od: string, doDna: string): number {
  const a = Date.UTC(+od.slice(0, 4), +od.slice(5, 7) - 1, +od.slice(8, 10));
  const b = Date.UTC(+doDna.slice(0, 4), +doDna.slice(5, 7) - 1, +doDna.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function slabyPredaj(
  e: { termin: string | null; obsadenost: number | null },
  dnes: string,
): { dni: number } | null {
  if (!e.termin || e.obsadenost === null) return null;
  const dni = dniMedzi(dnes, e.termin);
  if (dni < 0 || dni > SLABY_PREDAJ_DNI) return null;
  return e.obsadenost < SLABY_PREDAJ_PODIEL ? { dni } : null;
}
