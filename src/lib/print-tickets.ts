import QRCode from "qrcode";
import { kratkyKod, rozdelMiesto } from "./miesto-vstupenky";
import type { DizajnVstupenky } from "./dizajn-vstupenky";

// Tlač vstupeniek a dokladu z pokladne cez prehliadač, v troch formátoch:
//
//   termo80 — pokladničná termotlačiareň 80 mm: jeden súhrnný doklad so
//             všetkými položkami a vstupenkami (výška strany sa dopočíta),
//   zebra   — štítky 79 × 152 mm na výšku: každá vstupenka na vlastnom štítku,
//   a4      — súhrnný doklad na A4.
//
// Všetky tri sa pripravia naraz do jedného okna, prepínač len vymení obsah,
// takže zmena formátu nič nenačítava znova. Posledná voľba sa pamätá
// v prehliadači (predvolená je termotlačiareň).
//
// Typy sú zámerne štruktúrne, aby sem šlo podať `PosSaleRecord` bez prevodu.

export type PrintableTicket = {
  id: string;
  code: string;
  ticket_type_name: string;
  price: number;
  status: string;
};
export type PrintableSale = {
  id: string;
  receipt_number: string;
  event_title: string;
  created_at?: string;
  payment_method?: string;
  cashier_name?: string;
  items?: { label: string; quantity: number; unit_price: number }[];
  subtotal?: number;
  discount?: number;
  total?: number;
};
export type PrintableEvent = {
  title?: string;
  event_date?: string;
  event_time?: string;
  venue?: string;
  city?: string;
};

export type FormatTlace = "termo80" | "zebra" | "a4";

export const FORMATY_TLACE: { id: FormatTlace; nazov: string }[] = [
  { id: "termo80", nazov: "Termálna 80 mm" },
  { id: "zebra", nazov: "Zebra 79 × 152 mm" },
  { id: "a4", nazov: "A4" },
];

export const KLUC_FORMATU = "eticketo-pos-format-tlace";

export function jeFormat(v: unknown): v is FormatTlace {
  return v === "termo80" || v === "zebra" || v === "a4";
}

/** Uložená voľba, inak termotlačiareň. */
export function nacitajFormat(uloziste?: Pick<Storage, "getItem"> | null): FormatTlace {
  try {
    const v = uloziste?.getItem(KLUC_FORMATU);
    return jeFormat(v) ? v : "termo80";
  } catch {
    return "termo80";
  }
}

