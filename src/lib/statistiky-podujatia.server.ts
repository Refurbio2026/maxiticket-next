// Podrobné štatistiky jedného podujatia — okno z „Predaj podujatí" na
// dashboarde admina aj organizátora.
//
// Čísla sa počítajú rovnako ako v prehľade (`predaj_podujati`):
//   - predaná objednávka = má `paid_at` alebo stav `paid`/`refunded`,
//   - tržba = `total_amount − refunded_amount`,
//   - predané vstupenky = vstupenky bez `refunded_at`,
//   - celá vrátená objednávka sa za nákup nepočíta.
// Obdobie sa filtruje podľa dňa nákupu (`paid_at`, inak `created_at`)
// v slovenskom čase.
//
// OSOBNÉ ÚDAJE: organizátor nesmie dostať mená, e-maily ani telefóny
// zákazníkov. Loader ich preto pri `sNakupmi = false` vôbec nenačíta
// z databázy — nejde o skrytie v rozhraní, v odpovedi ani exporte nie sú.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { vsetkyPreHodnoty, vsetkyStrany } from "./db-davky.server";
import { kapacitaTerminu } from "./prehlad-podujati.server";

export type Kanal = "web" | "pos";

export type StatPrehlad = {
  predane: number;
  trzba: number;
  objednavky: number;
  priemerna_objednavka: number | null;
  /** `null` = bez limitu. */
  kapacita: number | null;
  /** Voľné = kapacita − predané − rezervované (celkovo, nie za obdobie). */
  volne: number | null;
  /** 0–1, `null` pri kapacite bez limitu. */
  obsadenost: number | null;
  rezervovane: number;
  bezplatne: number;
  refundovane: number;
  kanaly: Record<Kanal, { vstupenky: number; trzba: number; objednavky: number }>;
};

/** Jeden deň grafu: v = vstupenky, t = tržba, kv/kt = kumulatívne od začiatku predaja. */
export type StatDen = { d: string; v: number; t: number; kv: number; kt: number };

export type StatRiadokDna = {
  d: string;
  kanal: Kanal;
  kategoria: string;
  sektor: string;
  typ: string;
  vstupenky: number;
  trzba: number;
};

export type StatNakup = {
  id: string;
  cislo: string;
  cas: string;
  kanal: Kanal;
  zakaznik: string;
  vstupenky: number;
  suma: number;
  vratene: number;
  stav: string;
};

export type StatistikyPodujatia = {
  podujatie: {
    id: string;
    title: string;
    venue: string | null;
    city: string | null;
    terminy: { id: string; datum: string; cas: string | null; stav: string }[];
  };
  od: string | null;
  do: string | null;
  prehlad: StatPrehlad;
  dni: StatDen[];
  po_dnoch: StatRiadokDna[];
  /** `null` = volajúci nemá právo vidieť jednotlivé nákupy (organizátor). */
  nakupy: StatNakup[] | null;
};

// ── Vstupy výpočtu (čisté dáta, bez databázy) ──────────────────────────────

export type ObjRow = {
  id: string;
  created_at: string;
  paid_at: string | null;
  status: string;
  channel: string;
  payment_method: string | null;
  total_amount: number;
  refunded_amount: number | null;
  discount_amount: number | null;
  promo_code: string | null;
  payment_vs: number | null;
  receipt_number: string | null;
  expires_at: string | null;
  customer_name?: string | null;
};
export type PolozkaRow = {
  order_id: string;
  label: string;
  quantity: number;
  unit_price: number;
  seat_id: string | null;
  ticket_type_id: string | null;
};
export type VstupenkaRow = { order_id: string; seat_id: string | null; refunded_at: string | null };

