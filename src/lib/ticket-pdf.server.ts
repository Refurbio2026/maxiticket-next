// Generovanie PDF vstupeniek. Beží výhradne na serveri — klient si PDF vyžiada
// cez `ticket-pdf.functions.ts` a dostane hotový base64. Vďaka tomu je výstup
// všade rovnaký (e-mail aj stiahnutie zo stránky) a jspdf sa nemusí posielať
// do prehliadača.
//
// Spoločný základ (font s diakritikou, farby značky, QR) je v `pdf-base.server.ts`.
import type { jsPDF } from "jspdf";
import {
  FONT,
  newDoc,
  qrPngDataUrl,
  toBase64,
  setText,
  setFill,
  setDraw,
  INK,
  MUTED,
  LINE,
  DARK,
  FLAME,
  AMBER,
  DANGER,
} from "./pdf-base.server";
import { PREVADZKOVATEL } from "@/lib/kontakt";

export type PdfTicket = {
  seat_label: string;
  qr_code: string;
  /** Má vstupenka konkrétne miesto (sektor / rad / sedadlo)? Inak ide o státie či typ. */
  has_seat: boolean;
};

export type PdfEventInfo = {
  title: string;
  event_date: string;
  event_time: string;
  venue: string;
  city: string;
};

export type PdfSoldTicket = {
  seat_label: string;
  has_seat: boolean;
  qr_code: string;
  order_id: string;
  customer_name: string | null;
  customer_email: string | null;
  used_at: string | null;
};

const PAGE_W = 210;
const M = 16; // okraj strany
const CONTENT_W = PAGE_W - 2 * M;

/** Výška jedného riadku textu v mm pri danej veľkosti písma (pt). */
const PT = 0.3528;
const LINE_FACTOR = 1.15;
const riadok = (sizePt: number) => sizePt * PT * LINE_FACTOR;

/** Hlavička je hore, ústrižok a pätka sú ukotvené dole — obsah musí byť medzi. */
const HEADER_BOTTOM = 36;
const TEAR_Y = 224;
const CONTENT_LIMIT = TEAR_Y - 6; // nad nápisom „odstrihnúť"
const FOOTER_Y = 272;

/** Ľavá karta s údajmi a pravá s QR. */
const CARD_L_W = 104;
const CARD_GAP = 8;
const CARD_R_X = M + CARD_L_W + CARD_GAP;
const CARD_R_W = PAGE_W - M - CARD_R_X;
const CARD_PAD = 7;
const QR_SIZE = 48;

/** `2026-09-16` → `16. 9. 2026`. Iný tvar necháme tak, ako prišiel. */
function skDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(value + "T00:00:00Z").toLocaleDateString("sk-SK", { timeZone: "UTC" });
}

function font(doc: jsPDF, sizePt: number, weight: "normal" | "bold" = "normal") {
  doc.setFont(FONT, weight);
  doc.setFontSize(sizePt);
}

/**
 * Zalomí text na šírku a oreže na `maxLines` riadkov; posledný dostane „…".
 * Písmo musí byť nastavené vopred — šírka sa meria v ňom.
 */
export function zalom(doc: jsPDF, text: string, width: number, maxLines: number): string[] {
  const lines = (doc.splitTextToSize(text, width) as string[]).map((l) => l.trimEnd());
  if (lines.length <= maxLines) return lines;
  const out = lines.slice(0, maxLines);
  let last = out[maxLines - 1];
  while (last.length > 0 && doc.getTextWidth(last + "…") > width) last = last.slice(0, -1);
  out[maxLines - 1] = last.trimEnd() + "…";
  return out;
}

/** Názov podujatia: najviac 3 riadky, najprv zmenšuje písmo, až potom skracuje. */
export function zalomNazov(
  doc: jsPDF,
  title: string,
  width: number,
  maxLines = 3,
  sizes: number[] = [23, 20, 17],
): { lines: string[]; size: number } {
  for (const size of sizes) {
    font(doc, size, "bold");
    const lines = (doc.splitTextToSize(title, width) as string[]).map((l) => l.trimEnd());
    if (lines.length <= maxLines) return { lines, size };
  }
  const size = sizes[sizes.length - 1];
  font(doc, size, "bold");
  return { lines: zalom(doc, title, width, maxLines), size };
}

