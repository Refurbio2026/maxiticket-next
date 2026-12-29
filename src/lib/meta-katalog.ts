// Dátový feed pre Meta katalóg (Commerce Manager) — dynamické a karuselové
// reklamy na Facebooku a Instagrame.
//
// Čistá logika: z podujatí v predaji poskladá položky a RSS 2.0 s menným
// priestorom `g:`, ktorý Meta pre katalógy produktov prijíma.
//
// PRAVIDLÁ:
// - `g:id` = id podujatia, ten istý, ktorý posiela Meta Pixel v `content_ids`
//   (ViewContent, AddToCart, InitiateCheckout) — inak by sa reklama
//   s návštevou nespárovala,
// - len zverejnené podujatia s budúcim termínom (vyberá ich `listEvents`),
//   zrušené, nezverejnené a odohrané v feede nie sú,
// - žiadne osobné údaje — len to, čo je aj na verejnej stránke podujatia.
import type { EventRecord } from "./events.functions";
import { cestaPodujatia } from "./adresa-podujatia";

export type PolozkaKatalogu = {
  id: string;
  title: string;
  description: string;
  link: string;
  image_link: string;
  availability: "in stock" | "out of stock";
  price: string;
  brand: string;
  product_type: string;
  /** Kategória podujatia v tvare z číselníka (Koncert, Divadlo…). */
  custom_label_0: string;
  /** Žáner (podujatia, inak účinkujúcich); prázdne = nevyplnený. */
  custom_label_1: string;
  /** Mesto bez mestskej časti („Bratislava - Rača" → „Bratislava"). */
  custom_label_2: string;
  /** Kraj / región miesta konania; prázdne = nezistený. */
  custom_label_3: string;
  /** Krajina miesta konania; prázdne = nezistená. */
  custom_label_4: string;
};

/** Údaje pre štítky, ktoré `listEvents` nevracia (miesto konania, účinkujúci). */
export type DoplnokKatalogu = {
  /** Žánre účinkujúcich podujatia. */
  zanreUcinkujucich?: string[];
  kraj?: string | null;
  krajina?: string | null;
};

/**
 * Kategória v tvare z číselníka — „divadlo" aj „Divadlo" musia skončiť
 * v tej istej produktovej skupine. Mimo číselníka ostane, ako je.
 */
export function jednotnaKategoria(k: string | null | undefined, ciselnik: string[]): string {
  const c = cistyText(k, 100);
  if (!c) return "";
  const n = c.toLocaleLowerCase("sk");
  return ciselnik.find((x) => x.toLocaleLowerCase("sk") === n) ?? c;
}

/** Mesto bez mestskej časti: „Bratislava - Rača", „Košice – Juh" → „Bratislava", „Košice". */
export function hlavneMesto(m: string | null | undefined): string {
  return cistyText(m, 100)
    .split(/\s+[-–—]\s+/)[0]
    .trim();
}

/**
 * Žáner podujatia; keď nie je vyplnený, najčastejší žáner jeho účinkujúcich
 * (pri zhode prvý podľa abecedy, nech sa štítok medzi stiahnutiami nemení).
 */
export function zanerPodujatia(
  vlastny: string | null | undefined,
  ucinkujuci: string[] = [],
): string {
  const v = cistyText(vlastny, 100);
  if (v) return v;
  const pocty = new Map<string, number>();
  for (const z of ucinkujuci.map((x) => cistyText(x, 100)).filter(Boolean)) {
    pocty.set(z, (pocty.get(z) ?? 0) + 1);
  }
  return (
    [...pocty.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "sk"))[0]?.[0] ?? ""
  );
}

