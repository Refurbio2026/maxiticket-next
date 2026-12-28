#!/usr/bin/env node
// Príspevky na sociálne siete z marketingovej Telegram skupiny (pre AI asistenta).
//
//   node --experimental-strip-types scripts/marketing/prispevok.mjs navrh \
//     --text-subor text.txt --platformy facebook,instagram \
//     [--odkaz https://…] [--obrazok https://… | --obrazok-subor obr.jpg] \
//     [--odpoved <message_id>]
//       Uloží návrh a pošle náhľad do marketingovej skupiny. Zverejní sa až po
//       schválení — odpoveďou „schvaľujem“ na náhľad od Paca, Tonyho alebo Jany.
//
//   node --experimental-strip-types scripts/marketing/prispevok.mjs schval <id> --sprava <message_id> [--kedy ISO]
//       Zapíše schválenie. Skript si sám overí v databáze, že správa <message_id>
//       je odpoveďou na náhľad tohto návrhu, napísal ju schvaľovateľ a znie
//       „schvaľujem“. Zverejní krok cronu `socialne-prispevky` (do 10 minút),
//       alebo v čase --kedy.
//
//   node --experimental-strip-types scripts/marketing/prispevok.mjs zoznam
//
// Nič iné nezverejňuje — sieťové volania na Facebook, Instagram, Google a
// YouTube robí len appka po schválení.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, tg, tgSubor } from "../telegram/spolocne.mjs";

const { chybyPrispevku, jeSchvalenie, jeSchvalovatel, NAZVY_PLATFORIEM, NAZVY_STAVOV } =
  await import(new URL("../../src/lib/socialne/prispevky.ts", import.meta.url).href);

const NAZOV_SKUPINY = "eTicketo - eTai - Marketing";
const PODPIS = "— eTai, AI asistent eTicketa";

function argumenty(zoznam) {
  const o = { _: [] };
  for (let i = 0; i < zoznam.length; i++) {
    const a = zoznam[i];
    if (a.startsWith("--")) o[a.slice(2)] = zoznam[++i];
    else o._.push(a);
  }
  return o;
}

const sb = db();