const SPOSOB_PLATBY: Record<string, string> = {
  cash: "Hotovosť",
  card: "Karta",
  transfer: "Prevod",
  free: "Zadarmo",
};

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function eur(n: number | undefined): string {
  const v = Number.isFinite(n) ? (n as number) : 0;
  return `${v.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/** `2027-01-14` → `14. 1. 2027`; iný tvar ostane. */
function skDatum(v?: string): string {
  if (!v) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : v;
}

function casPredaja(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" });
}

// QR sa kreslí lokálne ako SVG — platný kód vstupenky nesmie odísť cudzej službe.
// Bez okraja: biely okraj okolo dáva rozloženie, nech má QR presne zadaný rozmer.
function qrSvg(code: string): string {
  let svg = "";
  QRCode.toString(code, { type: "svg", margin: 0, errorCorrectionLevel: "M" }, (err, s) => {
    if (!err) svg = s;
  });
  return svg;
}

type Spolocne = {
  nazov: string;
  datum: string;
  miestoKonania: string;
  dizajn: DizajnVstupenky | null;
};

/** Do `src` ide len https adresa — nič, čo by sa dalo zneužiť v HTML. */
function bezpecnaAdresa(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === "https:" ? escapeHtml(x.toString()) : null;
  } catch {
    return null;
  }
}

/** Logo (alebo meno) organizátora, inak značka eTicketa. */
function znackaHtml(d: DizajnVstupenky | null): string {
  const logo = bezpecnaAdresa(d?.logo);
  const meno = d?.nazov?.trim();
  if (logo)
    return `<span class="znacka-org"><img class="logo" src="${logo}" alt="${escapeHtml(meno ?? "")}"/></span>`;
  if (meno) return `<span class="znacka">${escapeHtml(meno)}</span>`;
  return `<span class="znacka">eticketo.eu</span>`;
}

function textHoreHtml(d: DizajnVstupenky | null): string {
  return d?.textHore ? `<div class="text-hore">${escapeHtml(d.textHore)}</div>` : "";
}

function partneriHtml(d: DizajnVstupenky | null): string {
  const loga = (d?.loga ?? []).map(bezpecnaAdresa).filter(Boolean);
  if (!loga.length) return "";
  return `<div class="partneri">${loga.map((u) => `<img src="${u}" alt=""/>`).join("")}</div>`;
}

function orgInfoHtml(d: DizajnVstupenky | null): string {
  const t = [d?.usporiadatel, d?.textDole].filter(Boolean) as string[];
  return t.length ? `<div class="org-info">${t.map(escapeHtml).join("<br/>")}</div>` : "";
}

function spolocne(
  sale: PrintableSale,
  ev?: PrintableEvent,
  dizajn: DizajnVstupenky | null = null,
): Spolocne {
  const datum = [skDatum(ev?.event_date), ev?.event_time?.slice(0, 5)].filter(Boolean).join(" · ");
  const miestoKonania = [ev?.venue, ev?.city].filter(Boolean).join(", ");
  return { nazov: ev?.title || sale.event_title, datum, miestoKonania, dizajn };
}

/** Typ vstupenky alebo sektor/rad/miesto — rovnaký text pre všetky formáty. */
function popisMiesta(t: PrintableTicket): string {
  const m = rozdelMiesto(t.ticket_type_name);
  if (!m) return escapeHtml(t.ticket_type_name);
  return escapeHtml([m.sektor, `Rad ${m.rad}`, `Miesto ${m.miesto}`].filter(Boolean).join(" · "));
}

const neplatna = (t: PrintableTicket) => t.status !== "valid";

function polozkyDokladu(sale: PrintableSale, tickets: PrintableTicket[]) {
  // Bez rozpisu položiek (staršie záznamy) aspoň vstupenky s cenou.
  return sale.items && sale.items.length
    ? sale.items
    : tickets.map((t) => ({ label: t.ticket_type_name, quantity: 1, unit_price: t.price }));
}

/** Úzky pás: názov na celý riadok, pod ním „1 × cena" a súčet vpravo. */
function polozkyTermo(sale: PrintableSale, tickets: PrintableTicket[]): string {
  return polozkyDokladu(sale, tickets)
    .map(
      (p) =>
        `<tr><td colspan="2" class="pol">${escapeHtml(p.label)}</td></tr>` +
        `<tr class="pod"><td>${p.quantity} × ${eur(p.unit_price)}</td><td class="num">${eur(p.unit_price * p.quantity)}</td></tr>`,
    )
    .join("");
}

function polozkyHtml(sale: PrintableSale, tickets: PrintableTicket[]): string {
  return polozkyDokladu(sale, tickets)
    .map(
      (p) =>
        `<tr><td class="pol">${escapeHtml(p.label)}</td><td class="num">${p.quantity}×</td>` +
        `<td class="num">${eur(p.unit_price)}</td><td class="num">${eur(p.unit_price * p.quantity)}</td></tr>`,
    )
    .join("");
}

function suctyHtml(sale: PrintableSale, tickets: PrintableTicket[]): string {
  const spolu = sale.total ?? tickets.reduce((s, t) => s + t.price, 0);
  const riadky: string[] = [];
  if (sale.discount && sale.discount > 0) {
    riadky.push(`<tr><td>Medzisúčet</td><td class="num">${eur(sale.subtotal)}</td></tr>`);
    riadky.push(`<tr><td>Zľava</td><td class="num">−${eur(sale.discount)}</td></tr>`);
  }
  riadky.push(`<tr class="spolu"><td>Spolu</td><td class="num">${eur(spolu)}</td></tr>`);
  if (sale.payment_method) {
    riadky.push(
      `<tr><td>Platba</td><td class="num">${escapeHtml(SPOSOB_PLATBY[sale.payment_method] ?? sale.payment_method)}</td></tr>`,
    );
  }
  return riadky.join("");
}

function hlavickaDokladu(sale: PrintableSale, s: Spolocne): string {
  const kedy = casPredaja(sale.created_at);
  return `
    <div class="hl-znacka">${znackaHtml(s.dizajn)}</div>
    <div class="doklad-c">Doklad ${escapeHtml(sale.receipt_number)}</div>
    ${kedy ? `<div class="drobne">${escapeHtml(kedy)}${sale.cashier_name ? ` · ${escapeHtml(sale.cashier_name)}` : ""}</div>` : ""}
    <h1>${escapeHtml(s.nazov)}</h1>
    ${s.datum ? `<div class="meta">${escapeHtml(s.datum)}</div>` : ""}
    ${s.miestoKonania ? `<div class="meta">${escapeHtml(s.miestoKonania)}</div>` : ""}
    ${textHoreHtml(s.dizajn)}`;
}

/** Termotlačiareň 80 mm: všetko pod sebou, každá vstupenka s QR. */
function termo80(sale: PrintableSale, tickets: PrintableTicket[], s: Spolocne): string {
  const vstupenky = tickets
    .map(
      (t, i) => `
      <div class="vst">
        <div class="vst-hl"><strong>${i + 1}/${tickets.length} · ${popisMiesta(t)}</strong><span>${eur(t.price)}</span></div>
        ${neplatna(t) ? `<div class="neplatna">NEPLATNÁ</div>` : ""}
        <div class="qr qr30">${qrSvg(t.code)}</div>
        <div class="kod">Kód <strong>${escapeHtml(kratkyKod(t.code))}</strong></div>
        <div class="kod-cely">${escapeHtml(t.code)}</div>
      </div>`,
    )
    .join("");
  return `<article class="termo">
    ${hlavickaDokladu(sale, s)}
    <table class="polozky">${polozkyTermo(sale, tickets)}</table>
    <table class="sucty">${suctyHtml(sale, tickets)}</table>
    ${vstupenky}
    ${partneriHtml(s.dizajn)}
    ${orgInfoHtml(s.dizajn)}
    <div class="pata">Vstup je platný iba s QR kódom.<br/>Ďakujeme a príjemný zážitok!</div>
  </article>`;
}

/** Zebra 79 × 152 mm: jedna vstupenka na štítok. */
function zebra(sale: PrintableSale, tickets: PrintableTicket[], s: Spolocne): string {
  return tickets
    .map(
      (t, i) => `
    <section class="stitok">
      <div class="st-hl">${znackaHtml(s.dizajn)}<span>${i + 1} / ${tickets.length}</span></div>
      <h1 class="nazov2">${escapeHtml(s.nazov)}</h1>
      ${textHoreHtml(s.dizajn)}
      <dl>
        ${s.datum ? `<dt>Dátum a čas</dt><dd>${escapeHtml(s.datum)}</dd>` : ""}
        ${s.miestoKonania ? `<dt>Miesto konania</dt><dd class="dva">${escapeHtml(s.miestoKonania)}</dd>` : ""}
        <dt>${rozdelMiesto(t.ticket_type_name) ? "Miesto" : "Typ vstupenky"}</dt>
        <dd class="dva">${popisMiesta(t)} · ${eur(t.price)}</dd>
      </dl>
      ${neplatna(t) ? `<div class="neplatna">NEPLATNÁ</div>` : ""}
      <div class="qr qr40">${qrSvg(t.code)}</div>
      <div class="st-pata">
        ${partneriHtml(s.dizajn)}
        <div class="kod">Kód vstupenky <strong>${escapeHtml(kratkyKod(t.code))}</strong></div>
        <div class="kod-cely">${escapeHtml(t.code)}</div>
        <div class="kod">Objednávka <strong>${escapeHtml(sale.receipt_number)}</strong></div>
        ${orgInfoHtml(s.dizajn)}
      </div>
    </section>`,
    )
    .join("");
}

/** A4: súhrnný doklad a pod ním vstupenky s QR na vystrihnutie. */
function a4(sale: PrintableSale, tickets: PrintableTicket[], s: Spolocne): string {
  const vstupenky = tickets
    .map(
      (t, i) => `
      <div class="a4-vst">
        <div class="drobne">${i + 1} / ${tickets.length}</div>
        <strong>${popisMiesta(t)}</strong>
        <div>${eur(t.price)}</div>
        ${neplatna(t) ? `<div class="neplatna">NEPLATNÁ</div>` : ""}
        <div class="qr qr35">${qrSvg(t.code)}</div>
        <div class="kod">Kód <strong>${escapeHtml(kratkyKod(t.code))}</strong></div>
      </div>`,
    )
    .join("");
  return `<article class="a4">
    ${hlavickaDokladu(sale, s)}
    <table class="polozky">
      <thead><tr><th>Položka</th><th class="num">Množstvo</th><th class="num">Cena/ks</th><th class="num">Spolu</th></tr></thead>
      <tbody>${polozkyHtml(sale, tickets)}</tbody>
    </table>
    <table class="sucty">${suctyHtml(sale, tickets)}</table>
    <h2>Vstupenky</h2>
    <div class="a4-mriezka">${vstupenky}</div>
    ${partneriHtml(s.dizajn)}
    ${orgInfoHtml(s.dizajn)}
    <div class="pata">Vstup je platný iba s QR kódom. Kopírovaním nevzniká nárok na ďalší vstup.</div>
  </article>`;
}

const STYL = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000;
    font-family: -apple-system, "Segoe UI", Roboto, Inter, Arial, sans-serif; }
  .ovladanie { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
    padding: 10px 12px; background: #f1f1f3; border-bottom: 1px solid #ccc; font-size: 13px; }
  .ovladanie button { font: inherit; font-size: 15px; padding: 10px 16px; border: 1px solid #999; border-radius: 8px; background: #fff; cursor: pointer; }
  .ovladanie button[aria-pressed="true"] { background: #111; color: #fff; border-color: #111; }
  .ovladanie .tlac { margin-left: auto; background: #111; color: #fff; border-color: #111; font-weight: 600; }
  #obsah { margin: 16px auto; }
  .qr svg { display: block; width: 100%; height: 100%; }
  .qr { margin: 0 auto; background: #fff; }
  .qr30 { width: 30mm; height: 30mm; }
  .qr35 { width: 35mm; height: 35mm; }
  .qr40 { width: 40mm; height: 40mm; flex: none; }
  .kod { font-size: 9pt; text-align: center; }
  .kod-cely { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 6pt; text-align: center; word-break: break-all; }
  .neplatna { border: 2px solid #000; text-align: center; font-weight: 800; letter-spacing: .1em; margin: 2mm 0; }
  .znacka { font-weight: 800; letter-spacing: .08em; }
  .logo { display: block; max-height: 12mm; max-width: 40mm; object-fit: contain; }
  .hl-znacka { display: flex; justify-content: center; }
  .text-hore { font-weight: 700; margin-top: 1mm; }
  .partneri { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 2mm 3mm; margin-top: 2mm; }
  .partneri img { max-height: 7mm; max-width: 18mm; object-fit: contain; }
  .org-info { font-size: 6.5pt; line-height: 1.25; margin-top: 1.5mm; }
  .drobne { font-size: 8pt; }
  .num { text-align: right; white-space: nowrap; }
  table { width: 100%; border-collapse: collapse; }

  /* Termotlačiareň: obsah 74 mm, strana 80 mm s okrajom 3 mm. */
  .fmt-termo80 { width: 74mm; }
  .termo { font-size: 9pt; line-height: 1.25; }
  .termo .znacka, .termo .doklad-c, .termo .drobne { text-align: center; }
  .termo .doklad-c { font-weight: 700; }
  .termo h1 { font-size: 12pt; margin: 2mm 0 1mm; text-align: center; }
  .termo .meta, .termo .text-hore, .termo .org-info { text-align: center; }
  .termo .polozky { margin-top: 2mm; border-top: 1px dashed #000; }
  .termo .polozky td { padding: 0; vertical-align: top; }
  .termo .polozky .pol { padding-top: 1.2mm; }
  .termo .polozky .pod td { padding-bottom: 1mm; }
  .termo .sucty { border-top: 1px dashed #000; }
  .termo .sucty .spolu td { font-weight: 800; font-size: 11pt; }
  .termo .vst { border-top: 1px dashed #000; margin-top: 2mm; padding-top: 2mm; break-inside: avoid; }
  .termo .vst-hl { display: flex; justify-content: space-between; gap: 2mm; margin-bottom: 1.5mm; }
  .termo .vst-hl span { white-space: nowrap; }
  .termo .pata { border-top: 1px dashed #000; margin-top: 2mm; padding-top: 2mm; text-align: center; font-size: 8pt; }

  /* Zebra: štítok 79 × 152 mm, vnútri odsadenie 5 mm. Výška o pol milimetra
     menšia, nech zaokrúhlenie v prehliadači nikdy nepretečie na ďalší štítok. */
  .fmt-zebra { width: 79mm; }
  .stitok { width: 79mm; height: calc(152mm - 0.5mm); padding: 5mm; overflow: hidden;
    display: flex; flex-direction: column; gap: 2mm; break-after: page; page-break-after: always; }
  .stitok:last-child { break-after: auto; page-break-after: auto; }
  .st-hl { display: flex; justify-content: space-between; align-items: center; font-size: 8pt; border-bottom: 1px solid #000; padding-bottom: 1.5mm; }
  .stitok .logo { max-height: 8mm; max-width: 34mm; }
  .stitok .text-hore { font-size: 8pt; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 0; }
  .stitok .partneri { margin: 0 0 1mm; gap: 1.5mm 2.5mm; }
  .stitok .partneri img { max-height: 5.5mm; max-width: 14mm; }
  .stitok .org-info { font-size: 5.5pt; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-top: .5mm; }
  .nazov2 { font-size: 14pt; line-height: 1.15; margin: 0; display: -webkit-box; -webkit-line-clamp: 2;
    -webkit-box-orient: vertical; overflow: hidden; }
  .stitok dl { margin: 0; font-size: 9pt; }
  .stitok dt { font-size: 6.5pt; text-transform: uppercase; letter-spacing: .06em; margin-top: 1.2mm; }
  .stitok dd { margin: 0; font-weight: 700; }
  .stitok dd.dva { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .stitok .qr40 { margin: auto; }
  .st-pata { display: flex; flex-direction: column; gap: .8mm; }

  /* A4: okraj strany 14 mm. */
  .fmt-a4 { width: calc(210mm - 28mm); }
  .a4 { font-size: 10pt; line-height: 1.3; }
  .a4 .znacka { font-size: 14pt; }
  .a4 .hl-znacka { justify-content: flex-start; }
  .a4 .logo { max-height: 16mm; max-width: 60mm; }
  .a4 .partneri { justify-content: flex-start; margin-top: 5mm; }
  .a4 .partneri img { max-height: 10mm; max-width: 30mm; }
  .a4 .doklad-c { font-weight: 700; margin-top: 2mm; }
  .a4 h1 { font-size: 18pt; margin: 4mm 0 1mm; }
  .a4 h2 { font-size: 12pt; margin: 6mm 0 2mm; }
  .a4 .polozky { margin-top: 5mm; }
  .a4 .polozky th { text-align: left; border-bottom: 1px solid #000; padding: 1.5mm 0 1.5mm 3mm; font-size: 9pt; }
  .a4 .polozky th:first-child { padding-left: 0; }
  .a4 .polozky th.num { text-align: right; }
  .a4 .polozky td { border-bottom: 1px solid #ccc; padding: 1.5mm 0; }
  .a4 .sucty { width: 70mm; margin: 3mm 0 0 auto; }
  .a4 .sucty td { padding: 1mm 0; }
  .a4 .sucty .spolu td { font-weight: 800; font-size: 12pt; border-top: 1px solid #000; }
  .a4-mriezka { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
  .a4-vst { border: 1px dashed #000; padding: 3mm; text-align: center; break-inside: avoid; font-size: 9pt; }
  .a4-vst .qr35 { margin: 2mm auto; }
  .a4 .pata { margin-top: 6mm; font-size: 8pt; }

  @media screen {
    body { background: #e9e9ec; }
    #obsah { background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
    .fmt-termo80 { padding: 3mm; width: 80mm; }
    .fmt-zebra { background: transparent; box-shadow: none; }
    .fmt-zebra .stitok { background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.2); margin-bottom: 6mm; }
    .fmt-a4 { padding: 14mm; width: 210mm; }
  }
  /* Tlačí sa len doklad / vstupenky: čiernobielo na bielom, bez ovládania. */
  @media print {
    .ovladanie, template { display: none !important; }
    html, body { background: #fff !important; }
    * { color: #000 !important; box-shadow: none !important; }
    img { filter: grayscale(1); }
    #obsah { margin: 0 !important; }
  }
`;

// Skript v okne tlače: prepína formát, nastaví veľkosť strany a pamätá voľbu.
// Pri termotlačiarni sa výška strany dopočíta z obsahu (CSS `80mm auto`
// Chrome nepozná).
function skript(zvoleny: FormatTlace | null, nahlad = false): string {
  return `
(function () {
  var KLUC = ${JSON.stringify(KLUC_FORMATU)};
  var f = ${JSON.stringify(zvoleny)} || "termo80";
  if (!${JSON.stringify(zvoleny)}) {
    try { var u = localStorage.getItem(KLUC); if (u === "termo80" || u === "zebra" || u === "a4") f = u; } catch (e) {}
  }
  function strana() {
    var s = document.getElementById("strana");
    if (f === "zebra") s.textContent = "@page { size: 79mm 152mm; margin: 0; }";
    else if (f === "a4") s.textContent = "@page { size: A4; margin: 14mm; }";
    else {
      var px = document.querySelector("#obsah .termo").getBoundingClientRect().height;
      var mm = Math.ceil(px * 25.4 / 96) + 8;
      s.textContent = "@page { size: 80mm " + Math.max(mm, 40) + "mm; margin: 3mm; }";
    }
  }
  function zobraz(n) {
    f = n;
    try { localStorage.setItem(KLUC, n); } catch (e) {}
    var o = document.getElementById("obsah");
    o.className = "fmt-" + n;
    o.innerHTML = "";
    o.appendChild(document.getElementById("f-" + n).content.cloneNode(true));
    var b = document.querySelectorAll("[data-format]");
    for (var i = 0; i < b.length; i++) b[i].setAttribute("aria-pressed", String(b[i].getAttribute("data-format") === n));
    strana();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-format]");
    if (t) zobraz(t.getAttribute("data-format"));
    if (e.target.closest("[data-akcia=tlac]")) { strana(); window.print(); }
    if (e.target.closest("[data-akcia=zavri]")) window.close();
  });
  window.__zobraz = zobraz;
  zobraz(f);
  if (${JSON.stringify(nahlad)}) return;
  // Okno sa otvorí s výberom formátu (posledná voľba je predvolená) a systémové
  // okno tlače príde až po kliknutí na „Tlačiť“ — nie hneď, inak by si
  // pokladník formát nestihol vybrať. Po tlači sa okno samo zavrie.
  var tlacilo = false;
  window.addEventListener("afterprint", function () { if (tlacilo) setTimeout(function () { window.close(); }, 200); });
  document.addEventListener("click", function (e) { if (e.target.closest("[data-akcia=tlac]")) tlacilo = true; }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Enter") { tlacilo = true; strana(); window.print(); } if (e.key === "Escape") window.close(); });
  var t = document.querySelector("[data-akcia=tlac]"); if (t) t.focus();
})();
`;
}

/** Celý HTML dokument okna tlače — samostatne, aby sa dal otestovať. */
export function dokumentTlace(
  tickets: PrintableTicket[],
  sale: PrintableSale,
  ev?: PrintableEvent,
  format: FormatTlace | null = null,
  dizajn: DizajnVstupenky | null = null,
  nahlad = false,
): string {
  const s = spolocne(sale, ev, dizajn);
  const tlacidla = FORMATY_TLACE.map(
    (f) =>
      `<button type="button" data-format="${f.id}" aria-pressed="false">${escapeHtml(f.nazov)}</button>`,
  ).join("");
  return `<!doctype html><html lang="sk"><head><meta charset="utf-8"/>
  <title>Doklad ${escapeHtml(sale.receipt_number)}</title>
  <style>${STYL}</style><style id="strana"></style></head><body>
  <div class="ovladanie" role="toolbar" aria-label="Formát tlače"${nahlad ? ' hidden style="display:none"' : ""}>
    <span><b>Vyber formát tlače:</b></span>${tlacidla}
    <button type="button" class="tlac" data-akcia="tlac">Tlačiť</button>
    <button type="button" data-akcia="zavri">Zavrieť</button>
  </div>
  <div id="obsah"></div>
  <template id="f-termo80">${termo80(sale, tickets, s)}</template>
  <template id="f-zebra">${zebra(sale, tickets, s)}</template>
  <template id="f-a4">${a4(sale, tickets, s)}</template>
  <script>${skript(format, nahlad)}</script>
</body></html>`;
}

/**
 * Otvorí okno tlače. S `format` (výber v pokladni) sa vytlačí hneď v ňom
 * a voľba sa zapamätá; bez neho sa vezme posledná uložená.
 *
 * Systémový dialóg tlače prehliadač vynechať nedovolí. Na pokladničnom
 * počítači ho vypne Chrome spustený s `--kiosk-printing` — potom ide tlač
 * rovno na predvolenú tlačiareň.
 */
export function printTickets(
  tickets: PrintableTicket[],
  sale: PrintableSale,
  ev?: PrintableEvent,
  format?: FormatTlace,
  dizajn?: DizajnVstupenky | null | Promise<DizajnVstupenky | null>,
) {
  if (tickets.length === 0) return;
  if (format) ulozFormat(format);
  // Okno sa otvára hneď v kliknutí (inak ho prehliadač zablokuje), dizajn
  // podujatia sa môže ešte načítavať. Keď sa nenačíta, tlačí sa bez neho.
  const w = window.open("", "_blank", "width=900,height=960");
  if (!w) return;
  const zapis = (d: DizajnVstupenky | null) => {
    w.document.open();
    w.document.write(dokumentTlace(tickets, sale, ev, format ?? null, d));
    w.document.close();
  };
  if (dizajn && typeof (dizajn as Promise<unknown>).then === "function") {
    w.document.write("<p style='font-family:sans-serif;padding:16px'>Pripravujem tlač…</p>");
    (dizajn as Promise<DizajnVstupenky | null>).then(zapis, () => zapis(null));
  } else {
    zapis((dizajn as DizajnVstupenky | null | undefined) ?? null);
  }
}

/** Zapamätá formát v prehliadači (posledná voľba je predvolená). */
export function ulozFormat(format: FormatTlace) {
  try {
    localStorage.setItem(KLUC_FORMATU, format);
  } catch {
    // Súkromné okno bez úložiska — voľba sa len nezapamätá.
  }
}
