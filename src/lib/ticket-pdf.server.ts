// Generovanie PDF vstupeniek. Beží výhradne na serveri — klient si PDF vyžiada
// cez `ticket-pdf.functions.ts` a dostane hotový base64. Vďaka tomu je výstup
// všade rovnaký (e-mail aj stiahnutie zo stránky) a jspdf sa nemusí posielať
// do prehliadača.
//
// Formát je A6 na výšku (105 × 148 mm), jedna vstupenka na stranu. Hlavička
// nesie logo a akcentovú farbu organizátora, ak ich má nastavené; inak značku
// eTicketa. Rozloženie ide kurzorom zhora a QR sa zmenší len vtedy, keby sa
// obsah inak nezmestil nad pätku.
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
import { cisloObjednavky, kratkyKod, rozdelMiesto } from "@/lib/miesto-vstupenky";

export type PdfTicket = {
  seat_label: string;
  qr_code: string;
  /** Má vstupenka konkrétne miesto (sektor / rad / sedadlo)? Inak ide o státie či typ. */
  has_seat: boolean;
  /** Menná vstupenka: meno držiteľa (prednosť pred menom kupujúceho). */
  holder_name?: string | null;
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
  holder_name?: string | null;
};

type Rgb = { r: number; g: number; b: number };

/** Značka organizátora na vstupenke. Všetko voliteľné — bez nej ide eTicketo. */
export type PdfBranding = {
  /** Meno organizátora do hlavičky. */
  nazov?: string | null;
  /** Akcentová farba `#RRGGBB`. */
  farba?: string | null;
  /** Logo ako data URL (PNG alebo JPEG), už stiahnuté serverom. */
  logo?: { dataUrl: string; format: "PNG" | "JPEG" } | null;
  /** Usporiadateľ, napr. „Usporiadateľ: Divadlo s. r. o., IČO 123, Adresa“. */
  usporiadatel?: string | null;
  /** Doplňujúci text organizátora (kontakt, pokyny), max 300 znakov. */
  info?: string | null;
  /** Text pod názvom podujatia (napr. „Vstup od 18:00“), max 200 znakov. */
  textHore?: string | null;
  /** Logá partnerov (už stiahnuté), kreslia sa v páse nad pätkou. */
  partneri?: { dataUrl: string; format: "PNG" | "JPEG" }[];
};

const RIADOK_ORG = 2.5; // výška riadku drobného písma nad pätkou
const MAX_RIADKOV_ORG = 4;

/** Riadky údajov organizátora nad pätkou (zalomené, najviac 4). */
export function riadkyOrganizatora(doc: jsPDF, znacka: PdfBranding | undefined): string[] {
  const texty = [znacka?.usporiadatel, znacka?.info]
    .map((t) => (t ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (texty.length === 0) return [];
  font(doc, 5.8);
  const riadky = texty.flatMap((t) => doc.splitTextToSize(t, CONTENT_W) as string[]);
  if (riadky.length <= MAX_RIADKOV_ORG) return riadky;
  const orez = riadky.slice(0, MAX_RIADKOV_ORG);
  orez[MAX_RIADKOV_ORG - 1] = orez[MAX_RIADKOV_ORG - 1].replace(/.{0,2}$/, "") + "…";
  return orez;
}

/** Koľko miesta nad pätkou zaberú údaje organizátora (mm). */
function rezervaOrganizatora(riadky: string[]): number {
  return riadky.length ? riadky.length * RIADOK_ORG + 1.5 : 0;
}

const PAS_PARTNEROV = 9; // výška pásu s logami partnerov (mm)
const LOGO_PARTNERA_H = 6.5;

/** Miesto nad pätkou: pás partnerov + údaje organizátora. */
function rezervaPaty(riadky: string[], znacka: PdfBranding | undefined): number {
  return rezervaOrganizatora(riadky) + (znacka?.partneri?.length ? PAS_PARTNEROV : 0);
}

/** Logá partnerov vedľa seba na stred, každé v rovnako širokej bunke. */
function pasPartnerov(doc: jsPDF, znacka: PdfBranding | undefined, horeY: number) {
  const loga = znacka?.partneri ?? [];
  if (!loga.length) return;
  const medzera = 3;
  const bunka = Math.min(22, (CONTENT_W - medzera * (loga.length - 1)) / loga.length);
  const spolu = bunka * loga.length + medzera * (loga.length - 1);
  let x = M + (CONTENT_W - spolu) / 2;
  for (const l of loga) {
    try {
      const v = doc.getImageProperties(l.dataUrl);
      const k = Math.min(LOGO_PARTNERA_H / v.height, bunka / v.width);
      const w = v.width * k;
      const h = v.height * k;
      doc.addImage(l.dataUrl, l.format, x + (bunka - w) / 2, horeY + (PAS_PARTNEROV - h) / 2, w, h);
    } catch {
      // Poškodené logo partnera vstupenku nezhodí.
    }
    x += bunka + medzera;
  }
}

const PAGE_W = 105;
const PAGE_H = 148;
const M = 6; // okraj strany
const CONTENT_W = PAGE_W - 2 * M;
const HEAD_H = 18;
const FOOTER_TOP = PAGE_H - 9; // pätka je ukotvená dole, obsah nad ňu nesmie
const QR_MAX = 40;
const QR_MIN = 30;

/** Výška jedného riadku textu v mm pri danej veľkosti písma (pt). */
const PT = 0.3528;
const LINE_FACTOR = 1.15;
const riadok = (sizePt: number) => sizePt * PT * LINE_FACTOR;

/** `2026-09-16` → `16. 9. 2026`. Iný tvar necháme tak, ako prišiel. */
function skDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(value + "T00:00:00Z").toLocaleDateString("sk-SK", { timeZone: "UTC" });
}

function font(doc: jsPDF, sizePt: number, weight: "normal" | "bold" = "normal") {
  doc.setFont(FONT, weight);
  doc.setFontSize(sizePt);
}

/** `#RRGGBB` → RGB; čokoľvek iné → null. */
export function hexNaRgb(hex: string | null | undefined): Rgb | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? "");
  if (!m) return null;
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

