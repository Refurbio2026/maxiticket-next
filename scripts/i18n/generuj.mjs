// Zloží src/lib/i18n.ui.generated.ts zo scripts/i18n/ui.<jazyk>.json.
import fs from "node:fs";
const L = ["sk", "en", "de", "hu"];
const d = Object.fromEntries(
  L.map((l) => {
    const f = `scripts/i18n/ui.${l}.json`;
    return [l, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}];
  }),
);
const sk = d.sk;
for (const l of L.slice(1)) {
  for (const k of Object.keys(d[l])) if (!(k in sk)) delete d[l][k];
  // premenné musia sedieť so slovenčinou, inak preklad zahodiť
  for (const [k, v] of Object.entries(d[l])) {
    const a = (sk[k].match(/\{\{\w+\}\}/g) || []).sort().join(),
      b = (v.match(/\{\{\w+\}\}/g) || []).sort().join();
    if (a !== b) {
      console.warn(`${l} ${k}: premenné nesedia, preskakujem`);
      delete d[l][k];
    }
  }
}
// Texty definované mimo komponentov (menu, stavové štítky): preklad podľa slovenského znenia.
const texty = JSON.parse(fs.readFileSync("scripts/i18n/ui-texty.json", "utf8"));
const uiTexty = { en: {}, de: {}, hu: {} };
for (const [skText, [en, de, hu]] of Object.entries(texty))
  (Object.assign(uiTexty.en, { [skText]: en }),
    Object.assign(uiTexty.de, { [skText]: de }),
    Object.assign(uiTexty.hu, { [skText]: hu }));
const out = `// AUTO-GENERATED zo scripts/i18n/ui.*.json (node scripts/i18n/generuj.mjs). Needituj ručne.
type Dict = Record<string, string>;
export const uiPreklady: { sk: Dict; en: Dict; de: Dict; hu: Dict } = ${JSON.stringify(d)};
export const uiTexty: { en: Dict; de: Dict; hu: Dict } = ${JSON.stringify(uiTexty)};
`;
fs.writeFileSync("src/lib/i18n.ui.generated.ts", out);
console.log(L.map((l) => `${l}: ${Object.keys(d[l]).length}`).join(", "));
