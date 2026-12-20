// Vstupné stránky pre vyhľadávače: mesto, mesto × kategória, kategória na
// celom Slovensku a miesto konania.
//
// Vzor je GoOut (/sk/bratislava/koncerty/…): ľudia hľadajú „divadlo
// Bratislava“, „koncerty Prievidza“, nie názov konkrétneho podujatia.
// Ticketportal také stránky nemá v HTML vôbec (kategórie skladá JS), GoOut
// ich má, ale na stránkach miest konania podujatia v HTML chýbajú. U nás je
// celý zoznam v HTML zo servera.
//
// Pravidlo proti tenkému obsahu: stránka s jediným podujatím existuje
// (odkazuje na ňu detail), ale je `noindex, follow` a nie je v sitemape.
// Do indexu ide až od MIN_PRE_INDEX podujatí.
import { slugZTextu, cestaPodujatia } from "./adresa-podujatia";
import { kategoriaKluc, nazovKategorie } from "./kategorie";

export const MIN_PRE_INDEX = 2;

/** Čo stránka potrebuje o podujatí (podmnožina EventRecord). */
export type PodujatieLandingu = {
  id: string;
  slug?: string | null;
  title: string;
  category: string;
  city: string;
  venue: string;
  address?: string | null;
  image_url?: string | null;
  event_date: string;
  event_time?: string | null;
  dates?: { event_date: string; event_time?: string | null; status: string }[];
};

/**
 * Mesto bez mestskej časti: „Bratislava - Rača“ → „Bratislava“. Ľudia
 * hľadajú „divadlo Bratislava“, nie „divadlo Bratislava - Rača“; časti
 * by rozbili jedno mesto na päť tenkých stránok.
 */
export function zakladMesta(city: string | null | undefined): string {
  return (city ?? "").split(/\s+[-–]\s+/)[0].trim();
}

export function klucMesta(city: string | null | undefined): string {
  return slugZTextu(zakladMesta(city));
}

/**
 * Názov miesta konania bez ulice: import z OM niekedy uložil celú adresu
 * („Bratislavské bábkové divadlo, Dunajská 36, Bratislava - Staré mesto“).
 */
export function nazovMiesta(venue: string | null | undefined): string {
  return (venue ?? "").split(",")[0].trim();
}

/** Adresa miesta konania: názov + mesto, aby sa „Dom kultúry“ v dvoch mestách nezlial. */
export function klucMiesta(
  venue: string | null | undefined,
  city: string | null | undefined,
): string {
  const nazov = slugZTextu(nazovMiesta(venue));
  const mesto = slugZTextu(zakladMesta(city));
  // „Dom Kultúry Čadca“ — mesto už je v názve, neopakovať ho.
  return !mesto || nazov.endsWith(mesto) ? nazov : `${nazov}-${mesto}`;
}

// Šiesty pád pre titulky („Divadlo v Bratislave“). Mestá mimo zoznamu dostanú
// tvar s pomlčkou („Divadlo – Vechec“) — radšej neohnuté než zle ohnuté.
const LOKATIV: Record<string, string> = {
  bratislava: "v Bratislave",
  kosice: "v Košiciach",
  presov: "v Prešove",
  zilina: "v Žiline",
  nitra: "v Nitre",
  "banska-bystrica": "v Banskej Bystrici",
  trnava: "v Trnave",
  trencin: "v Trenčíne",
  martin: "v Martine",
  poprad: "v Poprade",
  prievidza: "v Prievidzi",
  zvolen: "vo Zvolene",
  "povazska-bystrica": "v Považskej Bystrici",
  "nove-zamky": "v Nových Zámkoch",
  michalovce: "v Michalovciach",
  "spisska-nova-ves": "v Spišskej Novej Vsi",
  komarno: "v Komárne",
  levice: "v Leviciach",
  humenne: "v Humennom",
  bardejov: "v Bardejove",
  "liptovsky-mikulas": "v Liptovskom Mikuláši",
  ruzomberok: "v Ružomberku",
  piestany: "v Piešťanoch",
  topolcany: "v Topoľčanoch",
  pezinok: "v Pezinku",
  senec: "v Senci",
  malacky: "v Malackách",
  samorin: "v Šamoríne",
  "dunajska-streda": "v Dunajskej Strede",
  "dolny-kubin": "v Dolnom Kubíne",
  "nova-dubnica": "v Novej Dubnici",
  skalica: "v Skalici",
  senica: "v Senici",
  handlova: "v Handlovej",
  "banska-stiavnica": "v Banskej Štiavnici",
};

