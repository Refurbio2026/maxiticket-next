// Hľadanie v zoznamoch adminu: bez ohľadu na diakritiku a veľkosť písmen,
// viac slov = všetky musia sedieť (v ľubovoľnom poli). „novak bbd“ nájde
// objednávku Nováka na podujatie BBD.

export function bezDiakritiky(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Hodnota = string | number | null | undefined;

/** Sedí riadok na hľadaný text? Prázdny text = áno. */
export function sedi(dotaz: string, polia: Hodnota[]): boolean {
  const slova = bezDiakritiky(dotaz).split(/\s+/).filter(Boolean);
  if (slova.length === 0) return true;
  const text = bezDiakritiky(polia.filter((p) => p !== null && p !== undefined).join(" "));
  return slova.every((s) => text.includes(s));
}

/** Je dátum (ISO, prípadne s časom) v rozsahu od–do vrátane? Prázdne hranice = bez obmedzenia. */
export function vRozsahuDatumov(
  datum: string | null | undefined,
  od?: string,
  po?: string,
): boolean {
  if (!od && !po) return true;
  if (!datum) return false;
  const d = datum.slice(0, 10);
  return (!od || d >= od) && (!po || d <= po);
}
