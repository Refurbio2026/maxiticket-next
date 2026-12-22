// Zlúči preklady z dávok (riadky „index|en|de|hu“ alebo „index|=“) do scripts/i18n/ui.<jazyk>.json
// a vyhodí kľúče, ktoré sa v kóde už nepoužívajú.
// Použitie: node scripts/i18n/zluc-preklady.mjs <kluce.json> <priečinok s dávkami>
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const [kluceSubor, priecinok] = process.argv.slice(2);
const kluce = JSON.parse(fs.readFileSync(kluceSubor, "utf8"));
const sk = JSON.parse(fs.readFileSync("scripts/i18n/ui.sk.json", "utf8"));

// kľúče skutočne použité v kóde (okrem generovaného súboru s prekladmi)
const pouzite = new Set(
  execSync(
    `grep -rhoE '"ui\\.[A-Za-z0-9_.-]+"' src --include=*.ts --include=*.tsx --exclude=i18n.ui.generated.ts || true`,
    { encoding: "utf8", maxBuffer: 1 << 26 },
  )
    .split("\n")
    .filter(Boolean)
    .map((s) => s.slice(1, -1)),
);
let vyhodene = 0;
for (const k of Object.keys(sk))
  if (!pouzite.has(k)) {
    delete sk[k];
    vyhodene++;
  }

const out = { en: {}, de: {}, hu: {} };
let riadkov = 0,
  zle = 0;
for (const f of fs
  .readdirSync(priecinok)
  .filter((f) => f.endsWith(".txt"))
  .sort()) {
  for (const riadok of fs.readFileSync(path.join(priecinok, f), "utf8").split("\n")) {
    if (!riadok.trim()) continue;
    const casti = riadok.split("|");
    const k = kluce[Number(casti[0])];
    if (!k || !(k in sk)) continue; // nepoužitý kľúč
    riadkov++;
    const nl = (s) => s.replace(/\\n/g, "\n");
    if (casti.length === 2 && casti[1] === "=") {
      for (const l of ["en", "de", "hu"]) out[l][k] = sk[k];
      continue;
    }
    if (casti.length !== 4) {
      console.warn(`${f}: zlý riadok ${casti[0]}`);
      zle++;
      continue;
    }
    out.en[k] = nl(casti[1]);
    out.de[k] = nl(casti[2]);
    out.hu[k] = nl(casti[3]);
  }
}
fs.writeFileSync("scripts/i18n/ui.sk.json", JSON.stringify(sk, Object.keys(sk).sort(), 1));
for (const l of ["en", "de", "hu"])
  fs.writeFileSync(
    `scripts/i18n/ui.${l}.json`,
    JSON.stringify(out[l], Object.keys(out[l]).sort(), 1),
  );
const chyba = Object.keys(sk).filter((k) => !(k in out.en));
console.log(
  `SK kľúčov ${Object.keys(sk).length} (vyhodených nepoužitých ${vyhodene}), preložených riadkov ${riadkov}, zlých ${zle}, bez prekladu ${chyba.length}`,
);
if (chyba.length)
  console.log(
    chyba
      .slice(0, 30)
      .map((k) => `${kluce.indexOf(k)}|${sk[k]}`)
      .join("\n"),
  );
