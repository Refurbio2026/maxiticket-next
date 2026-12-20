// Dáta appky: katalóg (s offline kópiou), vstupenky (offline kópia, aby šli
// ukázať pri dverách aj bez signálu), obľúbené a nastavenia. Všetko leží
// v localStorage z expo-sqlite (inštaluje ho supabase.ts).
import "expo-sqlite/localStorage/install";
import { SERVER } from "./konfig";
import { supabase } from "./supabase";
import {
  VERZIA_PROTOKOLU,
  type OdpovedPodujatia,
  type OdpovedVstupenky,
  type PodujatieAppky,
  type VstupenkaAppky,
} from "./protokol";

const K = {
  katalog: "katalog-v1",
  vstupenky: "vstupenky-v1",
  oblubene: "oblubene-v1",
  okruh: "okruh-km",
  videne: "videne-v-okoli-v1",
};

function citaj<T>(kluc: string, predvolene: T): T {
  try {
    const s = localStorage.getItem(kluc);
    return s ? (JSON.parse(s) as T) : predvolene;
  } catch {
    return predvolene;
  }
}
const zapis = (kluc: string, h: unknown) => localStorage.setItem(kluc, JSON.stringify(h));

export type Katalog = { podujatia: PodujatieAppky[]; aktualizovane: string | null; offline: boolean };

export function katalogZPamate(): Katalog {
  const k = citaj<OdpovedPodujatia | null>(K.katalog, null);
  return { podujatia: k?.podujatia ?? [], aktualizovane: k?.aktualizovane ?? null, offline: true };
}

export async function nacitajKatalog(): Promise<Katalog> {
  try {
    const r = await fetch(`${SERVER}/api/app/podujatia`);
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as OdpovedPodujatia;
    if (d.verzia !== VERZIA_PROTOKOLU) throw new Error("verzia");
    zapis(K.katalog, d);
    return { podujatia: d.podujatia, aktualizovane: d.aktualizovane, offline: false };
  } catch {
    return katalogZPamate();
  }
}

export function vstupenkyZPamate(): VstupenkaAppky[] {
  return citaj<VstupenkaAppky[]>(K.vstupenky, []);
}

/** Vstupenky prihláseného; bez siete vráti poslednú uloženú kópiu. */
export async function nacitajVstupenky(): Promise<{ vstupenky: VstupenkaAppky[]; offline: boolean; chyba?: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { vstupenky: [], offline: false };
  try {
    const r = await fetch(`${SERVER}/api/app/vstupenky`, { headers: { authorization: `Bearer ${token}` } });
    const d = (await r.json()) as OdpovedVstupenky & { chyba?: string };
    if (!r.ok) return { vstupenky: vstupenkyZPamate(), offline: true, chyba: d.chyba };
    zapis(K.vstupenky, d.vstupenky);
    return { vstupenky: d.vstupenky, offline: false };
  } catch {
    return { vstupenky: vstupenkyZPamate(), offline: true };
  }
}

export function zabudniVstupenky() {
  localStorage.removeItem(K.vstupenky);
}

export const oblubene = {
  zoznam: () => citaj<string[]>(K.oblubene, []),
  prepni(id: string): boolean {
    const z = new Set(this.zoznam());
    const je = z.has(id);
    if (je) z.delete(id);
    else z.add(id);
    zapis(K.oblubene, [...z]);
    return !je;
  },
};

export const OKRUHY = [10, 25, 50, 100] as const;
export const okruh = {
  citaj: () => citaj<number>(K.okruh, 25),
  zapis: (km: number) => zapis(K.okruh, km),
};

/** Ktoré podujatia v okolí už používateľ videl — na upozornenie „pribudli nové“. */
export const videneVOkoli = {
  citaj: () => new Set(citaj<string[]>(K.videne, [])),
  zapis: (ids: Iterable<string>) => zapis(K.videne, [...ids].slice(-500)),
};
