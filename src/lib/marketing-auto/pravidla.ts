// Automatizovaný marketing — čistá logika (bez siete a databázy, kvôli testom).
//
// Štyri pravidlá, každé posiela LEN odberateľom newslettera (potvrdený súhlas,
// neodhlásený). Spoločné brzdy: strop e-mailov na adresu za týždeň, tichý čas
// a jedinečnosť (rovnaká vec tomu istému človeku len raz).

import type { TemplateKey } from "@/lib/email-templates";

export type Pravidlo = "nedokonceny_nakup" | "po_podujati" | "nove_podujatia" | "slaby_predaj";

export const PRAVIDLA: {
  id: Pravidlo;
  nazov: string;
  popis: string;
  sablona: TemplateKey;
}[] = [
  {
    id: "nedokonceny_nakup",
    nazov: "Nedokončený nákup",
    popis:
      "Hodinu až dva dni po vypršaní nezaplatenej objednávky pripomenie podujatie. Len ak je ešte v predaji a človek ho medzitým nekúpil.",
    sablona: "auto_nedokonceny_nakup",
  },
  {
    id: "po_podujati",
    nazov: "Po podujatí",
    popis:
      "Deň po termíne poďakuje za návštevu a ponúkne tri nadchádzajúce podujatia (ten istý organizátor, mesto, žáner).",
    sablona: "auto_po_podujati",
  },
  {
    id: "nove_podujatia",
    nazov: "Týždenný súhrn nových podujatí",
    popis:
      "V pondelok od 9:00 pošle podujatia, ktoré sa za posledný týždeň dostali do predaja. Bez nových podujatí nepríde nič.",
    sablona: "auto_nove_podujatia",
  },
  {
    id: "slaby_predaj",
    nazov: "Propagácia slabého predaja",
    popis:
      "Podujatie do 14 dní s obsadenosťou pod 30 %, ktorého organizátor zapol automatickú propagáciu. Ide ľuďom, ktorí kupovali v rovnakom meste alebo žánri.",
    sablona: "auto_slaby_predaj",
  },
];

/** Najviac toľko marketingových e-mailov na jednu adresu za 7 dní. */
export const STROP_ZA_TYZDEN = 2;
/** Najviac toľko e-mailov za jeden beh cronu (aby beh netrval večnosť). */
export const STROP_ZA_BEH = 300;

