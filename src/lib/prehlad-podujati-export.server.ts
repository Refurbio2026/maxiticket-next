// Export prehľadu podujatí — Excel pre ďalšiu prácu s číslami, PDF pre
// vedenie a organizátorov, ktorí chcú papier.
//
// Oba exporty berú ten istý `PrehladPodujati`, takže čísla v súbore sú
// presne tie, ktoré človek videl na obrazovke.
import type { jsPDF } from "jspdf";
import {
  DARK,
  INK,
  LINE,
  MUTED,
  brandHeader,
  eur,
  newDoc,
  setDraw,
  setFill,
  setText,
  toBase64,
} from "./pdf-base.server";
import type { PrehladPodujati } from "./prehlad-podujati.server";
import { zostavXlsx, type Bunka } from "./xlsx.server";

const ROZSAH: Record<PrehladPodujati["rozsah"], string> = {
  nadchadzajuce: "Nadchádzajúce podujatia",
  odohrane: "Odohrané podujatia",
  vsetky: "Všetky podujatia",
};

/** 2026-12-07 → 7. 12. 2026 */
export function datumSk(d: string | null | undefined): string {
  if (!d) return "—";
  const [y, m, den] = d.split("-");
  return `${Number(den)}. ${Number(m)}. ${y}`;
}

function terminText(e: PrehladPodujati["podujatia"][number]): string {
  if (e.pocet_terminov > 1) {
    return `${datumSk(e.prvy_termin)} – ${datumSk(e.posledny_termin)} (${e.pocet_terminov} termínov)`;
  }
  return datumSk(e.termin);
}

export function prehladDoExcelu(p: PrehladPodujati): Uint8Array {
  const sOrganizatorom = p.podujatia.some((e) => e.organizer_name);
  const obdobie = `${datumSk(p.od)} – ${datumSk(p.do)}`;

  const hlavicka: Bunka[] = [
    "Podujatie",
    "Termín",
    "Počet termínov",
    "Miesto",
    ...(sOrganizatorom ? ["Organizátor"] : []),
    "Stav",
    "Kapacita",
    "Predané spolu",
    "Obsadenosť",
    "Tržba spolu",
    `Predané (${obdobie})`,
    `Nákupy (${obdobie})`,
    `Tržba (${obdobie})`,
    `Zobrazenia (${obdobie})`,
    "Konverzia",
  ];
  const riadky: Bunka[][] = [hlavicka];
  for (const e of p.podujatia) {
    riadky.push([
      e.title,
      e.termin ?? "",
      { v: e.pocet_terminov, f: "cele" },
      [e.venue, e.city].filter(Boolean).join(", "),
      ...(sOrganizatorom ? [e.organizer_name ?? ""] : []),
      e.status === "published" ? "V predaji" : e.status === "cancelled" ? "Zrušené" : "Koncept",
      e.kapacita === null ? "bez limitu" : { v: e.kapacita, f: "cele" },
      { v: e.predane, f: "cele" },
      e.obsadenost === null ? "" : { v: Math.round(e.obsadenost * 1000) / 1000, f: "percento" },
      { v: e.trzba, f: "eur" },
      { v: e.obdobie.predane, f: "cele" },
      { v: e.obdobie.objednavky, f: "cele" },
      { v: e.obdobie.trzba, f: "eur" },
      { v: e.obdobie.zobrazenia, f: "cele" },
      e.obdobie.konverzia === null
        ? ""
        : { v: Math.round(e.obdobie.konverzia * 10000) / 10000, f: "percento" },
    ]);
  }
  const prazdne = sOrganizatorom ? 6 : 5;
  riadky.push([
    "Spolu",
    ...Array(prazdne).fill(""),
    { v: p.spolu.predane, f: "tucneCele" },
    "",
    { v: p.spolu.trzba, f: "tucneEur" },
    { v: p.spolu.obdobie.predane, f: "tucneCele" },
    { v: p.spolu.obdobie.objednavky, f: "tucneCele" },
    { v: p.spolu.obdobie.trzba, f: "tucneEur" },
    { v: p.spolu.obdobie.zobrazenia, f: "tucneCele" },
    p.spolu.obdobie.konverzia === null
      ? ""
      : { v: Math.round(p.spolu.obdobie.konverzia * 10000) / 10000, f: "percento" },
  ]);

  // Po dňoch: jeden riadok na podujatie a deň, aby sa to dalo filtrovať
  // a dať do kontingenčnej tabuľky.
  const dni: Bunka[][] = [["Deň", "Podujatie", "Vstupenky", "Nákupy", "Tržba", "Zobrazenia"]];
  const nazvy = new Map(p.podujatia.map((e) => [e.id, e.title]));
  const vsetky = p.podujatia
    .flatMap((e) => e.dni.map((d) => ({ ...d, nazov: nazvy.get(e.id) ?? "" })))
    .sort((a, b) => a.d.localeCompare(b.d) || a.nazov.localeCompare(b.nazov, "sk"));
  for (const d of vsetky) {
    dni.push([
      d.d,
      d.nazov,
      { v: d.v, f: "cele" },
      { v: d.n, f: "cele" },
      { v: d.t, f: "eur" },
      { v: d.z, f: "cele" },
    ]);
  }

  return zostavXlsx([
    {
      nazov: "Podujatia",
      hlavicka: true,
      riadky,
      sirky: [
        40,
        12,
        10,
        30,
        ...(sOrganizatorom ? [26] : []),
        11,
        10,
        12,
        11,
        14,
        16,
        14,
        16,
        16,
        11,
      ],
    },
    { nazov: "Po dňoch", hlavicka: true, riadky: dni, sirky: [12, 40, 11, 10, 14, 12] },
  ]);
}

