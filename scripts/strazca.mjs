#!/usr/bin/env node
// Strážca prevádzky — beží z cronu každých 5 minút a pri probléme pošle e-mail.
//
// PREČO: databáza bola od 18. 11. do 7. 12. 2026 nedostupná a sedem nocí
// zlyhala záloha — a nikto sa to nedozvedel. Prehľad prevádzky v admine
// problém ukáže, len keď sa naň niekto pozrie (a keď je dole databáza,
// neukáže nič).
//
// Kontroluje:
//   web      — appka na 127.0.0.1:3000 odpovedá
//   subory   — JS/CSS, na ktoré odkazuje domovská stránka, sa dajú načítať
//   prehliadac — domovská stránka sa naozaj vykreslí v Chromiu bez okna
//              (žiadna chybová stránka „This page didn't load“, žiadna
//              výnimka v JS); prehliadač: scripts/prehliadac/nainstaluj.sh
//   verejne  — PUBLIC_SITE_URL odpovedá zvonka (DNS, TLS, nginx)
//   databaza — Supabase REST odpovedá (servisným kľúčom)
//   cron     — údržbová routa zapísala heartbeat za posledných 30 minút
//              a žiadny jej krok nezlyhal
//   zaloha   — posledná úspešná nočná záloha nie je staršia ako 26 hodín
//
// Upozornenie ide cez Resend na ALERT_EMAIL (čiarkou oddelené adresy);
// keď nie je nastavená, na e-maily všetkých adminov. Posiela sa pri zmene
// stavu (pokazilo sa / opravilo sa) a pri trvajúcej chybe raz za 6 hodín.
// Stav si drží v /opt/maxiticket/logs/.strazca.json.
//
// Čo to NEDOKÁŽE: keď spadne celý server, nespustí sa ani strážca. Na to
// treba externý monitor (napr. UptimeRobot na https://eticketo.eu).
//
//   node scripts/strazca.mjs [--test]   (--test pošle skúšobný e-mail)
import fs from "node:fs";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const KOREN = "/opt/maxiticket";
const STAV = `${KOREN}/logs/.strazca.json`;
const ZALOHY = `${KOREN}/backup`;
const OPAKOVAT_MS = 6 * 3600_000;

