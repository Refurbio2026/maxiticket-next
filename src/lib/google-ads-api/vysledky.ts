// Výsledky kampaní Google Ads — čisté spracovanie odpovedí API (bez siete).
//
// Google Ads API vracia peniaze v mikrojednotkách (`cost_micros`), čísla
// ako reťazce (int64 v JSON) a polia v camelCase. Tu sa to prevedie na
// obyčajné čísla v eurách; testuje sa to bez prístupu k API.

export type RiadokApi = Record<string, unknown>;

export type Kampan = {
  id: string;
  nazov: string;
  stav: string;
  primarnyStav: string | null;
  strategia: string | null;
  rozpocetDenny: number | null;
  zobrazenia: number;
  kliky: number;
  cena: number;
  konverzie: number;
};

export type Den = {
  datum: string;
  zobrazenia: number;
  kliky: number;
  cena: number;
  konverzie: number;
};
export type HladanyVyraz = {
  vyraz: string;
  kampan: string;
  zobrazenia: number;
  kliky: number;
  cena: number;
  konverzie: number;
};
export type Sucty = {
  zobrazenia: number;
  kliky: number;
  cena: number;
  konverzie: number;
  ctr: number | null;
  cpc: number | null;
  cenaKonverzie: number | null;
};

/** int64 z JSON (reťazec) alebo číslo → číslo; čokoľvek iné → 0. */
export function cislo(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Mikrojednotky meny → eurá, zaokrúhlené na centy. */
export function zMikro(v: unknown): number {
  return Math.round(cislo(v) / 10_000) / 100;
}

function o(r: RiadokApi, k: string): RiadokApi {
  const v = r[k];
  return v && typeof v === "object" ? (v as RiadokApi) : {};
}

function metriky(r: RiadokApi) {
  const m = o(r, "metrics");
  return {
    zobrazenia: cislo(m.impressions),
    kliky: cislo(m.clicks),
    cena: zMikro(m.costMicros),
    konverzie: Math.round(cislo(m.conversions) * 100) / 100,
  };
}

/** Kampane (zoznam) spojené s metrikami za obdobie podľa id kampane. */
export function kampane(zoznam: RiadokApi[], metrikyObdobia: RiadokApi[]): Kampan[] {
  const podlaId = new Map<string, ReturnType<typeof metriky>>();
  for (const r of metrikyObdobia) {
    const id = String(o(r, "campaign").id ?? "");
    if (!id) continue;
    const m = metriky(r);
    const pred = podlaId.get(id);
    podlaId.set(
      id,
      pred
        ? {
            zobrazenia: pred.zobrazenia + m.zobrazenia,
            kliky: pred.kliky + m.kliky,
            cena: Math.round((pred.cena + m.cena) * 100) / 100,
            konverzie: Math.round((pred.konverzie + m.konverzie) * 100) / 100,
          }
        : m,
    );
  }
  return zoznam
    .map((r) => {
      const c = o(r, "campaign");
      const id = String(c.id ?? "");
      const b = o(r, "campaignBudget");
      const m = podlaId.get(id) ?? { zobrazenia: 0, kliky: 0, cena: 0, konverzie: 0 };
      return {
        id,
        nazov: String(c.name ?? id),
        stav: String(c.status ?? "UNKNOWN"),
        primarnyStav: c.primaryStatus ? String(c.primaryStatus) : null,
        strategia: c.biddingStrategyType ? String(c.biddingStrategyType) : null,
        rozpocetDenny: b.amountMicros != null ? zMikro(b.amountMicros) : null,
        ...m,
      };
    })
    .sort((a, b) => b.cena - a.cena || b.kliky - a.kliky);
}

/** Metriky po dňoch (súčet cez kampane), zoradené podľa dátumu. */
export function dni(riadky: RiadokApi[]): Den[] {
  const podlaDna = new Map<string, Den>();
  for (const r of riadky) {
    const datum = String(o(r, "segments").date ?? "");
    if (!datum) continue;
    const m = metriky(r);
    const d = podlaDna.get(datum) ?? { datum, zobrazenia: 0, kliky: 0, cena: 0, konverzie: 0 };
    d.zobrazenia += m.zobrazenia;
    d.kliky += m.kliky;
    d.cena = Math.round((d.cena + m.cena) * 100) / 100;
    d.konverzie = Math.round((d.konverzie + m.konverzie) * 100) / 100;
    podlaDna.set(datum, d);
  }
  return [...podlaDna.values()].sort((a, b) => a.datum.localeCompare(b.datum));
}

export function hladaneVyrazy(riadky: RiadokApi[]): HladanyVyraz[] {
  return riadky.map((r) => ({
    vyraz: String(o(r, "searchTermView").searchTerm ?? ""),
    kampan: String(o(r, "campaign").name ?? ""),
    ...metriky(r),
  }));
}

export function sucty(
  k: Array<{ zobrazenia: number; kliky: number; cena: number; konverzie: number }>,
): Sucty {
  const s = k.reduce(
    (a, x) => ({
      zobrazenia: a.zobrazenia + x.zobrazenia,
      kliky: a.kliky + x.kliky,
      cena: a.cena + x.cena,
      konverzie: a.konverzie + x.konverzie,
    }),
    { zobrazenia: 0, kliky: 0, cena: 0, konverzie: 0 },
  );
  const cena = Math.round(s.cena * 100) / 100;
  return {
    zobrazenia: s.zobrazenia,
    kliky: s.kliky,
    cena,
    konverzie: Math.round(s.konverzie * 100) / 100,
    ctr: s.zobrazenia ? Math.round((s.kliky / s.zobrazenia) * 10000) / 100 : null,
    cpc: s.kliky ? Math.round((cena / s.kliky) * 100) / 100 : null,
    cenaKonverzie: s.konverzie ? Math.round((cena / s.konverzie) * 100) / 100 : null,
  };
}

/** Dátum YYYY-MM-DD — jediný tvar, ktorý smie ísť do GAQL. */
export function overDatum(d: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) {
    throw new Error("Neplatný dátum");
  }
  return d;
}
