// PDF manuálu (src/content/manualy/*.md) — ten istý text ako stránka v admine.
//
// Kreslí sa ručne nad jsPDF, rovnako ako ostatné PDF projektu (pdf-base).
// DejaVu je vložený len v obyčajnom reze; tučné písmo preto simulujeme
// obrysom písmen (renderingMode fillThenStroke) — vyzerá ako polotučné a
// nepotrebuje ďalší megabajt fontu.
import type { jsPDF } from "jspdf";
import {
  AMBER,
  DARK,
  FLAME,
  INK,
  LINE,
  MUTED,
  newDoc,
  setDraw,
  setFill,
  setText,
  toBase64,
} from "./pdf-base.server";
import { calloutKind, parseInline, type ManualBlock, type ManualChapter } from "./manual-markdown";

type Rgb = { r: number; g: number; b: number };

const PAGE_W = 210;
const ML = 20;
const CW = PAGE_W - 2 * ML; // šírka textu
const TOP = 24;
const BOTTOM = 272;

const BODY: Rgb = { r: 55, g: 60, b: 70 };
const CODE: Rgb = { r: 194, g: 65, b: 12 };
const INFO_BG: Rgb = { r: 255, g: 244, b: 236 };
const WARN_BG: Rgb = { r: 255, g: 249, b: 230 };
const HEAD_BG: Rgb = { r: 243, g: 244, b: 246 };
const ZEBRA: Rgb = { r: 250, g: 250, b: 251 };

type Seg = { text: string; bold: boolean; code: boolean };

// ── Text v riadku ──────────────────────────────────────────────────────────

/** Zalomí text s **tučným** a `kódom` do riadkov danej šírky. */
function zalom(doc: jsPDF, text: string, width: number, size: number, vsetkoTucne = false) {
  doc.setFontSize(size);
  const tokens: Seg[] = [];
  for (const p of parseInline(text)) {
    for (const w of p.text.split(/(\s+)/)) {
      if (!w) continue;
      tokens.push({
        text: /^\s+$/.test(w) ? " " : w,
        bold: vsetkoTucne || p.t === "bold",
        code: p.t === "code",
      });
    }
  }
  const lines: Seg[][] = [];
  let line: Seg[] = [];
  let w = 0;
  for (const t of tokens) {
    const tw = doc.getTextWidth(t.text);
    if (t.text === " ") {
      if (line.length) {
        line.push(t);
        w += tw;
      }
      continue;
    }
    if (w + tw > width && line.length) {
      while (line.length && line[line.length - 1].text === " ") line.pop();
      lines.push(line);
      line = [];
      w = 0;
    }
    line.push(t);
    w += tw;
  }
  if (line.length) lines.push(line);
  return lines;
}

function tucne(doc: jsPDF, text: string, x: number, y: number, c: Rgb, opts: object = {}) {
  setText(doc, c);
  setDraw(doc, c);
  doc.setLineWidth(0.14);
  doc.text(text, x, y, { ...opts, renderingMode: "fillThenStroke" });
}

function obycajne(doc: jsPDF, text: string, x: number, y: number, c: Rgb, opts: object = {}) {
  setText(doc, c);
  doc.text(text, x, y, { ...opts, renderingMode: "fill" });
}

function nakresliRiadok(doc: jsPDF, line: Seg[], x: number, y: number, farba: Rgb) {
  // Susedné kúsky rovnakého štýlu spojíme — menej textových príkazov v PDF.
  const behy: Seg[] = [];
  for (const s of line) {
    const posledny = behy[behy.length - 1];
    if (posledny && posledny.bold === s.bold && posledny.code === s.code) posledny.text += s.text;
    else behy.push({ ...s });
  }
  let cx = x;
  for (const b of behy) {
    if (b.code) obycajne(doc, b.text, cx, y, CODE);
    else if (b.bold) tucne(doc, b.text, cx, y, INK);
    else obycajne(doc, b.text, cx, y, farba);
    cx += doc.getTextWidth(b.text);
  }
}

// ── Sadzba ─────────────────────────────────────────────────────────────────

class Sadzba {
  y = TOP;
  /** Názov kapitoly pre hlavičku každej strany. */
  kapitolaStrany = new Map<number, string>();
  aktualnaKapitola = "";

