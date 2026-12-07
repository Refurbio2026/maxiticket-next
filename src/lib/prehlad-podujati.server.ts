// Prehľad podujatí — predané vstupenky, kapacita, obsadenosť, tržba a
// priebeh predaja po dňoch. Spoločný základ pre dashboard admina,
// dashboard organizátora aj export do Excelu a PDF.
//
// Čísla sa počítajú rovnako ako v reporte predajov: zaplatené objednávky,
// tržba po odpočítaní refundácií, vstupenky bez refundovaných. Súčty robí
// databáza (`predaj_podujati`) — v Node by ich orezal limit 1000 riadkov.
//
// Kapacita zodpovedá tomu, čo stráži `submitOrder`: na termín platí
// `event_dates.total_tickets`, inak `events.total_tickets`, a keď ani jedno
// nie je nastavené, súčet množstiev typov vstupeniek. 0 alebo nič znamená
// „bez limitu" — vtedy sa obsadenosť nedá vyjadriť percentom a je `null`.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type Rozsah = "nadchadzajuce" | "odohrane" | "vsetky";

/** Deň: v = vstupenky, n = nákupy, t = tržba, z = zobrazenia detailu. */
export type DenPredaja = { d: string; v: number; n: number; t: number; z: number };

/** Nákupy na zobrazenie, 0–1. `null`, keď nebolo ani jedno zobrazenie. */
export function konverzia(nakupy: number, zobrazenia: number): number | null {
  if (zobrazenia <= 0) return null;
  return Math.min(1, nakupy / zobrazenia);
}

export type PodujatieVPrehlade = {
  id: string;
  title: string;
  image_url: string | null;
  status: string;
  city: string | null;
  venue: string | null;
  organizer_id: string;
  organizer_name: string | null;
  /** Najbližší budúci termín v predaji, inak posledný. */
  termin: string | null;
  prvy_termin: string | null;
  posledny_termin: string | null;
  pocet_terminov: number;
  /** `null` = bez limitu. */
  kapacita: number | null;
  predane: number;
  objednavky: number;
  trzba: number;
  /** 0–1, `null` pri kapacite bez limitu. */
  obsadenost: number | null;
  /** Zobrazenia detailu podujatia za celý čas (počíta sa od 7. 12. 2026). */
  zobrazenia: number;
  obdobie: {
    predane: number;
    objednavky: number;
    trzba: number;
    zobrazenia: number;
    konverzia: number | null;
  };
  dni: DenPredaja[];
};

export type PrehladPodujati = {
  od: string;
  do: string;
  rozsah: Rozsah;
  podujatia: PodujatieVPrehlade[];
  spolu: {
    podujatia: number;
    predane: number;
    trzba: number;
    obdobie: {
      predane: number;
      objednavky: number;
      trzba: number;
      zobrazenia: number;
      konverzia: number | null;
    };
  };
  /** Predaj všetkých podujatí po dňoch v období — na súhrnný graf. */
  dni: DenPredaja[];
};

const DAVKA = 100;
const STRANA = 1000;

