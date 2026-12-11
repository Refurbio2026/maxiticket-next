// Spoločné pre import zážitkov (Tiqets, GetYourGuide): zoznam miest, rozostup
// požiadaviek a bezpečné čítanie polí z odpovede, ktorej tvar sme zatiaľ
// nevideli naživo.

import type { Env } from "./types.ts";
import { envList, sleep } from "./util.ts";

export const DEFAULT_MESTA = ["Vienna", "Prague", "Budapest", "Krakow"];

/** Mestá z env (`Vienna` alebo `Vienna:12345` s id mesta u partnera). */
export function mestaZEnv(env: Env, kluc: string): { nazov: string; id?: string }[] {
  const zoznam = envList(env, kluc);
  return (zoznam.length ? zoznam : DEFAULT_MESTA).map((x) => {
    const [nazov, id] = x.split(":").map((s) => s.trim());
    return { nazov, id: id && /^\d+$/.test(id) ? id : undefined };
  });
}

/** Strop zážitkov na mesto a providera (šetrenie disku). */
export function naMesto(env: Env): number {
  const n = Number(env.EXPERIENCES_PER_CITY ?? 100);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 500) : 100;
}

/** Hodnota z vnoreného objektu podľa cesty „a.b.0.c". */
export function cesta(o: unknown, p: string): unknown {
  let x: unknown = o;
  for (const k of p.split(".")) {
    if (x === null || typeof x !== "object") return undefined;
    x = (x as Record<string, unknown>)[k];
  }
  return x;
}

/** Prvá neprázdna hodnota z viacerých ciest. */
export function prva(o: unknown, ...cesty: string[]): unknown {
  for (const p of cesty) {
    const v = cesta(o, p);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}

/** GET s rozostupom 500 ms a jedným opakovaním pri 429/5xx. */
export function getJson(hlavicky: Record<string, string>) {
  let posledna = 0;
  return async function get(url: string): Promise<unknown> {
    for (let pokus = 0; ; pokus++) {
      const cakaj = posledna + 500 - Date.now();
      if (cakaj > 0) await sleep(cakaj);
      posledna = Date.now();
      const r = await fetch(url, { headers: { accept: "application/json", ...hlavicky } });
      if ((r.status === 429 || r.status >= 500) && pokus < 2) {
        await sleep((Number(r.headers.get("retry-after")) || 2 * (pokus + 1)) * 1000);
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      return r.json();
    }
  };
}