  constructor(readonly doc: jsPDF) {}

  get strana() {
    return this.doc.getNumberOfPages();
  }

  novaStrana() {
    this.doc.addPage();
    this.y = TOP;
    this.kapitolaStrany.set(this.strana, this.aktualnaKapitola);
  }

  miesto(h: number) {
    if (this.y + h > BOTTOM) this.novaStrana();
  }

  odsek(text: string, o: { x?: number; width?: number; size?: number; lh?: number } = {}) {
    const x = o.x ?? ML;
    const size = o.size ?? 10;
    const lh = o.lh ?? 5.3;
    for (const l of zalom(this.doc, text, o.width ?? CW, size)) {
      this.miesto(lh);
      this.doc.setFontSize(size);
      nakresliRiadok(this.doc, l, x, this.y + lh * 0.72, BODY);
      this.y += lh;
    }
  }

  blok(b: ManualBlock) {
    const doc = this.doc;
    switch (b.t) {
      case "p": {
        const druh = calloutKind(b.text);
        if (!druh) {
          this.odsek(b.text);
          this.y += 2.8;
          return;
        }
        const lh = 5.2;
        const lines = zalom(doc, b.text, CW - 13, 10);
        const h = lines.length * lh + 7;
        this.miesto(h);
        setFill(doc, druh === "pozor" ? WARN_BG : INFO_BG);
        doc.roundedRect(ML, this.y, CW, h, 1.6, 1.6, "F");
        setFill(doc, druh === "pozor" ? AMBER : FLAME);
        doc.rect(ML, this.y, 1.3, h, "F");
        // Značka „!“ / „i“ v krúžku.
        doc.circle(ML + 6, this.y + 6.1, 2.1, "F");
        doc.setFontSize(8);
        tucne(
          doc,
          druh === "pozor" ? "!" : "i",
          ML + 6,
          this.y + 7.1,
          { r: 255, g: 255, b: 255 },
          {
            align: "center",
          },
        );
        let yy = this.y + 3.5;
        doc.setFontSize(10);
        for (const l of lines) {
          nakresliRiadok(doc, l, ML + 11, yy + lh * 0.72, BODY);
          yy += lh;
        }
        this.y += h + 4;
        return;
      }
      case "ol":
        b.items.forEach((it, i) => {
          const lh = 5.3;
          const lines = zalom(doc, it, CW - 10, 10);
          this.miesto(Math.min(lines.length, 2) * lh);
          setFill(doc, FLAME);
          doc.circle(ML + 2.8, this.y + lh * 0.5, 2.5, "F");
          doc.setFontSize(7.5);
          tucne(
            doc,
            String(i + 1),
            ML + 2.8,
            this.y + lh * 0.5 + 0.95,
            { r: 255, g: 255, b: 255 },
            {
              align: "center",
            },
          );
          doc.setFontSize(10);
          lines.forEach((l, j) => {
            if (j) this.miesto(lh);
            nakresliRiadok(doc, l, ML + 9, this.y + lh * 0.72, BODY);
            this.y += lh;
          });
          this.y += 1.8;
        });
        this.y += 1.5;
        return;
      case "ul":
        b.items.forEach((it) => {
          const lh = 5.3;
          const lines = zalom(doc, it, CW - 7, 10);
          this.miesto(Math.min(lines.length, 2) * lh);
          setFill(doc, FLAME);
          doc.circle(ML + 1.6, this.y + lh * 0.52, 0.8, "F");
          doc.setFontSize(10);
          lines.forEach((l, j) => {
            if (j) this.miesto(lh);
            nakresliRiadok(doc, l, ML + 6, this.y + lh * 0.72, BODY);
            this.y += lh;
          });
          this.y += 1.2;
        });
        this.y += 2;
        return;
      case "table":
        this.tabulka(b.head, b.rows);
        return;
      case "code": {
        const lh = 4.8;
        const riadky = b.text.split("\n");
        const h = riadky.length * lh + 6;
        this.miesto(h);
        setFill(doc, HEAD_BG);
        setDraw(doc, LINE);
        doc.setLineWidth(0.2);
        doc.roundedRect(ML, this.y, CW, h, 1.6, 1.6, "FD");
        doc.setFontSize(9);
        riadky.forEach((r, i) => obycajne(doc, r, ML + 5, this.y + 3 + lh * (i + 0.72), DARK));
        this.y += h + 4;
        return;
      }
    }
  }