/** Text od hornej hrany `yTop`; vráti výšku bloku v mm. */
function blok(
  doc: jsPDF,
  lines: string[],
  x: number,
  yTop: number,
  sizePt: number,
  opts: { draw: boolean; align?: "left" | "center" | "right" },
): number {
  if (opts.draw && lines.length) {
    doc.text(lines, x, yTop, {
      baseline: "top",
      align: opts.align ?? "left",
      lineHeightFactor: LINE_FACTOR,
    });
  }
  return lines.length * riadok(sizePt);
}

/** Tmavý pás s názvom značky a poradím vstupenky. */
function drawHeader(doc: jsPDF, index: number, total: number) {
  setFill(doc, DARK);
  doc.rect(0, 0, PAGE_W, 34, "F");
  setFill(doc, FLAME);
  doc.rect(0, 34, PAGE_W / 2, 2, "F");
  setFill(doc, AMBER);
  doc.rect(PAGE_W / 2, 34, PAGE_W / 2, 2, "F");

  doc.setTextColor(255, 255, 255);
  font(doc, 24, "bold");
  doc.text("eticketo.eu", M, 19);
  font(doc, 9);
  doc.setTextColor(190, 190, 200);
  doc.text("ELEKTRONICKÁ VSTUPENKA", M, 27);
  font(doc, 10);
  doc.setTextColor(255, 255, 255);
  doc.text(`${index + 1} / ${total}`, PAGE_W - M, 19, { align: "right" });
  setText(doc, INK);
}

type Rozlozenie = {
  /** Medzera medzi blokmi v mm. */
  gap: number;
  /** Koľko riadkov smie mať hodnota v karte (dlhý e-mail, názov sedadla). */
  valueLines: number;
};

/**
 * Ľavá karta: riadky „POPIS / hodnota", čiara len medzi nimi. Vráti výšku obsahu
 * (bez vnútorného okraja karty).
 */
function kartaUdajov(
  doc: jsPDF,
  rows: [string, string][],
  x: number,
  yTop: number,
  r: Rozlozenie,
  draw: boolean,
): number {
  const w = CARD_L_W - 2 * CARD_PAD;
  let y = yTop;
  rows.forEach(([label, value], i) => {
    font(doc, 7.5);
    setText(doc, MUTED);
    y += blok(doc, [label.toUpperCase()], x, y, 7.5, { draw });
    y += 1.2;
    font(doc, 11, "bold");
    setText(doc, INK);
    y += blok(doc, zalom(doc, value, w, r.valueLines), x, y, 11, { draw });
    if (i < rows.length - 1) {
      y += 2.5;
      if (draw) {
        setDraw(doc, LINE);
        doc.line(x, y, x + w, y);
      }
      y += 3.5;
    }
  });
  return y - yTop;
}

async function drawTicketBody(
  doc: jsPDF,
  opts: {
    index: number;
    total: number;
    title: string;
    event: PdfEventInfo | null;
    seatLabel: string;
    hasSeat: boolean;
    qrCode: string;
    rows: [string, string][];
    stamp?: string | null;
  },
): Promise<void> {
  const dataUrl = await qrPngDataUrl(opts.qrCode, 500);
  const datum = opts.event ? skDate(opts.event.event_date) : "";

  // Rozloženie sa najprv len zmeria. Keď by obsah zasiahol do ústrižku
  // (dlhý názov + veľa riadkov v karte), postupne sa zúžia medzery a hodnoty.
  const pokusy: Rozlozenie[] = [
    { gap: 8, valueLines: 2 },
    { gap: 6, valueLines: 2 },
    { gap: 5, valueLines: 1 },
  ];
  let r = pokusy[pokusy.length - 1];
  for (const p of pokusy) {
    if (telo(doc, opts, datum, dataUrl, p, false) <= CONTENT_LIMIT) {
      r = p;
      break;
    }
  }

  drawHeader(doc, opts.index, opts.total);
  telo(doc, opts, datum, dataUrl, r, true);
  ustrizok(doc, opts, datum, dataUrl);
  patka(doc);
  doc.setFont(FONT, "normal");
  setText(doc, INK);
}

