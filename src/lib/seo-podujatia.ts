// SEO údaje stránky podujatia: titulok, popis, kanonická adresa, indexovanie,
// Open Graph a štruktúrované dáta schema.org.
//
// Pravidlá podľa návrhu Stanislavy (Telegram 17. 12. 2026, schválil Tony):
//   titulok  „[Názov] – [Mesto] | eticketo.eu", ~50–70 znakov,
//   popis    jedna veta o termíne/termínoch, do 160 znakov, bez useknutého slova,
//   odohrané podujatie ostáva dostupné, ale s `noindex` a mimo sitemap.
//
// Čisté funkcie bez prístupu k databáze — volá ich `head` oboch ciest
// (`/podujatia/$slug` aj `/events/$id`) a pokrývajú ich testy.
import { omrvinkyPodujatia, strukturovaneOmrvinky } from "./landing";
import { sZonou } from "./datum-zona";
import { viditelnyTermin } from "./stav-terminu";
import { kategoriaKluc } from "./kategorie";
import { cestaPodujatia } from "./adresa-podujatia";

/** Čo z podujatia SEO potrebuje — podmnožina `EventRecord`. */
export type PodujatieSeo = {
  id: string;
  slug?: string;
  title: string;
  category: string;
  city: string;
  venue: string;
  address?: string;
  description?: string;
  image_url?: string;
  status: "draft" | "published" | "cancelled";
  event_date: string;
  event_time: string;
  base_price?: number;
  organizer_name?: string;
  dates?: Array<{ event_date: string; event_time: string; status: string }>;
};

const ZNACKA = "eticketo.eu";
const MAX_TITULOK = 70;
const MAX_POPIS = 160;

/** Dnešný dátum v slovenskom čase (YYYY-MM-DD) — beží na serveri aj v prehliadači. */
export function dnesSk(teraz = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava" }).format(teraz);
}

/**
 * Budúce termíny, ktoré verejnosť vidí — aj vypredané, pripravované a tie,
 * ktoré sa predávajú len na pokladni. Zrušené nie. Zoradené.
 */
export function buduceTerminy(e: PodujatieSeo, dnes: string) {
  return (e.dates ?? [])
    .filter((d) => viditelnyTermin(d.status) && d.event_date >= dnes)
    .sort((a, b) =>
      `${a.event_date} ${a.event_time}`.localeCompare(`${b.event_date} ${b.event_time}`),
    );
}

/** Dostupnosť vstupeniek pre schema.org podľa stavu termínu. */
function dostupnost(stav: string): string {
  switch (stav) {
    case "on_sale":
      return "https://schema.org/InStock";
    case "box_office":
      return "https://schema.org/InStoreOnly";
    case "coming_soon":
      return "https://schema.org/PreOrder";
    default:
      return "https://schema.org/SoldOut";
  }
}

/** Za celé podujatie platí najlepšia ponuka spomedzi termínov. */
function najlepsiStav(stavy: string[]): string {
  for (const s of ["on_sale", "box_office", "coming_soon"]) if (stavy.includes(s)) return s;
  return "sold_out";
}

/** Má podujatie zmysel indexovať? Len publikované s budúcim termínom. */
export function indexovatelne(e: PodujatieSeo, dnes: string): boolean {
  return e.status === "published" && buduceTerminy(e, dnes).length > 0;
}

/** „2027-01-14" → „14. 1. 2027". */
function datum(iso: string): string {
  const [r, m, d] = iso.slice(0, 10).split("-").map(Number);
  return r && m && d ? `${d}. ${m}. ${r}` : iso;
}

/** „19:00:00" → „19:00". */
function cas(t: string | undefined | null): string {
  return (t ?? "").slice(0, 5);
}

/** Skráti text na hranici slova a pridá „…". */
function skrat(text: string, max: number): string {
  if (text.length <= max) return text;
  const rez = text.slice(0, max - 1);
  const medzera = rez.lastIndexOf(" ");
  return `${(medzera > max * 0.6 ? rez.slice(0, medzera) : rez).replace(/[\s,.;:–-]+$/, "")}…`;
}

const bezDiakritiky = (s: string) => s.toLocaleLowerCase("sk").normalize("NFD").replace(/[̀-ͯ]/g, "");

/** `[Názov] – [Mesto] | eticketo.eu` — mesto vynecháme, ak ho názov už má alebo by bol titulok pridlhý. */
export function titulokPodujatia(e: Pick<PodujatieSeo, "title" | "city">): string {
  const nazov = e.title.trim();
  const mesto = (e.city ?? "").trim();
  const pripona = ` | ${ZNACKA}`;
  const sMestom = `${nazov} – ${mesto}${pripona}`;
  if (
    mesto &&
    !bezDiakritiky(nazov).includes(bezDiakritiky(mesto)) &&
    sMestom.length <= MAX_TITULOK
  ) {
    return sMestom;
  }
  const bez = `${nazov}${pripona}`;
  if (bez.length <= MAX_TITULOK) return bez;
  return `${skrat(nazov, MAX_TITULOK - pripona.length)}${pripona}`;
}