/** „v Bratislave“, alebo null, keď tvar nepoznáme. */
export function lokativ(mesto: string): string | null {
  return LOKATIV[slugZTextu(mesto)] ?? null;
}

/** „Divadlo v Bratislave“ / „Divadlo – Vechec“. */
export function sMestom(predmet: string, mesto: string): string {
  const v = lokativ(mesto);
  return v ? `${predmet} ${v}` : `${predmet} – ${mesto}`;
}

/** Dátum najbližšieho termínu v predaji (alebo stĺpec podujatia). */
export function najblizsiDatum(e: PodujatieLandingu, dnes: string): string {
  const buduce = (e.dates ?? [])
    .filter((d) => d.status !== "cancelled" && d.event_date >= dnes)
    .map((d) => d.event_date)
    .sort();
  return buduce[0] ?? e.event_date;
}

/** Zoradí podľa najbližšieho termínu. */
export function zorad<T extends PodujatieLandingu>(zoznam: T[], dnes: string): T[] {
  return [...zoznam].sort((a, b) => najblizsiDatum(a, dnes).localeCompare(najblizsiDatum(b, dnes)));
}

/** Rok alebo rozsah rokov („2027“, „2026/2027“) pre titulok. */
export function roky(zoznam: PodujatieLandingu[], dnes: string): string {
  const r = [...new Set(zoznam.map((e) => najblizsiDatum(e, dnes).slice(0, 4)))].sort();
  if (r.length === 0) return dnes.slice(0, 4);
  return r.length === 1 ? r[0] : `${r[0]}/${r[r.length - 1]}`;
}

export type Filter = { mesto?: string; kategoria?: string; miesto?: string };

export function vyfiltruj<T extends PodujatieLandingu>(zoznam: T[], f: Filter): T[] {
  return zoznam.filter(
    (e) =>
      (!f.mesto || klucMesta(e.city) === f.mesto) &&
      (!f.kategoria || kategoriaKluc(e.category) === f.kategoria) &&
      (!f.miesto || klucMiesta(e.venue, e.city) === f.miesto),
  );
}

export type Skupina = { kluc: string; nazov: string; pocet: number };
export type MiestoSkupina = Skupina & { mesto: string; mestoKluc: string; adresa: string | null };