/** Dnešok v slovenskom čase ako YYYY-MM-DD. */
export function dnesSk(now = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

export function posunDni(den: string, o: number): string {
  const d = new Date(`${den}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + o);
  return d.toISOString().slice(0, 10);
}

/** Všetky dni od–do vrátane, aby graf nemal diery v dňoch bez predaja. */
export function dniObdobia(od: string, doDna: string): string[] {
  const out: string[] = [];
  for (let d = od; d <= doDna && out.length < 1200; d = posunDni(d, 1)) out.push(d);
  return out;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

type EventRow = {
  id: string;
  title: string;
  image_url: string | null;
  status: string;
  city: string | null;
  venue: string | null;
  organizer_id: string;
  total_tickets: number | null;
};
type DateRow = {
  event_id: string;
  event_date: string;
  status: string;
  total_tickets: number | null;
};

async function vsetkyPodujatia(organizerId: string | null): Promise<EventRow[]> {
  const out: EventRow[] = [];
  for (let od = 0; ; od += STRANA) {
    let q = supabaseAdmin
      .from("events")
      .select("id, title, image_url, status, city, venue, organizer_id, total_tickets")
      .order("id")
      .range(od, od + STRANA - 1);
    if (organizerId) q = q.eq("organizer_id", organizerId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    out.push(...((data || []) as EventRow[]));
    if (!data || data.length < STRANA) break;
  }
  return out;
}

/** Riadky tabuľky podľa event_id po dávkach (in() ide cez URL). */
async function podlaPodujati<T>(
  tabulka: "event_dates" | "ticket_types",
  stlpce: string,
  ids: string[],
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += DAVKA) {
    const davka = ids.slice(i, i + DAVKA);
    for (let od = 0; ; od += STRANA) {
      const { data, error } = await supabaseAdmin
        .from(tabulka)
        .select(stlpce)
        .in("event_id", davka)
        .order("id")
        .range(od, od + STRANA - 1);
      if (error) throw new Error(error.message);
      out.push(...((data || []) as T[]));
      if (!data || data.length < STRANA) break;
    }
  }
  return out;
}

type PredajRow = {
  event_id: string;
  vstupenky_spolu: number;
  objednavky_spolu: number;
  trzba_spolu: number;
  vstupenky_obdobie: number;
  objednavky_obdobie: number;
  trzba_obdobie: number;
  dni: unknown;
};

async function predaj(ids: string[], od: string, doDna: string): Promise<Map<string, PredajRow>> {
  const out = new Map<string, PredajRow>();
  // RPC ide v tele POST-u, dávka môže byť väčšia než pri in().
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await supabaseAdmin.rpc("predaj_podujati", {
      p_event_ids: ids.slice(i, i + 500),
      p_od: od,
      p_do: doDna,
    });
    if (error) throw new Error(error.message);
    for (const r of (data || []) as PredajRow[]) out.set(r.event_id, r);
  }
  return out;
}

type NavstevyRow = { event_id: string; spolu: number; obdobie: number; dni: unknown };

async function navstevy(
  ids: string[],
  od: string,
  doDna: string,
): Promise<Map<string, NavstevyRow>> {
  const out = new Map<string, NavstevyRow>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await supabaseAdmin.rpc("navstevy_podujati", {
      p_event_ids: ids.slice(i, i + 500),
      p_od: od,
      p_do: doDna,
    });
    // Návštevnosť je doplnok — keď zlyhá, prehľad predaja má ísť ďalej.
    if (error) {
      console.error("navstevy_podujati", error.message);
      return out;
    }
    for (const r of (data || []) as NavstevyRow[]) out.set(r.event_id, r);
  }
  return out;
}

async function menaOrganizatorov(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += DAVKA) {
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, company_name")
      .in("id", ids.slice(i, i + DAVKA));
    for (const p of data || []) out.set(p.id, p.company_name || p.full_name || "—");
  }
  return out;
}

/**
 * Kapacita jedného termínu podľa tých istých pravidiel ako `submitOrder`.
 * `null` = bez limitu.
 */
export function kapacitaTerminu(
  terminova: number | null,
  podujatia: number | null,
  typy: number[],
): number | null {
  const k = Number(terminova ?? podujatia ?? 0);
  if (k > 0) return k;
  // Typy vstupeniek: kapacitu majú, len keď ju má každý typ — jeden typ bez
  // limitu znamená, že sa dá predávať donekonečna.
  if (typy.length > 0 && typy.every((q) => q > 0)) return typy.reduce((s, q) => s + q, 0);
  return null;
}

export async function nacitajPrehladPodujati(opts: {
  /** `null` = všetci organizátori (len admin). */
  organizerId: string | null;
  rozsah: Rozsah;
  od?: string | null;
  do?: string | null;
  /** Mená organizátorov — zbytočné, keď sa pozerá organizátor na seba. */
  sMenami?: boolean;
}): Promise<PrehladPodujati> {
  const dnes = dnesSk();
  const doDna = opts.do || dnes;
  const od = opts.od || posunDni(doDna, -29);

  const events = await vsetkyPodujatia(opts.organizerId);
  const ids = events.map((e) => e.id);

  const [terminy, typy] = await Promise.all([
    podlaPodujati<DateRow>("event_dates", "event_id, event_date, status, total_tickets", ids),
    podlaPodujati<{ event_id: string; quantity: number }>(
      "ticket_types",
      "event_id, quantity",
      ids,
    ),
  ]);

  const terminyPodla = new Map<string, DateRow[]>();
  for (const t of terminy) {
    const z = terminyPodla.get(t.event_id) ?? [];
    z.push(t);
    terminyPodla.set(t.event_id, z);
  }
  const typyPodla = new Map<string, number[]>();
  for (const t of typy) {
    const z = typyPodla.get(t.event_id) ?? [];
    z.push(Number(t.quantity || 0));
    typyPodla.set(t.event_id, z);
  }

  // Rozsah podľa termínov, nie podľa `events.event_date` — ten je len odtlačok
  // najbližšieho termínu a pri odohranom podujatí nemusí sedieť.
  const vybrane = events.filter((e) => {
    const t = (terminyPodla.get(e.id) ?? []).filter((x) => x.status !== "cancelled");
    if (opts.rozsah === "vsetky") return true;
    const buduci = t.some((x) => x.event_date >= dnes);
    return opts.rozsah === "nadchadzajuce" ? buduci : t.length > 0 && !buduci;
  });

  const vybraneIds = vybrane.map((e) => e.id);
  const [predajMapa, navstevyMapa, mena] = await Promise.all([
    vybraneIds.length ? predaj(vybraneIds, od, doDna) : Promise.resolve(new Map()),
    vybraneIds.length
      ? navstevy(vybraneIds, od, doDna)
      : Promise.resolve(new Map<string, NavstevyRow>()),
    opts.sMenami
      ? menaOrganizatorov([...new Set(vybrane.map((e) => e.organizer_id))])
      : Promise.resolve(new Map<string, string>()),
  ]);

  const spoluDni = new Map<string, DenPredaja>();

  const podujatia: PodujatieVPrehlade[] = vybrane.map((e) => {
    const vsetkyT = (terminyPodla.get(e.id) ?? []).sort((a, b) =>
      a.event_date.localeCompare(b.event_date),
    );
    const platne = vsetkyT.filter((x) => x.status !== "cancelled");
    const typyE = typyPodla.get(e.id) ?? [];

    let kapacita: number | null = platne.length ? 0 : null;
    for (const t of platne) {
      const k = kapacitaTerminu(t.total_tickets, e.total_tickets, typyE);
      if (k === null) {
        kapacita = null;
        break;
      }
      kapacita = (kapacita ?? 0) + k;
    }

    const p = predajMapa.get(e.id);
    const nav = navstevyMapa.get(e.id);
    const predane = Number(p?.vstupenky_spolu ?? 0);

    // Predaj a zobrazenia po dňoch zlúčené do jedného radu.
    const poDnoch = new Map<string, DenPredaja>();
    const den = (d: string) => {
      const x = poDnoch.get(d) ?? { d, v: 0, n: 0, t: 0, z: 0 };
      poDnoch.set(d, x);
      return x;
    };
    for (const x of Array.isArray(p?.dni) ? (p!.dni as Record<string, unknown>[]) : []) {
      const r = den(String(x.d));
      r.v = Number(x.v) || 0;
      r.n = Number(x.n) || 0;
      r.t = r2(Number(x.t) || 0);
    }
    for (const x of Array.isArray(nav?.dni) ? (nav!.dni as Record<string, unknown>[]) : []) {
      den(String(x.d)).z = Number(x.z) || 0;
    }
    const dni = [...poDnoch.values()].sort((a, b) => a.d.localeCompare(b.d));
    for (const x of dni) {
      const s = spoluDni.get(x.d) ?? { d: x.d, v: 0, n: 0, t: 0, z: 0 };
      s.v += x.v;
      s.n += x.n;
      s.t = r2(s.t + x.t);
      s.z += x.z;
      spoluDni.set(x.d, s);
    }
    const objednavkyObdobie = Number(p?.objednavky_obdobie ?? 0);
    const zobrazeniaObdobie = Number(nav?.obdobie ?? 0);

    const buduci = platne.find((x) => x.event_date >= dnes);
    return {
      id: e.id,
      title: e.title,
      image_url: e.image_url,
      status: e.status,
      city: e.city,
      venue: e.venue,
      organizer_id: e.organizer_id,
      organizer_name: mena.get(e.organizer_id) ?? null,
      termin: buduci?.event_date ?? platne.at(-1)?.event_date ?? vsetkyT.at(-1)?.event_date ?? null,
      prvy_termin: platne[0]?.event_date ?? null,
      posledny_termin: platne.at(-1)?.event_date ?? null,
      pocet_terminov: platne.length,
      kapacita,
      predane,
      objednavky: Number(p?.objednavky_spolu ?? 0),
      trzba: r2(Number(p?.trzba_spolu ?? 0)),
      obsadenost: kapacita ? Math.min(1, predane / kapacita) : null,
      zobrazenia: Number(nav?.spolu ?? 0),
      obdobie: {
        predane: Number(p?.vstupenky_obdobie ?? 0),
        objednavky: objednavkyObdobie,
        trzba: r2(Number(p?.trzba_obdobie ?? 0)),
        zobrazenia: zobrazeniaObdobie,
        konverzia: konverzia(objednavkyObdobie, zobrazeniaObdobie),
      },
      dni,
    };
  });

  // Nadchádzajúce od najbližšieho, odohrané a všetky od najnovšieho.
  podujatia.sort((a, b) => {
    const x = a.termin ?? "";
    const y = b.termin ?? "";
    return opts.rozsah === "nadchadzajuce" ? x.localeCompare(y) : y.localeCompare(x);
  });

  const nakupyObdobie = podujatia.reduce((s, e) => s + e.obdobie.objednavky, 0);
  const zobrazeniaObdobie = podujatia.reduce((s, e) => s + e.obdobie.zobrazenia, 0);
  return {
    od,
    do: doDna,
    rozsah: opts.rozsah,
    podujatia,
    spolu: {
      podujatia: podujatia.length,
      predane: podujatia.reduce((s, e) => s + e.predane, 0),
      trzba: r2(podujatia.reduce((s, e) => s + e.trzba, 0)),
      obdobie: {
        predane: podujatia.reduce((s, e) => s + e.obdobie.predane, 0),
        objednavky: nakupyObdobie,
        trzba: r2(podujatia.reduce((s, e) => s + e.obdobie.trzba, 0)),
        zobrazenia: zobrazeniaObdobie,
        konverzia: konverzia(nakupyObdobie, zobrazeniaObdobie),
      },
    },
    dni: dniObdobia(od, doDna).map((d) => spoluDni.get(d) ?? { d, v: 0, n: 0, t: 0, z: 0 }),
  };
}
