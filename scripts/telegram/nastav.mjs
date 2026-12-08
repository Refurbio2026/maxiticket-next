#!/usr/bin/env node
// Nastavenie Telegram bota eTicketa.
//
//   node scripts/telegram/nastav.mjs info      bot, privacy mode, stav webhooku
//   node scripts/telegram/nastav.mjs webhook   nastaví webhook s tajomstvom
//   node scripts/telegram/nastav.mjs kod       jednorazový párovací kód (1 h)
//   node scripts/telegram/nastav.mjs skupiny   spárované skupiny
//
// Potrebuje v /opt/maxiticket/.env: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET,
// PUBLIC_SITE_URL. Token ani tajomstvo sa nevypisujú.
import crypto from "node:crypto";
import { db, env, tg } from "./spolocne.mjs";

const prikaz = process.argv[2] || "info";

if (prikaz === "info") {
  const ja = await tg("getMe");
  console.log(`bot: @${ja.username} (id ${ja.id})`);
  console.log(
    ja.can_read_all_group_messages
      ? "privacy mode: VYPNUTÝ — bot vidí všetky správy v skupine (správne)"
      : "privacy mode: ZAPNUTÝ — v @BotFather daj /setprivacy → Disable, potom bota zo skupiny odober a pridaj znova",
  );
  const w = await tg("getWebhookInfo");
  console.log(`webhook: ${w.url || "(nenastavený)"}`);
  console.log(`čakajúce aktualizácie: ${w.pending_update_count}`);
  if (w.last_error_message) {
    console.log(
      `posledná chyba: ${w.last_error_message} (${new Date(w.last_error_date * 1000).toISOString()})`,
    );
  }
} else if (prikaz === "webhook") {
  const tajomstvo = env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!tajomstvo || !/^[A-Za-z0-9_-]{16,256}$/.test(tajomstvo)) {
    throw new Error("TELEGRAM_WEBHOOK_SECRET chýba alebo nemá tvar [A-Za-z0-9_-]{16,256}");
  }
  const url = `${env.PUBLIC_SITE_URL.replace(/\/+$/, "")}/api/public/telegram/webhook`;
  await tg("setWebhook", {
    url,
    secret_token: tajomstvo,
    allowed_updates: ["message", "edited_message"],
    max_connections: 5,
  });
  console.log(`webhook nastavený: ${url}`);
  console.log(
    "Pozor: appka musí mať tie isté premenné načítané — po zmene .env: npx pm2 restart maxiticket --update-env",
  );
} else if (prikaz === "kod") {
  const kod = "ET-" + crypto.randomBytes(6).toString("hex").toUpperCase();
  const hash = crypto.createHash("sha256").update(kod).digest("hex");
  const { error } = await db()
    .from("telegram_parovacie_kody")
    .insert({ kod_hash: hash, plati_do: new Date(Date.now() + 3600_000).toISOString() });
  if (error) throw new Error(error.message);
  console.log(`Párovací kód (platí 1 hodinu, raz): ${kod}`);
  console.log(`Správca skupiny pošle do skupiny:  /skupina ${kod}`);
} else if (prikaz === "skupiny") {
  const { data, error } = await db().from("telegram_skupiny").select("*").order("sparovana_at");
  if (error) throw new Error(error.message);
  if (!data.length) console.log("Žiadna spárovaná skupina.");
  for (const s of data) {
    console.log(
      `${s.chat_id}  ${s.aktivna ? "aktívna" : "neaktívna"}  „${s.nazov ?? ""}"  spároval ${s.sparoval_meno ?? "?"} ${s.sparovana_at}`,
    );
  }
} else {
  console.error("Neznámy príkaz. Použi: info | webhook | kod | skupiny");
  process.exit(2);
}
