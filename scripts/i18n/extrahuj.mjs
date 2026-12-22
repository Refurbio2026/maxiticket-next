// Nahradí texty napevno v komponentoch volaniami t("ui.…") a zapíše slovenské
// znenie do scripts/i18n/ui.sk.json. Použitie: node scripts/i18n/extrahuj.mjs [--suho] súbory…
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import ts from "typescript";

const args = process.argv.slice(2);
const suho = args.includes("--suho");
const subory = args.filter((a) => !a.startsWith("--"));
const SK_JSON = path.resolve("scripts/i18n/ui.sk.json");
const slovnik = fs.existsSync(SK_JSON) ? JSON.parse(fs.readFileSync(SK_JSON, "utf8")) : {};
const podlaTextu = new Map(Object.entries(slovnik).map(([k, v]) => [v, k]));

const ATTR = new Set([
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "label",
  "description",
  "tooltip",
  "emptyText",
  "emptyMessage",
  "hint",
  "helperText",
  "heading",
  "subtitle",
  "confirmText",
  "cancelText",
  "text",
  "nadpis",
  "popis",
]);
const PROP = new Set([
  "label",
  "title",
  "description",
  "text",
  "placeholder",
  "hint",
  "tooltip",
  "heading",
  "subtitle",
  "emptyText",
  "nadpis",
  "popis",
  "popisok",
]);
const PRESKOC_TAG = new Set(["code", "pre", "kbd", "style", "script", "option_raw"]);
const VOLANIA =
  /^(toast(\.(success|error|info|warning|message|loading))?|confirm|window\.confirm|alert|window\.alert|prompt|window\.prompt)$/;

const pismena = (s) => (s.match(/[A-Za-zÀ-ž]/g) || []).length >= 2;
const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\{\{\w+\}\}/g, "x")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 44) || "t";
const ENT = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&ndash;": "–",
  "&mdash;": "—",
  "&hellip;": "…",
};
function kluc(text) {
  if (podlaTextu.has(text)) return podlaTextu.get(text);
  let k = "ui." + slug(text);
  if (slovnik[k] !== undefined && slovnik[k] !== text)
    k += "_" + crypto.createHash("md5").update(text).digest("hex").slice(0, 4);
  slovnik[k] = text;
  podlaTextu.set(text, k);
  return k;
}

