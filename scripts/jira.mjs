#!/usr/bin/env node
// Zapisovanie práce na eTickete do Jiry (REST API v3, bez závislostí).
//
// Prístup sa číta z prostredia alebo z /opt/maxiticket/.env (mimo gitu,
// inú cestu dá JIRA_ENV_FILE):
//   JIRA_URL        https://<firma>.atlassian.net
//   JIRA_PROJECT    kľúč projektu, napr. ET
//   JIRA_EMAIL      e-mail účtu
//   JIRA_API_TOKEN  id.atlassian.com → Security → API tokens
// Token sa nikdy nevypisuje.
//
// Príkazy:
//   over                                   prístup, typy úloh a stavy projektu
//   zaloz "Názov" "Popis" [Typ]            založí úlohu, vypíše kľúč
//   komentar KLUC-1 "Text"
//   stav KLUC-1 "Hotovo"                   prechod podľa názvu cieľového stavu
//   hladaj "text"                          JQL text ~ v projekte
//   cas KLUC-1 "2h 30m" ["popis"] [začiatok ISO]   worklog (1d = 8h), bez zdvojenia
//   davka subor.json                       epiky a úlohy, opakovateľne
//
// Text sa posiela ako ADF: prázdny riadok oddeľuje odseky, riadky „- “ sú odrážky.
import fs from "node:fs";

function nacitajEnv() {
  const env = { ...process.env };
  const cesta = env.JIRA_ENV_FILE || "/opt/maxiticket/.env";
  if (fs.existsSync(cesta)) {
    for (const r of fs.readFileSync(cesta, "utf8").split("\n")) {
      const m = r.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

const env = nacitajEnv();
const URL_ = (env.JIRA_URL || "").replace(/\/+$/, "");
const PROJEKT = env.JIRA_PROJECT || "";

process.on("uncaughtException", (e) => {
  console.error(`Chyba: ${e?.message ?? e}`);
  process.exit(1);
});

function over_nastavenie() {
  const chyba = ["JIRA_URL", "JIRA_PROJECT", "JIRA_EMAIL", "JIRA_API_TOKEN"].filter((k) => !env[k]);
  if (chyba.length)
    throw new Error(`Chýba ${chyba.join(", ")} (prostredie alebo /opt/maxiticket/.env)`);
  if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/i.test(URL_)) {
    throw new Error("JIRA_URL má mať tvar https://<firma>.atlassian.net");
  }
}

async function api(metoda, cesta, telo) {
  over_nastavenie();
  const auth = Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString("base64");
  const r = await fetch(`${URL_}/rest/api/3${cesta}`, {
    method: metoda,
    headers: {
      authorization: `Basic ${auth}`,
      accept: "application/json",
      ...(telo ? { "content-type": "application/json" } : {}),
    },
    body: telo ? JSON.stringify(telo) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await r.text();
  const json = text
    ? (() => {
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      })()
    : null;
  if (!r.ok) {
    const sprava =
      [
        ...(json?.errorMessages ?? []),
        ...Object.entries(json?.errors ?? {}).map(([k, v]) => `${k}: ${v}`),
      ].join("; ") || text.slice(0, 300);
    throw new Error(`${metoda} ${cesta} → ${r.status} ${sprava}`);
  }
  return json;
}

// --- ADF --------------------------------------------------------------------

export function adf(text) {
  const obsah = [];
  const bloky = String(text ?? "")
    .replace(/\r/g, "")
    .split(/\n\s*\n/);
  for (const blok of bloky) {
    const riadky = blok.split("\n").filter((r) => r.trim() !== "");
    let odstavec = [];
    let odrazky = [];
    const zavriOdstavec = () => {
      if (!odstavec.length) return;
      const content = [];
      odstavec.forEach((r, i) => {
        if (i) content.push({ type: "hardBreak" });
        content.push({ type: "text", text: r });
      });
      obsah.push({ type: "paragraph", content });
      odstavec = [];
    };
    const zavriOdrazky = () => {
      if (!odrazky.length) return;
      obsah.push({
        type: "bulletList",
        content: odrazky.map((t) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: t }] }],
        })),
      });
      odrazky = [];
    };
    for (const r of riadky) {
      const m = r.match(/^\s*[-•]\s+(.*)$/);
      if (m) {
        zavriOdstavec();
        odrazky.push(m[1]);
      } else {
        zavriOdrazky();
        odstavec.push(r.trimEnd());
      }
    }
    zavriOdstavec();
    zavriOdrazky();
  }
  return {
    type: "doc",
    version: 1,
    content: obsah.length ? obsah : [{ type: "paragraph", content: [] }],
  };
}

// --- pomocníci --------------------------------------------------------------

const jqlText = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

async function hladajJql(jql, max = 50) {
  const r = await api("POST", "/search/jql", {
    jql,
    maxResults: max,
    fields: ["summary", "status", "issuetype", "parent"],
  });
  return r.issues ?? [];
}