/** Meta popis do 160 znakov. Najprv vypúšťa doplnkovú vetu, až potom skracuje. */
export function popisPodujatia(e: PodujatieSeo, dnes: string): string {
  const kde = [e.city, e.venue]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join(", ");
  const terminy = buduceTerminy(e, dnes);
  let jadro: string;
  let doplnok: string;
  if (terminy.length === 0) {
    jadro = `${e.title} – ${kde}.`;
    doplnok = `Podujatie sa už uskutočnilo. Ďalšie podujatia a vstupenky na ${ZNACKA}.`;
  } else if (terminy.length === 1) {
    const t = terminy[0];
    const kedy = cas(t.event_time)
      ? `${datum(t.event_date)} o ${cas(t.event_time)}`
      : datum(t.event_date);
    jadro = `${e.title} – ${kde}, ${kedy}.`;
    doplnok = `Informácie o podujatí a online predaj vstupeniek na ${ZNACKA}.`;
  } else {
    const n = terminy.length;
    const slovo = n >= 2 && n <= 4 ? "termíny" : "termínov";
    const prvy = terminy[0].event_date;
    const posledny = terminy[n - 1].event_date;
    // Dve predstavenia v ten istý deň: jeden dátum a časy, nie „od 24. 1. do 24. 1.".
    const kedy =
      prvy === posledny
        ? `${datum(prvy)} o ${terminy
            .map((t) => cas(t.event_time))
            .filter(Boolean)
            .join(", ")}`
        : `od ${datum(prvy)} do ${datum(posledny)}`;
    jadro = `${e.title} – ${kde}. ${n} ${slovo} ${kedy}.`;
    doplnok = `Pozrite si dostupné termíny a online predaj vstupeniek na ${ZNACKA}.`;
  }
  const cele = `${jadro} ${doplnok}`;
  if (cele.length <= MAX_POPIS) return cele;
  if (jadro.length <= MAX_POPIS) return jadro;
  return skrat(jadro, MAX_POPIS);
}

/** Typ udalosti podľa kategórie — Google a AI vyhľadávače ho čítajú. */
export function typUdalosti(kategoria: string): string {
  switch (kategoriaKluc(kategoria)) {
    case "koncert":
      return "MusicEvent";
    case "divadlo":
      return "TheaterEvent";
    case "festival":
      return "Festival";
    case "sport":
      return "SportsEvent";
    case "stand-up":
      return "ComedyEvent";
    default:
      return "Event";
  }
}

/** schema.org — z toho Google skladá kartu podujatia vo vyhľadávaní. */
export function strukturovaneUdaje(e: PodujatieSeo, origin: string, dnes: string) {
  const url = `${origin}${cestaPodujatia(e)}`;
  const typ = typUdalosti(e.category);
  const terminy = buduceTerminy(e, dnes);
  const location = {
    "@type": "Place",
    name: e.venue,
    address: {
      "@type": "PostalAddress",
      ...(e.address ? { streetAddress: e.address } : {}),
      addressLocality: e.city,
      addressCountry: "SK",
    },
  };
  const offers =
    e.base_price != null
      ? {
          "@type": "Offer",
          price: String(e.base_price),
          priceCurrency: "EUR",
          availability:
            e.status === "published" && terminy.length > 0
              ? dostupnost(najlepsiStav(terminy.map((d) => d.status)))
              : "https://schema.org/SoldOut",
          url,
        }
      : undefined;
  const ponukaTerminu = (stav: string) =>
    offers ? { offers: { ...offers, availability: dostupnost(stav) } } : {};
  const zaklad = {
    "@context": "https://schema.org",
    "@type": typ,
    name: e.title,
    url,
    ...(e.description ? { description: e.description } : {}),
    ...(e.image_url ? { image: [e.image_url] } : {}),
    eventStatus:
      e.status === "cancelled"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location,
    ...(e.organizer_name ? { organizer: { "@type": "Organization", name: e.organizer_name } } : {}),
    ...(offers ? { offers } : {}),
  };

  if (terminy.length <= 1) {
    const d = terminy[0];
    return {
      ...zaklad,
      startDate: sZonou(d?.event_date ?? e.event_date, d?.event_time ?? e.event_time),
    };
  }
  // Viac termínov: každý je vlastná udalosť pod spoločným názvom.
  return {
    ...zaklad,
    "@type": "EventSeries",
    startDate: sZonou(terminy[0].event_date, terminy[0].event_time),
    subEvent: terminy.map((d) => ({
      "@type": typ,
      name: e.title,
      url,
      startDate: sZonou(d.event_date, d.event_time),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location,
      ...ponukaTerminu(d.status),
    })),
  };
}

/** Celá hlavička stránky podujatia pre `head` routy. */
export function hlavickaPodujatia(e: PodujatieSeo, origin: string, dnes: string) {
  const titulok = titulokPodujatia(e);
  const popis = popisPodujatia(e, dnes);
  const kanonicka = `${origin}${cestaPodujatia(e)}`;
  const index = indexovatelne(e, dnes);
  return {
    meta: [
      { title: titulok },
      { name: "description", content: popis },
      // Odohrané podujatie ostáva dostupné (odkazy z e-mailov, vstupenky),
      // ale z výsledkov vyhľadávania má zmiznúť. `follow` nechá robota ísť ďalej.
      ...(index ? [] : [{ name: "robots", content: "noindex, follow" }]),
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: ZNACKA },
      { property: "og:title", content: titulok.replace(` | ${ZNACKA}`, "") },
      { property: "og:description", content: popis },
      { property: "og:url", content: kanonicka },
      ...(e.image_url ? [{ property: "og:image", content: e.image_url }] : []),
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: kanonicka }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(strukturovaneUdaje(e, origin, dnes)),
      },
      // Omrvinky Domov → Mesto → Kategória v meste → podujatie (GoOut ich má,
      // Ticketportal nie). Odkazujú na vstupné stránky /vstupenky/….
      {
        type: "application/ld+json",
        children: JSON.stringify(strukturovaneOmrvinky(origin, omrvinkyPodujatia(e))),
      },
    ],
  };
}