function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Text bez značiek a zalomení, skrátený na `max` znakov (Meta: popis do 9 999). */
export function cistyText(t: string | undefined | null, max: number): string {
  const s = (t ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_`>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Budúce termíny, ktoré nie sú zrušené, zoradené od najbližšieho. */
function buduce(e: EventRecord, dnes: string) {
  return (e.dates ?? [])
    .filter((d) => d.event_date >= dnes && d.status !== "cancelled")
    .sort((a, b) =>
      `${a.event_date} ${a.event_time ?? ""}`.localeCompare(
        `${b.event_date} ${b.event_time ?? ""}`,
      ),
    );
}

/**
 * Najnižšia cena vstupenky v mene podujatia. Typy vstupeniek majú prednosť
 * pred základnou cenou podujatia; podujatie zadarmo má cenu 0.
 */
export function najnizsiaCena(e: EventRecord): number {
  const ceny = (e.tickets ?? []).map((t) => Number(t.price)).filter((p) => p > 0);
  if (ceny.length) return Math.min(...ceny);
  return Number(e.base_price ?? 0) > 0 ? Number(e.base_price) : 0;
}

function datumSk(d: string, cas?: string): string {
  const [y, m, den] = d.split("-").map(Number);
  const c = (cas ?? "").slice(0, 5);
  return `${den}. ${m}. ${y}${c ? ` ${c}` : ""}`;
}

/**
 * Položky katalógu. Podujatie bez budúceho termínu sa vynechá; bez vlastného
 * obrázka dostane `nahradnyObrazok` (Meta položku bez obrázka odmietne).
 */
export function polozkyKatalogu(
  podujatia: EventRecord[],
  origin: string,
  dnes: string,
  nahradnyObrazok: string,
  doplnky: Map<string, DoplnokKatalogu> = new Map(),
  kategorie: string[] = [],
): PolozkaKatalogu[] {
  const r: PolozkaKatalogu[] = [];
  for (const e of podujatia) {
    if (e.status !== "published") continue;
    const terminy = buduce(e, dnes);
    if (terminy.length === 0) continue;
    const najblizsi = terminy[0];
    const doplnok = doplnky.get(e.id) ?? {};
    // Online sa predáva len termín `on_sale`; vypredaný alebo „iba na
    // pokladni" sa v reklame nesmie tváriť ako dostupný.
    const dostupne = terminy.some((d) => d.status === "on_sale");
    const mena = (e.currency || "EUR").toUpperCase();
    const miesto = [e.venue, e.city].filter(Boolean).join(", ");
    const zaklad = `Termín: ${datumSk(najblizsi.event_date, najblizsi.event_time)}${
      terminy.length > 1 ? ` (a ďalšie termíny: ${terminy.length - 1})` : ""
    }${miesto ? ` · Miesto: ${miesto}` : ""}.`;
    const popis = cistyText(e.description, 4800);
    r.push({
      id: e.id,
      title: cistyText(e.title, 150),
      description: popis ? `${zaklad} ${popis}` : zaklad,
      link: `${origin}${cestaPodujatia(e)}`,
      image_link: e.image_url && /^https:\/\//.test(e.image_url) ? e.image_url : nahradnyObrazok,
      availability: dostupne ? "in stock" : "out of stock",
      price: `${najnizsiaCena(e).toFixed(2)} ${mena}`,
      brand: "eTicketo",
      product_type: jednotnaKategoria(e.category, kategorie) || "Podujatie",
      custom_label_0: jednotnaKategoria(e.category, kategorie),
      custom_label_1: zanerPodujatia(e.genre, doplnok.zanreUcinkujucich),
      custom_label_2: hlavneMesto(e.city),
      custom_label_3: cistyText(doplnok.kraj, 100),
      custom_label_4: cistyText(doplnok.krajina, 100),
    });
  }
  return r;
}

/** RSS 2.0 s poliami `g:` pre Meta Commerce Manager. */
export function xmlKatalogu(polozky: PolozkaKatalogu[], origin: string): string {
  const pole = (k: string, v: string) => (v ? `      <g:${k}>${xml(v)}</g:${k}>\n` : "");
  const items = polozky
    .map(
      (p) =>
        "    <item>\n" +
        pole("id", p.id) +
        pole("title", p.title) +
        pole("description", p.description) +
        pole("link", p.link) +
        pole("image_link", p.image_link) +
        pole("availability", p.availability) +
        pole("condition", "new") +
        pole("price", p.price) +
        pole("brand", p.brand) +
        pole("product_type", p.product_type) +
        pole("custom_label_0", p.custom_label_0) +
        pole("custom_label_1", p.custom_label_1) +
        pole("custom_label_2", p.custom_label_2) +
        pole("custom_label_3", p.custom_label_3) +
        pole("custom_label_4", p.custom_label_4) +
        "    </item>",
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>eTicketo – podujatia</title>
    <link>${xml(origin)}</link>
    <description>Podujatia v predaji na eticketo.eu</description>
${items}
  </channel>
</rss>
`;
}
