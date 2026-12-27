#!/usr/bin/env node
// Pošle súbor (PDF, obrázok, xlsx…) priamo do spárovanej skupiny — ako
// prílohu, nie odkaz.
//
//   node scripts/telegram/posli-subor.mjs <chat_id> <message_id> <cesta> ["popis"]
//   message_id 0 = samostatná správa (nie odpoveď)
//
// Popis dostane podpis „— Odpoveď od AI agenta eTicketo". Limit Bot API je
// 50 MB. Do nespárovanej skupiny nepošle nič. Odoslaná správa sa uloží do
// histórie s je_bot = true.
import fs from "node:fs";
import path from "node:path";
import { db, tgSubor } from "./spolocne.mjs";

const PODPIS = "— Odpoveď od AI agenta eTicketo";
const MAX = 50 * 1024 * 1024;
const [chatArg, msgArg, cesta, popisArg] = process.argv.slice(2);
const chatId = Number(chatArg);
const messageId = Number(msgArg);
if (!Number.isInteger(chatId) || !Number.isInteger(messageId) || messageId < 0 || !cesta) {
  console.error('Použitie: posli-subor.mjs <chat_id> <message_id> <cesta> ["popis"]');
  process.exit(2);
}
const st = fs.statSync(cesta);
if (!st.isFile()) throw new Error(`${cesta} nie je súbor.`);
if (st.size > MAX) throw new Error(`Súbor má ${(st.size / 1048576).toFixed(1)} MB, limit je 50 MB.`);
const nazov = path.basename(cesta);
const popis = popisArg?.trim() ? `${popisArg.trim()}\n\n${PODPIS}`.slice(0, 1024) : PODPIS;

const sb = db();
const { data: skupina } = await sb
  .from("telegram_skupiny")
  .select("chat_id")
  .eq("chat_id", chatId)
  .eq("aktivna", true)
  .maybeSingle();
if (!skupina) throw new Error(`Skupina ${chatId} nie je spárovaná — neposielam.`);

const odoslana = await tgSubor(
  "sendDocument",
  {
    chat_id: String(chatId),
    caption: popis,
    ...(messageId > 0
      ? { reply_parameters: { message_id: messageId, allow_sending_without_reply: false } }
      : {}),
  },
  "document",
  cesta,
  nazov,
);

const { error } = await sb.from("telegram_skupiny_spravy").insert({
  chat_id: chatId,
  message_id: odoslana.message_id,
  autor_tg_id: odoslana.from?.id ?? null,
  autor_meno: odoslana.from?.first_name ?? "bot",
  autor_username: odoslana.from?.username ?? null,
  je_bot: true,
  text: `[súbor ${nazov}] ${popis}`,
  odoslana_at: new Date(odoslana.date * 1000).toISOString(),
  odpoved_na_message_id: messageId || null,
});
if (error) console.error(`Odoslané, ale nezapísané do histórie: ${error.message}`);
console.log(`Odoslané: ${chatId}/${odoslana.message_id} — ${nazov} (${(st.size / 1024).toFixed(0)} kB)`);
