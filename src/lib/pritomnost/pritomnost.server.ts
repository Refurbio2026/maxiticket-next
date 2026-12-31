// Pamäť prítomnosti (jeden proces pm2, fork). Pri reštarte sa vynuluje — to
// nevadí, do minúty sa naplní znova.
import { PLATNOST_MS, type StavNavstevnika } from "./pritomnost";

type Zaznam = { stav: StavNavstevnika; podujatie: string | null; host: string; ts: number };
const navstevnici = new Map<string, Zaznam>();
const MAX = 20_000;

export function zapisPritomnost(id: string, z: Omit<Zaznam, "ts">): void {
  if (navstevnici.size >= MAX && !navstevnici.has(id)) upratat();
  if (navstevnici.size >= MAX && !navstevnici.has(id)) return;
  navstevnici.set(id, { ...z, ts: Date.now() });
}

function upratat(): void {
  const hranica = Date.now() - PLATNOST_MS;
  for (const [k, v] of navstevnici) if (v.ts < hranica) navstevnici.delete(k);
}

export type Pritomnost = {
  spolu: number;
  prehliada: number;
  vyber: number;
  pokladna: number;
  podlaDomeny: { host: string; pocet: number }[];
  podujatia: { kluc: string; pocet: number }[];
};

export function pritomnostTeraz(): Pritomnost {
  upratat();
  const r: Pritomnost = {
    spolu: 0,
    prehliada: 0,
    vyber: 0,
    pokladna: 0,
    podlaDomeny: [],
    podujatia: [],
  };
  const domeny = new Map<string, number>();
  const pod = new Map<string, number>();
  for (const v of navstevnici.values()) {
    r.spolu++;
    r[v.stav]++;
    domeny.set(v.host, (domeny.get(v.host) ?? 0) + 1);
    if (v.podujatie) pod.set(v.podujatie, (pod.get(v.podujatie) ?? 0) + 1);
  }
  r.podlaDomeny = [...domeny]
    .map(([host, pocet]) => ({ host, pocet }))
    .sort((a, b) => b.pocet - a.pocet);
  r.podujatia = [...pod]
    .map(([kluc, pocet]) => ({ kluc, pocet }))
    .sort((a, b) => b.pocet - a.pocet)
    .slice(0, 8);
  return r;
}

/** Len pre testy. */
export function _vymazPritomnost(): void {
  navstevnici.clear();
}
