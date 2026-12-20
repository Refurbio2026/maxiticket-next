// Vzdialenosti sa počítajú len v telefóne — poloha neodchádza na server.
import type { PodujatieAppky } from "./protokol";

export type Bod = { lat: number; lng: number };

/** Vzdušná vzdialenosť v km (haversine). */
export function km(a: Bod, b: Bod): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export type SVzdialenostou = PodujatieAppky & { km: number | null };

/** Podujatia v okruhu, zoradené podľa vzdialenosti a potom dátumu. Bez súradníc sa vynechajú. */
export function vOkoli(zoznam: PodujatieAppky[], ja: Bod, okruhKm: number): SVzdialenostou[] {
  return zoznam
    .map((p) => ({ ...p, km: p.lat !== null && p.lng !== null ? km(ja, { lat: p.lat, lng: p.lng }) : null }))
    .filter((p): p is SVzdialenostou & { km: number } => p.km !== null && p.km <= okruhKm)
    .sort((a, b) => a.km - b.km || a.terminy[0].datum.localeCompare(b.terminy[0].datum));
}

const bezDiakritiky = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Hľadanie bez diakritiky; všetky slová musia sedieť. */
export function sedi(p: PodujatieAppky, dotaz: string): boolean {
  const slova = bezDiakritiky(dotaz).split(/\s+/).filter(Boolean);
  if (!slova.length) return true;
  const text = bezDiakritiky(`${p.nazov} ${p.mesto} ${p.miesto} ${p.kategoria}`);
  return slova.every((s) => text.includes(s));
}

/** Kľúč kategórie bez diakritiky a veľkosti („Divadlo“ = „divadlo“). */
export const klucKategorie = (k: string) => bezDiakritiky(k.trim());

/** Termín v intervale [od, do] (YYYY-MM-DD), prázdne = bez obmedzenia. */
export function maTerminV(p: PodujatieAppky, od?: string, po?: string): boolean {
  return p.terminy.some((t) => (!od || t.datum >= od) && (!po || t.datum <= po));
}
