// Cenové vlny — typ vstupenky sa predáva len vo svojom okne
// `sale_from` – `sale_to` (NULL = bez obmedzenia z tej strany).
//
// Izomorfné: rovnaké pravidlo používa server pri predaji (web aj pokladňa)
// aj stránka podujatia pri zobrazení. Záväzné je to serverové.

export type OknoPredaja = { sale_from?: string | null; sale_to?: string | null };

export type StavVlny = "pred" | "v_predaji" | "po";

export function stavVlny(t: OknoPredaja, now: Date = new Date()): StavVlny {
  const n = now.getTime();
  if (t.sale_from && n < Date.parse(t.sale_from)) return "pred";
  if (t.sale_to && n >= Date.parse(t.sale_to)) return "po";
  return "v_predaji";
}

export function jeVPredaji(t: OknoPredaja, now: Date = new Date()): boolean {
  return stavVlny(t, now) === "v_predaji";
}

/** Čitateľný dátum a čas v slovenskom čase: „16. 12. 2026 18:00“. */
export function casVlny(iso: string): string {
  return new Date(iso).toLocaleString("sk-SK", {
    timeZone: "Europe/Bratislava",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Chybová hláška pre typ mimo okna, alebo null. */
export function dovodMimoPredaja(
  t: OknoPredaja & { name: string },
  now: Date = new Date(),
): string | null {
  const s = stavVlny(t, now);
  if (s === "pred") return `Vstupenka „${t.name}" sa začne predávať ${casVlny(t.sale_from!)}.`;
  if (s === "po") return `Predaj vstupenky „${t.name}" skončil. Vyberte si inú vstupenku.`;
  return null;
}
