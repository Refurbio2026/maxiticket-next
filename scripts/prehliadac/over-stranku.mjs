#!/usr/bin/env node
// Načíta stránky v Chromiu bez okna a povie, či sa naozaj vykreslili.
//
//   node scripts/prehliadac/over-stranku.mjs <url> [url …] [--json]
//
// Stránka je ZLÁ, keď:
//   - zobrazí chybovú stránku appky („This page didn't load“ z __root.tsx),
//   - v JavaScripte padne nezachytená výnimka (pageerror),
//   - nenačíta sa vôbec (HTTP ≥ 500, timeout).
// Chyby v konzole sa vypíšu, ale samé osebe stránku nezhodia — hlásia ich
// aj cudzie skripty (meracie kódy), ktoré nemáme pod kontrolou.
//
// Prehliadač je v PREHLIADAC_DIR (default /opt/maxiticket/prehliadac),
// inštaluje ho scripts/prehliadac/nainstaluj.sh. Kód 0 = všetko v poriadku,
// 1 = niektorá stránka je zlá, 2 = prehliadač sa nedá spustiť.
import { createRequire } from "node:module";
import fs from "node:fs";

const DIR = process.env.PREHLIADAC_DIR || "/opt/maxiticket/prehliadac";
const CHYBOVA_STRANKA = "This page didn't load";
const args = process.argv.slice(2);
const json = args.includes("--json");
const urls = args.filter((a) => !a.startsWith("--"));

function koniec(kod, vysledky, chyba) {
  if (json) console.log(JSON.stringify({ ok: kod === 0, chyba: chyba ?? null, stranky: vysledky }));
  else if (chyba) console.error(chyba);
  process.exit(kod);
}

if (!urls.length) koniec(2, [], "Použitie: over-stranku.mjs <url> [url …] [--json]");
if (!fs.existsSync(`${DIR}/node_modules/playwright-core`)) {
  koniec(2, [], `prehliadač nie je nainštalovaný v ${DIR} (scripts/prehliadac/nainstaluj.sh)`);
}

// Cesta k prehliadaču sa číta už pri načítaní knižnice — nastaviť pred ním.
process.env.PLAYWRIGHT_BROWSERS_PATH = `${DIR}/browsers`;
const { chromium } = createRequire(`${DIR}/package.json`)("playwright-core");

let prehliadac;
try {
  prehliadac = await chromium.launch({
    env: { ...process.env, LD_LIBRARY_PATH: `${DIR}/root/usr/lib/x86_64-linux-gnu` },
  });
} catch (e) {
  koniec(2, [], `prehliadač sa nespustil: ${String(e?.message ?? e).split("\n")[0]}`);
}

const vysledky = [];
try {
  for (const url of urls) {
    const stranka = await prehliadac.newPage();
    const konzola = [];
    const vynimky = [];
    stranka.on(
      "console",
      (m) => m.type() === "error" && konzola.push(m.text().split("\n")[0].slice(0, 300)),
    );
    stranka.on("pageerror", (e) =>
      vynimky.push(
        String(e?.message ?? e)
          .split("\n")[0]
          .slice(0, 300),
      ),
    );
    const v = { url, ok: true, dovod: null, nadpis: null, konzola, vynimky };
    try {
      // Čaká sa na načítanie, potom najviac 10 s na utíchnutie siete. Niektoré
      // stránky (prihlásenie s Cloudflare Turnstile) sa ozývajú stále — tie by
      // pri čistom „networkidle" vždy skončili timeoutom, hoci fungujú.
      const r = await stranka.goto(url, { waitUntil: "load", timeout: 30_000 });
      if (!r || r.status() >= 500) throw new Error(`HTTP ${r?.status() ?? "bez odpovede"}`);
      await stranka.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
      await stranka.waitForTimeout(1500); // hydratácia a prvé dotazy
      v.nadpis =
        (
          await stranka
            .locator("h1")
            .first()
            .textContent({ timeout: 2000 })
            .catch(() => null)
        )?.trim() ?? null;
      const text = await stranka
        .locator("body")
        .innerText({ timeout: 2000 })
        .catch(() => "");
      if (text.includes(CHYBOVA_STRANKA)) {
        v.ok = false;
        v.dovod = `chybová stránka „${CHYBOVA_STRANKA}“${konzola.length ? ` — ${konzola.at(-1)}` : ""}`;
      } else if (vynimky.length) {
        v.ok = false;
        v.dovod = `výnimka v JavaScripte: ${vynimky[0]}`;
      }
    } catch (e) {
      v.ok = false;
      v.dovod = String(e?.message ?? e).split("\n")[0];
    }
    vysledky.push(v);
    if (!json) {
      console.log(
        `${v.ok ? "OK  " : "ZLÁ "} ${url}  ${v.nadpis ? `„${v.nadpis}“` : ""}${v.dovod ? `\n     ${v.dovod}` : ""}`,
      );
      for (const k of konzola) console.log(`     konzola: ${k}`);
    }
    await stranka.close();
  }
} finally {
  await prehliadac.close();
}
koniec(vysledky.every((v) => v.ok) ? 0 : 1, vysledky);