/** Prehľad, z ktorého vzniknú odkazy, sitemapa a „súvisiace“ čipy. */
export function prehlad(zoznam: PodujatieLandingu[]) {
  const mesta = new Map<string, Skupina>();
  const kategorie = new Map<string, Skupina>();
  const mestoKategoria = new Map<string, Skupina & { mesto: string; kategoria: string }>();
  const miesta = new Map<string, MiestoSkupina>();
  for (const e of zoznam) {
    const m = klucMesta(e.city);
    const k = kategoriaKluc(e.category);
    if (m) {
      const x = mesta.get(m) ?? { kluc: m, nazov: zakladMesta(e.city), pocet: 0 };
      x.pocet++;
      mesta.set(m, x);
    }
    if (k) {
      const x = kategorie.get(k) ?? { kluc: k, nazov: nazovKategorie(k), pocet: 0 };
      x.pocet++;
      kategorie.set(k, x);
    }
    if (m && k) {
      const kl = `${m}/${k}`;
      const x = mestoKategoria.get(kl) ?? {
        kluc: kl,
        mesto: m,
        kategoria: k,
        nazov: sMestom(nazovKategorie(k), zakladMesta(e.city)),
        pocet: 0,
      };
      x.pocet++;
      mestoKategoria.set(kl, x);
    }
    const mi = klucMiesta(e.venue, e.city);
    if (e.venue && mi) {
      const x = miesta.get(mi) ?? {
        kluc: mi,
        nazov: nazovMiesta(e.venue),
        mesto: zakladMesta(e.city),
        mestoKluc: m,
        adresa: e.address ?? null,
        pocet: 0,
      };
      x.pocet++;
      if (!x.adresa && e.address) x.adresa = e.address;
      miesta.set(mi, x);
    }
  }
  const podlaPoctu = <S extends Skupina>(a: S, b: S) =>
    b.pocet - a.pocet || a.nazov.localeCompare(b.nazov, "sk");
  return {
    mesta: [...mesta.values()].sort(podlaPoctu),
    kategorie: [...kategorie.values()].sort(podlaPoctu),
    mestoKategoria: [...mestoKategoria.values()].sort(podlaPoctu),
    miesta: [...miesta.values()].sort(podlaPoctu),
  };
}

export type DruhLandingu = "mesto" | "mesto-kategoria" | "kategoria" | "miesto";

export function cestaLandingu(druh: DruhLandingu, f: Filter): string {
  switch (druh) {
    case "mesto":
      return `/vstupenky/${f.mesto}`;
    case "mesto-kategoria":
      return `/vstupenky/${f.mesto}/${f.kategoria}`;
    case "kategoria":
      return `/kategoria/${f.kategoria}`;
    case "miesto":
      return `/miesto/${f.miesto}`;
  }
}

/** Názvy do titulku, nadpisu a omrviniek. */
export type Popisky = { mesto?: string; kategoria?: string; miesto?: string };

export function nadpisLandingu(druh: DruhLandingu, p: Popisky): string {
  switch (druh) {
    case "mesto":
      return sMestom("Podujatia", p.mesto ?? "");
    case "mesto-kategoria":
      return sMestom(p.kategoria ?? "", p.mesto ?? "");
    case "kategoria":
      return `${p.kategoria} na Slovensku`;
    case "miesto":
      return `${p.miesto}, ${p.mesto}`;
  }
}

export function titulokLandingu(druh: DruhLandingu, p: Popisky, rok: string): string {
  const n = nadpisLandingu(druh, p);
  return druh === "miesto"
    ? `${n} – program a vstupenky | eticketo.eu`
    : `${n} – program a vstupenky ${rok} | eticketo.eu`;
}

const pocetPodujati = (n: number) =>
  n === 1 ? "1 podujatie" : n >= 2 && n <= 4 ? `${n} podujatia` : `${n} podujatí`;

function den(datum: string): string {
  const [r, m, d] = datum.split("-");
  return `${Number(d)}. ${Number(m)}. ${r}`;
}

/** Meta popis do 160 znakov: počet, odkedy, prvé názvy, prísľub doručenia. */
export function popisLandingu(
  druh: DruhLandingu,
  p: Popisky,
  zoznam: PodujatieLandingu[],
  dnes: string,
): string {
  const n = zoznam.length;
  const kde =
    druh === "miesto"
      ? `v ${p.miesto} (${p.mesto})`
      : druh === "kategoria"
        ? "na Slovensku"
        : (lokativ(p.mesto ?? "") ?? `– ${p.mesto}`);
  const co = druh === "mesto-kategoria" || druh === "kategoria" ? `${p.kategoria}: ` : "";
  const od = n ? ` od ${den(najblizsiDatum(zoradPrve(zoznam, dnes), dnes))}` : "";
  const zaklad = `${co}${pocetPodujati(n)} ${kde}${od}.`;
  const konec = " Vstupenky online, hneď v e-maile.";
  let nazvy = "";
  for (const e of zorad(zoznam, dnes)) {
    const dalsi = nazvy ? `${nazvy}, ${e.title}` : ` ${e.title}`;
    if ((zaklad + dalsi + "." + konec).length > 160) break;
    nazvy = dalsi;
  }
  const text = `${zaklad}${nazvy ? `${nazvy}.` : ""}${konec}`;
  return text.length <= 160 ? text : `${text.slice(0, 157).trimEnd()}…`;
}

