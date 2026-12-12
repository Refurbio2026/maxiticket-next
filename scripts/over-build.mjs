#!/usr/bin/env node
// Kontrola buildu PRED nasadením (pred výmenou .output a reštartom pm2).
//
//   node scripts/over-build.mjs [priečinok s .output]   default: aktuálny
//
// Každá z kontrol zodpovedá jednému incidentu, pri ktorom web „bežal" (HTTP
// 200) a návštevník aj tak nevidel nič:
//   preset   — bez NITRO_PRESET=node-server server na žiadnom porte nepočúva
//   vite     — build bez .env aplikácie nemá v prehliadači VITE_SUPABASE_URL
//              a každá stránka padne na „This page didn't load" (11. 12. 2026)
//   cesty    — build v kópii nechá v manifeste cestu kópie; po jej zmazaní
//              server nenájde súbory (sed na /opt/maxiticket/app/)
// Kód 0 = v poriadku, 1 = build nenasadzovať.
import fs from "node:fs";
import path from "node:path";

const APP = "/opt/maxiticket/app";
const koren = path.resolve(process.argv[2] ?? ".");
const out = path.join(koren, ".output");
const chyby = [];

function viteUrl() {
  for (const subor of [path.join(koren, ".env"), path.join(APP, ".env")]) {
    if (!fs.existsSync(subor)) continue;
    const m = fs.readFileSync(subor, "utf8").match(/^VITE_SUPABASE_URL=["']?([^"'\n]+)/m);
    if (m) return m[1].trim();
  }
  return null;
}

if (!fs.existsSync(out)) {
  console.error(`Nie je tu .output: ${out}`);
  process.exit(1);
}

// preset
const nitro = JSON.parse(fs.readFileSync(path.join(out, "nitro.json"), "utf8"));
if (nitro.preset !== "node-server") chyby.push(`preset je „${nitro.preset}", má byť node-server`);
if (!fs.existsSync(path.join(out, "server/index.mjs")))
  chyby.push("chýba .output/server/index.mjs");

// vite
const url = viteUrl();
const assety = path.join(out, "public/assets");
const js = fs.existsSync(assety) ? fs.readdirSync(assety).filter((f) => f.endsWith(".js")) : [];
if (!js.length) chyby.push("v .output/public/assets nie je žiadny JS");
else if (!url) chyby.push("VITE_SUPABASE_URL nie je v .env buildu ani aplikácie — nedá sa overiť");
else if (!js.some((f) => fs.readFileSync(path.join(assety, f), "utf8").includes(url))) {
  chyby.push(
    "klientsky balík nemá VITE_SUPABASE_URL — build bežal bez .env aplikácie (skopíruj ho do kópie a builduj znova)",
  );
}

// cesty
const server = path.join(out, "server");
const manifest = fs
  .readdirSync(server, { recursive: true })
  .find((f) => /_tanstack-start-manifest_v-.*\.mjs$/.test(f));
if (manifest) {
  const obsah = fs.readFileSync(path.join(server, manifest), "utf8");
  const cudzie = [
    ...new Set(obsah.match(/\/(?:tmp|home)\/[^"'\s]+?\/(?=src\/|node_modules\/)/g) ?? []),
  ];
  if (cudzie.length)
    chyby.push(`manifest odkazuje na cestu kópie ${cudzie[0]} — prepíš ju na ${APP}/`);
}

if (chyby.length) {
  console.error("BUILD NENASADZOVAŤ:\n" + chyby.map((c) => `  - ${c}`).join("\n"));
  process.exit(1);
}
console.log(
  `build v poriadku (${koren}): preset node-server, VITE_SUPABASE_URL v balíku, cesty ${APP}`,
);
