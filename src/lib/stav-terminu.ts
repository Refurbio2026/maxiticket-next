// Stav termínu podujatia — jediné miesto, kde sa rozhoduje, čo ktorý stav dovolí.
//
// Predtým mal termín len dva stavy (v predaji / zrušený) a každé miesto v kóde
// si porovnávalo `status === "on_sale"` po svojom. Nové stavy by tak ľahko
// prešli niekde, kde nemajú: vypredaný termín by sa dal kúpiť v pokladni,
// pripravovaný by zmizol z katalógu.
//
// Pravidlá:
//   - online (web) sa predáva LEN `on_sale`,
//   - pokladňa predáva `on_sale` aj `box_office`,
//   - zobrazuje sa všetko okrem `cancelled` (vypredaný či pripravovaný termín
//     má na stránke podujatia ostať, len sa nedá kúpiť).

export const STAVY_TERMINU = [
  "on_sale",
  "box_office",
  "coming_soon",
  "sold_out",
  "cancelled",
] as const;
export type StavTerminu = (typeof STAVY_TERMINU)[number];

export const STAV_TERMINU_TEXT: Record<StavTerminu, string> = {
  on_sale: "V predaji",
  box_office: "Iba na pokladni",
  coming_soon: "Pripravujeme",
  sold_out: "Vypredané",
  cancelled: "Zrušený",
};

/** Čo sa zákazníkovi ukáže namiesto tlačidla Kúpiť. */
export const STAV_TERMINU_ZAKAZNIK: Record<Exclude<StavTerminu, "on_sale">, string> = {
  box_office: "Vstupenky na tento termín predávame len na pokladni.",
  coming_soon: "Predaj vstupeniek na tento termín sa ešte nezačal.",
  sold_out: "Tento termín je vypredaný.",
  cancelled: "Tento termín je zrušený.",
};

/** Chyba pre server, keď sa niekto pokúsi kúpiť termín, ktorý sa online nepredáva. */
export const STAV_TERMINU_CHYBA: Record<Exclude<StavTerminu, "on_sale">, string> = {
  box_office: "Tento termín sa predáva len na pokladni.",
  coming_soon: "Predaj na tento termín sa ešte nezačal.",
  sold_out: "Tento termín je vypredaný.",
  cancelled: "Tento termín je zrušený.",
};

/** Neznámu hodnotu (napr. z cudzieho zdroja) berieme ako najprísnejšiu nezrušenú. */
export function stavTerminu(hodnota: unknown): StavTerminu {
  return (STAVY_TERMINU as readonly string[]).includes(hodnota as string)
    ? (hodnota as StavTerminu)
    : "coming_soon";
}

export const predajOnline = (stav: string | null | undefined): boolean => stav === "on_sale";

export const predajNaPokladni = (stav: string | null | undefined): boolean =>
  stav === "on_sale" || stav === "box_office";

/** Termín sa ukazuje verejnosti (stránka podujatia, katalóg, vyhľadávače). */
export const viditelnyTermin = (stav: string | null | undefined): boolean =>
  stav === "on_sale" || stav === "box_office" || stav === "coming_soon" || stav === "sold_out";

/** Stavy, v ktorých termín predáva pokladňa — pre filtre `.in("status", …)`. */
export const STAVY_POKLADNA: StavTerminu[] = ["on_sale", "box_office"];
/** Stavy, ktoré sa zobrazujú verejnosti — pre filtre `.in("status", …)`. */
export const STAVY_VIDITELNE: StavTerminu[] = ["on_sale", "box_office", "coming_soon", "sold_out"];

export function chybaPredajaOnline(stav: string | null | undefined): string | null {
  if (predajOnline(stav)) return null;
  const s = stavTerminu(stav);
  return s === "on_sale" ? null : STAV_TERMINU_CHYBA[s];
}