async function marketingovaSkupina() {
  const { data, error } = await sb
    .from("telegram_skupiny")
    .select("chat_id, nazov")
    .eq("aktivna", true)
    .eq("nazov", NAZOV_SKUPINY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Skupina „${NAZOV_SKUPINY}“ nie je spárovaná.`);
  return Number(data.chat_id);
}

async function nahrajObrazok(subor) {
  const ext = path.extname(subor).toLowerCase();
  const typ = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  }[ext];
  if (!typ) throw new Error("Obrázok musí byť JPG, PNG alebo WEBP.");
  const telo = fs.readFileSync(subor);
  if (telo.length > 5 * 1024 * 1024) throw new Error("Obrázok má viac ako 5 MB.");
  const cesta = `socialne/${crypto.randomUUID()}${ext === ".jpeg" ? ".jpg" : ext}`;
  const { error } = await sb.storage.from("event-images").upload(cesta, telo, {
    contentType: typ,
    cacheControl: "31536000",
  });
  if (error) throw new Error(error.message);
  return sb.storage.from("event-images").getPublicUrl(cesta).data.publicUrl;
}

async function zapisOdoslanu(chatId, m) {
  await sb.from("telegram_skupiny_spravy").insert({
    chat_id: chatId,
    message_id: m.message_id,
    autor_tg_id: m.from?.id ?? null,
    autor_meno: "eTicketo",
    je_bot: true,
    text: m.text ?? m.caption ?? null,
    odoslana_at: new Date(m.date * 1000).toISOString(),
    odpoved_na_message_id: m.reply_to_message?.message_id ?? null,
    prilohy: [],
  });
}

async function navrh(a) {
  if (!a["text-subor"]) throw new Error("Chýba --text-subor.");
  const text = fs.readFileSync(a["text-subor"], "utf8").trim();
  const platformy = (a.platformy ?? "facebook")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const obrazok = a["obrazok-subor"]
    ? await nahrajObrazok(a["obrazok-subor"])
    : (a.obrazok ?? null);
  const riadok = { text, odkaz: a.odkaz ?? null, obrazok_url: obrazok, platformy };
  const chyby = chybyPrispevku(riadok);
  if (chyby.length) throw new Error(chyby.join(" "));

  const chatId = await marketingovaSkupina();
  const { data: p, error } = await sb
    .from("socialne_prispevky")
    .insert({
      ...riadok,
      zdroj: "telegram",
      vytvoril: "eTai (AI asistent)",
      telegram_chat_id: chatId,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  const siete = platformy.map((x) => NAZVY_PLATFORIEM[x] ?? x).join(", ");
  const hlavicka = `Návrh príspevku ${p.id.slice(0, 8)} – ${siete}`;
  const pata =
    "Na zverejnenie odpovedzte na túto správu „schvaľujem“ (Paco, Tony alebo Jana). Úpravu napíšte ako odpoveď.";
  const nahlad = `${hlavicka}\n\n${text}${riadok.odkaz && !text.includes(riadok.odkaz) ? `\n\n${riadok.odkaz}` : ""}\n\n${pata}\n\n${PODPIS}`;
  const odpoved = a.odpoved
    ? { reply_parameters: { message_id: Number(a.odpoved), allow_sending_without_reply: true } }
    : {};

  let m;
  if (obrazok && nahlad.length <= 1024) {
    m = await tg("sendPhoto", { chat_id: chatId, photo: obrazok, caption: nahlad, ...odpoved });
  } else {
    if (obrazok) await tg("sendPhoto", { chat_id: chatId, photo: obrazok, ...odpoved });
    m = await tg("sendMessage", {
      chat_id: chatId,
      text: nahlad.slice(0, 4096),
      link_preview_options: { is_disabled: true },
      ...odpoved,
    });
  }
  await zapisOdoslanu(chatId, m);
  await sb.from("socialne_prispevky").update({ telegram_message_id: m.message_id }).eq("id", p.id);
  console.log(`Návrh ${p.id} uložený, náhľad v skupine: ${chatId}/${m.message_id}`);
}

async function schval(id, a) {
  if (!a.sprava) throw new Error("Chýba --sprava <message_id> so schválením.");
  const { data: p, error } = await sb
    .from("socialne_prispevky")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!p) throw new Error("Návrh neexistuje.");
  if (p.stav !== "navrh")
    throw new Error(`Návrh je v stave „${NAZVY_STAVOV[p.stav] ?? p.stav}“, schváliť sa nedá.`);
  if (!p.telegram_chat_id || !p.telegram_message_id)
    throw new Error("Návrh nemá náhľad v Telegrame.");

  const { data: s } = await sb
    .from("telegram_skupiny_spravy")
    .select("autor_meno, text, je_bot, odpoved_na_message_id")
    .eq("chat_id", p.telegram_chat_id)
    .eq("message_id", Number(a.sprava))
    .maybeSingle();
  if (!s) throw new Error("Správa so schválením v skupine neexistuje.");
  if (s.je_bot) throw new Error("Schváliť musí človek, nie bot.");
  if (Number(s.odpoved_na_message_id) !== Number(p.telegram_message_id))
    throw new Error("Správa nie je odpoveďou na náhľad tohto návrhu.");
  if (!jeSchvalovatel(s.autor_meno))
    throw new Error(`„${s.autor_meno}“ nesmie schvaľovať príspevky.`);
  if (!jeSchvalenie(s.text)) throw new Error("Správa neznie „schvaľujem“.");

  const kedy = a.kedy ? new Date(a.kedy) : null;
  if (kedy && Number.isNaN(kedy.getTime())) throw new Error("Neplatný čas --kedy.");
  const { data: r, error: e2 } = await sb
    .from("socialne_prispevky")
    .update({
      stav: "schvaleny",
      schvalil: `${s.autor_meno} (Telegram)`,
      schvalene_at: new Date().toISOString(),
      naplanovane_na: kedy ? kedy.toISOString() : null,
    })
    .eq("id", id)
    .eq("stav", "navrh")
    .select("id")
    .maybeSingle();
  if (e2) throw new Error(e2.message);
  if (!r) throw new Error("Návrh medzitým zmenil stav.");
  console.log(
    `Schválené (${s.autor_meno}). Zverejní sa ${kedy ? kedy.toISOString() : "pri najbližšom behu cronu"}.`,
  );
}

async function zoznam() {
  const { data, error } = await sb
    .from("socialne_prispevky")
    .select("id, stav, platformy, schvalil, naplanovane_na, chyba, created_at, text")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  for (const p of data) {
    console.log(
      `${p.id.slice(0, 8)} | ${NAZVY_STAVOV[p.stav] ?? p.stav} | ${p.platformy.join(",")} | ${p.schvalil ?? "-"} | ${p.text.slice(0, 60).replace(/\s+/g, " ")}${p.chyba ? ` | chyba: ${p.chyba.slice(0, 80)}` : ""}`,
    );
  }
}

const a = argumenty(process.argv.slice(2));
const [prikaz, id] = a._;
try {
  if (prikaz === "navrh") await navrh(a);
  else if (prikaz === "schval" && id) await schval(id, a);
  else if (prikaz === "zoznam") await zoznam();
  else {
    console.error("Použitie: prispevok.mjs navrh … | schval <id> --sprava <message_id> | zoznam");
    process.exit(2);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
