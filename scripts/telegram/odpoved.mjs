#!/usr/bin/env node
// Odpoveď AI agenta na konkrétnu správu v spárovanej skupine.
//
//   node scripts/telegram/odpoved.mjs <chat_id> <message_id> "text odpovede"
//   echo "text" | node scripts/telegram/odpoved.mjs <chat_id> <message_id> -
//   message_id 0 = samostatná správa (nie odpoveď) — napr. súhrn k starším
//   správam, ktoré bot nikdy nedostal a nepozná ich číslo.
//
// Pridá podpis „— Odpoveď od AI agenta eTicketo" a pošle ako odpoveď
// (reply_parameters). Do nespárovanej skupiny nepošle nič. Odoslaná správa
// sa uloží do histórie s je_bot = true (sledovanie ju nevypisuje).
import fs from "node:fs";
import { db, tg } from "./spolocne.mjs";

const PODPIS = "— Odpoveď od AI agenta eTicketo";
const [chatArg, msgArg, textArg] = process.argv.slice(2);
const chatId = Number(chatArg);
const messageId = Number(msgArg);
if (!Number.isInteger(chatId) || !Number.isInteger(messageId) || messageId < 0 || !textArg) {
  console.error('Použitie: odpoved.mjs <chat_id> <message_id> "text" | -');
  process.exit(2);
}
const telo = (textArg === "-" ? fs.readFileSync(0, "utf8") : textArg).trim();
if (!telo) throw new Error("Prázdny text.");
const text = `${telo}\n\n${PODPIS}`.slice(0, 4096);

const sb = db();
const { data: skupina } = await sb
  .from("telegram_skupiny")
  .select("chat_id")
  .eq("chat_id", chatId)
  .eq("aktivna", true)
  .maybeSingle();
if (!skupina) throw new Error(`Skupina ${chatId} nie je spárovaná — neposielam.`);

const odoslana = await tg("sendMessage", {
  chat_id: chatId,
  text,
  ...(messageId > 0
    ? { reply_parameters: { message_id: messageId, allow_sending_without_reply: false } }
    : {}),
  link_preview_options: { is_disabled: true },
});

const { error } = await sb.from("telegram_skupiny_spravy").insert({
  chat_id: chatId,
  message_id: odoslana.message_id,
  autor_tg_id: odoslana.from?.id ?? null,
  autor_meno: odoslana.from?.first_name ?? "bot",
  autor_username: odoslana.from?.username ?? null,
  je_bot: true,
  text,
  odoslana_at: new Date(odoslana.date * 1000).toISOString(),
  odpoved_na_message_id: messageId || null,
});
if (error) console.error(`Odoslané, ale nezapísané do histórie: ${error.message}`);
console.log(
  `Odoslané: ${chatId}/${odoslana.message_id}${messageId ? ` (odpoveď na ${messageId})` : ""}`,
);