/** Úloha s presne týmto názvom (v projekte, voliteľne len daného typu). */
async function najdiPodlaNazvu(nazov, typ) {
  // Typ sa porovnáva až vo výsledku: JQL `issuetype = "Epik"` nepozná
  // preložené názvy typov a nevráti nič — dávka potom zakladala duplicitné epiky.
  const jql = `project = ${jqlText(PROJEKT)} AND summary ~ ${jqlText(`"${nazov.replace(/["\\]/g, " ")}"`)}`;
  const vysledky = await hladajJql(jql, 100);
  return (
    vysledky
      .filter((i) => i.fields.summary.trim() === nazov.trim())
      .filter((i) => !typ || i.fields.issuetype?.name === typ)
      .sort((x, y) => Number(x.key.split("-")[1]) - Number(y.key.split("-")[1]))[0] ?? null
  );
}

let typyCache = null;
async function typyUloh() {
  if (!typyCache) {
    const p = await api("GET", `/project/${encodeURIComponent(PROJEKT)}`);
    typyCache = p.issueTypes ?? [];
  }
  return typyCache;
}

async function typUlohy(ziadany) {
  const typy = await typyUloh();
  if (ziadany) {
    const t = typy.find((x) => x.name.toLowerCase() === ziadany.toLowerCase());
    if (!t)
      throw new Error(
        `Typ „${ziadany}" v projekte nie je. Sú: ${typy.map((x) => x.name).join(", ")}`,
      );
    return t.name;
  }
  const bezne = typy.filter((x) => !x.subtask && x.hierarchyLevel !== 1);
  const t =
    bezne.find((x) => ["task", "úloha", "uloha"].includes(x.name.toLowerCase())) ?? bezne[0];
  if (!t) throw new Error("Projekt nemá použiteľný typ úlohy.");
  return t.name;
}

async function typEpiku() {
  const typy = await typyUloh();
  const t = typy.find((x) => x.hierarchyLevel === 1) ?? typy.find((x) => /epi[ck]/i.test(x.name));
  if (!t) throw new Error("Projekt nemá typ Epic.");
  return t.name;
}

async function zaloz(nazov, popis, typ, rodic) {
  const fields = {
    project: { key: PROJEKT },
    summary: String(nazov).slice(0, 255),
    issuetype: { name: typ },
    ...(popis ? { description: adf(popis) } : {}),
    ...(rodic ? { parent: { key: rodic } } : {}),
  };
  const r = await api("POST", "/issue", { fields });
  return r.key;
}

async function komentar(kluc, text) {
  await api("POST", `/issue/${encodeURIComponent(kluc)}/comment`, { body: adf(text) });
}

async function prepniStav(kluc, ciel) {
  const issue = await api("GET", `/issue/${encodeURIComponent(kluc)}?fields=status`);
  const teraz = issue.fields.status.name;
  if (teraz.toLowerCase() === ciel.toLowerCase()) return `${kluc} už je v stave „${teraz}"`;
  const { transitions } = await api("GET", `/issue/${encodeURIComponent(kluc)}/transitions`);
  const t =
    transitions.find((x) => x.to?.name?.toLowerCase() === ciel.toLowerCase()) ??
    transitions.find((x) => x.name.toLowerCase() === ciel.toLowerCase());
  if (!t) {
    throw new Error(
      `Z „${teraz}" sa do „${ciel}" nedá. Možné: ${transitions.map((x) => x.to?.name ?? x.name).join(", ")}`,
    );
  }
  await api("POST", `/issue/${encodeURIComponent(kluc)}/transitions`, { transition: { id: t.id } });
  return `${kluc}: ${teraz} → ${t.to?.name ?? ciel}`;
}

/** „2h 30m", „1d", „45m", „1w 2d" → sekundy (deň 8 h, týždeň 5 dní). */
export function sekundy(dlzka) {
  const s = String(dlzka).trim().toLowerCase();
  let spolu = 0;
  let nieco = false;
  for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s*([wdhm])/g)) {
    const n = Number(m[1].replace(",", "."));
    spolu += n * { w: 5 * 8 * 3600, d: 8 * 3600, h: 3600, m: 60 }[m[2]];
    nieco = true;
  }
  if (!nieco || s.replace(/(\d+(?:[.,]\d+)?)\s*([wdhm])/g, "").trim() !== "") {
    throw new Error(`Neviem prečítať dĺžku „${dlzka}" (napr. „2h 30m", „1d").`);
  }
  return Math.round(spolu);
}

/** Jira chce `2026-12-08T21:00:00.000+0000`. */
function jiraCas(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) throw new Error(`Neplatný čas „${iso}".`);
  return d.toISOString().replace("Z", "+0000");
}

async function zapisCas(kluc, dlzka, popis, zaciatok) {
  const sek = sekundy(dlzka);
  const started = jiraCas(zaciatok);
  const minuta = started.slice(0, 16);
  const { worklogs = [] } = await api(
    "GET",
    `/issue/${encodeURIComponent(kluc)}/worklog?maxResults=5000`,
  );
  const uz = worklogs.find(
    (w) => w.timeSpentSeconds === sek && new Date(w.started).toISOString().slice(0, 16) === minuta,
  );
  if (uz) return `${kluc}: čas ${dlzka} od ${minuta} už je zapísaný`;
  await api("POST", `/issue/${encodeURIComponent(kluc)}/worklog`, {
    timeSpentSeconds: sek,
    started,
    ...(popis ? { comment: adf(popis) } : {}),
  });
  return `${kluc}: zapísané ${dlzka} od ${minuta}`;
}

