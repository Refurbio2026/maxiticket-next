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

// --- Vlny podľa predaja (dynamická cena) ---
//
// Typy s vyplneným `poradie_vlny` tvoria rad: predáva sa len prvý (najnižšie
// poradie) v predajnom okne, ktorý ešte nie je vypredaný v rámci termínu.
// Vypredaním sa automaticky otvorí ďalší, drahší. Kapacita 0 = neobmedzená,
// takže taký typ rad uzatvára. Typy bez poradia sa predávajú ako doteraz.

export type TypVlny = OknoPredaja & {
  id: string;
  quantity: number;
  poradie_vlny?: number | null;
};

/** Id typu, ktorý sa v rade vĺn práve predáva (null = rad je vypredaný/prázdny). */
export function aktivnaVlna(
  typy: TypVlny[],
  predane: Map<string, number>,
  now: Date = new Date(),
): string | null {
  const rad = typy
    .filter((t) => t.poradie_vlny != null && jeVPredaji(t, now))
    .sort((a, b) => a.poradie_vlny! - b.poradie_vlny!);
  for (const t of rad) {
    if (t.quantity <= 0 || (predane.get(t.id) ?? 0) < t.quantity) return t.id;
  }
  return null;
}

/** Chybová hláška, keď sa typ z radu vĺn práve nepredáva, inak null. */
export function dovodMimoVlny(
  t: TypVlny & { name: string },
  typy: TypVlny[],
  predane: Map<string, number>,
  now: Date = new Date(),
): string | null {
  if (t.poradie_vlny == null) return null;
  const akt = aktivnaVlna(typy, predane, now);
  if (akt === t.id) return null;
  const aktTyp = typy.find((x) => x.id === akt);
  if (aktTyp && aktTyp.poradie_vlny! < t.poradie_vlny) {
    return `Vstupenka „${t.name}" sa začne predávať po vypredaní lacnejšej vlny.`;
  }
  return `Vstupenky „${t.name}" sú za túto cenu vypredané. Obnovte stránku a vyberte aktuálnu cenu.`;
}
