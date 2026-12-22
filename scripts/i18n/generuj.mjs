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
const out = `// AUTO-GENERATED zo scripts/i18n/ui.*.json (node scripts/i18n/generuj.mjs). Needituj ručne.
type Dict = Record<string, string>;
export const uiPreklady: { sk: Dict; en: Dict; de: Dict; hu: Dict } = ${JSON.stringify(d)};
`;
fs.writeFileSync("src/lib/i18n.ui.generated.ts", out);
console.log(L.map((l) => `${l}: ${Object.keys(d[l]).length}`).join(", "));