export type VstupVypoctu = {
  objednavky: ObjRow[];
  polozky: PolozkaRow[];
  vstupenky: VstupenkaRow[];
  typyVstupeniek: Map<string, string>;
  /** id tvaru sály → názov cenovej zóny. */
  zonaTvaru: Map<string, string>;
  kapacita: number | null;
  od: string | null;
  do: string | null;
  sNakupmi: boolean;
  now: Date;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function denSk(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

/** Je objednávka predaj (rovnako ako `predaj_podujati`)? */
export function jePredaj(o: Pick<ObjRow, "paid_at" | "status">): boolean {
  return o.paid_at !== null || o.status === "paid" || o.status === "refunded";
}

/** Nezaplatená objednávka, ktorá ešte drží miesta. */
export function drziMiesta(o: Pick<ObjRow, "status" | "expires_at">, now: Date): boolean {
  if (o.status !== "pending" && o.status !== "awaiting_payment") return false;
  return !o.expires_at || Date.parse(o.expires_at) > now.getTime();
}

export function cisloObjednavky(o: Pick<ObjRow, "id" | "payment_vs" | "receipt_number">): string {
  if (o.receipt_number) return o.receipt_number;
  if (o.payment_vs) return String(o.payment_vs);
  return o.id.slice(0, 8).toUpperCase();
}

/** Sektor z popisu sedadla „Prízemie Vľavo · Rad 2 · 13" → „Prízemie Vľavo". */
export function sektorSedadla(label: string): string {
  const prvy = label.split(" · ")[0]?.trim();
  return prvy && prvy !== label.trim() ? prvy : "—";
}

function kanalObjednavky(o: ObjRow): Kanal {
  return o.channel === "pos" ? "pos" : "web";
}

function typPredaja(o: ObjRow, jednotkovaCena: number): string {
  if (o.payment_method === "free" || jednotkovaCena === 0) return "Bezplatná";
  if (o.promo_code) return `Kupón ${o.promo_code.toUpperCase()}`;
  if (Number(o.discount_amount || 0) > 0) return "Zľava";
  return "Plná cena";
}

export function vypocitajStatistiky(v: VstupVypoctu): Omit<StatistikyPodujatia, "podujatie"> {
  const vObdobi = (o: ObjRow) => {
    const d = denSk(o.paid_at ?? o.created_at);
    return (!v.od || d >= v.od) && (!v.do || d <= v.do);
  };

  const polozkyPodla = new Map<string, PolozkaRow[]>();
  for (const p of v.polozky) {
    const z = polozkyPodla.get(p.order_id) ?? [];
    z.push(p);
    polozkyPodla.set(p.order_id, z);
  }
  const vstupenkyPodla = new Map<string, VstupenkaRow[]>();
  for (const t of v.vstupenky) {
    const z = vstupenkyPodla.get(t.order_id) ?? [];
    z.push(t);
    vstupenkyPodla.set(t.order_id, z);
  }

  const kanaly: StatPrehlad["kanaly"] = {
    web: { vstupenky: 0, trzba: 0, objednavky: 0 },
    pos: { vstupenky: 0, trzba: 0, objednavky: 0 },
  };
  let predane = 0;
  let predaneCelkovo = 0;
  let trzba = 0;
  let objednavky = 0;
  let bezplatne = 0;
  let refundovane = 0;
  let rezervovane = 0;
  const poDnoch = new Map<string, { v: number; t: number }>();
  const riadky = new Map<string, StatRiadokDna>();

  for (const o of v.objednavky) {
    const polozky = polozkyPodla.get(o.id) ?? [];
    if (drziMiesta(o, v.now)) {
      rezervovane += polozky.reduce((s, p) => s + Number(p.quantity || 0), 0);
      continue;
    }
    if (!jePredaj(o)) continue;

    const vstupenky = vstupenkyPodla.get(o.id) ?? [];
    const platne = vstupenky.filter((t) => !t.refunded_at);
    predaneCelkovo += platne.length;
    if (!vObdobi(o)) continue;

    const netto = Number(o.total_amount) - Number(o.refunded_amount || 0);
    const kanal = kanalObjednavky(o);
    const den = denSk(o.paid_at ?? o.created_at);

    predane += platne.length;
    trzba += netto;
    refundovane += vstupenky.length - platne.length;
    if (o.status !== "refunded") {
      objednavky += 1;
      kanaly[kanal].objednavky += 1;
    }
    kanaly[kanal].vstupenky += platne.length;
    kanaly[kanal].trzba += netto;
    const dd = poDnoch.get(den) ?? { v: 0, t: 0 };
    dd.v += platne.length;
    dd.t += netto;
    poDnoch.set(den, dd);

    // Rozpis na položky: koľko platných vstupeniek patrí ktorej položke.
    // Sedadlo sa páruje podľa seat_id, zvyšné vstupenky bez sedadla sa
    // rozdelia na položky bez sedadla v poradí.
    const platneSedadla = new Set(platne.filter((t) => t.seat_id).map((t) => t.seat_id));
    let zvysokBezSedadla = platne.filter((t) => !t.seat_id).length;
    const kusy = polozky.map((p) => {
      if (p.seat_id) return platneSedadla.has(p.seat_id) ? 1 : 0;
      const k = Math.min(Number(p.quantity || 0), zvysokBezSedadla);
      zvysokBezSedadla -= k;
      return k;
    });
    // Tržba objednávky (po zľave a refundáciách) sa rozdelí podľa ceny položiek.
    const hrube = polozky.map((p) => Number(p.unit_price) * Number(p.quantity || 0));
    const hrubeSpolu = hrube.reduce((s, x) => s + x, 0);

    polozky.forEach((p, i) => {
      const zona = p.seat_id ? v.zonaTvaru.get(p.seat_id.split("::")[0]) : undefined;
      const kategoria =
        (p.ticket_type_id && v.typyVstupeniek.get(p.ticket_type_id)) ||
        zona ||
        (p.seat_id ? "Sedadlo" : p.label || "Vstupenka");
      const sektor = p.seat_id ? sektorSedadla(p.label) : "—";
      const typ = typPredaja(o, Number(p.unit_price));
      const podiel = hrubeSpolu > 0 ? hrube[i] / hrubeSpolu : 1 / polozky.length;
      if (typ === "Bezplatná") bezplatne += kusy[i];

      const kluc = [den, kanal, kategoria, sektor, typ].join("\u0000");
      const r = riadky.get(kluc) ?? {
        d: den,
        kanal,
        kategoria,
        sektor,
        typ,
        vstupenky: 0,
        trzba: 0,
      };
      r.vstupenky += kusy[i];
      r.trzba += netto * podiel;
      riadky.set(kluc, r);
    });
  }

  // Denný a kumulatívny priebeh — dni bez predaja sa doplnia, aby graf nemal diery.
  const dniZoradene = [...poDnoch.keys()].sort();
  const dni: StatDen[] = [];
  if (dniZoradene.length) {
    const prvy = v.od && v.od < dniZoradene[0] ? v.od : dniZoradene[0];
    const posledny = v.do ?? dniZoradene[dniZoradene.length - 1];
    let kv = 0;
    let kt = 0;
    for (let d = prvy, n = 0; d <= posledny && n < 1200; n++) {
      const x = poDnoch.get(d) ?? { v: 0, t: 0 };
      kv += x.v;
      kt += x.t;
      dni.push({ d, v: x.v, t: r2(x.t), kv, kt: r2(kt) });
      const dalsi = new Date(`${d}T12:00:00Z`);
      dalsi.setUTCDate(dalsi.getUTCDate() + 1);
      d = dalsi.toISOString().slice(0, 10);
    }
  }

  const volne = v.kapacita === null ? null : Math.max(0, v.kapacita - predaneCelkovo - rezervovane);

  const nakupy: StatNakup[] | null = v.sNakupmi
    ? v.objednavky
        .filter((o) => vObdobi(o))
        .map((o) => {
          const polozky = polozkyPodla.get(o.id) ?? [];
          const vst = vstupenkyPodla.get(o.id);
          return {
            id: o.id,
            cislo: cisloObjednavky(o),
            cas: o.paid_at ?? o.created_at,
            kanal: kanalObjednavky(o),
            zakaznik: o.customer_name?.trim() || "—",
            vstupenky: vst ? vst.length : polozky.reduce((s, p) => s + Number(p.quantity || 0), 0),
            suma: r2(Number(o.total_amount)),
            vratene: r2(Number(o.refunded_amount || 0)),
            stav: o.status,
          };
        })
        .sort((a, b) => b.cas.localeCompare(a.cas))
    : null;

  return {
    od: v.od,
    do: v.do,
    prehlad: {
      predane,
      trzba: r2(trzba),
      objednavky,
      priemerna_objednavka: objednavky > 0 ? r2(trzba / objednavky) : null,
      kapacita: v.kapacita,
      volne,
      obsadenost: v.kapacita ? Math.min(1, predaneCelkovo / v.kapacita) : null,
      rezervovane,
      bezplatne,
      refundovane,
      kanaly: {
        web: { ...kanaly.web, trzba: r2(kanaly.web.trzba) },
        pos: { ...kanaly.pos, trzba: r2(kanaly.pos.trzba) },
      },
    },
    dni,
    po_dnoch: [...riadky.values()]
      .filter((r) => r.vstupenky > 0 || Math.abs(r.trzba) >= 0.005)
      .map((r) => ({ ...r, trzba: r2(r.trzba) }))
      .sort(
        (a, b) =>
          b.d.localeCompare(a.d) ||
          a.kanal.localeCompare(b.kanal) ||
          a.kategoria.localeCompare(b.kategoria, "sk") ||
          a.sektor.localeCompare(b.sektor, "sk") ||
          a.typ.localeCompare(b.typ, "sk"),
      ),
    nakupy,
  };
}

// ── Načítanie z databázy ───────────────────────────────────────────────────

type EventRow = {
  id: string;
  title: string;
  venue: string | null;
  city: string | null;
  organizer_id: string;
  total_tickets: number | null;
  venue_layout_id: string | null;
};

export async function nacitajPodujatieStatistik(eventId: string): Promise<EventRow | null> {
  const { data, error } = await supabaseAdmin
    .from("events")
    .select("id, title, venue, city, organizer_id, total_tickets, venue_layout_id")
    .eq("id", eventId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as EventRow | null) ?? null;
}

const STLPCE_OBJ =
  "id, created_at, paid_at, status, channel, payment_method, total_amount, refunded_amount, discount_amount, promo_code, payment_vs, receipt_number, expires_at";

export async function nacitajStatistikyPodujatia(opts: {
  event: EventRow;
  od: string | null;
  do: string | null;
  /** Len admin — jednotlivé nákupy s menami zákazníkov. */
  sNakupmi: boolean;
  now?: Date;
}): Promise<StatistikyPodujatia> {
  const { event } = opts;
  // Meno zákazníka sa z databázy vyberie len pre admina.
  const stlpce = opts.sNakupmi ? `${STLPCE_OBJ}, customer_name` : STLPCE_OBJ;

  const [terminy, typy, objednavky, vstupenky, layout] = await Promise.all([
    vsetkyStrany<{
      id: string;
      event_date: string;
      event_time: string | null;
      status: string;
      total_tickets: number | null;
    }>((od, d) =>
      supabaseAdmin
        .from("event_dates")
        .select("id, event_date, event_time, status, total_tickets")
        .eq("event_id", event.id)
        .order("event_date")
        .order("id")
        .range(od, d),
    ),
    vsetkyStrany<{ id: string; name: string; quantity: number }>((od, d) =>
      supabaseAdmin
        .from("ticket_types")
        .select("id, name, quantity")
        .eq("event_id", event.id)
        .order("id")
        .range(od, d),
    ),
    vsetkyStrany<ObjRow>(
      (od, d) =>
        supabaseAdmin
          .from("orders")
          .select(stlpce)
          .eq("event_id", event.id)
          .order("id")
          .range(od, d) as unknown as PromiseLike<{
          data: ObjRow[] | null;
          error: { message: string } | null;
        }>,
    ),
    vsetkyStrany<VstupenkaRow>((od, d) =>
      supabaseAdmin
        .from("tickets")
        .select("order_id, seat_id, refunded_at")
        .eq("event_id", event.id)
        .order("id")
        .range(od, d),
    ),
    event.venue_layout_id
      ? supabaseAdmin
          .from("venue_layouts")
          .select("shapes")
          .eq("id", event.venue_layout_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Položky len k objednávkam, ktoré nás zaujímajú (predaj a držané miesta).
  const now = opts.now ?? new Date();
  const zaujimave = objednavky.filter((o) => jePredaj(o) || drziMiesta(o, now) || opts.sNakupmi);
  const polozky = await vsetkyPreHodnoty<PolozkaRow, string>(
    zaujimave.map((o) => o.id),
    (davka, od, d) =>
      supabaseAdmin
        .from("order_items")
        .select("order_id, label, quantity, unit_price, seat_id, ticket_type_id")
        .in("order_id", davka)
        .order("id")
        .range(od, d),
  );

  const zonaTvaru = new Map<string, string>();
  const shapes = (layout?.data as { shapes?: unknown } | null)?.shapes;
  for (const s of Array.isArray(shapes) ? shapes : []) {
    const tvar = s as { id?: string; priceCategory?: string };
    if (tvar.id && tvar.priceCategory) zonaTvaru.set(tvar.id, tvar.priceCategory);
  }

  // Kapacita rovnako ako v prehľade: súčet platných termínov.
  const platne = terminy.filter((t) => t.status !== "cancelled");
  let kapacita: number | null = platne.length ? 0 : null;
  for (const t of platne) {
    const k = kapacitaTerminu(
      t.total_tickets,
      event.total_tickets,
      typy.map((x) => Number(x.quantity || 0)),
    );
    if (k === null) {
      kapacita = null;
      break;
    }
    kapacita = (kapacita ?? 0) + k;
  }

  const vysledok = vypocitajStatistiky({
    objednavky,
    polozky,
    vstupenky,
    typyVstupeniek: new Map(typy.map((t) => [t.id, t.name])),
    zonaTvaru,
    kapacita,
    od: opts.od,
    do: opts.do,
    sNakupmi: opts.sNakupmi,
    now,
  });

  return {
    podujatie: {
      id: event.id,
      title: event.title,
      venue: event.venue,
      city: event.city,
      terminy: terminy.map((t) => ({
        id: t.id,
        datum: t.event_date,
        cas: t.event_time,
        stav: t.status,
      })),
    },
    ...vysledok,
  };
}

// ── Detail objednávky (len admin) ──────────────────────────────────────────

export type DetailObjednavky = {
  id: string;
  cislo: string;
  stav: string;
  kanal: Kanal;
  vytvorena: string;
  zaplatena: string | null;
  sposob_platby: string | null;
  brana: string | null;
  zakaznik: { meno: string | null; email: string | null; telefon: string | null };
  suma: number;
  zlava: number;
  kupon: string | null;
  vratene: number;
  dovod_vratenia: string | null;
  termin: string | null;
  polozky: { popis: string; pocet: number; cena: number }[];
  vstupenky: { miesto: string; pouzita: string | null; vratena: string | null }[];
  platby: { cas: string; suma: number; stav: string; poskytovatel: string }[];
  poznamky: { cas: string; text: string; pripnuta: boolean }[];
};

export async function nacitajDetailObjednavky(
  orderId: string,
  eventId: string,
): Promise<DetailObjednavky> {
  const { data: o, error } = await supabaseAdmin
    .from("orders")
    .select(
      "id, event_id, event_date_id, status, channel, created_at, paid_at, payment_method, payment_provider, customer_name, customer_email, customer_phone, total_amount, discount_amount, promo_code, refunded_amount, refund_reason, payment_vs, receipt_number",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // Objednávka musí patriť podujatiu, ktorého štatistiky sa práve pozerajú.
  if (!o || o.event_id !== eventId) throw new Error("Objednávka sa nenašla.");

  const [polozky, vstupenky, platby, poznamky, termin] = await Promise.all([
    supabaseAdmin
      .from("order_items")
      .select("label, quantity, unit_price")
      .eq("order_id", orderId)
      .order("created_at"),
    supabaseAdmin
      .from("tickets")
      .select("seat_label, used_at, refunded_at")
      .eq("order_id", orderId)
      .order("issued_at"),
    supabaseAdmin
      .from("payments")
      .select("created_at, amount, status, provider")
      .eq("order_id", orderId)
      .order("created_at"),
    supabaseAdmin
      .from("order_notes")
      .select("created_at, body, pinned")
      .eq("order_id", orderId)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("event_dates")
      .select("event_date, event_time")
      .eq("id", o.event_date_id)
      .maybeSingle(),
  ]);

  return {
    id: o.id,
    cislo: cisloObjednavky(o),
    stav: o.status,
    kanal: o.channel === "pos" ? "pos" : "web",
    vytvorena: o.created_at,
    zaplatena: o.paid_at,
    sposob_platby: o.payment_method,
    brana: o.payment_provider,
    zakaznik: { meno: o.customer_name, email: o.customer_email, telefon: o.customer_phone },
    suma: Number(o.total_amount),
    zlava: Number(o.discount_amount || 0),
    kupon: o.promo_code,
    vratene: Number(o.refunded_amount || 0),
    dovod_vratenia: o.refund_reason,
    termin: termin.data
      ? `${termin.data.event_date}${termin.data.event_time ? ` ${termin.data.event_time.slice(0, 5)}` : ""}`
      : null,
    polozky: (polozky.data || []).map((p) => ({
      popis: p.label,
      pocet: Number(p.quantity),
      cena: Number(p.unit_price),
    })),
    vstupenky: (vstupenky.data || []).map((t) => ({
      miesto: t.seat_label,
      pouzita: t.used_at,
      vratena: t.refunded_at,
    })),
    platby: (platby.data || []).map((p) => ({
      cas: p.created_at,
      suma: Number(p.amount),
      stav: p.status,
      poskytovatel: p.provider,
    })),
    poznamky: (poznamky.data || []).map((n) => ({
      cas: n.created_at,
      text: n.body,
      pripnuta: n.pinned,
    })),
  };
}