function nacitajEnv(cesta = `${KOREN}/.env`) {
  const env = { ...process.env };
  if (!fs.existsSync(cesta)) return env;
  for (const riadok of fs.readFileSync(cesta, "utf8").split("\n")) {
    const m = riadok.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return env;
}
const env = nacitajEnv();
const log = (s) => console.log(`${new Date().toISOString()} [strazca] ${s}`);

async function fetchT(url, opts = {}, ms = 15000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

const sb = (cesta, opts = {}) =>
  fetchT(`${env.SUPABASE_URL}${cesta}`, {
    ...opts,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      ...(opts.headers ?? {}),
    },
  });

async function kontrola(nazov, fn) {
  try {
    const chyba = await fn();
    return { nazov, ok: !chyba, detail: chyba || "ok" };
  } catch (e) {
    return { nazov, ok: false, detail: e?.name === "AbortError" ? "neodpovedá (timeout)" : String(e?.message ?? e) };
  }
}

async function skontroluj() {
  const port = env.PORT || "3000";
  return Promise.all([
    kontrola("web", async () => {
      const r = await fetchT(`http://127.0.0.1:${port}/`);
      return r.status < 500 ? null : `HTTP ${r.status}`;
    }),
    // Domovská stránka môže vrátiť 200 a web je aj tak mŕtvy: keď sa .output
    // prebuilduje bez reštartu pm2, bežiaci proces posiela HTML s názvami
    // súborov starého buildu, ktoré už na disku nie sú (9. 12. 2026).
    kontrola("subory", async () => {
      const r = await fetchT(`http://127.0.0.1:${port}/`);
      if (!r.ok) return null; // to hlási kontrola „web“
      const subory = [...new Set((await r.text()).match(/\/assets\/[^"'\s]+\.(?:js|css)/g) ?? [])];
      if (!subory.length) return "stránka neodkazuje na žiadne /assets/ súbory";
      const zle = [];
      for (const s of subory) {
        const a = await fetchT(`http://127.0.0.1:${port}${s}`);
        await a.arrayBuffer().catch(() => {});
        if (!a.ok) zle.push(`${s} (HTTP ${a.status})`);
      }
      return zle.length
        ? `${zle.length} z ${subory.length} súborov stránky sa nenačíta, napr. ${zle[0]} — build bez reštartu pm2?`
        : null;
    }),
    // Ani 200 na stránke aj súboroch neznamená, že web ide: 11. 12. 2026
    // build bez VITE_ premenných padol v prehliadači na každej stránke,
    // pričom „web“ aj „subory“ hlásili v poriadku. Toto ho vidí očami
    // návštevníka. Samostatný proces s časovým limitom — zaseknutý
    // prehliadač nesmie zdržať ostatné kontroly.
    kontrola("prehliadac", async () => {
      const skript = fileURLToPath(new URL("./prehliadac/over-stranku.mjs", import.meta.url));
      const { kod, vystup } = await new Promise((ok) =>
        execFile(
          process.execPath,
          [skript, "--json", `http://127.0.0.1:${port}/`],
          { timeout: 90_000, maxBuffer: 1 << 20 },
          (e, stdout) => ok({ kod: e ? (e.code ?? "timeout") : 0, vystup: stdout }),
        ),
      );
      let v;
      try {
        v = JSON.parse(vystup);
      } catch {
        return `kontrola v prehliadači nedobehla (${kod})`;
      }
      if (v.chyba) return v.chyba;
      const zla = v.stranky.find((x) => !x.ok);
      return zla ? `stránka sa v prehliadači nevykreslí: ${zla.dovod}` : null;
    }),
    kontrola("verejne", async () => {
      if (!env.PUBLIC_SITE_URL) return null;
      const r = await fetchT(env.PUBLIC_SITE_URL, { redirect: "follow" });
      return r.status < 500 ? null : `HTTP ${r.status}`;
    }),
    kontrola("databaza", async () => {
      const r = await sb("/rest/v1/system_heartbeats?select=name&limit=1");
      return r.ok ? null : `HTTP ${r.status}`;
    }),
    kontrola("cron", async () => {
      const r = await sb("/rest/v1/system_heartbeats?select=last_at,detail&name=eq.reconcile");
      if (!r.ok) return `nedá sa prečítať (HTTP ${r.status})`;
      const [hb] = await r.json();
      if (!hb) return "údržba ešte nikdy nebežala";
      const vek = (Date.now() - Date.parse(hb.last_at)) / 60000;
      if (vek > 30) return `údržba nebežala ${Math.round(vek)} minút`;
      const zlyhane = Object.entries(hb.detail ?? {})
        .filter(([, v]) => v && v.stav === "zlyhalo")
        .map(([k]) => k);
      return zlyhane.length ? `zlyhali kroky: ${zlyhane.join(", ")}` : null;
    }),
    kontrola("zaloha", async () => {
      const posledna = fs
        .readdirSync(ZALOHY)
        .filter((x) => /^\d{8}-\d{4}$/.test(x))
        .sort()
        .at(-1);
      if (!posledna) return "žiadna záloha";
      const m = posledna.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/);
      const kedy = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
      const hod = (Date.now() - kedy) / 3600_000;
      return hod > 26 ? `posledná záloha je ${Math.round(hod)} h stará (${posledna})` : null;
    }),
  ]);
}

async function prijemcovia() {
  if (env.ALERT_EMAIL) return env.ALERT_EMAIL.split(",").map((s) => s.trim()).filter(Boolean);
  // Bez ALERT_EMAIL — admini. Keď je dole databáza, nedá sa ich zistiť;
  // preto sa zoznam pamätá v stave z posledného úspešného zistenia.
  const r = await sb("/rest/v1/user_roles?select=user_id&role=eq.admin");
  if (!r.ok) throw new Error("admini sa nedajú zistiť");
  const ids = (await r.json()).map((x) => x.user_id);
  const adresy = [];
  for (const id of ids) {
    const u = await sb(`/auth/v1/admin/users/${id}`);
    if (u.ok) {
      const j = await u.json();
      if (j.email) adresy.push(j.email);
    }
  }
  return adresy;
}

async function posli(komu, predmet, text) {
  if (!env.RESEND_API_KEY) {
    log("CHÝBA RESEND_API_KEY — upozornenie sa nedá poslať");
    return false;
  }
  const r = await fetchT("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM || "eticketo.eu <listky@eticketo.eu>",
      to: komu,
      subject: predmet,
      text,
    }),
  });
  if (!r.ok) log(`odoslanie zlyhalo: HTTP ${r.status} ${await r.text()}`);
  return r.ok;
}

const stary = (() => {
  try {
    return JSON.parse(fs.readFileSync(STAV, "utf8"));
  } catch {
    return { chyby: {}, poslane: 0, prijemcovia: [] };
  }
})();

let komu = stary.prijemcovia ?? [];
try {
  const zisteni = await prijemcovia();
  if (zisteni.length) komu = zisteni;
} catch {
  /* databáza dole — použije sa posledný známy zoznam */
}

if (process.argv.includes("--test")) {
  const ok = await posli(komu, "eticketo.eu — skúška strážcu prevádzky", "Toto je skúšobné upozornenie. Ak ho čítate, upozornenia fungujú.");
  log(`skúšobný e-mail ${ok ? "odoslaný" : "NEODOSLANÝ"} na ${komu.join(", ")}`);
  process.exit(ok ? 0 : 1);
}

const vysledky = await skontroluj();
const chyby = Object.fromEntries(vysledky.filter((v) => !v.ok).map((v) => [v.nazov, v.detail]));
const nove = Object.keys(chyby).filter((k) => !(k in (stary.chyby ?? {})));
const opravene = Object.keys(stary.chyby ?? {}).filter((k) => !(k in chyby));
const trva = Object.keys(chyby).length > 0 && Date.now() - (stary.poslane ?? 0) > OPAKOVAT_MS;

let poslane = stary.poslane ?? 0;
if (nove.length || opravene.length || trva) {
  const riadky = [
    ...Object.entries(chyby).map(([k, v]) => `✗ ${k}: ${v}`),
    ...opravene.map((k) => `✓ ${k}: opäť v poriadku`),
  ];
  const predmet = Object.keys(chyby).length
    ? `eticketo.eu — PROBLÉM: ${Object.keys(chyby).join(", ")}`
    : "eticketo.eu — všetko opäť v poriadku";
  const text =
    riadky.join("\n") +
    `\n\nČas: ${new Date().toISOString()}\nDetail: /admin/system/health a logy v ${KOREN}/logs/`;
  if (komu.length && (await posli(komu, predmet, text))) poslane = Date.now();
  log(`${predmet} → ${komu.join(", ") || "(nikto)"}`);
} else {
  log(Object.keys(chyby).length ? `trvá: ${JSON.stringify(chyby)}` : "v poriadku");
}

fs.writeFileSync(STAV, JSON.stringify({ chyby, poslane, prijemcovia: komu, kedy: new Date().toISOString() }));
