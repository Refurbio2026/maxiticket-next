// Spoločné pre Telegram skripty: prostredie z /opt/maxiticket/.env,
// klient Supabase (service role) a volanie Bot API. Token sa nikde nevypisuje.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

export const KOREN = "/opt/maxiticket";

// Chyba = jedna čitateľná veta, nie stack trace.
process.on("uncaughtException", (e) => {
  console.error(`Chyba: ${e?.message ?? e}`);
  process.exit(1);
});

export function nacitajEnv(cesta = `${KOREN}/.env`) {
  const env = { ...process.env };
  if (!fs.existsSync(cesta)) return env;
  for (const riadok of fs.readFileSync(cesta, "utf8").split("\n")) {
    const m = riadok.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return env;
}

export const env = nacitajEnv();

export function db() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Chýba SUPABASE_URL alebo SUPABASE_SERVICE_ROLE_KEY v .env");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

export async function tg(metoda, telo = {}) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("Chýba TELEGRAM_BOT_TOKEN v /opt/maxiticket/.env");
  const r = await fetch(`https://api.telegram.org/bot${token}/${metoda}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(telo),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(`${metoda}: ${j?.description ?? r.status}`);
  return j.result;
}

/** Volanie Bot API s nahraním súboru (multipart) — napr. sendDocument. */
export async function tgSubor(metoda, polia, pole, cesta, nazov) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("Chýba TELEGRAM_BOT_TOKEN v /opt/maxiticket/.env");
  const fs = await import("node:fs");
  const form = new FormData();
  for (const [k, v] of Object.entries(polia)) {
    if (v !== undefined) form.append(k, typeof v === "string" ? v : JSON.stringify(v));
  }
  form.append(pole, new Blob([fs.readFileSync(cesta)]), nazov);
  const r = await fetch(`https://api.telegram.org/bot${token}/${metoda}`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(120000),
  });
  const j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(`${metoda}: ${j?.description ?? r.status}`);
  return j.result;
}
