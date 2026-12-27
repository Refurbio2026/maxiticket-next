// Mobilný skener vstupeniek — serverová logika pre /api/skener/* a živý
// prehľad vstupov organizátora.
//
// Na rozdiel od webovej čítačky (/scanner, autorizácia kódom podujatia) sa
// mobilný skener prihlasuje účtom organizátora: vidí len svoje podujatia a
// každý sken má autora. O vstupe a výstupe rozhoduje databázová funkcia
// `skener_zapis`, ktorá drží zámok na stave vstupenky — kód tu len overí,
// že vstupenka je platná a patrí na zvolený termín.

import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { jeAdmin, vyzadujeDvojfazove } from "@/integrations/supabase/auth-middleware";
import { verifyTicket } from "@/lib/qr-token.server";
import { jeOmCiarovyKod } from "@/lib/om-scan.server";
import { jePermanentkaPre, klucPermanentky, permanentkyPrePodujatie } from "../permanentky.server";
import { vsetkyStrany } from "@/lib/db-davky.server";
import {
  PRESIEL,
  TEXT_VYSLEDKU,
  VERZIA_PROTOKOLU,
  type OdpovedSkenu,
  type OfflineBalik,
  type PodujatieSkenera,
  type SkenZariadenia,
  type Smer,
  type StavTerminuSkenera,
  type VstupenkaBaliku,
  type VysledokSkenu,
} from "./protokol";

export type Skener = { userId: string; admin: boolean };

export class ChybaSkenera extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Odtlačok vytlačeného kódu — ten istý počíta zariadenie offline. */
export function odtlacokKodu(kod: string): string {
  return createHash("sha256").update(kod.trim()).digest("hex").slice(0, 32);
}

/** Overí prihlásenie z hlavičky `Authorization: Bearer <jwt>` a rolu. */
export async function overSkenera(request: Request): Promise<Skener> {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) {
    throw new ChybaSkenera(401, "Prihláste sa účtom organizátora.");
  }
  const token = auth.slice(7).trim();
  const url = process.env.SUPABASE_URL;
  const kluc = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !kluc) throw new ChybaSkenera(500, "Server nemá nastavené prihlasovanie.");
  const klient = createClient(url, kluc, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await klient.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) throw new ChybaSkenera(401, "Prihlásenie vypršalo. Prihláste sa znova.");

  // Admin bez druhého faktora nie je admin — rovnaké pravidlo ako v
  // `requireSupabaseAuth` a v `has_role()`.
  let admin = false;
  if (await jeAdmin(sub)) {
    const aal = (data.claims as { aal?: string }).aal;
    admin = aal === "aal2" || !(await vyzadujeDvojfazove());
  }
  if (!admin) {
    const { data: rola } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", sub)
      .eq("role", "organizer")
      .maybeSingle();
    if (!rola) {
      throw new ChybaSkenera(403, "Tento účet nemá prístup ku skeneru. Treba účet organizátora.");
    }
  }
  return { userId: sub, admin };
}

type Termin = {
  id: string;
  event_id: string;
  event_date: string;
  event_time: string;
  status: string;
  nazov: string;
  organizer_id: string;
  stav_podujatia: string;
};

async function nacitajTermin(eventDateId: string): Promise<Termin | null> {
  const { data } = await supabaseAdmin
    .from("event_dates")
    .select(
      "id, event_id, event_date, event_time, status, events!inner(title, organizer_id, status)",
    )
    .eq("id", eventDateId)
    .maybeSingle();
  if (!data) return null;
  const ev = data.events as unknown as { title: string; organizer_id: string; status: string };
  return {
    id: data.id,
    event_id: data.event_id,
    event_date: data.event_date,
    event_time: data.event_time,
    status: data.status,
    nazov: ev.title,
    organizer_id: ev.organizer_id,
    stav_podujatia: ev.status,
  };
}

