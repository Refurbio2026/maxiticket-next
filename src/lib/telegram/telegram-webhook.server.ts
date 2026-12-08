// Spracovanie aktualizácie z Telegramu (webhook).
//
// Pravidlá:
// - ukladá sa LEN zo skupiny spárovanej príkazom `/skupina <kód>`; z cudzích
//   skupín sa nezapíše nič (ani to, že nám niekto písal),
// - párovať smie len správca skupiny (getChatMember) s platným jednorazovým
//   kódom z `scripts/telegram-nastav.mjs kod`,
// - bot do skupiny sám nepíše — ani potvrdenie párovania,
// - text je nedôveryhodný vstup: dĺžka je orezaná, nič sa podľa neho nevykonáva,
// - brzdy cez `hit_rate_limit`, prílohy max. 20 MB.
import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  MAX_PRILOHA_BAJTOV,
  bezpecnyNazov,
  parovaciKod,
  spravaZUpdate,
  type Priloha,
  type TgMessage,
  type TgUpdate,
} from "./telegram";

const BUCKET = "telegram-prilohy";

function token(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

export function webhookTajomstvo(): string | null {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || null;
}

export function rovnakeTajomstvo(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function tg<T>(metoda: string, telo: Record<string, unknown>): Promise<T | null> {
  const t = token();
  if (!t) return null;
  const r = await fetch(`https://api.telegram.org/bot${t}/${metoda}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(telo),
    signal: AbortSignal.timeout(15000),
  });
  const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: T } | null;
  return j?.ok ? (j.result ?? null) : null;
}

/** Brzda: výpadok tabuľky limitov nesmie zastaviť príjem, preto true pri chybe. */
async function brzda(kluc: string, strop: number, okno: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: kluc,
    p_limit: strop,
    p_window_seconds: okno,
  });
  if (error) {
    console.error("telegram brzda zlyhala", kluc, error.message);
    return true;
  }
  return data !== false;
}

async function jeSparovana(chatId: number): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("telegram_skupiny")
    .select("chat_id")
    .eq("chat_id", chatId)
    .eq("aktivna", true)
    .maybeSingle();
  return !!data;
}

async function sparuj(m: TgMessage, kod: string): Promise<string> {
  if (!m.from || m.from.is_bot) return "bez autora";
  // Hádanie kódov: 5 pokusov za hodinu na skupinu aj na človeka.
  if (
    !(await brzda(`tg:par:chat:${m.chat.id}`, 5, 3600)) ||
    !(await brzda(`tg:par:user:${m.from.id}`, 5, 3600))
  )
    return "limit";
  const clen = await tg<{ status: string }>("getChatMember", {
    chat_id: m.chat.id,
    user_id: m.from.id,
  });
  if (!clen || !["creator", "administrator"].includes(clen.status)) return "nie je správca";

  const hash = crypto.createHash("sha256").update(kod).digest("hex");
  // Jednorazový kód: podmienený update je atomický, druhé použitie neprejde.
  const { data: pouzity } = await supabaseAdmin
    .from("telegram_parovacie_kody")
    .update({ pouzity_at: new Date().toISOString(), pouzity_chat_id: m.chat.id })
    .eq("kod_hash", hash)
    .is("pouzity_at", null)
    .gt("plati_do", new Date().toISOString())
    .select("kod_hash");
  if (!pouzity?.length) return "neplatný kód";

  const meno = [m.from.first_name, m.from.last_name].filter(Boolean).join(" ") || null;
  const { error } = await supabaseAdmin.from("telegram_skupiny").upsert({
    chat_id: m.chat.id,
    nazov: m.chat.title?.slice(0, 200) ?? null,
    sparovana_at: new Date().toISOString(),
    sparoval_tg_id: m.from.id,
    sparoval_meno: meno?.slice(0, 200) ?? null,
    aktivna: true,
  });
  return error ? `chyba: ${error.message}` : "spárovaná";
}

/** Skupina prešla na supergroup a dostala nové id — párovanie ide s ňou. */
async function presunSkupinu(stare: number, nove: number) {
  const { data } = await supabaseAdmin
    .from("telegram_skupiny")
    .select("*")
    .eq("chat_id", stare)
    .eq("aktivna", true)
    .maybeSingle();
  if (!data) return;
  await supabaseAdmin
    .from("telegram_skupiny")
    .upsert({ ...data, chat_id: nove, sparovana_at: new Date().toISOString() });
  await supabaseAdmin.from("telegram_skupiny").update({ aktivna: false }).eq("chat_id", stare);
}

async function stiahniPrilohu(chatId: number, messageId: number, p: Priloha): Promise<Priloha> {
  if (p.velkost !== null && p.velkost > MAX_PRILOHA_BAJTOV) return { ...p, chyba: "nad 20 MB" };
  if (!(await brzda(`tg:subor:${chatId}`, 60, 3600))) return { ...p, chyba: "limit súborov" };
  try {
    const f = await tg<{ file_path?: string; file_size?: number }>("getFile", {
      file_id: p.file_id,
    });
    if (!f?.file_path) return { ...p, chyba: "getFile zlyhal" };
    if ((f.file_size ?? 0) > MAX_PRILOHA_BAJTOV) return { ...p, chyba: "nad 20 MB" };
    const r = await fetch(`https://api.telegram.org/file/bot${token()}/${f.file_path}`, {
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) return { ...p, chyba: `stiahnutie ${r.status}` };
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_PRILOHA_BAJTOV) return { ...p, chyba: "nad 20 MB" };
    const cesta = `${chatId}/${messageId}/${p.file_unique_id}-${bezpecnyNazov(p.nazov, p.typ)}`;
    const { error } = await supabaseAdmin.storage.from(BUCKET).upload(cesta, buf, {
      contentType: p.mime ?? "application/octet-stream",
      upsert: true,
    });
    if (error) return { ...p, chyba: `úložisko: ${error.message}` };
    return { ...p, cesta, velkost: buf.length, chyba: null };
  } catch (e) {
    return { ...p, chyba: e instanceof Error ? e.message.slice(0, 200) : "chyba" };
  }
}

