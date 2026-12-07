// Zdroj nákupu v prehliadači — zachytenie pri príchode a odovzdanie objednávke.
//
// SÚHLAS: zapamätať si zdroj do úložiska prehliadača nie je nutné na chod
// stránky, takže bez súhlasu s cookies sa NEUKLADÁ — drží sa len v pamäti
// otvorenej stránky. Web je jednostránková aplikácia, takže pamäť vydrží od
// príchodu až po odoslanie objednávky; stratí sa len pri obnovení stránky
// alebo otvorení v novej karte. Až s analytickým alebo marketingovým
// súhlasom sa zapíše aj do `sessionStorage` (platí do zatvorenia karty).
//
// Identifikátor kliknutia z reklamy (gclid, fbclid…) ide s objednávkou len
// pri marketingovom súhlase. Bez neho sa pošle iba typ — „prišiel cez
// reklamu Google", bez čísla, ktorým by sa dal spárovať konkrétny človek.
import { smieSa } from "@/lib/merania/suhlas";
import { nacitajSuhlas, UDALOST_ZMENY } from "@/lib/merania/prehliadac";
import { zdrojZAdresy, zlucZdroj, type SurovyZdroj, type Zdroj } from "./zdroj";
import { cookie } from "@/lib/merania/konverzie";

const KLUC = "eticketo-zdroj";

let vPamati: Zdroj | null = null;
let zachytene = false;

function smieUkladat(): boolean {
  const s = nacitajSuhlas();
  return smieSa(s, "analytika") || smieSa(s, "marketing");
}

function precitajUlozeny(): Zdroj | null {
  try {
    const raw = window.sessionStorage.getItem(KLUC);
    if (!raw) return null;
    const z = JSON.parse(raw) as Zdroj;
    return z && typeof z.kanal === "string" ? z : null;
  } catch {
    return null;
  }
}

function uloz(): void {
  if (!vPamati || !smieUkladat()) return;
  try {
    window.sessionStorage.setItem(KLUC, JSON.stringify(vPamati));
  } catch {
    // zakázané úložisko — ostáva pamäť
  }
}

/**
 * Zachytí zdroj z aktuálnej adresy. Volá sa raz pri načítaní aplikácie
 * (`__root`). Opakované volanie nič nerobí.
 */
export function zachytZdroj(): void {
  if (typeof window === "undefined" || zachytene) return;
  zachytene = true;

  const novy = zdrojZAdresy(window.location.href, document.referrer, window.location.hostname);
  vPamati = zlucZdroj(smieUkladat() ? precitajUlozeny() : null, novy);
  uloz();

  // Súhlas často príde až po príchode (klik v lište) — vtedy dopíšeme.
  window.addEventListener(UDALOST_ZMENY, () => {
    if (smieUkladat()) {
      uloz();
    } else {
      try {
        window.sessionStorage.removeItem(KLUC);
      } catch {
        // nič
      }
    }
  });
}

/** Čo sa pošle s objednávkou. Kanál si server určí sám. */
export function zdrojPreObjednavku(): SurovyZdroj | undefined {
  if (typeof window === "undefined") return undefined;
  const z = vPamati ?? (smieUkladat() ? precitajUlozeny() : null);
  if (!z) return undefined;
  const marketing = smieSa(nacitajSuhlas(), "marketing");
  return {
    utm_source: z.utm_source ?? null,
    utm_medium: z.utm_medium ?? null,
    utm_campaign: z.utm_campaign ?? null,
    utm_content: z.utm_content ?? null,
    utm_term: z.utm_term ?? null,
    referrer_host: z.referrer_host ?? null,
    click_id_type: z.click_id_type ?? null,
    click_id: marketing ? (z.click_id ?? null) : null,
  };
}

/**
 * Súhlas s marketingom a cookie reklamných pixelov — pre hlásenie nákupu zo
 * servera. Bez súhlasu `{ marketing_suhlas: false }` a nič iné.
 */
export function konverziaPreObjednavku(): {
  marketing_suhlas: boolean;
  konverzia?: { fbp: string | null; ttp: string | null };
} {
  if (typeof window === "undefined") return { marketing_suhlas: false };
  const suhlas = nacitajSuhlas();
  if (!smieSa(suhlas, "marketing")) return { marketing_suhlas: false };
  const c = document.cookie || "";
  return { marketing_suhlas: true, konverzia: { fbp: cookie(c, "_fbp"), ttp: cookie(c, "_ttp") } };
}