/** Termín, ku ktorému má skener prístup. Cudzí termín sa tvári, že neexistuje. */
export async function terminSkenera(s: Skener, eventDateId: string): Promise<Termin> {
  const t = await nacitajTermin(eventDateId);
  if (!t || (!s.admin && t.organizer_id !== s.userId)) {
    throw new ChybaSkenera(404, "Termín sa nenašiel alebo k nemu nemáte prístup.");
  }
  return t;
}

const dnesVBratislave = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava" }).format(new Date());

function posunDni(iso: string, dni: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dni);
  return d.toISOString().slice(0, 10);
}

/** Podujatia s termínmi od včera ďalej — tie má zmysel skenovať. */
export async function podujatiaSkenera(s: Skener): Promise<PodujatieSkenera[]> {
  const od = posunDni(dnesVBratislave(), -1);
  let q = supabaseAdmin
    .from("event_dates")
    .select(
      "id, event_id, event_date, event_time, status, events!inner(id, title, venue, city, image_url, organizer_id, status)",
    )
    .gte("event_date", od)
    .neq("status", "cancelled")
    .neq("events.status", "cancelled")
    .order("event_date")
    .order("event_time")
    .limit(500);
  if (!s.admin) q = q.eq("events.organizer_id", s.userId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const podujatia = new Map<string, PodujatieSkenera>();
  for (const d of data ?? []) {
    const ev = d.events as unknown as {
      id: string;
      title: string;
      venue: string;
      city: string;
      image_url: string | null;
      status: string;
    };
    let p = podujatia.get(ev.id);
    if (!p) {
      p = {
        id: ev.id,
        nazov: ev.title,
        miesto: ev.venue,
        mesto: ev.city,
        obrazok: ev.image_url,
        terminy: [],
      };
      podujatia.set(ev.id, p);
    }
    p.terminy.push({
      id: d.id,
      datum: d.event_date,
      cas: d.event_time,
      stav: d.status,
      predane: 0,
      vnutri: 0,
    });
  }

  // Počty len pre termíny do týždňa — pri dlhom zozname by to trvalo, a ďalej
  // dopredu sa aj tak neskenuje.
  const doTyzdna = posunDni(dnesVBratislave(), 7);
  const blizke = [...podujatia.values()]
    .flatMap((p) => p.terminy)
    .filter((t) => t.datum <= doTyzdna);
  await Promise.all(
    blizke.map(async (t) => {
      const { data: r } = await supabaseAdmin.rpc("skener_suhrn", { p_event_date_id: t.id });
      const riadok = (r as Array<{ predane: number; vnutri: number }> | null)?.[0];
      t.predane = Number(riadok?.predane ?? 0);
      t.vnutri = Number(riadok?.vnutri ?? 0);
    }),
  );

  return [...podujatia.values()];
}

/** Všetky vstupenky termínu pre offline režim. Neposiela mená ani kódy. */
export async function offlineBalik(s: Skener, eventDateId: string): Promise<OfflineBalik> {
  const t = await terminSkenera(s, eventDateId);

  const vstupenky = await vsetkyStrany<{
    id: string;
    qr_code: string;
    seat_label: string | null;
    refunded_at: string | null;
    used_at: string | null;
  }>((od, po) =>
    supabaseAdmin
      .from("tickets")
      .select("id, qr_code, seat_label, refunded_at, used_at")
      .eq("event_date_id", eventDateId)
      .order("id")
      .range(od, po),
  );

  const stav = new Map<string, { vnutri: boolean; vstupov: number }>();
  for (const r of await vsetkyStrany<{ ticket_key: string; vnutri: boolean; vstupov: number }>(
    (od, po) =>
      supabaseAdmin
        .from("skener_stav")
        .select("ticket_key, vnutri, vstupov")
        .eq("event_date_id", eventDateId)
        .order("ticket_key")
        .range(od, po),
  )) {
    stav.set(r.ticket_key, r);
  }

  const out: VstupenkaBaliku[] = [];
  for (const v of vstupenky) {
    const k = `T:${v.id}`;
    const st = stav.get(k);
    const vnutri = st ? st.vnutri : !!v.used_at;
    const pouzita = st ? st.vstupov > 0 : !!v.used_at;
    out.push({
      k,
      h: odtlacokKodu(v.qr_code),
      m: v.seat_label,
      ...(v.refunded_at ? { x: 1 as const } : {}),
      ...(vnutri ? { v: 1 as const } : {}),
      ...(pouzita ? { p: 1 as const } : {}),
    });
  }

  // Permanentky zo skupiny podujatia — offline skener ich musí poznať tiež.
  for (const v of await permanentkyPrePodujatie(t.event_id)) {
    const k = klucPermanentky(v.id, eventDateId);
    const st = stav.get(k);
    out.push({
      k,
      h: odtlacokKodu(v.qr_code),
      m: v.seat_label ? `Permanentka · ${v.seat_label}` : "Permanentka",
      ...(v.refunded_at ? { x: 1 as const } : {}),
      ...(st?.vnutri ? { v: 1 as const } : {}),
      ...(st && st.vstupov > 0 ? { p: 1 as const } : {}),
    });
  }

  const { data: om } = await supabaseAdmin.rpc("om_vstupenky_terminu", {
    p_event_date_id: eventDateId,
  });
  for (const o of (om as Array<{
    id_seat: number;
    barcode: number;
    platna: boolean;
    refundovana: boolean;
    uz_pouzita: boolean;
  }> | null) ?? []) {
    const k = `OM:${o.id_seat}`;
    const st = stav.get(k);
    const vnutri = st ? st.vnutri : o.uz_pouzita;
    out.push({
      k,
      h: odtlacokKodu(String(o.barcode)),
      m: String(o.barcode),
      ...(!o.platna || o.refundovana ? { x: 1 as const } : {}),
      ...(vnutri ? { v: 1 as const } : {}),
      ...((st ? st.vstupov > 0 : o.uz_pouzita) ? { p: 1 as const } : {}),
    });
  }

  return {
    verzia: VERZIA_PROTOKOLU,
    event_id: t.event_id,
    event_date_id: t.id,
    nazov: t.nazov,
    datum: t.event_date,
    cas: t.event_time,
    stiahnute: new Date().toISOString(),
    vstupenky: out,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function datumKratko(iso: string, cas?: string | null) {
  const [, m, d] = iso.split("-");
  return `${Number(d)}. ${Number(m)}.${cas ? ` ${cas.slice(0, 5)}` : ""}`;
}

type Rozhodnutie = {
  vysledok: VysledokSkenu;
  sprava?: string;
  miesto: string | null;
  k: string | null;
  ticketId: string | null;
  source: "eticketo" | "om";
};

async function rozhodni(
  s: Skener,
  t: Termin,
  kod: string,
  smer: Smer,
  cas: string,
): Promise<Rozhodnutie> {
  const neplatna = (sprava: string, extra: Partial<Rozhodnutie> = {}): Rozhodnutie => ({
    vysledok: "invalid",
    sprava,
    miesto: null,
    k: null,
    ticketId: null,
    source: "eticketo",
    ...extra,
  });

  if (t.stav_podujatia === "cancelled") return neplatna("Podujatie je zrušené.");
  if (t.status === "cancelled") return neplatna("Termín je zrušený.");
  if (!kod) return neplatna("Prázdny kód.");

  const ticketId = verifyTicket(kod);
  const dotaz = supabaseAdmin
    .from("tickets")
    .select(
      "id, event_id, event_date_id, seat_label, holder_name, used_at, refunded_at, scan_count",
    );
  const { data: v } = ticketId
    ? await dotaz.eq("id", ticketId).maybeSingle()
    : await dotaz.eq("qr_code", kod).maybeSingle();

  if (v) {
    // Menná vstupenka: personál vidí meno držiteľa a môže ho porovnať s dokladom.
    const zaklad = {
      miesto: v.holder_name ? `${v.seat_label ?? "Vstupenka"} · ${v.holder_name}` : v.seat_label,
      k: `T:${v.id}`,
      ticketId: v.id,
      source: "eticketo" as const,
    };
    if (v.event_id !== t.event_id) {
      if (!(await jePermanentkaPre(v.event_id, t.event_id))) {
        return neplatna("Vstupenka patrí inému podujatiu.", zaklad);
      }
      // Permanentka zo skupiny: na každý termín jeden vstup, stav zvlášť pre termín.
      const k = klucPermanentky(v.id, t.id);
      if (v.refunded_at) {
        return {
          ...zaklad,
          k,
          vysledok: "refunded",
          sprava: "Permanentka bola vrátená — neplatí.",
        };
      }
      const vysledok = await zapisStav(k, t, smer, false, cas);
      if (vysledok === "valid" || vysledok === "reentry") {
        await supabaseAdmin
          .from("tickets")
          .update({
            ...(v.used_at ? {} : { used_at: cas }),
            scan_count: (v.scan_count ?? 0) + 1,
            last_scan_at: cas,
            scanned_by: s.userId,
          })
          .eq("id", v.id);
      }
      return {
        ...zaklad,
        k,
        vysledok,
        ...(vysledok === "valid" ? { sprava: "Permanentka — platná." } : {}),
      };
    }
    if (v.event_date_id !== t.id) {
      const iny = await nacitajTermin(v.event_date_id);
      return neplatna(
        iny
          ? `Vstupenka je na iný termín (${datumKratko(iny.event_date, iny.event_time)}).`
          : "Vstupenka je na iný termín.",
        zaklad,
      );
    }
    if (v.refunded_at) {
      return { ...zaklad, vysledok: "refunded", sprava: "Vstupenka bola vrátená — neplatí." };
    }
    const vysledok = await zapisStav(zaklad.k, t, smer, !!v.used_at, cas);
    if (vysledok === "valid" || vysledok === "reentry") {
      // Prvý vstup zapíše aj do vstupenky — z `used_at` čítajú štatistiky,
      // kontroly účtovania aj webová čítačka.
      await supabaseAdmin
        .from("tickets")
        .update({
          ...(v.used_at ? {} : { used_at: cas }),
          scan_count: (v.scan_count ?? 0) + 1,
          last_scan_at: cas,
          scanned_by: s.userId,
        })
        .eq("id", v.id);
    }
    return { ...zaklad, vysledok };
  }

  // Vstupenka zo starého systému (číselný čiarový kód) — len cez potvrdenú väzbu.
  if (jeOmCiarovyKod(kod)) {
    const barcode = Number(kod.trim());
    const { data, error } = await supabaseAdmin.rpc("om_najdi_vstupenku", {
      p_event_id: t.event_id,
      p_barcode: barcode,
    });
    if (error) throw new Error(error.message);
    const najdene = (data ?? []) as Array<{
      id_seat: number;
      id_plan: number;
      event_date_id: string | null;
      category: string;
      suspicious: boolean;
      vanished_at: string | null;
      uz_skenovana_v_om: boolean;
      skenovana_u_nas_at: string | null;
      refundovana: boolean;
    }>;
    const o = najdene.find((x) => x.event_date_id === t.id);
    if (!o && najdene.length) return neplatna("Vstupenka je na iný termín.");
    if (o) {
      const zaklad = {
        miesto: String(barcode),
        k: `OM:${o.id_seat}`,
        ticketId: null,
        source: "om" as const,
      };
      if (o.vanished_at) return neplatna("Vstupenka už v starom systéme neexistuje.", zaklad);
      if (o.refundovana)
        return { ...zaklad, vysledok: "refunded", sprava: "Vstupenka bola vrátená — neplatí." };
      if (
        o.suspicious ||
        o.category === "free" ||
        (o.category !== "sold" && o.category !== "abo")
      ) {
        return neplatna("Vstupenka nie je platný predaj.", zaklad);
      }
      const uzPouzita = o.uz_skenovana_v_om || o.skenovana_u_nas_at !== null;
      const vysledok = await zapisStav(zaklad.k, t, smer, uzPouzita, cas);
      if (vysledok === "valid") {
        // Webová čítačka pozná prvé použitie OM vstupenky z `om_ticket_scans`.
        const { error: e } = await supabaseAdmin.from("om_ticket_scans").insert({
          id_seat: o.id_seat,
          id_plan: o.id_plan,
          barcode,
          event_id: t.event_id,
          event_date_id: t.id,
          result: "valid",
          scanned_by: s.userId,
          scanner_name: "Mobilný skener",
        });
        if (e && e.code !== "23505") console.error("om_ticket_scans", e.message);
      }
      return { ...zaklad, vysledok };
    }
  }

  return neplatna("Neplatná vstupenka.");
}

async function zapisStav(
  k: string,
  t: Termin,
  smer: Smer,
  uzPouzita: boolean,
  cas: string,
): Promise<VysledokSkenu> {
  const { data, error } = await supabaseAdmin.rpc("skener_zapis", {
    p_ticket_key: k,
    p_event_id: t.event_id,
    p_event_date_id: t.id,
    p_smer: smer,
    p_uz_pouzita: uzPouzita,
    p_cas: cas,
  });
  if (error) throw new Error(`skener_zapis: ${error.message}`);
  return data as VysledokSkenu;
}

function rozumnyCas(cas: string | undefined): string {
  const teraz = Date.now();
  const t = cas ? Date.parse(cas) : NaN;
  // Zariadenie s pokazenými hodinami nesmie zapisovať do budúcnosti ani do
  // dávnej minulosti — offline skeny sú najviac pár dní staré.
  if (!Number.isFinite(t) || t > teraz + 5 * 60_000 || t < teraz - 7 * 86_400_000) {
    return new Date(teraz).toISOString();
  }
  return new Date(t).toISOString();
}

/** Spracuje jeden sken zo zariadenia. Opakované poslanie toho istého `id` vráti pôvodný výsledok. */
export async function spracujSken(
  s: Skener,
  sken: SkenZariadenia,
  opts: { offline: boolean; userAgent: string | null; terminy?: Map<string, Termin> },
): Promise<OdpovedSkenu> {
  const id = UUID.test(sken.id ?? "") ? sken.id : crypto.randomUUID();
  const kod = String(sken.kod ?? "")
    .trim()
    .slice(0, 300);
  const smer: Smer = sken.smer === "out" ? "out" : "in";

  const { data: uz } = await supabaseAdmin
    .from("ticket_scans")
    .select("result, message, seat_label, ticket_key")
    .eq("client_scan_id", id)
    .maybeSingle();
  if (uz)
    return odpoved(id, uz.result as VysledokSkenu, uz.message, uz.seat_label, uz.ticket_key, sken);

  let t = opts.terminy?.get(sken.event_date_id);
  if (!t) {
    t = await terminSkenera(s, sken.event_date_id);
    opts.terminy?.set(sken.event_date_id, t);
  }

  const cas = rozumnyCas(sken.cas);
  const r = await rozhodni(s, t, kod, smer, cas);
  const sprava = r.sprava ?? TEXT_VYSLEDKU[r.vysledok];

  const { error } = await supabaseAdmin.from("ticket_scans").insert({
    ticket_id: r.ticketId,
    event_id: t.event_id,
    event_date_id: t.id,
    qr_token: kod.slice(0, 200),
    result: r.vysledok,
    direction: smer,
    scanned_by: s.userId,
    scanner_name: sken.zariadenie ? String(sken.zariadenie).slice(0, 80) : "Mobilný skener",
    user_agent: opts.userAgent?.slice(0, 300) ?? null,
    client_scan_id: id,
    scanned_at_client: sken.cas ? cas : null,
    offline: opts.offline,
    source: r.source,
    ticket_key: r.k,
    seat_label: r.miesto,
    message: sprava,
  });
  if (error?.code === "23505") {
    // Ten istý sken prišiel súbežne dvakrát — platí ten, ktorý sa zapísal.
    const { data: prvy } = await supabaseAdmin
      .from("ticket_scans")
      .select("result, message, seat_label, ticket_key")
      .eq("client_scan_id", id)
      .maybeSingle();
    if (prvy)
      return odpoved(
        id,
        prvy.result as VysledokSkenu,
        prvy.message,
        prvy.seat_label,
        prvy.ticket_key,
        sken,
      );
  } else if (error) {
    console.error("ticket_scans zápis zlyhal", error.message);
  }

  return odpoved(id, r.vysledok, sprava, r.miesto, r.k, sken);
}

function odpoved(
  id: string,
  vysledok: VysledokSkenu,
  sprava: string | null,
  miesto: string | null,
  k: string | null,
  sken: SkenZariadenia,
): OdpovedSkenu {
  return {
    id,
    ok: vysledok === "valid" || vysledok === "reentry" || vysledok === "exit",
    vysledok,
    sprava: sprava ?? TEXT_VYSLEDKU[vysledok],
    miesto,
    k,
    // Rozpor = zariadenie offline človeka pustilo (alebo odmietlo) a server by
    // rozhodol opačne — typicky vstupenka prešla medzitým na inom zariadení.
    ...(sken.offline_vysledok &&
    PRESIEL.includes(sken.offline_vysledok) !== PRESIEL.includes(vysledok)
      ? { rozpor: true }
      : {}),
  };
}

/** Súhrn a posledné skeny termínu — pre skener aj živý prehľad organizátora. */
export async function stavTerminuSkenera(
  s: Skener,
  eventDateId: string,
  pocet = 50,
): Promise<StavTerminuSkenera> {
  const t = await terminSkenera(s, eventDateId);
  const [{ data: suhrn, error: e1 }, { data: skeny, error: e2 }] = await Promise.all([
    supabaseAdmin.rpc("skener_suhrn", { p_event_date_id: t.id }),
    supabaseAdmin
      .from("ticket_scans")
      .select(
        "id, created_at, scanned_at_client, direction, result, seat_label, scanner_name, offline, message",
      )
      .eq("event_date_id", t.id)
      .order("created_at", { ascending: false })
      .limit(Math.min(Math.max(pocet, 1), 200)),
  ]);
  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);
  const r = (suhrn as Array<Record<string, number>> | null)?.[0] ?? {};
  return {
    event_date_id: t.id,
    predane: Number(r.predane ?? 0),
    vnutri: Number(r.vnutri ?? 0),
    vstupov: Number(r.vstupov ?? 0),
    vystupov: Number(r.vystupov ?? 0),
    odmietnute: Number(r.odmietnute ?? 0),
    posledne: (skeny ?? []).map((x) => ({
      id: x.id,
      cas: x.scanned_at_client ?? x.created_at,
      smer: (x.direction as Smer | null) ?? null,
      vysledok: x.result as VysledokSkenu,
      miesto: x.seat_label,
      zariadenie: x.scanner_name,
      offline: !!x.offline,
      sprava: x.message,
    })),
  };
}

/** Odpoveď API pri chybe — vždy JSON so slovenskou hláškou. */
export function chybaAkoOdpoved(e: unknown): Response {
  if (e instanceof ChybaSkenera) {
    return Response.json({ chyba: e.message }, { status: e.status });
  }
  console.error("skener API", e);
  return Response.json({ chyba: "Na serveri nastala chyba. Skúste to znova." }, { status: 500 });
}