/** Na svetlom podklade tmavé písmo, na tmavom biele (relatívny jas WCAG). */
export function textNaPodklad(c: Rgb): Rgb {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const jas = 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  return jas > 0.45 ? INK : { r: 255, g: 255, b: 255 };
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
  sizes: number[] = [15, 13, 11.5],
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

/** Pás hlavičky: farba organizátora (alebo eTicketo), logo, meno a poradie. */
function hlavicka(doc: jsPDF, index: number, total: number, znacka: PdfBranding | undefined) {
  const akcent = hexNaRgb(znacka?.farba);
  if (akcent) {
    setFill(doc, akcent);
    doc.rect(0, 0, PAGE_W, HEAD_H, "F");
  } else {
    setFill(doc, DARK);
    doc.rect(0, 0, PAGE_W, HEAD_H, "F");
    setFill(doc, FLAME);
    doc.rect(0, HEAD_H - 1.2, PAGE_W / 2, 1.2, "F");
    setFill(doc, AMBER);
    doc.rect(PAGE_W / 2, HEAD_H - 1.2, PAGE_W / 2, 1.2, "F");
  }
  const pismo = akcent ? textNaPodklad(akcent) : { r: 255, g: 255, b: 255 };

  let x = M;
  if (znacka?.logo) {
    try {
      const v = doc.getImageProperties(znacka.logo.dataUrl);
      const maxH = 11;
      const maxW = 28;
      const k = Math.min(maxH / v.height, maxW / v.width);
      const w = v.width * k;
      const h = v.height * k;
      // Logo na bielej podložke — na farebnom páse by sa inak mohlo stratiť.
      setFill(doc, { r: 255, g: 255, b: 255 });
      doc.roundedRect(M - 1, (HEAD_H - h) / 2 - 1, w + 2, h + 2, 1.2, 1.2, "F");
      doc.addImage(znacka.logo.dataUrl, znacka.logo.format, M, (HEAD_H - h) / 2, w, h);
      x = M + w + 4;
    } catch {
      // Poškodený obrázok vstupenku nezhodí — ostane meno.
    }
  }

  doc.setTextColor(pismo.r, pismo.g, pismo.b);
  const vpravo = `${index + 1} / ${total}`;
  font(doc, 7.5);
  const wVpravo = doc.getTextWidth(vpravo);
  const sirka = PAGE_W - M - wVpravo - 3 - x;
  font(doc, 11, "bold");
  const meno = znacka?.nazov?.trim() || "eticketo.eu";
  doc.text(zalom(doc, meno, sirka, 1), x, 8.2);
  font(doc, 6.5);
  doc.text("VSTUPENKA", x, 12.6);
  font(doc, 7.5);
  doc.text(vpravo, PAGE_W - M, 8.2, { align: "right" });
  setText(doc, INK);
}

/** Popis malými písmenami a hodnota pod ním; vráti výšku. */
function udaj(
  doc: jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  w: number,
  lines: number,
  draw: boolean,
): number {
  font(doc, 6);
  setText(doc, MUTED);
  let h = blok(doc, [label.toUpperCase()], x, y, 6, { draw });
  h += 0.6;
  font(doc, 9.5, "bold");
  setText(doc, INK);
  h += blok(doc, zalom(doc, value, w, lines), x, y + h, 9.5, { draw });
  return h;
}

export type Vstupenka = {
  index: number;
  total: number;
  event: PdfEventInfo | null;
  seatLabel: string;
  hasSeat: boolean;
  qrCode: string;
  orderId: string;
  holder: string | null;
  extra?: [string, string][];
  stamp?: string | null;
};

/** Obsah pod hlavičkou; vráti spodok obsahu. `qr` je veľkosť QR v mm. */
function telo(
  doc: jsPDF,
  v: Vstupenka,
  qr: number,
  draw: boolean,
  dataUrl: string | null,
  znacka?: PdfBranding,
): number {
  let y = HEAD_H + 4.5;
  const title = v.event?.title ?? "Podujatie";
  const nazov = zalomNazov(doc, title, CONTENT_W);
  font(doc, nazov.size, "bold");
  setText(doc, INK);
  y += blok(doc, nazov.lines, M, y, nazov.size, { draw });
  y += 1.8;

  if (v.event) {
    const datum = [skDate(v.event.event_date), v.event.event_time].filter(Boolean).join(" · ");
    font(doc, 9.5, "bold");
    setText(doc, INK);
    y += blok(doc, zalom(doc, datum, CONTENT_W, 1), M, y, 9.5, { draw });
    y += 0.6;
    const miesto = [v.event.venue, v.event.city].filter(Boolean).join(", ");
    if (miesto) {
      font(doc, 8);
      setText(doc, MUTED);
      y += blok(doc, zalom(doc, miesto, CONTENT_W, 2), M, y, 8, { draw });
    }
  }
  const textHore = (znacka?.textHore ?? "").replace(/\s+/g, " ").trim();
  if (textHore) {
    y += 1.2;
    font(doc, 8, "bold");
    setText(doc, hexNaRgb(znacka?.farba) ?? INK);
    y += blok(doc, zalom(doc, textHore, CONTENT_W, 2), M, y, 8, { draw });
    setText(doc, INK);
  }
  y += 2.2;
  if (draw) {
    setDraw(doc, LINE);
    doc.line(M, y, PAGE_W - M, y);
  }
  y += 2.2;

  // Sektor / rad / miesto vedľa seba, inak typ vstupenky na celú šírku.
  const m = v.hasSeat ? rozdelMiesto(v.seatLabel) : null;
  if (m) {
    const gap = 3;
    const wRad = 14;
    const wMiesto = 16;
    const wSektor = CONTENT_W - wRad - wMiesto - 2 * gap;
    const h = Math.max(
      m.sektor ? udaj(doc, "Sektor", m.sektor, M, y, wSektor, 2, draw) : 0,
      udaj(doc, "Rad", m.rad, M + wSektor + gap, y, wRad, 1, draw),
      udaj(doc, "Miesto", m.miesto, M + wSektor + gap + wRad + gap, y, wMiesto, 1, draw),
    );
    y += h + 2;
  } else {
    y += udaj(doc, v.hasSeat ? "Miesto" : "Typ vstupenky", v.seatLabel, M, y, CONTENT_W, 2, draw);
    y += 2;
  }
  if (v.holder) {
    y += udaj(doc, "Držiteľ", v.holder, M, y, CONTENT_W, 1, draw);
    y += 2;
  }
  for (const [label, value] of v.extra ?? []) {
    y += udaj(doc, label, value, M, y, CONTENT_W, 1, draw);
    y += 2;
  }

  // QR na stred, pod ním krátky kód a objednávka.
  y += 0.5;
  const qrX = (PAGE_W - qr) / 2;
  if (draw) {
    if (dataUrl) {
      doc.addImage(dataUrl, "PNG", qrX, y, qr, qr);
    } else {
      setDraw(doc, LINE);
      doc.rect(qrX, y, qr, qr, "S");
      font(doc, 8);
      doc.text("QR kód", PAGE_W / 2, y + qr / 2, { align: "center" });
    }
  }
  y += qr + 1.8;
  font(doc, 9, "bold");
  setText(doc, INK);
  const kod = kratkyKod(v.qrCode);
  y += blok(doc, [kod ? `Kód vstupenky ${kod}` : "Kód vstupenky"], PAGE_W / 2, y, 9, {
    draw,
    align: "center",
  });
  font(doc, 7);
  setText(doc, MUTED);
  y += blok(doc, [`Objednávka ${cisloObjednavky(v.orderId)}`], PAGE_W / 2, y, 7, {
    draw,
    align: "center",
  });

  if (v.stamp) {
    y += 1.2;
    font(doc, 9, "bold");
    setText(doc, DANGER);
    y += blok(doc, zalom(doc, v.stamp, CONTENT_W, 1), PAGE_W / 2, y, 9, {
      draw,
      align: "center",
    });
  }
  return y;
}

function patka(doc: jsPDF, riadkyOrg: string[] = [], znacka?: PdfBranding) {
  if (znacka?.partneri?.length) {
    pasPartnerov(doc, znacka, FOOTER_TOP - rezervaPaty(riadkyOrg, znacka));
  }
  if (riadkyOrg.length) {
    font(doc, 5.8);
    setText(doc, MUTED);
    const zaciatok = FOOTER_TOP - rezervaOrganizatora(riadkyOrg) + 2;
    riadkyOrg.forEach((t, i) => doc.text(t, M, zaciatok + i * RIADOK_ORG));
  }
  setDraw(doc, LINE);
  doc.line(M, FOOTER_TOP, PAGE_W - M, FOOTER_TOP);
  font(doc, 5.8);
  setText(doc, MUTED);
  doc.text("Vstup je platný iba s QR kódom. Vstupenka platí na jeden vstup.", M, FOOTER_TOP + 3);
  doc.text(`Reklamácie: ${PREVADZKOVATEL.email} · www.${PREVADZKOVATEL.web}`, M, FOOTER_TOP + 6);
}

/**
 * Veľkosť QR: 40 mm, kým sa obsah zmestí nad pätku; dlhý názov s dlhým
 * miestom a viacerými údajmi ho zmenšia, najviac na 30 mm. Exportované kvôli
 * testu, že sa nič neprekrýva s pätkou.
 */
export function rozlozStranu(
  doc: jsPDF,
  v: Vstupenka,
  rezerva = 0,
  znacka?: PdfBranding,
): { qr: number; spodok: number; limit: number } {
  const limit = FOOTER_TOP - 2 - rezerva;
  const naplno = telo(doc, v, QR_MAX, false, null, znacka);
  const qr = Math.max(QR_MIN, Math.min(QR_MAX, QR_MAX - (naplno - limit)));
  return { qr, spodok: telo(doc, v, qr, false, null, znacka), limit };
}

async function strana(doc: jsPDF, v: Vstupenka, znacka: PdfBranding | undefined): Promise<void> {
  const dataUrl = await qrPngDataUrl(v.qrCode, 480);
  const riadkyOrg = riadkyOrganizatora(doc, znacka);
  const { qr } = rozlozStranu(doc, v, rezervaPaty(riadkyOrg, znacka), znacka);
  hlavicka(doc, v.index, v.total, znacka);
  telo(doc, v, qr, true, dataUrl, znacka);
  patka(doc, riadkyOrg, znacka);
}

/** Vstupenky jednej objednávky (e-mail aj stiahnutie). Base64 — v takom tvare ich chce aj Resend. */
export async function generateTicketsPdfBase64(opts: {
  orderId: string;
  customerEmail?: string | null;
  customerName?: string | null;
  event: PdfEventInfo | null;
  tickets: PdfTicket[];
  branding?: PdfBranding;
}): Promise<string> {
  const { orderId, event, tickets } = opts;
  const doc = newDoc([PAGE_W, PAGE_H]);
  const holder = opts.customerName?.trim() || null;

  for (let i = 0; i < tickets.length; i++) {
    if (i > 0) doc.addPage([PAGE_W, PAGE_H], "portrait");
    const t = tickets[i];
    await strana(
      doc,
      {
        index: i,
        total: tickets.length,
        event,
        seatLabel: t.seat_label,
        hasSeat: t.has_seat,
        qrCode: t.qr_code,
        orderId,
        holder: t.holder_name?.trim() || holder,
      },
      opts.branding,
    );
  }

  return toBase64(doc);
}

/** Všetky predané vstupenky jedného podujatia — hromadná tlač pre organizátora. */
export async function generateEventTicketsPdfBase64(opts: {
  event: PdfEventInfo;
  tickets: PdfSoldTicket[];
  branding?: PdfBranding;
}): Promise<string> {
  const { event, tickets } = opts;
  const doc = newDoc([PAGE_W, PAGE_H]);

  for (let i = 0; i < tickets.length; i++) {
    if (i > 0) doc.addPage([PAGE_W, PAGE_H], "portrait");
    const t = tickets[i];
    await strana(
      doc,
      {
        index: i,
        total: tickets.length,
        event,
        seatLabel: t.seat_label,
        hasSeat: t.has_seat,
        qrCode: t.qr_code,
        orderId: t.order_id,
        holder: t.holder_name?.trim() || t.customer_name?.trim() || null,
        extra: t.customer_email ? [["E-mail", t.customer_email]] : [],
        stamp: t.used_at ? `POUŽITÁ ${new Date(t.used_at).toLocaleString("sk-SK")}` : null,
      },
      opts.branding,
    );
  }

  return toBase64(doc);
}