// Presne ako React (cleanJSXElementLiteralChild): riadky orezať, prázdne vynechať.
function cistiJsx(raw) {
  const lines = raw.split(/\r\n|\n|\r/);
  let posledny = 0;
  lines.forEach((l, i) => {
    if (/[^ \t]/.test(l)) posledny = i;
  });
  let out = "";
  lines.forEach((l, i) => {
    let x = l.replace(/\t/g, " ");
    if (i !== 0) x = x.replace(/^[ ]+/, "");
    if (i !== lines.length - 1) x = x.replace(/[ ]+$/, "");
    if (x) {
      if (i !== posledny) x += " ";
      out += x;
    }
  });
  return out;
}
const jednoduchy = (e) =>
  e &&
  !/[<>]\s*\/?[A-Za-z]|=>/.test(e.getText()) &&
  !/\b(t|tr|tUi)\(/.test(e.getText()) &&
  (ts.isIdentifier(e) ||
    ts.isPropertyAccessExpression(e) ||
    ts.isElementAccessExpression(e) ||
    ts.isCallExpression(e) ||
    ts.isNumericLiteral(e) ||
    ts.isNonNullExpression(e) ||
    ts.isBinaryExpression(e) ||
    (ts.isConditionalExpression(e) && false));

let spolu = 0,
  mimo = 0;
for (const subor of subory) {
  const src = fs.readFileSync(subor, "utf8");
  const sf = ts.createSourceFile(subor, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const nahrady = []; // {start,end,fn:(name)=>string, komp}
  const meno = (f) => {
    if (ts.isFunctionDeclaration(f) && f.name) return f.name.text;
    let p = f.parent;
    while (p && ts.isCallExpression(p)) p = p.parent; // memo(...), forwardRef(...)
    if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
    return null;
  };
  const komponent = (n) => {
    for (let p = n.parent; p; p = p.parent) {
      if (ts.isFunctionDeclaration(p) || ts.isArrowFunction(p) || ts.isFunctionExpression(p)) {
        const m = meno(p);
        if (m && (/^[A-Z]/.test(m) || /^use[A-Z]/.test(m))) return p;
      }
    }
    return null;
  };
  const vRenderi = (n) => {
    let c = n,
      p = n.parent;
    while (p) {
      if (ts.isParenthesizedExpression(p)) {
      } else if (ts.isConditionalExpression(p)) {
        if (p.condition === c) return null;
      } else if (
        ts.isBinaryExpression(p) &&
        [
          ts.SyntaxKind.BarBarToken,
          ts.SyntaxKind.QuestionQuestionToken,
          ts.SyntaxKind.AmpersandAmpersandToken,
        ].includes(p.operatorToken.kind)
      ) {
        if (p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && p.left === c)
          return null;
      } else break;
      c = p;
      p = p.parent;
    }
    if (!p) return null;
    if (ts.isJsxExpression(p)) {
      const q = p.parent;
      if (ts.isJsxElement(q) || ts.isJsxFragment(q)) return "deti";
      if (ts.isJsxAttribute(q) && ATTR.has(q.name.getText())) return "attr";
      return null;
    }
    if (ts.isCallExpression(p) && p.arguments[0] === c && VOLANIA.test(p.expression.getText()))
      return "volanie";
    if (
      ts.isPropertyAssignment(p) &&
      p.initializer === c &&
      PROP.has(p.name.getText().replace(/["']/g, ""))
    )
      return "prop";
    if (ts.isJsxAttribute(p) && ATTR.has(p.name.getText())) return "attr-lit";
    return null;
  };
  const vZakazanomTagu = (n) => {
    for (let p = n.parent; p; p = p.parent)
      if (ts.isJsxElement(p) && PRESKOC_TAG.has(p.openingElement.tagName.getText())) return true;
    return false;
  };
  const pridaj = (n, start, end, tvar) => {
    if (vZakazanomTagu(n)) return;
    const k = komponent(n);
    if (!k) {
      mimo++;
      if (process.env.MIMO)
        console.error(
          `MIMO ${sf.fileName}:${sf.getLineAndCharacterOfPosition(start).line + 1} ${JSON.stringify(src.slice(start, end)).slice(0, 80)}`,
        );
      return;
    }
    nahrady.push({ start, end, tvar, komp: k });
  };

  const navstiv = (n) => {
    if (
      (ts.isJsxElement(n) || ts.isJsxFragment(n)) &&
      !vZakazanomTagu(n.children[0] ?? n) &&
      !(ts.isJsxElement(n) && PRESKOC_TAG.has(n.openingElement.tagName.getText()))
    ) {
      // behy textu a jednoduchých výrazov spoj do jednej vety s {{premennými}}
      const deti = [...n.children];
      let i = 0;
      while (i < deti.length) {
        let j = i;
        const beh = [];
        while (
          j < deti.length &&
          (ts.isJsxText(deti[j]) ||
            (ts.isJsxExpression(deti[j]) &&
              (jednoduchy(deti[j].expression) ||
                (deti[j].expression && ts.isStringLiteral(deti[j].expression)))))
        ) {
          beh.push(deti[j]);
          j++;
        }
        const maVyraz = beh.some((c) => ts.isJsxExpression(c) && !ts.isStringLiteral(c.expression));
        const maText = beh.some((c) => ts.isJsxText(c) && pismena(c.text));
        if (maVyraz && maText && beh.length > 1) {
          let text = "";
          const mena = new Set();
          const vyrazy = [];
          beh.forEach((c, x) => {
            if (ts.isJsxText(c)) text += cistiJsx(src.slice(c.pos, c.end));
            else if (ts.isStringLiteral(c.expression)) text += c.expression.text;
            else {
              let m = (c.expression.getText().match(/([A-Za-z_]\w*)\W*$/) || [])[1] || "p" + x;
              if (mena.has(m) || m === "t") m = m + x;
              mena.add(m);
              vyrazy.push(`${m}: ${c.expression.getText()}`);
              text += `{{${m}}}`;
            }
          });
          for (const [e, v] of Object.entries(ENT)) text = text.split(e).join(v);
          const lead = /^\s/.test(text) ? '{" "}' : "",
            trail = /\s$/.test(text) ? '{" "}' : "";
          text = text.trim();
          const key = kluc(text);
          const prvy = beh[0],
            posl = beh[beh.length - 1];
          // zachovaj obaľujúce prázdne riadky (odsadenie)
          const a = src.slice(prvy.pos, prvy.end).match(/^\s*\n\s*/)?.[0] ?? "";
          const b = src.slice(posl.pos, posl.end).match(/\s*\n\s*$/)?.[0] ?? "";
          pridaj(
            prvy,
            prvy.pos,
            posl.end,
            (t) =>
              `${ts.isJsxText(prvy) ? a : ""}${lead}{${t}("${key}", { ${vyrazy.join(", ")} })}${trail}${ts.isJsxText(posl) ? b : ""}`,
          );
          beh.forEach((c) => (c.__hotovo = true));
        }
        i = j > i ? j : i + 1;
      }
    }
    if (n.__hotovo) return;
    if (ts.isJsxText(n)) {
      const raw = src.slice(n.pos, n.end);
      if (pismena(raw)) {
        let core = raw.trim().replace(/\s*\n\s*/g, " ");
        for (const [e, v] of Object.entries(ENT)) core = core.split(e).join(v);
        const lead = raw.match(/^\s*/)[0],
          trail = raw.match(/\s*$/)[0];
        const key = kluc(core);
        pridaj(n, n.pos, n.end, (t) => `${lead}{${t}("${key}")}${trail}`);
      }
    } else if (
      (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) &&
      pismena(n.text) &&
      !/^(https?:|\/|#|[\w.-]+@)/.test(n.text)
    ) {
      const kde = vRenderi(n);
      if (kde) {
        const key = kluc(n.text);
        pridaj(n, n.getStart(sf), n.end, (t) =>
          kde === "attr-lit" ? `{${t}("${key}")}` : `${t}("${key}")`,
        );
      }
    } else if (ts.isTemplateExpression(n)) {
      const kde = vRenderi(n);
      if (kde && kde !== "attr-lit") {
        const mena = new Set();
        const vyrazy = [];
        let text = n.head.text;
        n.templateSpans.forEach((s, i) => {
          let m = (s.expression.getText().match(/([A-Za-z_]\w*)\W*$/) || [])[1] || "p" + i;
          if (mena.has(m) || m === "t") m = m + i;
          mena.add(m);
          vyrazy.push(`${m}: ${s.expression.getText()}`);
          text += `{{${m}}}` + s.literal.text;
        });
        if (pismena(text.replace(/\{\{\w+\}\}/g, ""))) {
          const key = kluc(text);
          pridaj(n, n.getStart(sf), n.end, (t) => `${t}("${key}", { ${vyrazy.join(", ")} })`);
          return; // vnútorné výrazy nechaj tak
        }
      }
    }
    ts.forEachChild(n, navstiv);
  };
  navstiv(sf);
  if (!nahrady.length) continue;

  // meno funkcie t pre každý komponent
  const deklarovane = (k) => {
    const out = new Map();
    const z = (n) => {
      if (
        (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) &&
        ts.isIdentifier(n.name)
      ) {
        const zHooku =
          ts.isBindingElement(n) &&
          n.parent.parent &&
          ts.isVariableDeclaration(n.parent.parent) &&
          n.parent.parent.initializer &&
          /^useI18n\(\)$/.test(n.parent.parent.initializer.getText()) &&
          (n.propertyName ? n.propertyName.getText() : n.name.text) === "t";
        out.set(n.name.text, (out.get(n.name.text) || []).concat(zHooku ? "hook" : "ine"));
      }
      if (ts.isFunctionDeclaration(n) && n.name)
        out.set(n.name.text, (out.get(n.name.text) || []).concat("ine"));
      ts.forEachChild(n, z);
    };
    z(k);
    return out;
  };
  const topLevel = new Set();
  sf.statements.forEach((s) => {
    if (ts.isImportDeclaration(s) && s.importClause) {
      const c = s.importClause;
      if (c.name) topLevel.add(c.name.text);
      if (c.namedBindings && ts.isNamedImports(c.namedBindings))
        c.namedBindings.elements.forEach((e) => topLevel.add(e.name.text));
    }
    if (ts.isVariableStatement(s))
      s.declarationList.declarations.forEach(
        (d) => ts.isIdentifier(d.name) && topLevel.add(d.name.text),
      );
    if (ts.isFunctionDeclaration(s) && s.name) topLevel.add(s.name.text);
  });
  const komponenty = [...new Set(nahrady.map((r) => r.komp))];
  const vlozenia = [];
  const menoT = new Map();
  for (const k of komponenty) {
    const d = deklarovane(k);
    const existujuce = [...d.entries()].find(([, v]) => v.length === 1 && v[0] === "hook");
    if (existujuce) {
      menoT.set(k, existujuce[0]);
      continue;
    }
    const volne = ["t", "tr", "tUi", "prelozit"].find((m) => !d.has(m) && !topLevel.has(m));
    menoT.set(k, volne);
    const deklaracia =
      volne === "t" ? "const { t } = useI18n();" : `const { t: ${volne} } = useI18n();`;
    if (ts.isBlock(k.body))
      vlozenia.push({
        start: k.body.getStart(sf) + 1,
        end: k.body.getStart(sf) + 1,
        text: "\n  " + deklaracia,
      });
    else vlozenia.push({ obal: k.body });
  }
  // aplikuj odzadu
  let out = src;
  const vsetko = nahrady.map((r) => ({
    start: r.start,
    end: r.end,
    text: r.tvar(menoT.get(r.komp)),
  }));
  // telo bez bloku: obal až po nahradách vnútri
  const obaly = vlozenia.filter((v) => v.obal);
  vsetko.push(...vlozenia.filter((v) => !v.obal));
  vsetko.sort((a, b) => b.start - a.start || b.end - a.end);
  // nahrady vo vnútri obalu najprv, potom obal
  for (const r of vsetko) out = out.slice(0, r.start) + r.text + out.slice(r.end);
  if (obaly.length) {
    // znovu parsuj a obal výrazové telá
    const sf2 = ts.createSourceFile(subor, out, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const ciele = [];
    const hladaj = (n) => {
      if (ts.isArrowFunction(n) && !ts.isBlock(n.body)) {
        const p = n.parent;
        const m = p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) ? p.name.text : null;
        if (m && /^[A-Z]/.test(m) && /\b(t|tr|tUi|prelozit)\("ui\./.test(n.body.getText()))
          ciele.push(n.body);
      }
      ts.forEachChild(n, hladaj);
    };
    hladaj(sf2);
    ciele.sort((a, b) => b.getStart(sf2) - a.getStart(sf2));
    for (const b of ciele) {
      const tn = (b.getText().match(/\b(tr|tUi|prelozit|t)\("ui\./) || [])[1];
      const dekl = tn === "t" ? "const { t } = useI18n();" : `const { t: ${tn} } = useI18n();`;
      out =
        out.slice(0, b.getStart(sf2)) +
        `{\n  ${dekl}\n  return ${b.getText()};\n}` +
        out.slice(b.end);
    }
  }
  if (!/import\s*\{[^}]*\buseI18n\b[^}]*\}\s*from/.test(out)) {
    const sf3 = ts.createSourceFile(subor, out, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const imps = sf3.statements.filter(ts.isImportDeclaration);
    const za = imps.length ? imps[imps.length - 1].end : 0;
    out = out.slice(0, za) + '\nimport { useI18n } from "@/hooks/use-i18n";' + out.slice(za);
  }
  spolu += nahrady.length;
  console.log(`${subor}: ${nahrady.length}`);
  if (!suho) fs.writeFileSync(subor, out);
}
if (!suho)
  fs.writeFileSync(
    SK_JSON,
    JSON.stringify(Object.fromEntries(Object.entries(slovnik).sort()), null, 1),
  );
console.log(
  `nahradené ${spolu}, mimo komponentu (nechané) ${mimo}, kľúčov ${Object.keys(slovnik).length}`,
);
