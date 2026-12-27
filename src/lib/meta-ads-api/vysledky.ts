// Výsledky kampaní Meta (Facebook, Instagram) — čisté spracovanie odpovedí
// Marketing API, bez siete. Meta vracia čísla ako reťazce, útratu v mene účtu
// (`spend`), rozpočty v najmenších jednotkách meny (centy) a nákupy ako
// zoznam `actions` / `action_values` s typom udalosti.

export type RiadokMeta = Record<string, unknown>;

export type KampanMeta = {
  id: string;
  nazov: string;
  stav: string;
  ciel: string | null;
  rozpocetDenny: number | null;
  rozpocetCelkovy: number | null;
  zobrazenia: number;
  dosah: number;
  kliky: number;
  cena: number;
  nakupy: number;
  hodnotaNakupov: number;
};

export type DenMeta = {
  datum: string;
  zobrazenia: number;
  kliky: number;
  cena: number;
  nakupy: number;
};

export type SuctyMeta = {
  zobrazenia: number;
  kliky: number;
  cena: number;
  nakupy: number;
  hodnotaNakupov: number;
  ctr: number | null;
  cpc: number | null;
  cenaNakupu: number | null;
  roas: number | null;
};

export function cislo(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

const centy = (n: number) => Math.round(n * 100) / 100;

/**
 * Typy udalosti nákupu v poradí priority. Meta tú istú konverziu hlási pod
 * viacerými typmi naraz (omni_purchase zahŕňa web aj appku), preto sa berie
 * len prvý nájdený — súčet by nákupy zarátal dvakrát až trikrát.
 */
const NAKUP = ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"] as const;

export function zAkcii(zoznam: unknown): number {
  if (!Array.isArray(zoznam)) return 0;
  for (const typ of NAKUP) {
    const a = zoznam.find(
      (x) => x && typeof x === "object" && (x as RiadokMeta).action_type === typ,
    ) as RiadokMeta | undefined;
    if (a) return cislo(a.value);
  }
  return 0;
}

function metriky(r: RiadokMeta) {
  return {
    zobrazenia: cislo(r.impressions),
    dosah: cislo(r.reach),
    // „clicks“ sú všetky kliky (aj na profil a lajky); do webu vedie inline_link_clicks.
    kliky: cislo(r.inline_link_clicks ?? r.clicks),
    cena: centy(cislo(r.spend)),
    nakupy: Math.round(zAkcii(r.actions) * 100) / 100,
    hodnotaNakupov: centy(zAkcii(r.action_values)),
  };
}

/** Rozpočet z API je v najmenších jednotkách meny (centy). */
export function rozpocet(v: unknown): number | null {
  const n = cislo(v);
  return n > 0 ? centy(n / 100) : null;
}

export function kampaneMeta(zoznam: RiadokMeta[], insights: RiadokMeta[]): KampanMeta[] {
  const podlaId = new Map<string, ReturnType<typeof metriky>>();
  for (const r of insights) {
    const id = String(r.campaign_id ?? "");
    if (id) podlaId.set(id, metriky(r));
  }
  const prazdne = { zobrazenia: 0, dosah: 0, kliky: 0, cena: 0, nakupy: 0, hodnotaNakupov: 0 };
  const videne = new Set<string>();
  const vysledok: KampanMeta[] = zoznam.map((c) => {
    const id = String(c.id ?? "");
    videne.add(id);
    return {
      id,
      nazov: String(c.name ?? id),
      stav: String(c.effective_status ?? c.status ?? "UNKNOWN"),
      ciel: c.objective ? String(c.objective) : null,
      rozpocetDenny: rozpocet(c.daily_budget),
      rozpocetCelkovy: rozpocet(c.lifetime_budget),
      ...(podlaId.get(id) ?? prazdne),
    };
  });
  // Kampaň s výsledkami v období, ktorá už v zozname nie je (zmazaná) — nestratiť útratu.
  for (const r of insights) {
    const id = String(r.campaign_id ?? "");
    if (!id || videne.has(id)) continue;
    vysledok.push({
      id,
      nazov: String(r.campaign_name ?? id),
      stav: "DELETED",
      ciel: null,
      rozpocetDenny: null,
      rozpocetCelkovy: null,
      ...metriky(r),
    });
  }
  return vysledok.sort((a, b) => b.cena - a.cena || b.kliky - a.kliky);
}

export function dniMeta(riadky: RiadokMeta[]): DenMeta[] {
  const m = new Map<string, DenMeta>();
  for (const r of riadky) {
    const datum = String(r.date_start ?? "");
    if (!datum) continue;
    const x = metriky(r);
    const d = m.get(datum) ?? { datum, zobrazenia: 0, kliky: 0, cena: 0, nakupy: 0 };
    d.zobrazenia += x.zobrazenia;
    d.kliky += x.kliky;
    d.cena = centy(d.cena + x.cena);
    d.nakupy = Math.round((d.nakupy + x.nakupy) * 100) / 100;
    m.set(datum, d);
  }
  return [...m.values()].sort((a, b) => a.datum.localeCompare(b.datum));
}

export function suctyMeta(k: KampanMeta[]): SuctyMeta {
  const s = k.reduce(
    (a, x) => ({
      zobrazenia: a.zobrazenia + x.zobrazenia,
      kliky: a.kliky + x.kliky,
      cena: a.cena + x.cena,
      nakupy: a.nakupy + x.nakupy,
      hodnotaNakupov: a.hodnotaNakupov + x.hodnotaNakupov,
    }),
    { zobrazenia: 0, kliky: 0, cena: 0, nakupy: 0, hodnotaNakupov: 0 },
  );
  const cena = centy(s.cena);
  const hodnota = centy(s.hodnotaNakupov);
  return {
    zobrazenia: s.zobrazenia,
    kliky: s.kliky,
    cena,
    nakupy: Math.round(s.nakupy * 100) / 100,
    hodnotaNakupov: hodnota,
    ctr: s.zobrazenia ? Math.round((s.kliky / s.zobrazenia) * 10000) / 100 : null,
    cpc: s.kliky ? centy(cena / s.kliky) : null,
    cenaNakupu: s.nakupy ? centy(cena / s.nakupy) : null,
    roas: cena ? Math.round((hodnota / cena) * 100) / 100 : null,
  };
}

/** ID reklamného účtu v tvare act_<číslice>; zadať sa dá aj bez predpony. */
export function idUctuMeta(v: string | undefined | null): string | null {
  const s = (v ?? "").trim().replace(/^act_/i, "");
  return /^\d{5,20}$/.test(s) ? `act_${s}` : null;
}

export function overDatumMeta(d: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) {
    throw new Error("Neplatný dátum");
  }
  return d;
}
