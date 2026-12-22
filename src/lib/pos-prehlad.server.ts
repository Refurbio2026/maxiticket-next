// Načítanie a PDF denného / mesačného prehľadu predaja (pokladňa + online).
// Výpočet je v `pos-prehlad.ts`; tu je len databáza a tlačová podoba.
//
// Číta sa po stranách (`vsetkyStrany`) — mesiac veľkého organizátora má
// pokojne tisíce objednávok a PostgREST by ich ticho orezal na 1000.
import type { jsPDF } from "jspdf";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sZonou } from "@/lib/datum-zona";
import { vsetkyPreHodnoty, vsetkyStrany } from "./db-davky.server";
import { zostavPrehlad, type ObjednavkaPrehladu, type Prehlad } from "./pos-prehlad";
import {
  FONT,
  brandHeader,
  eur,
  newDoc,
  pageFooter,
  setDraw,
  setFill,
  setText,
  toBase64,
  INK,
  LINE,
  MUTED,
} from "./pdf-base.server";

export type ObdobiePrehladu = { druh: "den"; den: string } | { druh: "mesiac"; mesiac: string };

export type VysledokPrehladu = Prehlad & {
  obdobie: ObdobiePrehladu;
  /** Hranice obdobia (ISO), koniec vynechaný. */
  od: string;
  do: string;
  /** Názov organizátora; `null` = všetci (admin). */
  organizator: string | null;
  /** Zaplatené objednávky bez času zaplatenia sa do žiadneho obdobia nedostanú. */
  vytvorene: string;
};

const MESIACE = [
  "január",
  "február",
  "marec",
  "apríl",
  "máj",
  "jún",
  "júl",
  "august",
  "september",
  "október",
  "november",
  "december",
];

export function popisObdobia(o: ObdobiePrehladu): string {
  if (o.druh === "den") {
    const [y, m, d] = o.den.split("-").map(Number);
    return `${d}. ${m}. ${y}`;
  }
  const [y, m] = o.mesiac.split("-").map(Number);
  return `${MESIACE[m - 1]} ${y}`;
}