/** Hodina v Bratislave (0–23). */
export function hodinaBa(now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Bratislava",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}

/** Deň v Bratislave ako YYYY-MM-DD. */
export function denBa(now = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

/** V noci (20:00–8:00) sa marketing neposiela. */
export function jeTichyCas(now = new Date()): boolean {
  const h = hodinaBa(now);
  return h < 8 || h >= 20;
}

/** ISO týždeň dňa YYYY-MM-DD, napr. „2026-W50“. */
export function isoTyzden(den: string): string {
  const d = new Date(`${den}T12:00:00Z`);
  const denTyzdna = (d.getUTCDay() + 6) % 7; // pondelok = 0
  d.setUTCDate(d.getUTCDate() - denTyzdna + 3); // štvrtok toho týždňa
  const rok = d.getUTCFullYear();
  const prvyStvrtok = new Date(Date.UTC(rok, 0, 4));
  const tyzden =
    1 +
    Math.round(
      ((d.getTime() - prvyStvrtok.getTime()) / 86_400_000 -
        3 +
        ((prvyStvrtok.getUTCDay() + 6) % 7)) /
        7,
    );
  return `${rok}-W${String(tyzden).padStart(2, "0")}`;
}

/** Súhrn sa posiela v pondelok od 9:00 (bratislavský čas). */
export function jeCasNaSuhrn(now = new Date()): boolean {
  const den = new Date(`${denBa(now)}T12:00:00Z`).getUTCDay();
  return den === 1 && hodinaBa(now) >= 9;
}

export function posunDen(den: string, o: number): string {
  const d = new Date(`${den}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + o);
  return d.toISOString().slice(0, 10);
}

/** `utm_campaign` odkazov z e-mailu — podľa neho sa počítajú nákupy. */
export const kampan = (p: Pravidlo) => `auto_${p}`;

export function krstneMeno(meno: string | null | undefined): string {
  return (meno ?? "").trim().split(/\s+/)[0] ?? "";
}

export type PodujatieVZozname = {
  id: string;
  title: string;
  datum: string;
  cas?: string | null;
  venue?: string | null;
  city?: string | null;
  image_url?: string | null;
  cenaOd?: number | null;
  url: string;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function datumSk(den: string): string {
  const [r, m, d] = den.split("-").map(Number);
  return `${d}. ${m}. ${r}`;
}

export const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Zoznam podujatí do e-mailu (hotové HTML; všetko z databázy je escapované). */
export function zoznamPodujatiHtml(p: PodujatieVZozname[]): string {
  return p
    .map((e) => {
      const kde = [e.venue, e.city].filter(Boolean).join(", ");
      const kedy = `${datumSk(e.datum)}${e.cas ? ` · ${e.cas.slice(0, 5)}` : ""}`;
      const obrazok =
        e.image_url && /^https:\/\//.test(e.image_url)
          ? `<td style="width:72px;padding:0 12px 0 0;vertical-align:top;"><img src="${esc(e.image_url)}" alt="" width="72" style="display:block;width:72px;height:96px;object-fit:cover;border-radius:6px;"></td>`
          : "";
      const cena = e.cenaOd ? ` · od ${esc(eur(e.cenaOd))}` : "";
      return `<table style="width:100%;border-collapse:collapse;margin:0 0 14px;"><tr>${obrazok}<td style="vertical-align:top;">
<a href="${esc(e.url)}" style="color:#0f172a;font-weight:600;font-size:15px;text-decoration:none;">${esc(e.title)}</a>
<div style="color:#475569;font-size:13px;margin-top:2px;">${esc(kedy)}${cena}</div>
<div style="color:#64748b;font-size:13px;">${esc(kde)}</div>
</td></tr></table>`;
    })
    .join("\n");
}

export type Kandidat = {
  id: string;
  organizer_id: string;
  city: string | null;
  category: string | null;
  datum: string;
};

/**
 * Odporúčania po podujatí: najprv ten istý organizátor, potom mesto, potom
 * žáner; v rámci skupiny najbližší termín. Navštívené podujatie sa vynechá.
 */
export function odporucania<T extends Kandidat>(
  navstivene: { id: string; organizer_id: string; city: string | null; category: string | null },
  kandidati: T[],
  n = 3,
): T[] {
  const skore = (k: T) =>
    (k.organizer_id === navstivene.organizer_id ? 4 : 0) +
    (navstivene.city && k.city === navstivene.city ? 2 : 0) +
    (navstivene.category && k.category === navstivene.category ? 1 : 0);
  return kandidati
    .filter((k) => k.id !== navstivene.id && skore(k) > 0)
    .sort((a, b) => skore(b) - skore(a) || a.datum.localeCompare(b.datum))
    .slice(0, n);
}

/** Smie dostať adresa ďalší e-mail? (strop za týždeň) */
export function podStropom(pocetZaTyzden: number): boolean {
  return pocetZaTyzden < STROP_ZA_TYZDEN;
}

/** Bezpečný cieľ presmerovania z e-mailu: len cesta na našom webe. */
export function bezpecnaCesta(u: string | null | undefined): string {
  const s = String(u ?? "");
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\") || /[\r\n]/.test(s))
    return "/";
  return s.slice(0, 500);
}

/** Pridá k ceste UTM značky pravidla (zachová existujúce parametre). */
export function sUtm(cesta: string, p: Pravidlo): string {
  const [zaklad, hash] = cesta.split("#", 2);
  const sep = zaklad.includes("?") ? "&" : "?";
  const utm = `utm_source=eticketo&utm_medium=email&utm_campaign=${kampan(p)}`;
  return `${zaklad}${sep}${utm}${hash ? `#${hash}` : ""}`;
}