/** Spracuje jednu aktualizáciu; vracia krátky popis pre log, nikdy nehádže. */
export async function spracujUpdate(u: TgUpdate): Promise<string> {
  const r = spravaZUpdate(u);
  if (!r) return "nie je správa zo skupiny";
  const { sprava, m, uprava } = r;

  if (m.migrate_to_chat_id) {
    await presunSkupinu(m.chat.id, m.migrate_to_chat_id);
    return "presun skupiny";
  }

  const kod = !uprava ? parovaciKod(sprava.text) : null;
  if (kod) return `párovanie: ${await sparuj(m, kod)}`;

  if (!(await jeSparovana(sprava.chat_id))) return "cudzia skupina";

  // Záplava: 30 správ za minútu na človeka, 300 za 10 minút na skupinu.
  if (
    !(await brzda(`tg:msg:user:${sprava.autor_tg_id ?? 0}`, 30, 60)) ||
    !(await brzda(`tg:msg:chat:${sprava.chat_id}`, 300, 600))
  )
    return "limit správ";

  const { data: existuje } = await supabaseAdmin
    .from("telegram_skupiny_spravy")
    .select("id, prilohy")
    .eq("chat_id", sprava.chat_id)
    .eq("message_id", sprava.message_id)
    .maybeSingle();

  // Prílohy sťahujeme raz — pri úprave popisu sa súbor nemení.
  const uz = new Map(
    ((existuje?.prilohy as Priloha[] | null) ?? []).map((p) => [p.file_unique_id, p]),
  );
  const prilohy: Priloha[] = [];
  for (const p of sprava.prilohy.slice(0, 10)) {
    const stara = uz.get(p.file_unique_id);
    prilohy.push(stara?.cesta ? stara : await stiahniPrilohu(sprava.chat_id, sprava.message_id, p));
  }

  const riadok = { ...sprava, prilohy };
  const { error } = existuje
    ? await supabaseAdmin.from("telegram_skupiny_spravy").update(riadok).eq("id", existuje.id)
    : await supabaseAdmin.from("telegram_skupiny_spravy").insert(riadok);
  if (error) {
    console.error("telegram: uloženie správy zlyhalo", error.message);
    return "chyba uloženia";
  }
  return uprava ? "upravená" : "uložená";
}