/** Hranice obdobia v slovenskom čase — „deň“ je deň v Bratislave, nie v UTC. */
export function hraniceObdobia(o: ObdobiePrehladu): { od: string; do: string } {
  if (o.druh === "den") {
    const d = new Date(`${o.den}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    const zajtra = d.toISOString().slice(0, 10);
    return {
      od: new Date(sZonou(o.den, "00:00")).toISOString(),
      do: new Date(sZonou(zajtra, "00:00")).toISOString(),
    };
  }
  const [y, m] = o.mesiac.split("-").map(Number);
  const dalsi = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return {
    od: new Date(sZonou(`${o.mesiac}-01`, "00:00")).toISOString(),
    do: new Date(sZonou(dalsi, "00:00")).toISOString(),
  };
}

const STLPCE = "id, channel, payment_method, status, total_amount, refunded_amount, paid_at";

/** Prehľad za obdobie. `organizerId = null` = všetci organizátori (len admin). */
export async function nacitajPrehlad(
  organizerId: string | null,
  obdobie: ObdobiePrehladu,
): Promise<VysledokPrehladu> {
  const { od, do: doCas } = hraniceObdobia(obdobie);

  type Riadok = ObjednavkaPrehladu;
  let objednavky: Riadok[];
  let organizator: string | null = null;

  if (organizerId) {
    const [podujatia, { data: profil }] = await Promise.all([
      vsetkyStrany<{ id: string }>((a, b) =>
        supabaseAdmin
          .from("events")
          .select("id")
          .eq("organizer_id", organizerId)
          .order("id")
          .range(a, b),
      ),
      supabaseAdmin.from("profiles").select("display_name").eq("id", organizerId).maybeSingle(),
    ]);
    organizator = profil?.display_name ?? null;
    objednavky = await vsetkyPreHodnoty<Riadok, string>(
      podujatia.map((e) => e.id),
      (davka, a, b) =>
        supabaseAdmin
          .from("orders")
          .select(STLPCE)
          .in("event_id", davka)
          .in("status", ["paid", "refunded"])
          .gte("paid_at", od)
          .lt("paid_at", doCas)
          .order("id")
          .range(a, b) as never,
    );
  } else {
    objednavky = await vsetkyStrany<Riadok>(
      (a, b) =>
        supabaseAdmin
          .from("orders")
          .select(STLPCE)
          .in("status", ["paid", "refunded"])
          .gte("paid_at", od)
          .lt("paid_at", doCas)
          .order("id")
          .range(a, b) as never,
    );
  }

  const listky = await vsetkyPreHodnoty<{ order_id: string; refunded_at: string | null }, string>(
    objednavky.map((o) => o.id),
    (davka, a, b) =>
      supabaseAdmin
        .from("tickets")
        .select("order_id, refunded_at")
        .in("order_id", davka)
        .order("id")
        .range(a, b) as never,
  );
  const vstupenky = new Map<string, { vydane: number; platne: number }>();
  for (const t of listky) {
    const v = vstupenky.get(t.order_id) ?? { vydane: 0, platne: 0 };
    v.vydane += 1;
    if (!t.refunded_at) v.platne += 1;
    vstupenky.set(t.order_id, v);
  }

  const prehlad = zostavPrehlad(
    objednavky.map((o) => ({
      ...o,
      total_amount: Number(o.total_amount || 0),
      refunded_amount: o.refunded_amount === null ? null : Number(o.refunded_amount),
    })),
    vstupenky,
    obdobie.druh === "mesiac" ? obdobie.mesiac : undefined,
  );
  return {
    ...prehlad,
    obdobie,
    od,
    do: doCas,
    organizator,
    vytvorene: new Date().toISOString(),
  };
}

// --- PDF (A4) -----------------------------------------------------------

const M = 14;
const W = 210 - 2 * M;

function bunky(
  doc: jsPDF,
  y: number,
  hodnoty: string[],
  sirky: number[],
  opts: { bold?: boolean; size?: number; muted?: boolean } = {},
) {
  doc.setFont(FONT, opts.bold ? "bold" : "normal");
  doc.setFontSize(opts.size ?? 9);
  setText(doc, opts.muted ? MUTED : INK);
  let x = M;
  hodnoty.forEach((h, i) => {
    if (i === 0) doc.text(h, x, y);
    else doc.text(h, x + sirky[i], y, { align: "right" });
    x += sirky[i];
  });
}

export function prehladPdfBase64(p: VysledokPrehladu): string {
  const doc = newDoc("a4");
  const nazov = p.obdobie.druh === "den" ? "Denná uzávierka predaja" : "Mesačná uzávierka predaja";
  let y = brandHeader(doc, {
    title: nazov,
    right: popisObdobia(p.obdobie),
    subtitle: p.organizator ?? "Všetci organizátori",
  });

  // Súhrn podľa druhu predaja.
  const sirky = [62, 18, 20, 20, 24, 18, 20];
  doc.setFont(FONT, "bold");
  doc.setFontSize(11);
  doc.text("Podľa spôsobu predaja", M, y);
  y += 7;
  bunky(doc, y, ["Spôsob", "Obj.", "Vstupenky", "Platné", "Brutto", "Vrátené", "Netto"], sirky, {
    bold: true,
    size: 8,
    muted: true,
  });
  y += 2;
  setDraw(doc, LINE);
  doc.line(M, y, M + W, y);
  y += 5;
  for (const r of p.riadky) {
    bunky(
      doc,
      y,
      [
        r.nazov,
        String(r.objednavky),
        String(r.vstupenky),
        String(r.platne),
        eur(r.brutto),
        r.vratene ? `−${eur(r.vratene)}` : "—",
        eur(r.netto),
      ],
      sirky,
    );
    y += 6.5;
  }
  doc.line(M, y - 3.5, M + W, y - 3.5);
  y += 1.5;
  bunky(
    doc,
    y,
    [
      "Spolu",
      String(p.spolu.objednavky),
      String(p.spolu.vstupenky),
      String(p.spolu.platne),
      eur(p.spolu.brutto),
      p.spolu.vratene ? `−${eur(p.spolu.vratene)}` : "—",
      eur(p.spolu.netto),
    ],
    sirky,
    { bold: true, size: 10 },
  );
  y += 9;

  // Hotovosť do pokladne zvlášť — to je číslo, ktoré sa porovnáva so zásuvkou.
  const hotovost = p.riadky.find((r) => r.druh === "cash");
  setFill(doc, { r: 245, g: 245, b: 247 });
  doc.roundedRect(M, y, W, 12, 2, 2, "F");
  doc.setFont(FONT, "bold");
  doc.setFontSize(10);
  setText(doc, INK);
  doc.text("Hotovosť z pokladne (netto)", M + 4, y + 7.6);
  doc.text(eur(hotovost?.netto ?? 0), M + W - 4, y + 7.6, { align: "right" });
  y += 20;

  // Mesačný rozpis po dňoch.
  if (p.dni.length) {
    doc.setFont(FONT, "bold");
    doc.setFontSize(11);
    doc.text("Po dňoch (netto)", M, y);
    y += 7;
    const s2 = [22, 20, 26, 26, 22, 26, 20, 20];
    const hlavicka = () => {
      bunky(
        doc,
        y,
        ["Deň", "Vstup.", "Hotovosť", "Terminál", "Prevod", "Online", "Zdarma", "Spolu"],
        s2,
        {
          bold: true,
          size: 8,
          muted: true,
        },
      );
      y += 2;
      doc.line(M, y, M + W, y);
      y += 4.5;
    };
    hlavicka();
    for (const d of p.dni) {
      if (y > 268) {
        pageFooter(doc, [
          `Vytvorené ${new Date(p.vytvorene).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" })}`,
        ]);
        doc.addPage();
        y = 20;
        hlavicka();
      }
      const prazdny = d.vstupenky === 0 && d.spolu === 0;
      bunky(
        doc,
        y,
        [
          `${Number(d.den.slice(8))}. ${Number(d.den.slice(5, 7))}.`,
          String(d.vstupenky),
          eur(d.sumy.cash),
          eur(d.sumy.card),
          eur(d.sumy.transfer),
          eur(d.sumy.online),
          eur(d.sumy.free),
          eur(d.spolu),
        ],
        s2,
        { size: 8, muted: prazdny },
      );
      y += 5.2;
    }
  }

  pageFooter(doc, [
    `Obdobie podľa času zaplatenia (slovenský čas). Brutto zahŕňa aj neskôr vrátené objednávky, netto = brutto − vrátené.`,
    `Vytvorené ${new Date(p.vytvorene).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" })} · eticketo.eu`,
  ]);
  return toBase64(doc);
}