/** Všetko medzi hlavičkou a ústrižkom. Vráti spodnú hranu obsahu v mm. */
function telo(
  doc: jsPDF,
  opts: Parameters<typeof drawTicketBody>[1],
  datum: string,
  dataUrl: string | null,
  r: Rozlozenie,
  draw: boolean,
): number {
  let y = HEADER_BOTTOM + r.gap;

  // Názov podujatia.
  const nazov = zalomNazov(doc, opts.title, CONTENT_W);
  setText(doc, INK);
  y += blok(doc, nazov.lines, M, y, nazov.size, { draw });

  // Dátum, čas a miesto — zalomené na šírku strany.
  if (opts.event) {
    y += 2.5;
    font(doc, 11);
    setText(doc, MUTED);
    const meta = `${datum} · ${opts.event.event_time} · ${opts.event.venue}, ${opts.event.city}`;
    y += blok(doc, zalom(doc, meta, CONTENT_W, 3), M, y, 11, { draw });
  }
  y += r.gap;

  // Karty: výška podľa obsahu, obe rovnako vysoké.
  const cardTop = y;
  const leftH = kartaUdajov(doc, opts.rows, M + CARD_PAD, cardTop + CARD_PAD, r, false);
  const caption = 3 + riadok(8);
  const rightH = QR_SIZE + caption;
  const cardH = Math.max(leftH, rightH) + 2 * CARD_PAD;
  if (draw) {
    setDraw(doc, LINE);
    doc.roundedRect(M, cardTop, CARD_L_W, cardH, 3, 3, "S");
    doc.roundedRect(CARD_R_X, cardTop, CARD_R_W, cardH, 3, 3, "S");
    // Údaje zarovnané navrch, QR s popisom zvislo na stred karty.
    kartaUdajov(doc, opts.rows, M + CARD_PAD, cardTop + CARD_PAD, r, true);
    const qrTop = cardTop + (cardH - rightH) / 2;
    const qrCx = CARD_R_X + CARD_R_W / 2;
    if (dataUrl) {
      doc.addImage(dataUrl, "PNG", qrCx - QR_SIZE / 2, qrTop, QR_SIZE, QR_SIZE);
    } else {
      setDraw(doc, LINE);
      doc.rect(qrCx - QR_SIZE / 2, qrTop, QR_SIZE, QR_SIZE, "S");
      font(doc, 8);
      doc.text("QR kód", qrCx, qrTop + QR_SIZE / 2, { align: "center" });
    }
    font(doc, 8);
    setText(doc, MUTED);
    blok(doc, ["Naskenuj pri vstupe"], qrCx, qrTop + QR_SIZE + 3, 8, { draw, align: "center" });
  }
  y += cardH;

  // Kód hneď pod kartami, cez celú šírku — v úzkom stĺpci by sa zle prepisoval.
  y += 3;
  font(doc, 7.5);
  setText(doc, MUTED);
  y += blok(doc, [`Kód vstupenky: ${opts.qrCode}`], M, y, 7.5, { draw });

  if (opts.stamp) {
    y += 3;
    font(doc, 14, "bold");
    setText(doc, DANGER);
    y += blok(doc, [opts.stamp], M, y, 14, { draw });
  }
  y += r.gap;

  // Pravidlá.
  const pravidla = [
    "Kód ukáž pri vstupe z mobilu alebo vytlačený — netreba nič tlačiť farebne.",
    opts.hasSeat
      ? "Vstupenka platí na jeden vstup na uvedený termín a sedadlo."
      : "Vstupenka platí na jeden vstup na uvedený termín.",
    "Kód nezdieľaj. Vojde ten, kto ho naskenuje prvý.",
  ];
  const boxTop = y;
  const pad = 6;
  const textW = CONTENT_W - 2 * pad - 4;
  let by = boxTop + pad;
  font(doc, 9, "bold");
  setText(doc, INK);
  by += blok(doc, ["Ako to funguje"], M + pad, by, 9, { draw });
  by += 2;
  font(doc, 9);
  setText(doc, MUTED);
  for (const pr of pravidla) {
    const lines = zalom(doc, pr, textW, 2);
    if (draw) doc.text("•", M + pad, by, { baseline: "top" });
    by += blok(doc, lines, M + pad + 4, by, 9, { draw });
    by += 0.8;
  }
  const boxH = by - boxTop + pad - 0.8;
  if (draw) {
    setDraw(doc, LINE);
    doc.roundedRect(M, boxTop, CONTENT_W, boxH, 3, 3, "S");
  }
  return boxTop + boxH;
}

