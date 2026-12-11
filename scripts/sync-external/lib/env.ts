// Konfigurácia workera. Poradie zdrojov: prostredie procesu → `scripts/sync-external/.env`
// → `/opt/maxiticket/.env` (rovnako ako sync-om).
//
// Prístupy k Supabase sa sem nekopírujú — service key už v /opt/maxiticket/.env je
// a druhá kópia je druhé miesto, odkiaľ môže uniknúť.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const koren = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Minimálny parser `.env` — bez závislosti, bez interpolácie. */
function precitaj(cesta: string): Record<string, string> {
  if (!existsSync(cesta)) return {};
  const out: Record<string, string> = {};
  for (const riadok of readFileSync(cesta, "utf8").split("\n")) {
    const t = riadok.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[t.slice(0, i).trim()] = v;
  }
  return out;
}

const subory = { ...precitaj("/opt/maxiticket/.env"), ...precitaj(resolve(koren, ".env")) };

/** Spojené prostredie — to isté dostanú provideri ako `Env`. */
export const env: Record<string, string | undefined> = { ...subory, ...process.env };

function vezmi(...kluce: string[]): string | undefined {
  for (const k of kluce) if (env[k]?.trim()) return env[k]!.trim();
  return undefined;
}

function refProjektu() {
  return vezmi("SUPABASE_URL", "VITE_SUPABASE_URL")?.match(
    /https:\/\/([a-z0-9]+)\.supabase\./,
  )?.[1];
}

export const nastavenie = {
  supabase: {
    url: vezmi("SUPABASE_URL", "VITE_SUPABASE_URL"),
    serviceKey: vezmi("SUPABASE_SERVICE_KEY", "SUPABASE_SERVICE_ROLE_KEY"),
  },
  // Priame spojenie na Postgres — len na `pg_database_size()` pre poistku.
  db: {
    host: vezmi("SUPABASE_DB_HOST") ?? "aws-1-eu-west-1.pooler.supabase.com",
    port: Number(vezmi("SUPABASE_DB_PORT") ?? 5432),
    user: vezmi("SUPABASE_DB_USER") ?? (refProjektu() ? `postgres.${refProjektu()}` : undefined),
    password: vezmi("SUPABASE_DB_PASSWORD"),
    database: vezmi("SUPABASE_DB_NAME") ?? "postgres",
  },
  /** Strop veľkosti DB v MB. Povinný — bez neho worker nezapisuje. */
  limitMb: vezmi("EXTERNAL_DB_SIZE_LIMIT_MB") ? Number(vezmi("EXTERNAL_DB_SIZE_LIMIT_MB")) : null,
  /** Strop počtu riadkov `external_events`. */
  maxRiadkov: Number(vezmi("EXTERNAL_EVENTS_MAX_ROWS") ?? 50_000),
  /** Koľko dní dopredu sa ukladá. */
  dniDopredu: Math.min(Number(vezmi("EXTERNAL_EVENTS_DAYS_AHEAD") ?? 180), 365),
  /** Po koľkých dňoch bez výskytu vo zdroji sa záznam zmaže. */
  dniBezVyskytu: Number(vezmi("EXTERNAL_EVENTS_STALE_DAYS") ?? 3),
};
