// Z prekladov scripts/i18n/jazyky/<jazyk>.json vyrobí src/lib/i18n-jazyky/<jazyk>.ts,
// ktorý i18n.ts načíta až pri výbere jazyka. Kľúč, ktorý v preklade chýba
// (pridaný neskôr), sa na stránke ukáže po anglicky.
//   node scripts/i18n/jazyky/generuj-neskore.mjs
import fs from "node:fs";
const DIR = "scripts/i18n/jazyky";
const OUT = "src/lib/i18n-jazyky";
const premenne = (t) => (String(t).match(/\{\{\w+\}\}/g) || []).sort().join(",");
const zdroj = JSON.parse(fs.readFileSync(`${DIR}/zdroj.json`, "utf8"));
for (const lang of ["uk", "pl", "fr", "es"]) {
  const f = `${DIR}/${lang}.json`;
  if (!fs.existsSync(f)) {
    console.log(`${lang}: preklad chýba, preskočené`);
    continue;
  }
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  const kluce = {};
  let zle = 0;
  for (const [k, v] of Object.entries(d.kluce || {})) {
    const sk = zdroj.kluce[k]?.sk;
    if (sk === undefined || typeof v !== "string" || !v.trim() || premenne(v) !== premenne(sk)) {
      zle++;
      continue;
    }
    kluce[k] = v;
  }
  const texty = {};
  for (const [sk, v] of Object.entries(d.texty || {}))
    if (typeof v === "string" && v.trim() && premenne(v) === premenne(sk)) texty[sk] = v;
  fs.writeFileSync(
    `${OUT}/${lang}.ts`,
    `// AUTO-GENERATED zo scripts/i18n/jazyky/${lang}.json — needituj, spusti generuj-neskore.mjs.\n` +
      `export const slovnik: { kluce: Record<string, string>; texty: Record<string, string> } = ${JSON.stringify({ kluce, texty }, null, 1)};\n`,
  );
  console.log(
    `${lang}: kľúčov ${Object.keys(kluce).length}, textov ${Object.keys(texty).length}, vyradených ${zle}`,
  );
}
