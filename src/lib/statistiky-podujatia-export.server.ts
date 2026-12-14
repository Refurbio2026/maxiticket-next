// Export štatistík jedného podujatia do Excelu a PDF.
//
// Berie ten istý `StatistikyPodujatia`, ktorý vidí človek v okne — ak je
// `nakupy` null (organizátor), v súbore nie je hárok ani tabuľka nákupov
// a žiadne meno zákazníka sa do neho nedostane.
import type { jsPDF } from "jspdf";
import {
  DARK,
  FLAME,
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
import { datumSk } from "./prehlad-podujati-export.server";
import type { StatistikyPodujatia } from "./statistiky-podujatia.server";
import { zostavXlsx, type Bunka } from "./xlsx.server";

export const KANAL: Record<string, string> = { web: "Internet", pos: "Pokladňa" };
export const STAV: Record<string, string> = {
  paid: "Zaplatená",
  refunded: "Vrátená",
  pending: "Čaká na platbu",
  awaiting_payment: "Čaká na platbu",
  expired: "Vypršaná",
  cancelled: "Zrušená",
  failed: "Neúspešná",
};

const cislo = (n: number) => n.toLocaleString("sk-SK");
const pct = (x: number) => `${(x * 100).toLocaleString("sk-SK", { maximumFractionDigits: 1 })} %`;

export function obdobieText(s: Pick<StatistikyPodujatia, "od" | "do">): string {
  if (!s.od && !s.do) return "celé obdobie predaja";
  return `${s.od ? datumSk(s.od) : "začiatok"} – ${s.do ? datumSk(s.do) : "dnes"}`;
}

function casSk(iso: string): string {
  return new Date(iso).toLocaleString("sk-SK", {
    timeZone: "Europe/Bratislava",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function terminyText(s: StatistikyPodujatia): string {
  const t = s.podujatie.terminy.filter((x) => x.stav !== "cancelled");
  if (!t.length) return "bez termínu";
  if (t.length === 1) return `${datumSk(t[0].datum)}${t[0].cas ? ` ${t[0].cas.slice(0, 5)}` : ""}`;
  return `${datumSk(t[0].datum)} – ${datumSk(t[t.length - 1].datum)} (${t.length} termínov)`;
}

function miestoText(s: StatistikyPodujatia): string {
  return [s.podujatie.venue, s.podujatie.city].filter(Boolean).join(", ") || "—";
}

/** Kľúčové čísla ako dvojice [popis, hodnota] — spoločné pre Excel aj PDF. */
function kpi(s: StatistikyPodujatia): [string, string][] {
  const p = s.prehlad;
  return [
    ["Predané vstupenky", cislo(p.predane)],
    ["Tržba", eur(p.trzba)],
    ["Kapacita", p.kapacita === null ? "bez limitu" : cislo(p.kapacita)],
    ["Voľné vstupenky", p.volne === null ? "bez limitu" : cislo(p.volne)],
    ["Obsadenosť", p.obsadenost === null ? "—" : pct(p.obsadenost)],
    ["Objednávky", cislo(p.objednavky)],
    ["Priemerná objednávka", p.priemerna_objednavka === null ? "—" : eur(p.priemerna_objednavka)],
    ["Internet", `${cislo(p.kanaly.web.vstupenky)} ks · ${eur(p.kanaly.web.trzba)}`],
    ["Pokladňa", `${cislo(p.kanaly.pos.vstupenky)} ks · ${eur(p.kanaly.pos.trzba)}`],
    ["Rezervované (nezaplatené)", cislo(p.rezervovane)],
    ["Bezplatné", cislo(p.bezplatne)],
    ["Refundované", cislo(p.refundovane)],
  ];
}

export function statistikyDoExcelu(s: StatistikyPodujatia): Uint8Array {
  const p = s.prehlad;
  const prehlad: Bunka[][] = [
    ["Podujatie", s.podujatie.title],
    ["Termín", terminyText(s)],
    ["Miesto", miestoText(s)],
    ["Obdobie", obdobieText(s)],
    [],
    ["Ukazovateľ", "Hodnota"],
    ["Predané vstupenky", { v: p.predane, f: "cele" }],
    ["Tržba", { v: p.trzba, f: "eur" }],
    ["Kapacita", p.kapacita === null ? "bez limitu" : { v: p.kapacita, f: "cele" }],
    ["Voľné vstupenky", p.volne === null ? "bez limitu" : { v: p.volne, f: "cele" }],
    [
      "Obsadenosť",
      p.obsadenost === null ? "" : { v: Math.round(p.obsadenost * 1000) / 1000, f: "percento" },
    ],
    ["Objednávky", { v: p.objednavky, f: "cele" }],
    [
      "Priemerná objednávka",
      p.priemerna_objednavka === null ? "" : { v: p.priemerna_objednavka, f: "eur" },
    ],
    ["Internet — vstupenky", { v: p.kanaly.web.vstupenky, f: "cele" }],
    ["Internet — tržba", { v: p.kanaly.web.trzba, f: "eur" }],
    ["Pokladňa — vstupenky", { v: p.kanaly.pos.vstupenky, f: "cele" }],
    ["Pokladňa — tržba", { v: p.kanaly.pos.trzba, f: "eur" }],
    ["Rezervované (nezaplatené)", { v: p.rezervovane, f: "cele" }],
    ["Bezplatné", { v: p.bezplatne, f: "cele" }],
    ["Refundované", { v: p.refundovane, f: "cele" }],
  ];

  const vyvoj: Bunka[][] = [["Deň", "Vstupenky", "Tržba", "Vstupenky spolu", "Tržba spolu"]];
  for (const d of s.dni) {
    vyvoj.push([
      d.d,
      { v: d.v, f: "cele" },
      { v: d.t, f: "eur" },
      { v: d.kv, f: "cele" },
      { v: d.kt, f: "eur" },
    ]);
  }

  const poDnoch: Bunka[][] = [
    ["Deň", "Typ predaja", "Kategória", "Sektor", "Typ / zľava", "Vstupenky", "Tržba"],
  ];
  for (const r of s.po_dnoch) {
    poDnoch.push([
      r.d,
      KANAL[r.kanal],
      r.kategoria,
      r.sektor,
      r.typ,
      { v: r.vstupenky, f: "cele" },
      { v: r.trzba, f: "eur" },
    ]);
  }

  const harky = [
    { nazov: "Prehľad", riadky: prehlad, sirky: [28, 44] },
    { nazov: "Vývoj predaja", hlavicka: true, riadky: vyvoj, sirky: [12, 11, 14, 16, 16] },
    {
      nazov: "Predaj po dňoch",
      hlavicka: true,
      riadky: poDnoch,
      sirky: [12, 12, 24, 24, 20, 11, 14],
    },
  ];

  if (s.nakupy) {
    const nakupy: Bunka[][] = [
      [
        "Čas nákupu",
        "Objednávka",
        "Typ predaja",
        "Zákazník",
        "Vstupenky",
        "Suma",
        "Vrátené",
        "Stav",
      ],
    ];
    for (const n of s.nakupy) {
      nakupy.push([
        casSk(n.cas),
        n.cislo,
        KANAL[n.kanal],
        n.zakaznik,
        { v: n.vstupenky, f: "cele" },
        { v: n.suma, f: "eur" },
        n.vratene ? { v: n.vratene, f: "eur" } : "",
        STAV[n.stav] ?? n.stav,
      ]);
    }
    harky.push({
      nazov: "Jednotlivé nákupy",
      hlavicka: true,
      riadky: nakupy,
      sirky: [17, 14, 11, 28, 10, 12, 12, 15],
    });
  }

  return zostavXlsx(harky);
}

function skrat(doc: jsPDF, text: string, sirka: number): string {
  if (doc.getTextWidth(text) <= sirka) return text;
  let t = text;
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > sirka) t = t.slice(0, -1);
  return `${t}…`;
}

type Stlpec = [string, number, "left" | "right"];

export function statistikyDoPdf(s: StatistikyPodujatia, now = new Date()): string {
  const doc = newDoc("a4");
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const x0 = 14;
  const sirka = pageW - 28;

  let y = brandHeader(doc, {
    title: "Štatistiky podujatia",
    right: obdobieText(s),
    subtitle: `Vytvorené ${now.toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" })}`,
  });

  doc.setFontSize(15);
  setText(doc, INK);
  const nazov = doc.splitTextToSize(s.podujatie.title, sirka) as string[];
  doc.text(nazov, x0, y);
  y += nazov.length * 6.5;
  doc.setFontSize(9.5);
  setText(doc, MUTED);
  doc.text(`${terminyText(s)}   ·   ${miestoText(s)}`, x0, y);
  y += 8;

  // Kľúčové čísla v mriežke 4 × 3.
  const k = kpi(s);
  const sw = sirka / 4;
  k.forEach(([popis, hodnota], i) => {
    const x = x0 + (i % 4) * sw;
    const yy = y + Math.floor(i / 4) * 17;
    setFill(doc, { r: 246, g: 246, b: 248 });
    doc.roundedRect(x, yy, sw - 3, 14, 1.5, 1.5, "F");
    doc.setFontSize(7.5);
    setText(doc, MUTED);
    doc.text(popis, x + 3, yy + 5);
    doc.setFontSize(11);
    setText(doc, INK);
    doc.text(skrat(doc, hodnota, sw - 9), x + 3, yy + 11);
  });
  y += Math.ceil(k.length / 4) * 17 + 6;

  const tabulka = (nadpis: string, stlpce: Stlpec[], riadky: string[][], prazdne: string) => {
    const hlavicka = (yy: number) => {
      setFill(doc, { r: 241, g: 241, b: 244 });
      doc.rect(x0, yy - 4.5, sirka, 7, "F");
      doc.setFontSize(7.5);
      setText(doc, DARK);
      let x = x0 + 1.5;
      for (const [n, w, a] of stlpce) {
        doc.text(n, a === "right" ? x + w - 3 : x, yy, { align: a });
        x += w;
      }
      return yy + 7;
    };
    if (y > pageH - 40) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    setText(doc, INK);
    doc.text(nadpis, x0, y);
    setFill(doc, FLAME);
    doc.rect(x0, y + 1.8, 12, 0.8, "F");
    y = hlavicka(y + 9);
    doc.setFontSize(8.5);
    if (!riadky.length) {
      setText(doc, MUTED);
      doc.text(prazdne, x0 + 1.5, y);
      y += 8;
    }
    for (const r of riadky) {
      if (y > pageH - 18) {
        doc.addPage();
        y = hlavicka(20);
        doc.setFontSize(8.5);
      }
      setText(doc, INK);
      let x = x0 + 1.5;
      r.forEach((b, i) => {
        const [, w, a] = stlpce[i];
        doc.text(skrat(doc, b, w - 3), a === "right" ? x + w - 3 : x, y, { align: a });
        x += w;
      });
      setDraw(doc, LINE);
      doc.line(x0, y + 2, x0 + sirka, y + 2);
      y += 6;
    }
    y += 6;
  };

  tabulka(
    "Vývoj predaja",
    [
      ["Deň", 40, "left"],
      ["Vstupenky", 32, "right"],
      ["Tržba", 38, "right"],
      ["Vstupenky spolu", 36, "right"],
      ["Tržba spolu", 36, "right"],
    ],
    s.dni
      .filter((d) => d.v || d.t)
      .map((d) => [datumSk(d.d), cislo(d.v), eur(d.t), cislo(d.kv), eur(d.kt)]),
    "V tomto období sa nepredalo nič.",
  );

  tabulka(
    "Predaj po dňoch",
    [
      ["Deň", 22, "left"],
      ["Predaj", 20, "left"],
      ["Kategória", 38, "left"],
      ["Sektor", 34, "left"],
      ["Typ / zľava", 30, "left"],
      ["Ks", 12, "right"],
      ["Tržba", 26, "right"],
    ],
    s.po_dnoch.map((r) => [
      datumSk(r.d),
      KANAL[r.kanal],
      r.kategoria,
      r.sektor,
      r.typ,
      cislo(r.vstupenky),
      eur(r.trzba),
    ]),
    "V tomto období sa nepredalo nič.",
  );

  if (s.nakupy) {
    tabulka(
      "Jednotlivé nákupy",
      [
        ["Čas", 30, "left"],
        ["Objednávka", 24, "left"],
        ["Predaj", 18, "left"],
        ["Zákazník", 46, "left"],
        ["Ks", 10, "right"],
        ["Suma", 24, "right"],
        ["Stav", 30, "left"],
      ],
      s.nakupy.map((n) => [
        casSk(n.cas),
        n.cislo,
        KANAL[n.kanal],
        n.zakaznik,
        cislo(n.vstupenky),
        eur(n.suma),
        STAV[n.stav] ?? n.stav,
      ]),
      "V tomto období nie sú žiadne nákupy.",
    );
  }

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