function pct(x: number): string {
  return `${(x * 100).toLocaleString("sk-SK", { maximumFractionDigits: 1 })} %`;
}

/** Text skrátený tak, aby sa zmestil do šírky (mm), s trojbodkou. */
function skrat(doc: jsPDF, text: string, sirka: number): string {
  if (doc.getTextWidth(text) <= sirka) return text;
  let t = text;
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > sirka) t = t.slice(0, -1);
  return `${t}…`;
}

export function prehladDoPdf(p: PrehladPodujati, now = new Date()): string {
  const doc = newDoc("a4", "landscape");
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const obdobie = `${datumSk(p.od)} – ${datumSk(p.do)}`;
  const vytvorene = now.toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" });

  const sOrg = p.podujatia.some((e) => e.organizer_name);
  // Stĺpce: [nadpis, šírka mm, zarovnanie]
  const stlpce: [string, number, "left" | "right"][] = [
    ["Podujatie", sOrg ? 52 : 80, "left"],
    ["Termín", sOrg ? 38 : 40, "left"],
    ...(sOrg ? ([["Organizátor", 30, "left"]] as [string, number, "left"][]) : []),
    ["Kapacita", 18, "right"],
    ["Predané", 18, "right"],
    ["Obsad.", 15, "right"],
    ["Tržba spolu", 26, "right"],
    ["Predané v obd.", 20, "right"],
    ["Tržba v obd.", 26, "right"],
    ["Zobr.", 14, "right"],
    ["Konv.", 12, "right"],
  ];
  // Šírka strany na ležato je 297 mm, s okrajmi 269 mm — súčet stĺpcov sa musí zmestiť.
  const x0 = 14;

  const hlavickaTabulky = (y: number): number => {
    setFill(doc, { r: 241, g: 241, b: 244 });
    doc.rect(x0, y - 4.5, pageW - 28, 7, "F");
    doc.setFontSize(8);
    setText(doc, DARK);
    let x = x0 + 1.5;
    for (const [n, w, a] of stlpce) {
      doc.text(n, a === "right" ? x + w - 3 : x, y, { align: a });
      x += w;
    }
    setText(doc, INK);
    return y + 7;
  };

  let y = brandHeader(doc, {
    title: `Prehľad predaja — ${ROZSAH[p.rozsah]}`,
    right: obdobie,
    subtitle: `Vytvorené ${vytvorene}`,
  });

  // Súhrn
  doc.setFontSize(9);
  setText(doc, MUTED);
  const suhrn = [
    `Podujatí: ${p.spolu.podujatia}`,
    `Predané vstupenky spolu: ${p.spolu.predane.toLocaleString("sk-SK")}`,
    `Tržba spolu: ${eur(p.spolu.trzba)}`,
    `V období: ${p.spolu.obdobie.predane.toLocaleString("sk-SK")} vstupeniek, ${p.spolu.obdobie.objednavky} nákupov, ${eur(p.spolu.obdobie.trzba)}`,
    `Zobrazenia: ${p.spolu.obdobie.zobrazenia.toLocaleString("sk-SK")}${p.spolu.obdobie.konverzia === null ? "" : ` (konverzia ${pct(p.spolu.obdobie.konverzia)})`}`,
  ];
  doc.text(suhrn.slice(0, 3).join("   ·   "), x0, y - 6);
  doc.text(suhrn.slice(3).join("   ·   "), x0, y - 1);
  setText(doc, INK);
  y = hlavickaTabulky(y + 7);

  doc.setFontSize(8.5);
  for (const e of p.podujatia) {
    if (y > pageH - 18) {
      doc.addPage();
      y = hlavickaTabulky(20);
      doc.setFontSize(8.5);
    }
    const bunky = [
      e.title,
      terminText(e),
      ...(sOrg ? [e.organizer_name ?? "—"] : []),
      e.kapacita === null ? "bez limitu" : e.kapacita.toLocaleString("sk-SK"),
      e.predane.toLocaleString("sk-SK"),
      e.obsadenost === null ? "—" : `${Math.round(e.obsadenost * 100)} %`,
      eur(e.trzba),
      e.obdobie.predane.toLocaleString("sk-SK"),
      eur(e.obdobie.trzba),
      e.obdobie.zobrazenia.toLocaleString("sk-SK"),
      e.obdobie.konverzia === null ? "—" : pct(e.obdobie.konverzia),
    ];
    let x = x0 + 1.5;
    bunky.forEach((b, i) => {
      const [, w, a] = stlpce[i];
      const t = skrat(doc, b, w - 3);
      doc.text(t, a === "right" ? x + w - 3 : x, y, { align: a });
      x += w;
    });
    setDraw(doc, LINE);
    doc.line(x0, y + 2, pageW - 14, y + 2);
    y += 6.5;
  }

  if (p.podujatia.length === 0) {
    setText(doc, MUTED);
    doc.text("V tomto výbere nie sú žiadne podujatia.", x0 + 1.5, y);
    setText(doc, INK);
  }

  // Číslovanie strán
  const strany = doc.getNumberOfPages();
  for (let i = 1; i <= strany; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    setText(doc, MUTED);
    doc.text(
      "Tržba = zaplatené objednávky po odpočítaní refundácií. Vstupenky bez refundovaných.",
      x0,
      pageH - 8,
    );
    doc.text(`${i} / ${strany}`, pageW - 14, pageH - 8, { align: "right" });
  }

  return toBase64(doc);
}
