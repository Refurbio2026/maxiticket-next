// Minimálny zapisovač .xlsx — hárky s textom, číslami a pár formátmi.
//
// Prečo vlastný: knižnice na Excel majú stovky kB a väčšinu z toho tu
// netreba. Formát Office Open XML je ZIP s niekoľkými XML súbormi; texty idú
// ako `inlineStr`, takže netreba ani tabuľku zdieľaných reťazcov. Sumy a
// počty sú skutočné čísla (nie text), aby sa s nimi v Exceli dalo počítať.
import { strToU8, zipSync } from "fflate";

/** Formát bunky. Indexy zodpovedajú `cellXfs` v styles.xml nižšie. */
export const FORMAT = {
  text: 0,
  hlavicka: 1,
  eur: 2,
  percento: 3,
  cele: 4,
  tucneEur: 5,
  tucneCele: 6,
} as const;
export type Format = keyof typeof FORMAT;

export type Bunka = string | number | null | undefined | { v: string | number | null; f: Format };

export type Harok = {
  nazov: string;
  riadky: Bunka[][];
  /** Šírky stĺpcov v znakoch. */
  sirky?: number[];
  /** Prvý riadok je hlavička — zamrazí sa a dostane tučné písmo. */
  hlavicka?: boolean;
};

function xml(s: string): string {
  return (
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      // Riadiace znaky XML 1.0 nepovoľuje — Excel by súbor odmietol otvoriť.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  );
}

/** Index stĺpca → písmená (0 → A, 26 → AA). */
export function stlpec(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

function bunka(b: Bunka, ref: string, predvoleny: number): string {
  if (b === null || b === undefined) return "";
  const v = typeof b === "object" ? b.v : b;
  const s = typeof b === "object" ? FORMAT[b.f] : predvoleny;
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  }
  // Text začínajúci = by Excel inde považoval za vzorec; inlineStr je bezpečný,
  // ale pre istotu ho ani nepíšeme ako vzorec.
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
}

function harokXml(h: Harok): string {
  const cols = h.sirky?.length
    ? `<cols>${h.sirky.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const pane = h.hlavicka
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : "";
  const rows = h.riadky
    .map((r, ri) => {
      const pred = h.hlavicka && ri === 0 ? FORMAT.hlavicka : FORMAT.text;
      const cells = r.map((b, ci) => bunka(b, `${stlpec(ci)}${ri + 1}`, pred)).join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `${pane}${cols}<sheetData>${rows}</sheetData></worksheet>`
  );
}

const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts>` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="7">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>` +
  `<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>` +
  `</cellXfs></styleSheet>`;

/** Názov hárku: max 31 znakov, bez znakov, ktoré Excel zakazuje. */
export function nazovHarku(s: string): string {
  return s.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Hárok";
}

export function zostavXlsx(harky: Harok[]): Uint8Array {
  const n = harky.length;
  const idx = Array.from({ length: n }, (_, i) => i + 1);
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        idx
          .map(
            (i) =>
              `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join("") +
        `</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>${harky.map((h, i) => `<sheet name="${xml(nazovHarku(h.nazov))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
        `</workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        idx
          .map(
            (i) =>
              `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`,
          )
          .join("") +
        `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    ),
    "xl/styles.xml": strToU8(STYLES),
  };
  harky.forEach((h, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(harokXml(h));
  });
  return zipSync(files, { level: 6 });
}