// --- príkazy ----------------------------------------------------------------

const [prikaz, ...arg] = process.argv.slice(2);

if (prikaz === "over") {
  const ja = await api("GET", "/myself");
  console.log(`prihlásený: ${ja.displayName} (${ja.emailAddress ?? "e-mail skrytý"})`);
  const p = await api("GET", `/project/${encodeURIComponent(PROJEKT)}`);
  console.log(
    `projekt: ${p.key} — ${p.name} (${p.style === "next-gen" ? "team-managed" : "company-managed"})`,
  );
  console.log("typy úloh:");
  for (const t of p.issueTypes ?? []) {
    console.log(
      `  - ${t.name}${t.subtask ? " (podúloha)" : ""}${t.hierarchyLevel === 1 ? " (epik)" : ""}`,
    );
  }
  const stavy = await api("GET", `/project/${encodeURIComponent(PROJEKT)}/statuses`);
  const vsetky = new Map();
  for (const t of stavy)
    for (const s of t.statuses) vsetky.set(s.name, s.statusCategory?.name ?? "");
  console.log("stavy:");
  for (const [n, k] of vsetky) console.log(`  - ${n}${k ? ` [${k}]` : ""}`);
} else if (prikaz === "zaloz") {
  const [nazov, popis = "", typ] = arg;
  if (!nazov) throw new Error('Použitie: zaloz "Názov" "Popis" [Typ]');
  console.log(await zaloz(nazov, popis, await typUlohy(typ)));
} else if (prikaz === "komentar") {
  const [kluc, text] = arg;
  if (!kluc || !text) throw new Error('Použitie: komentar KLUC-1 "Text"');
  await komentar(kluc, text);
  console.log(`${kluc}: komentár pridaný`);
} else if (prikaz === "stav") {
  const [kluc, ciel] = arg;
  if (!kluc || !ciel) throw new Error('Použitie: stav KLUC-1 "Hotovo"');
  console.log(await prepniStav(kluc, ciel));
} else if (prikaz === "hladaj") {
  const [text] = arg;
  if (!text) throw new Error('Použitie: hladaj "text"');
  const r = await hladajJql(
    `project = ${jqlText(PROJEKT)} AND text ~ ${jqlText(text)} ORDER BY updated DESC`,
  );
  if (!r.length) console.log("Nič.");
  for (const i of r) console.log(`${i.key}  [${i.fields.status.name}]  ${i.fields.summary}`);
} else if (prikaz === "cas") {
  const [kluc, dlzka, popis, zaciatok] = arg;
  if (!kluc || !dlzka) throw new Error('Použitie: cas KLUC-1 "2h 30m" ["popis"] [začiatok ISO]');
  console.log(await zapisCas(kluc, dlzka, popis, zaciatok));
} else if (prikaz === "davka") {
  const [subor] = arg;
  if (!subor) throw new Error("Použitie: davka subor.json");
  const davka = JSON.parse(fs.readFileSync(subor, "utf8"));
  if (!Array.isArray(davka)) throw new Error("Dávka má byť pole epikov.");
  const typE = await typEpiku();
  for (const e of davka) {
    if (!e?.epik) throw new Error("Každá položka dávky potrebuje „epik“.");
    let epik = (await najdiPodlaNazvu(e.epik, typE))?.key;
    if (epik) console.log(`${epik}  epik už existuje: ${e.epik}`);
    else {
      epik = await zaloz(e.epik, e.popis ?? "", typE);
      console.log(`${epik}  nový epik: ${e.epik}`);
    }
    for (const u of e.ulohy ?? []) {
      if (!u?.nazov) throw new Error(`Úloha bez názvu v epiku „${e.epik}“.`);
      let kluc = (await najdiPodlaNazvu(u.nazov))?.key;
      if (kluc) console.log(`  ${kluc}  už existuje: ${u.nazov}`);
      else {
        kluc = await zaloz(u.nazov, u.popis ?? "", await typUlohy(u.typ), epik);
        console.log(`  ${kluc}  nová: ${u.nazov}`);
      }
      // Bez výslovného stavu je úloha z dávky hotová práca → Hotovo.
      // Otvorené body preto musia mať „stav“ uvedený.
      console.log(`    ${await prepniStav(kluc, u.stav || "Hotovo")}`);
      if (u.cas) console.log(`    ${await zapisCas(kluc, u.cas, u.casPopis ?? "", u.zaciatok)}`);
    }
  }
} else {
  console.error(
    "Príkazy: over | zaloz | komentar | stav | hladaj | cas | davka  (podrobnosti v hlavičke scripts/jira.mjs)",
  );
  process.exit(2);
}