  tabulka(head: string[], rows: string[][]) {
    const doc = this.doc;
    const podiely = head.length === 2 ? [0.3, 0.7] : head.length === 3 ? [0.24, 0.34, 0.42] : null;
    const sirky = head.map((_, i) => CW * (podiely ? podiely[i] : 1 / head.length));
    const pad = 2.8;
    const lh = 4.6;
    const size = 9;

    const hlavicka = () => {
      const h = 8;
      setFill(doc, HEAD_BG);
      doc.rect(ML, this.y, CW, h, "F");
      doc.setFontSize(7.5);
      let x = ML;
      head.forEach((t, i) => {
        tucne(doc, t.toUpperCase(), x + pad, this.y + 5.2, MUTED);
        x += sirky[i];
      });
      this.y += h;
    };

    this.miesto(8 + 12);
    hlavicka();
    rows.forEach((r, ri) => {
      const bunky = r.map((c, i) => zalom(doc, c, sirky[i] - 2 * pad, size, i === 0));
      const h = Math.max(...bunky.map((b) => b.length)) * lh + 2 * pad;
      if (this.y + h > BOTTOM) {
        this.novaStrana();
        hlavicka();
      }
      if (ri % 2 === 1) {
        setFill(doc, ZEBRA);
        doc.rect(ML, this.y, CW, h, "F");
      }
      doc.setFontSize(size);
      let x = ML;
      bunky.forEach((lines, i) => {
        lines.forEach((l, j) =>
          nakresliRiadok(doc, l, x + pad, this.y + pad + lh * (j + 0.72), i === 0 ? INK : BODY),
        );
        x += sirky[i];
      });
      this.y += h;
      setDraw(doc, LINE);
      doc.setLineWidth(0.2);
      doc.line(ML, this.y, ML + CW, this.y);
    });
    this.y += 5;
  }
}

// ── Dokument ───────────────────────────────────────────────────────────────

export type ManualPdfMeta = {
  title: string;
  description: string;
  updated: string;
};

const dvojmiestne = (n: number) => String(n).padStart(2, "0");

