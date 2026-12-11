// Zápis do `external_events` / `external_experiences`: poistky disku, upsert
// v dávkach, upratovanie a záznam behu do `job_runs`.

import pg from "pg";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { nastavenie } from "./env.ts";
import type { Log } from "./log.ts";

const DAVKA = 500;

export type Tabulka = "external_events" | "external_experiences";

export function klient(): SupabaseClient {
  const { url, serviceKey } = nastavenie.supabase;
  if (!url || !serviceKey) throw new Error("Chýba SUPABASE_URL alebo SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

/** Veľkosť databázy v MB — cez pooler, PostgREST ju neponúka (rovnako ako sync-om). */
export async function velkostDbMb(): Promise<number> {
  const { db } = nastavenie;
  if (!db.user || !db.password) throw new Error("Chýba SUPABASE_DB_PASSWORD (poistka veľkosti DB)");
  const c = new pg.Client({
    ...db,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
  });
  await c.connect();
  try {
    const { rows } = await c.query("select pg_database_size(current_database()) as b");
    return Number(rows[0].b) / (1024 * 1024);
  } finally {
    await c.end().catch(() => {});
  }
}

export class PrekrocenyLimit extends Error {
  constructor(mb: number, limit: number) {
    super(
      `Databáza má ${mb.toFixed(0)} MB, limit EXTERNAL_DB_SIZE_LIMIT_MB je ${limit} MB. ` +
        `Zápis zastavený, aby sa nezaplnil disk.`,
    );
    this.name = "PrekrocenyLimit";
  }
}

/** Pred každou dávkou: databáza pod limitom, inak stop. Limit je povinný. */
export async function overVelkost(log: Log): Promise<void> {
  const limit = nastavenie.limitMb;
  if (!limit || !Number.isFinite(limit)) {
    throw new Error("EXTERNAL_DB_SIZE_LIMIT_MB nie je nastavený — bez poistky sa nezapisuje");
  }
  const mb = await velkostDbMb();
  log.debug(`veľkosť DB ${mb.toFixed(0)} MB / ${limit} MB`);
  if (mb > limit) throw new PrekrocenyLimit(mb, limit);
}

async function pocet(sb: SupabaseClient, t: Tabulka): Promise<number> {
  const { count, error } = await sb.from(t).select("id", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Spoločný strop EXTERNAL_EVENTS_MAX_ROWS platí pre obe tabuľky spolu. */
async function pocetSpolu(sb: SupabaseClient): Promise<number> {
  return (await pocet(sb, "external_events")) + (await pocet(sb, "external_experiences"));
}

/** Všetky `external_id` providera (stránkovane — PostgREST vráti najviac 1000 naraz). */
async function existujuce(sb: SupabaseClient, t: Tabulka, provider: string): Promise<Set<string>> {
  const out = new Set<string>();
  for (let od = 0; ; od += 1000) {
    const { data, error } = await sb
      .from(t)
      .select("external_id")
      .eq("provider", provider)
      .order("external_id")
      .range(od, od + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) out.add(r.external_id as string);
    if (!data || data.length < 1000) return out;
  }
}

export type Vysledok = { aktualizovane: number; nove: number; vynechane: number };

/**
 * Idempotentný upsert na `(provider, external_id)`. Existujúce sa aktualizujú
 * vždy; nové len do spoločného stropu — prednosť majú podľa `poradie`
 * (pri podujatiach najbližšie).
 */
export async function zapis<T extends { external_id: string }>(
  sb: SupabaseClient,
  t: Tabulka,
  provider: string,
  zaznamy: T[],
  log: Log,
  poradie?: (a: T, b: T) => number,
): Promise<Vysledok> {
  const uz = await existujuce(sb, t, provider);
  const stare = zaznamy.filter((u) => uz.has(u.external_id));
  const nove = zaznamy.filter((u) => !uz.has(u.external_id));
  if (poradie) nove.sort(poradie);
  const miesto = Math.max(0, nastavenie.maxRiadkov - (await pocetSpolu(sb)));
  const vynechane = Math.max(0, nove.length - miesto);
  if (vynechane) {
    log.warn(
      `spoločný strop EXTERNAL_EVENTS_MAX_ROWS=${nastavenie.maxRiadkov}: vynechávam ${vynechane} nových`,
    );
  }
  const naZapis = [...stare, ...nove.slice(0, miesto)];
  const teraz = new Date().toISOString();
  for (let i = 0; i < naZapis.length; i += DAVKA) {
    await overVelkost(log);
    const davka = naZapis.slice(i, i + DAVKA).map((u) => ({ ...u, synced_at: teraz }));
    const { error } = await sb.from(t).upsert(davka, { onConflict: "provider,external_id" });
    if (error) throw new Error(`upsert ${t} ${provider}: ${error.message}`);
    log.debug(`dávka ${i / DAVKA + 1}: ${davka.length}`);
  }
  return { aktualizovane: stare.length, nove: naZapis.length - stare.length, vynechane };
}

/**
 * Upratanie: skončené podujatia, podujatia za oknom a záznamy, ktoré úspešný
 * beh providera dlhšie nevidel (zmizli zo zdroja). Posledné len pre úspešné
 * behy — výpadok API by inak zmazal všetko.
 */
export async function uprac(
  sb: SupabaseClient,
  uspesni: { id: string; tabulka: Tabulka }[],
  log: Log,
): Promise<void> {
  const teraz = new Date();
  const hranica = new Date(teraz.getTime() - 6 * 3_600_000).toISOString();
  const zaOknom = new Date(
    teraz.getTime() + (nastavenie.dniDopredu + 1) * 86_400_000,
  ).toISOString();
  const stare = new Date(teraz.getTime() - nastavenie.dniBezVyskytu * 86_400_000).toISOString();

  const kroky: [string, () => PromiseLike<{ error: unknown; count: number | null }>][] = [
    [
      "skončené podujatia",
      () =>
        sb
          .from("external_events")
          .delete({ count: "exact" })
          .or(`end_at.lt.${hranica},and(end_at.is.null,start_at.lt.${hranica})`),
    ],
    [
      "podujatia za oknom",
      () => sb.from("external_events").delete({ count: "exact" }).gt("start_at", zaOknom),
    ],
  ];
  for (const p of uspesni) {
    kroky.push([
      `${p.id}: nevidené ${nastavenie.dniBezVyskytu} dni`,
      () =>
        sb.from(p.tabulka).delete({ count: "exact" }).eq("provider", p.id).lt("synced_at", stare),
    ]);
  }
  for (const [nazov, krok] of kroky) {
    const { error, count } = await krok();
    if (error)
      log.error(`upratanie ${nazov}`, String((error as { message?: string }).message ?? error));
    else if (count) log.info(`zmazané ${nazov}: ${count}`);
  }
}

/** Záznam behu providera do `job_runs` (posledný sync na admin prehľade). */
export async function zapisBeh(
  sb: SupabaseClient,
  provider: string,
  zaciatok: Date,
  stav: "ok" | "failed",
  stats: Record<string, unknown>,
  chyba: string | null,
  log: Log,
): Promise<void> {
  const { error } = await sb.from("job_runs").insert({
    job: `sync-external:${provider}`,
    started_at: zaciatok.toISOString(),
    finished_at: new Date().toISOString(),
    status: stav,
    stats,
    error: chyba?.slice(0, 1000) ?? null,
  });
  // Záznam behu je len prehľad — jeho zlyhanie sync nezastaví.
  if (error) log.warn(`job_runs: ${error.message}`);
}
