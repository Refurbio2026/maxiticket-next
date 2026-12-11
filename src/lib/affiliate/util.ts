// Drobnosti zdieľané providermi. Bez závislostí, beží v Node aj vo Vite.

import type { Env } from "./types.ts";

/** Hodnota z prostredia, prázdny reťazec = nenastavené. */
export function envStr(env: Env, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

/** Zoznam oddelený čiarkou alebo medzerou. */
export function envList(env: Env, key: string): string[] {
  return (envStr(env, key) ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Najväčšia dĺžka jedného textového poľa v `raw`. */
const RAW_STR_MAX = 300;
/** Najväčšia veľkosť celého `raw` v JSON (bajty, približne). */
const RAW_TOTAL_MAX = 2000;

/**
 * Orezaný výber zdrojového záznamu. `raw` slúži len na ladenie mapovania —
 * celý záznam Ticketmastera má desiatky kB a pri 50 000 riadkoch by zaplnil
 * disk (Supabase má 8 GB a raz sa už zaplnil). Berú sa len vymenované kľúče,
 * texty sa orežú a keď je výsledok stále veľký, ostanú len prvé polia.
 */
export function orezRaw(zdroj: Record<string, unknown>, kluce: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let velkost = 2;
  for (const k of kluce) {
    let v = zdroj[k];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v === "string" && v.length > RAW_STR_MAX) v = v.slice(0, RAW_STR_MAX) + "…";
    if (typeof v === "object") {
      const s = JSON.stringify(v);
      if (s.length > RAW_STR_MAX) continue;
    }
    const kus = JSON.stringify(k).length + JSON.stringify(v).length + 2;
    if (velkost + kus > RAW_TOTAL_MAX) break;
    out[k] = v;
    velkost += kus;
  }
  return out;
}

/** Číslo z reťazca typu „12,50", „EUR 12.50" alebo čísla; inak null. */
export function cislo(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = v.replace(/\s/g, "").match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Text bez HTML značiek a nadbytočných medzier, orezaný. */
export function cistyText(v: unknown, max = 2000): string | null {
  if (typeof v !== "string") return null;
  const t = v
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) + "…" : t;
}

/** Len http(s) adresa, inak null — do `url` a `image_url` nesmie prejsť `javascript:`. */
export function httpUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function kodKrajiny(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(t) ? t : null;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Posun dátumu o dni. */
export function plusDni(d: Date, dni: number): Date {
  return new Date(d.getTime() + dni * 86_400_000);
}