export function generateManualPdfBase64(chapters: ManualChapter[], meta: ManualPdfMeta): string {
  const doc = newDoc("a4");
  doc.setProperties({ title: meta.title, subject: meta.description, author: "eticketo.eu" });
  const s = new Sadzba(doc);

  // Kapitoly od strany 2; titulná strana s obsahom sa dokreslí nakoniec,
  // keď poznáme čísla strán.
  const zaciatky: number[] = [];
  const sekcie: { kapitola: number; title: string; strana: number }[] = [];
  chapters.forEach((c, ci) => {
    s.aktualnaKapitola = c.title;
    s.novaStrana();
    zaciatky.push(s.strana);

    doc.setFontSize(9);
    tucne(doc, `KAPITOLA ${dvojmiestne(ci + 1)}`, ML, s.y + 4, FLAME, { charSpace: 0.6 });
    doc.setFontSize(22);
    const nazov = doc.splitTextToSize(c.title, CW) as string[];
    nazov.forEach((t, i) => tucne(doc, t, ML, s.y + 14 + i * 9, INK));
    s.y += 14 + (nazov.length - 1) * 9 + 5;
    setFill(doc, FLAME);
    doc.rect(ML, s.y, 18, 1.2, "F");
    setFill(doc, LINE);
    doc.rect(ML + 18, s.y + 0.4, CW - 18, 0.4, "F");
    s.y += 9;

    c.lead.forEach((b) => s.blok(b));
    c.sections.forEach((sec) => {
      s.miesto(24); // nadpis nezostane sám na spodku strany
      s.y += 3;
      sekcie.push({ kapitola: ci, title: sec.title, strana: s.strana });
      setFill(doc, FLAME);
      doc.rect(ML, s.y + 0.6, 1.2, 5.6, "F");
      doc.setFontSize(13);
      tucne(doc, sec.title, ML + 4.5, s.y + 5.2, INK);
      s.y += 11;
      sec.blocks.forEach((b) => s.blok(b));
    });
  });

  // Titulná strana je prvá strana, ktorú založil newDoc() — ostala prázdna.
  doc.setPage(1);
  const posun = 0;
  setFill(doc, DARK);
  doc.rect(0, 0, PAGE_W, 118, "F");
  setFill(doc, FLAME);
  doc.rect(0, 118, PAGE_W / 2, 1.8, "F");
  setFill(doc, AMBER);
  doc.rect(PAGE_W / 2, 118, PAGE_W / 2, 1.8, "F");
  const biela = { r: 255, g: 255, b: 255 };
  doc.setFontSize(14);
  tucne(doc, "eticketo.eu", ML, 28, biela);
  doc.setFontSize(9);
  tucne(doc, "MANUÁLY", ML, 62, FLAME, { charSpace: 0.8 });
  doc.setFontSize(30);
  tucne(doc, meta.title, ML, 76, biela);
  doc.setFontSize(11);
  (doc.splitTextToSize(meta.description, 150) as string[]).forEach((t, i) =>
    obycajne(doc, t, ML, 88 + i * 5.6, { r: 200, g: 203, b: 212 }),
  );
  doc.setFontSize(9);
  obycajne(
    doc,
    `${chapters.length} kapitol  ·  ${sekcie.length} sekcií  ·  aktualizované ${meta.updated}`,
    ML,
    108,
    { r: 150, g: 155, b: 170 },
  );

  doc.setFontSize(16);
  tucne(doc, "Obsah", ML, 140, INK);
  let y = 152;
  chapters.forEach((c, ci) => {
    const strana = zaciatky[ci] + posun;
    doc.setFontSize(10);
    tucne(doc, dvojmiestne(ci + 1), ML, y, FLAME);
    doc.setFontSize(11.5);
    tucne(doc, c.title, ML + 10, y, INK);
    obycajne(doc, String(strana), PAGE_W - ML, y, MUTED, { align: "right" });
    // Podnázov: sekcie kapitoly v jednom riadku, skrátené na šírku.
    doc.setFontSize(8);
    const cely = c.sections.map((x) => x.title).join("  ·  ");
    let pod = cely;
    for (let n = cely.length; doc.getTextWidth(pod) > CW - 22 && n > 4; n--) {
      pod = cely.slice(0, n).trimEnd() + "…";
    }
    obycajne(doc, pod, ML + 10, y + 4.6, MUTED);
    doc.link(ML, y - 5, CW, 11, { pageNumber: strana });
    setDraw(doc, LINE);
    doc.setLineWidth(0.15);
    doc.line(ML + 10, y + 7.4, PAGE_W - ML, y + 7.4);
    y += 13;
  });

  // Hlavička a pätka každej strany s textom.
  const spolu = doc.getNumberOfPages();
  for (let p = 2; p <= spolu; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    obycajne(doc, `eticketo.eu  ·  ${meta.title}`, ML, 13, MUTED);
    obycajne(doc, s.kapitolaStrany.get(p - posun) ?? "", PAGE_W - ML, 13, MUTED, {
      align: "right",
    });
    setDraw(doc, LINE);
    doc.setLineWidth(0.2);
    doc.line(ML, 16, PAGE_W - ML, 16);
    doc.line(ML, 281, PAGE_W - ML, 281);
    obycajne(doc, `aktualizované ${meta.updated}`, ML, 286, MUTED);
    obycajne(doc, `${p} / ${spolu}`, PAGE_W - ML, 286, MUTED, { align: "right" });
  }

  // Záložky (outline) — navigácia v čítačke PDF.
  const outline = (
    doc as unknown as {
      outline: { add: (parent: unknown, title: string, o: { pageNumber: number }) => unknown };
    }
  ).outline;
  chapters.forEach((c, ci) => {
    const kap = outline.add(null, `${dvojmiestne(ci + 1)}  ${c.title}`, {
      pageNumber: zaciatky[ci] + posun,
    });
    sekcie
      .filter((x) => x.kapitola === ci)
      .forEach((x) => outline.add(kap, x.title, { pageNumber: x.strana + posun }));
  });

  doc.setPage(1);
  return toBase64(doc);
}