function zoradPrve(zoznam: PodujatieLandingu[], dnes: string): PodujatieLandingu {
  return zorad(zoznam, dnes)[0];
}

/** Úvodný odsek na stránke — skutočný text, nie výplň. */
export function uvodLandingu(
  druh: DruhLandingu,
  p: Popisky,
  zoznam: PodujatieLandingu[],
  dnes: string,
  adresa?: string | null,
): string {
  const n = zoznam.length;
  if (n === 0) return "Momentálne tu nemáme žiadne podujatie v predaji.";
  const zor = zorad(zoznam, dnes);
  const prve = den(najblizsiDatum(zor[0], dnes));
  const posledne = den(najblizsiDatum(zor[zor.length - 1], dnes));
  const obdobie = prve === posledne ? `${prve}` : `od ${prve} do ${posledne}`;
  const miesta = [...new Set(zoznam.map((e) => e.venue).filter(Boolean))];
  if (druh === "miesto") {
    return (
      `${p.miesto}${adresa ? `, ${adresa}` : ""}, ${p.mesto}. ` +
      `V predaji je ${pocetPodujati(n)} (${obdobie}). Vstupenky kúpite online a hneď ich máte v e-maile aj v účte.`
    );
  }
  const kde =
    druh === "kategoria" ? "na Slovensku" : (lokativ(p.mesto ?? "") ?? `v meste ${p.mesto}`);
  const cast = druh === "mesto" ? `Program podujatí ${kde}` : `${p.kategoria} ${kde}`;
  const vMiestach =
    miesta.length > 1
      ? ` v ${miesta.length === 2 ? "dvoch" : miesta.length === 3 ? "troch" : miesta.length === 4 ? "štyroch" : miesta.length} miestach, napríklad ${miesta.slice(0, 3).join(", ")}`
      : miesta.length === 1
        ? ` – ${miesta[0]}`
        : "";
  return `${cast}: ${pocetPodujati(n)} ${obdobie}${vMiestach}. Vstupenky kúpite online a hneď ich máte v e-maile aj v účte.`;
}

