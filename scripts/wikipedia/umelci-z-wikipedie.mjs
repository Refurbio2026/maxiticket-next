// Úvod článku z Wikipédie (sk, potom cs) k účinkujúcim → performers.wiki_*.
//
//   node scripts/wikipedia/umelci-z-wikipedie.mjs --nasucho   # len vypíše nájdené
//   node scripts/wikipedia/umelci-z-wikipedie.mjs             # zapíše (len prázdne wiki_*)
//
// Text z Wikipédie je CC BY-SA 4.0: ukladá sa s názvom článku a adresou, web ho
// ukazuje s odkazom a licenciou. Obrázky sa nepreberajú. Berie sa len článok,
// ktorého názov presne sedí s menom (prípadne „Meno (skupina)“ a pod.) a ktorý
// podľa opisu je o umelcovi — rozlišovacie stránky a iné významy sa preskočia.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const NASUCHO = process.argv.includes("--nasucho");
const env = Object.fromEntries(
  fs
    .readFileSync("/opt/maxiticket/.env", "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const sb = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const UA = "eTicketoBot/1.0 (https://eticketo.eu/contact)";
const JAZYKY = ["sk", "cs"];
const PRIPONY = {
  sk: [
    "",
    " (skupina)",
    " (hudobná skupina)",
    " (spevák)",
    " (speváčka)",
    " (raper)",
    " (hudobník)",
    " (DJ)",
    " (herec)",
    " (herečka)",
    " (komik)",
  ],
  cs: [
    "",
    " (skupina)",
    " (hudební skupina)",
    " (zpěvák)",
    " (zpěvačka)",
    " (rapper)",
    " (hudebník)",
    " (DJ)",
    " (herec)",
    " (herečka)",
    " (komik)",
  ],
};
// Opis/úvod článku musí hovoriť o umelcovi, inak ide o iný význam mena.
const UMELEC =
  /(spev|zpěv|skupin|kapel|hudob|hudeb|rap|DJ|herec|herečk|herc|komik|stand-?up|muzikant|dirigent|skladateľ|skladatel|klavír|gitar|kytar|husl|orchest|súbor|soubor|zbor|sbor|divadl|tanečn|folklór|folklor|bavič|moderátor|textár|textař|producent|band|duo|trio|kvartet|kvintet|interpret|umelec|umělec|youtuber|influencer|kúzelník|kouzelník)/i;

// Zhody, ktoré pri kontrole 30. 12. 2026 neboli o našom umelcovi (iný význam slova).
const VYNECHAT = new Set(["Akustika", "Katarzia", "Carmen", "Šlágr TV"]);

const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

async function suhrn(lang, titul) {
  const u = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titul.replaceAll(" ", "_"))}?redirect=true`;
  let r;
  for (let pokus = 0; ; pokus++) {
    r = await fetch(u, { headers: { "User-Agent": UA, Accept: "application/json" } });
    await pauza(150);
    // Wikipédia pri náraste požiadaviek vráti 429 — počkať a skúsiť znova.
    if (r.status !== 429 || pokus >= 4) break;
    await pauza(5000 * (pokus + 1));
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${lang} ${titul}: HTTP ${r.status}`);
  return r.json();
}

function normal(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

async function najdi(meno) {
  for (const lang of JAZYKY) {
    for (const p of PRIPONY[lang]) {
      const s = await suhrn(lang, meno + p);
      if (!s || s.type !== "standard" || !s.extract) continue;
      // Presmerovanie na úplne iný názov (napr. bežné slovo) neberieme.
      const titulBez = normal(s.title.replace(/\s*\(.*\)\s*$/, ""));
      if (titulBez !== normal(meno) && !normal(s.title).includes(normal(meno))) continue;
      const text = `${s.description ?? ""} ${s.extract.slice(0, 400)}`;
      if (!UMELEC.test(text)) continue;
      return {
        wiki_title: s.title,
        wiki_lang: lang,
        wiki_url:
          s.content_urls?.desktop?.page ??
          `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(s.title.replaceAll(" ", "_"))}`,
        wiki_extract: s.extract.trim().slice(0, 1500),
      };
    }
  }
  return null;
}

const { data: umelci, error } = await sb
  .from("performers")
  .select("*")
  .eq("active", true)
  .order("name");
if (error) throw error;
const naSpracovanie = umelci.filter(
  (u) => !u.wiki_title && u.name.trim().length >= 3 && !VYNECHAT.has(u.name.trim()),
);
let najdene = 0;
let chyby = 0;
for (const u of naSpracovanie) {
  let w = null;
  try {
    w = await najdi(u.name.trim());
  } catch (e) {
    chyby++;
    console.error(`! ${u.name}: ${e.message}`);
    continue;
  }
  if (!w) continue;
  najdene++;
  console.log(
    `${u.name} → ${w.wiki_lang}: ${w.wiki_title} | ${w.wiki_extract.slice(0, 110).replace(/\s+/g, " ")}`,
  );
  if (!NASUCHO) {
    const { error: e } = await sb
      .from("performers")
      .update({ ...w, wiki_fetched_at: new Date().toISOString() })
      .eq("id", u.id)
      .is("wiki_title", null);
    if (e) throw e;
  }
}
console.log(
  `\n${NASUCHO ? "NANEČISTO — nič nezapísané. " : ""}Prejdených ${naSpracovanie.length}, nájdených ${najdene}, chýb ${chyby}.`,
);