/** Odtrhávacia časť — to, čo si pri vstupe necháva usporiadateľ. Ukotvená dole. */
function ustrizok(
  doc: jsPDF,
  opts: Parameters<typeof drawTicketBody>[1],
  datum: string,
  dataUrl: string | null,
) {
  setDraw(doc, LINE);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(M, TEAR_Y, PAGE_W - M, TEAR_Y);
  doc.setLineDashPattern([], 0);
  font(doc, 7);
  setText(doc, MUTED);
  doc.text("odstrihnúť", PAGE_W / 2, TEAR_Y - 2, { align: "center" });

  const qr = 26;
  const qrX = PAGE_W - M - qr;
  const w = qrX - M - 6;
  let y = TEAR_Y + 5;
  font(doc, 9, "bold");
  setText(doc, INK);
  y += blok(doc, ["KONTROLNÝ ÚSTRIŽOK"], M, y, 9, { draw: true });
  y += 2;
  font(doc, 13, "bold");
  y += blok(doc, zalom(doc, opts.title, w, 2), M, y, 13, { draw: true });
  y += 1.5;
  if (opts.event) {
    font(doc, 10);
    setText(doc, MUTED);
    y += blok(doc, [`${datum} · ${opts.event.event_time}`], M, y, 10, { draw: true });
    y += 1;
  }
  font(doc, 10);
  setText(doc, INK);
  blok(doc, zalom(doc, opts.seatLabel, w, 1), M, y, 10, { draw: true });
  if (dataUrl) doc.addImage(dataUrl, "PNG", qrX, TEAR_Y + 4, qr, qr);
}

function patka(doc: jsPDF) {
  setDraw(doc, LINE);
  doc.line(M, FOOTER_Y, PAGE_W - M, FOOTER_Y);
  font(doc, 8);
  setText(doc, MUTED);
  doc.text(
    "Vstup je platný iba s QR kódom. Pri vstupe ukáž kód z mobilu alebo vytlačenú vstupenku.",
    M,
    278,
  );
  doc.text("Vstupenka platí na jeden vstup. Kopírovaním nevzniká nárok na ďalší vstup.", M, 282);
  doc.text(`Reklamácie: ${PREVADZKOVATEL.email} · www.${PREVADZKOVATEL.web}`, M, 286);
}

/** Vstupenky jednej objednávky. Base64 — v takom tvare ich chce aj Resend. */
export async function generateTicketsPdfBase64(opts: {
  orderId: string;
  customerEmail?: string | null;
  event: PdfEventInfo | null;
  tickets: PdfTicket[];
}): Promise<string> {
  const { orderId, customerEmail, event, tickets } = opts;
  const doc = newDoc("a4");

  for (let i = 0; i < tickets.length; i++) {
    if (i > 0) doc.addPage();
    const t = tickets[i];
    const rows: [string, string][] = [
      [t.has_seat ? "Sektor / sedadlo" : "Typ vstupenky", t.seat_label],
      ["Objednávka", orderId.slice(0, 8).toUpperCase()],
    ];
    if (customerEmail) rows.push(["Kupujúci", customerEmail]);

    await drawTicketBody(doc, {
      index: i,
      total: tickets.length,
      title: event?.title ?? "Podujatie",
      event,
      seatLabel: t.seat_label,
      hasSeat: t.has_seat,
      qrCode: t.qr_code,
      rows,
    });
  }

  return toBase64(doc);
}

/** Všetky predané vstupenky jedného podujatia — hromadná tlač pre organizátora. */
export async function generateEventTicketsPdfBase64(opts: {
  event: PdfEventInfo;
  tickets: PdfSoldTicket[];
}): Promise<string> {
  const { event, tickets } = opts;
  const doc = newDoc("a4");

  for (let i = 0; i < tickets.length; i++) {
    if (i > 0) doc.addPage();
    const t = tickets[i];
    const rows: [string, string][] = [
      [t.has_seat ? "Sektor / sedadlo" : "Typ vstupenky", t.seat_label],
      ["Objednávka", t.order_id.slice(0, 8).toUpperCase()],
    ];
    if (t.customer_name) rows.push(["Meno", t.customer_name]);
    if (t.customer_email) rows.push(["Email", t.customer_email]);

    await drawTicketBody(doc, {
      index: i,
      total: tickets.length,
      title: event.title,
      event,
      seatLabel: t.seat_label,
      hasSeat: t.has_seat,
      qrCode: t.qr_code,
      rows,
      stamp: t.used_at ? `POUŽITÁ ${new Date(t.used_at).toLocaleString("sk-SK")}` : null,
    });
  }

  return toBase64(doc);
}