/** schema.org pre zoznam: ItemList odkazov na detaily + omrvinky. */
export function strukturovaneUdajeLandingu(
  origin: string,
  cesta: string,
  nadpis: string,
  zoznam: PodujatieLandingu[],
  omrvinky: { nazov: string; cesta: string }[],
  dnes: string,
  miesto?: { nazov: string; mesto: string; adresa: string | null } | null,
) {
  const out: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: nadpis,
      url: `${origin}${cesta}`,
      numberOfItems: zoznam.length,
      itemListElement: zorad(zoznam, dnes).map((e, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${origin}${cestaPodujatia(e)}`,
        name: e.title,
      })),
    },
    strukturovaneOmrvinky(origin, omrvinky),
  ];
  if (miesto) {
    out.push({
      "@context": "https://schema.org",
      "@type": "EventVenue",
      name: miesto.nazov,
      url: `${origin}${cesta}`,
      address: {
        "@type": "PostalAddress",
        ...(miesto.adresa ? { streetAddress: miesto.adresa } : {}),
        addressLocality: miesto.mesto,
        addressCountry: "SK",
      },
    });
  }
  return out;
}

export function strukturovaneOmrvinky(
  origin: string,
  omrvinky: { nazov: string; cesta: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: omrvinky.map((o, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: o.nazov,
      item: `${origin}${o.cesta}`,
    })),
  };
}

/** Omrvinky detailu podujatia: Domov → Mesto → Kategória v meste → podujatie. */
export function omrvinkyPodujatia(
  e: Pick<PodujatieLandingu, "id" | "slug" | "title" | "category" | "city">,
): { nazov: string; cesta: string }[] {
  const m = klucMesta(e.city);
  const k = kategoriaKluc(e.category);
  const mesto = zakladMesta(e.city);
  return [
    { nazov: "Domov", cesta: "/" },
    ...(m ? [{ nazov: mesto, cesta: `/vstupenky/${m}` }] : []),
    ...(m && k
      ? [{ nazov: sMestom(nazovKategorie(k), mesto), cesta: `/vstupenky/${m}/${k}` }]
      : []),
    { nazov: e.title, cesta: cestaPodujatia(e) },
  ];
}

/** Omrvinky vstupnej stránky. */
export function omrvinkyLandingu(
  druh: DruhLandingu,
  f: Filter,
  p: Popisky,
): { nazov: string; cesta: string }[] {
  const domov = { nazov: "Domov", cesta: "/" };
  const mesto = f.mesto && p.mesto ? [{ nazov: p.mesto, cesta: `/vstupenky/${f.mesto}` }] : [];
  switch (druh) {
    case "mesto":
      return [domov, { nazov: "Vstupenky podľa miest", cesta: "/vstupenky" }, ...mesto];
    case "mesto-kategoria":
      return [domov, ...mesto, { nazov: nadpisLandingu(druh, p), cesta: cestaLandingu(druh, f) }];
    case "kategoria":
      return [
        domov,
        { nazov: "Vstupenky podľa miest", cesta: "/vstupenky" },
        { nazov: p.kategoria ?? "", cesta: cestaLandingu(druh, f) },
      ];
    case "miesto":
      return [
        domov,
        ...(p.mesto ? [{ nazov: p.mesto, cesta: `/vstupenky/${klucMesta(p.mesto)}` }] : []),
        { nazov: p.miesto ?? "", cesta: cestaLandingu(druh, f) },
      ];
  }
}

/** Celá hlavička vstupnej stránky pre `head` routy. */
export function hlavickaLandingu(
  d: {
    druh: DruhLandingu;
    filter: Filter;
    popisky: Popisky;
    podujatia: PodujatieLandingu[];
    adresa: string | null;
    dnes: string;
  },
  origin: string,
) {
  const titulok = titulokLandingu(d.druh, d.popisky, roky(d.podujatia, d.dnes));
  const popis = popisLandingu(d.druh, d.popisky, d.podujatia, d.dnes);
  const cesta = cestaLandingu(d.druh, d.filter);
  const kanonicka = `${origin}${cesta}`;
  const index = d.podujatia.length >= MIN_PRE_INDEX;
  const obrazok = d.podujatia.find((e) => e.image_url)?.image_url;
  return {
    meta: [
      { title: titulok },
      { name: "description", content: popis },
      ...(index ? [] : [{ name: "robots", content: "noindex, follow" }]),
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "eticketo.eu" },
      { property: "og:title", content: titulok.replace(" | eticketo.eu", "") },
      { property: "og:description", content: popis },
      { property: "og:url", content: kanonicka },
      ...(obrazok ? [{ property: "og:image", content: obrazok }] : []),
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: kanonicka }],
    scripts: strukturovaneUdajeLandingu(
      origin,
      cesta,
      nadpisLandingu(d.druh, d.popisky),
      d.podujatia,
      omrvinkyLandingu(d.druh, d.filter, d.popisky),
      d.dnes,
      d.druh === "miesto"
        ? { nazov: d.popisky.miesto ?? "", mesto: d.popisky.mesto ?? "", adresa: d.adresa }
        : null,
    ).map((x) => ({ type: "application/ld+json", children: JSON.stringify(x) })),
  };
}
