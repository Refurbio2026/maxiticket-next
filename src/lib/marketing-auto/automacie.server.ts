// Automatizovaný marketing — beh z cronu (`/api/public/payments/reconcile`).
//
// LEN odberatelia newslettera (potvrdený súhlas, neodhlásení). Brzdy:
//   - pravidlo musí byť zapnuté v admine (`marketing_automacie`),
//   - nič sa neposiela v noci (20:00–8:00 v Bratislave),
//   - najviac STROP_ZA_TYZDEN e-mailov na adresu za 7 dní,
//   - rovnaká vec tomu istému človeku len raz (unikátny index v `marketing_odoslane`;
//     riadok sa zapíše PRED odoslaním, takže ani dva súbežné behy nepošlú dvakrát),
//   - najviac STROP_ZA_BEH e-mailov za beh.
// Zlyhanie jedného pravidla nezastaví ostatné.
import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderEmail } from "@/lib/email-templates.server";
import type { TemplateKey, TemplateVars } from "@/lib/email-templates";
import { isMailConfigured, sendMail } from "@/lib/mailer.server";
import { siteUrl } from "@/lib/site-url.server";
import { vsetkyPreHodnoty, vsetkyStrany } from "@/lib/db-davky.server";
import { errorMessage } from "@/lib/error-message";
import { kapacitaTerminu } from "@/lib/prehlad-podujati.server";
import { slabyPredaj } from "@/lib/slaby-predaj";
import { odkazOdhlasenia, odkazOdhlaseniaJednymKlikom } from "./odhlasenie.server";
import {
  PRAVIDLA,
  STROP_ZA_BEH,
  datumSk,
  denBa,
  eur,
  isoTyzden,
  jeCasNaSuhrn,
  jeTichyCas,
  krstneMeno,
  odporucania,
  podStropom,
  posunDen,
  zoznamPodujatiHtml,
  type Pravidlo,
} from "./pravidla";

type Odberatel = { email: string; meno: string };

/** Čas behu — nanečisto sa dá podstrčiť iný (simulácia dňa). */
let TERAZ = new Date();

export type VysledokPravidla = { odoslane: number; preskocene: number; chyby: number };
export type VysledokAutomacii = {
  stav: "hotovo" | "vypnute" | "tichy_cas" | "bez_mailu" | "bez_odberatelov";
  pravidla: Partial<Record<Pravidlo, VysledokPravidla | { chyba: string }>>;
};

async function odberatelia(): Promise<Map<string, Odberatel>> {
  const rows = await vsetkyStrany<{ email: string; first_name: string | null }>((od, d) =>
    supabaseAdmin
      .from("newsletter_subscribers")
      .select("email, first_name")
      .not("confirmed_at", "is", null)
      .is("unsubscribed_at", null)
      .order("id")
      .range(od, d),
  );
  const m = new Map<string, Odberatel>();
  for (const r of rows) {
    const email = r.email.trim().toLowerCase();
    if (email) m.set(email, { email, meno: krstneMeno(r.first_name) });
  }
  return m;
}

/** Odosielanie so stropmi; jeden objekt na beh. */
class Odosielac {
  zostava = STROP_ZA_BEH;
  /** Nanečisto: nič sa nezapíše ani nepošle, len sa spočíta. */
  nasucho = false;
  constructor(private tyzden: Map<string, number>) {}

  static async vytvor(): Promise<Odosielac> {
    const od = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const rows = await vsetkyStrany<{ email: string }>((o, d) =>
      supabaseAdmin
        .from("marketing_odoslane")
        .select("email")
        .eq("stav", "ok")
        .gte("odoslane_at", od)
        .order("id")
        .range(o, d),
    );
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.email.toLowerCase(), (m.get(r.email.toLowerCase()) ?? 0) + 1);
    return new Odosielac(m);
  }

  /** Vráti „ok“, „uz“ (už poslané), „strop“ alebo „chyba“. */
  async posli(o: {
    pravidlo: Pravidlo;
    sablona: TemplateKey;
    komu: Odberatel;
    kluc: string;
    eventId?: string | null;
    orderId?: string | null;
    vars: (odkaz: (cesta: string) => string) => TemplateVars;
  }): Promise<"ok" | "uz" | "strop" | "chyba"> {
    if (this.zostava <= 0) return "strop";
    if (!podStropom(this.tyzden.get(o.komu.email) ?? 0)) return "strop";
    if (this.nasucho) {
      const { count } = await supabaseAdmin
        .from("marketing_odoslane")
        .select("id", { count: "exact", head: true })
        .eq("pravidlo", o.pravidlo)
        .ilike(
          "email",
          o.komu.email.replace(/[\\%_]/g, (c) => `\\${c}`),
        )
        .eq("kluc", o.kluc);
      if ((count ?? 0) > 0) return "uz";
      // Vyskúša aj zloženie e-mailu (šablóna + premenné), len ho nepošle.
      await renderEmail(o.sablona, { meno: o.komu.meno, ...o.vars((c) => c), odhlasit_url: "#" });
      this.zostava--;
      this.tyzden.set(o.komu.email, (this.tyzden.get(o.komu.email) ?? 0) + 1);
      return "ok";
    }

    const token = crypto.randomBytes(16).toString("hex");
    // Rezervácia pred odoslaním — unikátny index zastaví druhé odoslanie.
    const { error: rez } = await supabaseAdmin.from("marketing_odoslane").insert({
      pravidlo: o.pravidlo,
      email: o.komu.email,
      kluc: o.kluc,
      token,
      event_id: o.eventId ?? null,
      order_id: o.orderId ?? null,
    });
    if (rez) {
      if (rez.code === "23505") return "uz";
      throw new Error(rez.message);
    }

    const odkaz = (cesta: string) =>
      `${siteUrl()}/api/public/marketing/klik?t=${token}&u=${encodeURIComponent(cesta)}`;
    try {
      const r = await renderEmail(o.sablona, {
        meno: o.komu.meno,
        ...o.vars(odkaz),
        odhlasit_url: odkazOdhlasenia(o.komu.email),
      });
      const sent = await sendMail({
        to: o.komu.email,
        subject: r.subject,
        html: r.html,
        text: r.text,
        headers: {
          "List-Unsubscribe": `<${odkazOdhlaseniaJednymKlikom(o.komu.email)}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      await supabaseAdmin.from("email_logs").insert({
        order_id: o.orderId ?? null,
        recipient: o.komu.email,
        subject: r.subject,
        provider: "resend",
        provider_message_id: sent.ok ? sent.id : null,
        status: sent.ok ? "ok" : "error",
        error_message: sent.ok ? null : sent.message,
      });
      if (!sent.ok) {
        await supabaseAdmin
          .from("marketing_odoslane")
          .update({ stav: "error", chyba: sent.message.slice(0, 500) })
          .eq("token", token);
        return "chyba";
      }
      this.zostava--;
      this.tyzden.set(o.komu.email, (this.tyzden.get(o.komu.email) ?? 0) + 1);
      return "ok";
    } catch (e) {
      await supabaseAdmin
        .from("marketing_odoslane")
        .update({ stav: "error", chyba: errorMessage(e).slice(0, 500) })
        .eq("token", token);
      return "chyba";
    }
  }
}

const pripocitaj = (v: VysledokPravidla, r: "ok" | "uz" | "strop" | "chyba") => {
  if (r === "ok") v.odoslane++;
  else if (r === "chyba") v.chyby++;
  else v.preskocene++;
};

// --- podujatia v predaji ------------------------------------------------------

type Buduce = {
  id: string;
  organizer_id: string;
  title: string;
  venue: string | null;
  city: string | null;
  category: string | null;
  image_url: string | null;
  total_tickets: number | null;
  created_at: string;
  updated_at: string;
  cenaOd: number | null;
  termin: { id: string; datum: string; cas: string | null; total_tickets: number | null };
  datum: string;
};

/** Zverejnené podujatia (aj do exportu) s najbližším budúcim termínom v predaji. */
async function podujatiaVPredaji(): Promise<Buduce[]> {
  const dnes = denBa(TERAZ);
  const { data, error } = await supabaseAdmin
    .from("events")
    .select(
      "id, organizer_id, title, venue, city, category, image_url, base_price, total_tickets, created_at, updated_at, event_dates(id, event_date, event_time, status, total_tickets), ticket_types(price)",
    )
    .eq("status", "published")
    .eq("v_exporte", true)
    .limit(1000);
  if (error) throw new Error(error.message);
  const out: Buduce[] = [];
  for (const e of data ?? []) {
    const terminy = (
      (e.event_dates ?? []) as {
        id: string;
        event_date: string;
        event_time: string | null;
        status: string;
        total_tickets: number | null;
      }[]
    )
      .filter((d) => d.status === "on_sale" && d.event_date >= dnes)
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
    const t = terminy[0];
    if (!t) continue;
    const ceny = ((e.ticket_types ?? []) as { price: number | null }[])
      .map((x) => Number(x.price))
      .filter((c) => c > 0);
    const zaklad = Number(e.base_price ?? 0);
    out.push({
      id: e.id,
      organizer_id: e.organizer_id,
      title: e.title,
      venue: e.venue,
      city: e.city,
      category: e.category,
      image_url: e.image_url,
      total_tickets: e.total_tickets,
      created_at: e.created_at,
      updated_at: e.updated_at,
      cenaOd: ceny.length ? Math.min(...ceny) : zaklad > 0 ? zaklad : null,
      termin: { id: t.id, datum: t.event_date, cas: t.event_time, total_tickets: t.total_tickets },
      datum: t.event_date,
    });
  }
  return out.sort((a, b) => a.datum.localeCompare(b.datum));
}

const doZoznamu = (e: Buduce, odkaz: (c: string) => string) => ({
  id: e.id,
  title: e.title,
  datum: e.termin.datum,
  cas: e.termin.cas,
  venue: e.venue,
  city: e.city,
  image_url: e.image_url,
  cenaOd: e.cenaOd,
  url: odkaz(`/events/${e.id}`),
});

/** E-maily (lowercase), ktoré majú zaplatenú objednávku na podujatie. */
async function kupujuci(eventIds: string[]): Promise<Map<string, Set<string>>> {
  const rows = await vsetkyPreHodnoty<{ event_id: string; customer_email: string | null }, string>(
    eventIds,
    (davka, od, d) =>
      supabaseAdmin
        .from("orders")
        .select("event_id, customer_email")
        .in("event_id", davka)
        .eq("status", "paid")
        .order("id")
        .range(od, d),
  );
  const m = new Map<string, Set<string>>();
  for (const r of rows) {
    const email = (r.customer_email ?? "").trim().toLowerCase();
    if (!email) continue;
    if (!m.has(r.event_id)) m.set(r.event_id, new Set());
    m.get(r.event_id)!.add(email);
  }
  return m;
}

// --- pravidlá -----------------------------------------------------------------

async function nedokoncenyNakup(odb: Map<string, Odberatel>, os: Odosielac) {
  const v: VysledokPravidla = { odoslane: 0, preskocene: 0, chyby: 0 };
  const teraz = TERAZ.getTime();
  const { data: objednavky, error } = await supabaseAdmin
    .from("orders")
    .select("id, event_id, customer_email, expires_at")
    .eq("status", "expired")
    .gte("expires_at", new Date(teraz - 48 * 3600_000).toISOString())
    .lte("expires_at", new Date(teraz - 3600_000).toISOString())
    .limit(1000);
  if (error) throw new Error(error.message);
  const relevantne = (objednavky ?? []).filter((o) =>
    odb.has((o.customer_email ?? "").trim().toLowerCase()),
  );
  if (!relevantne.length) return v;

  const vPredaji = new Map((await podujatiaVPredaji()).map((e) => [e.id, e]));
  const eventIds = [...new Set(relevantne.map((o) => o.event_id))].filter((id) => vPredaji.has(id));
  const kupili = await kupujuci(eventIds);

  for (const o of relevantne) {
    const email = (o.customer_email ?? "").trim().toLowerCase();
    const e = vPredaji.get(o.event_id);
    // Podujatie už nie je v predaji alebo si ho človek medzitým kúpil.
    if (!e || kupili.get(o.event_id)?.has(email)) {
      v.preskocene++;
      continue;
    }
    pripocitaj(
      v,
      await os.posli({
        pravidlo: "nedokonceny_nakup",
        sablona: "auto_nedokonceny_nakup",
        komu: odb.get(email)!,
        kluc: o.event_id,
        eventId: o.event_id,
        orderId: o.id,
        vars: (odkaz) => ({
          event_title: e.title,
          event_date: datumSk(e.termin.datum),
          event_time: (e.termin.cas ?? "").slice(0, 5),
          venue: e.venue,
          city: e.city,
          event_url: odkaz(`/events/${e.id}`),
        }),
      }),
    );
  }
  return v;
}

async function poPodujati(odb: Map<string, Odberatel>, os: Odosielac) {
  const v: VysledokPravidla = { odoslane: 0, preskocene: 0, chyby: 0 };
  const vcera = posunDen(denBa(TERAZ), -1);
  const { data: terminy, error } = await supabaseAdmin
    .from("event_dates")
    .select("id, event_id")
    .eq("event_date", vcera)
    .eq("status", "on_sale");
  if (error) throw new Error(error.message);
  if (!terminy?.length) return v;

  const kandidati = await podujatiaVPredaji();
  for (const t of terminy) {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("id, organizer_id, title, city, category, status")
      .eq("id", t.event_id)
      .maybeSingle();
    if (!ev || ev.status === "cancelled") continue;
    const tipy = odporucania(ev, kandidati);
    if (!tipy.length) continue; // bez odporúčaní nemá e-mail čo ponúknuť

    const objednavky = await vsetkyStrany<{ id: string; customer_email: string | null }>((od, d) =>
      supabaseAdmin
        .from("orders")
        .select("id, customer_email")
        .eq("event_date_id", t.id)
        .eq("status", "paid")
        .order("id")
        .range(od, d),
    );
    const videne = new Set<string>();
    for (const o of objednavky) {
      const email = (o.customer_email ?? "").trim().toLowerCase();
      if (!odb.has(email) || videne.has(email)) continue;
      videne.add(email);
      pripocitaj(
        v,
        await os.posli({
          pravidlo: "po_podujati",
          sablona: "auto_po_podujati",
          komu: odb.get(email)!,
          kluc: t.id,
          eventId: ev.id,
          orderId: o.id,
          vars: (odkaz) => ({
            event_title: ev.title,
            podujatia_html: zoznamPodujatiHtml(tipy.map((x) => doZoznamu(x, odkaz))),
            katalog_url: odkaz("/events"),
          }),
        }),
      );
    }
  }
  return v;
}

async function noveSuhrn(odb: Map<string, Odberatel>, os: Odosielac) {
  const v: VysledokPravidla = { odoslane: 0, preskocene: 0, chyby: 0 };
  if (!os.nasucho && !jeCasNaSuhrn(TERAZ)) return v;
  const tyzden = isoTyzden(denBa(TERAZ));

  const vPredaji = await podujatiaVPredaji();
  let { data: zaradene } = await supabaseAdmin
    .from("marketing_suhrn")
    .select("event_id")
    .eq("tyzden", tyzden);
  if (!zaradene?.length) {
    // Nové = v súhrne ešte neboli a za posledných 8 dní vznikli alebo sa menili
    // (zverejnenie mení updated_at). Bez tohto obmedzenia by prvý súhrn
    // vyhlásil za „nové" celý katalóg.
    const { data: uz } = await supabaseAdmin.from("marketing_suhrn").select("event_id");
    const boli = new Set((uz ?? []).map((r) => r.event_id));
    const hranica = new Date(TERAZ.getTime() - 8 * 86_400_000).toISOString();
    const nove = vPredaji.filter(
      (e) => !boli.has(e.id) && (e.created_at >= hranica || e.updated_at >= hranica),
    );
    if (!nove.length) return v;
    if (os.nasucho) zaradene = nove.map((e) => ({ event_id: e.id }));
    else
      await supabaseAdmin.from("marketing_suhrn").upsert(
        nove.map((e) => ({ event_id: e.id, tyzden })),
        { onConflict: "event_id", ignoreDuplicates: true },
      );
    if (!os.nasucho)
      ({ data: zaradene } = await supabaseAdmin
        .from("marketing_suhrn")
        .select("event_id")
        .eq("tyzden", tyzden));
  }
  const ids = new Set((zaradene ?? []).map((r) => r.event_id));
  const zoznam = vPredaji.filter((e) => ids.has(e.id)).slice(0, 8);
  if (!zoznam.length) return v;

  for (const komu of odb.values()) {
    if (os.zostava <= 0) break;
    pripocitaj(
      v,
      await os.posli({
        pravidlo: "nove_podujatia",
        sablona: "auto_nove_podujatia",
        komu,
        kluc: tyzden,
        vars: (odkaz) => ({
          pocet: String(zoznam.length),
          podujatia_html: zoznamPodujatiHtml(zoznam.map((x) => doZoznamu(x, odkaz))),
          katalog_url: odkaz("/events"),
        }),
      }),
    );
  }
  return v;
}

async function slabyPredajPropagacia(odb: Map<string, Odberatel>, os: Odosielac) {
  const v: VysledokPravidla = { odoslane: 0, preskocene: 0, chyby: 0 };
  const { data: org } = await supabaseAdmin
    .from("pixel_settings")
    .select("organizer_id")
    .eq("auto_promote", true);
  const vPredaji = await podujatiaVPredaji();
  // Nanečisto sa skúšajú všetci organizátori, nie len tí so zapnutou propagáciou.
  const organizatori = new Set(
    os.nasucho ? vPredaji.map((e) => e.organizer_id) : (org ?? []).map((r) => r.organizer_id),
  );
  if (!organizatori.size) return v;

  const dnes = denBa(TERAZ);
  for (const e of vPredaji.filter((x) => organizatori.has(x.organizer_id))) {
    // Na podujatie, ktoré je dnes, už e-mail nepomôže.
    if (e.termin.datum <= dnes) continue;
    const [{ data: typy }, { count: predane }] = await Promise.all([
      supabaseAdmin.from("ticket_types").select("quantity").eq("event_id", e.id),
      supabaseAdmin
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .eq("event_date_id", e.termin.id)
        .is("refunded_at", null),
    ]);
    const kapacita = kapacitaTerminu(
      e.termin.total_tickets,
      e.total_tickets,
      (typy ?? []).map((t) => Number(t.quantity ?? 0)),
    );
    const obsadenost = kapacita ? Math.min(1, (predane ?? 0) / kapacita) : null;
    if (!slabyPredaj({ termin: e.termin.datum, obsadenost }, dnes)) continue;

    // Publikum: odberatelia, ktorí kupovali v rovnakom meste alebo žánri.
    if (!e.city && !e.category) continue;
    const { data: minule } = await supabaseAdmin
      .from("events")
      .select("id")
      .or(
        [
          e.city ? `city.eq.${JSON.stringify(e.city)}` : null,
          e.category ? `category.eq.${JSON.stringify(e.category)}` : null,
        ]
          .filter(Boolean)
          .join(","),
      )
      .limit(1000);
    const zdrojove = (minule ?? []).map((r) => r.id).filter((id) => id !== e.id);
    const kupili = await kupujuci([...zdrojove, e.id]);
    const uzMaju = kupili.get(e.id) ?? new Set<string>();
    const publikum = new Set<string>();
    for (const id of zdrojove)
      for (const em of kupili.get(id) ?? []) if (odb.has(em) && !uzMaju.has(em)) publikum.add(em);

    for (const email of publikum) {
      if (os.zostava <= 0) break;
      pripocitaj(
        v,
        await os.posli({
          pravidlo: "slaby_predaj",
          sablona: "auto_slaby_predaj",
          komu: odb.get(email)!,
          kluc: e.id,
          eventId: e.id,
          vars: (odkaz) => ({
            event_title: e.title,
            event_date: datumSk(e.termin.datum),
            event_time: (e.termin.cas ?? "").slice(0, 5),
            venue: e.venue,
            city: e.city,
            cena_od: e.cenaOd ? eur(e.cenaOd) : null,
            event_url: odkaz(`/events/${e.id}`),
          }),
        }),
      );
    }
  }
  return v;
}

const BEH: Record<
  Pravidlo,
  (o: Map<string, Odberatel>, s: Odosielac) => Promise<VysledokPravidla>
> = {
  nedokonceny_nakup: nedokoncenyNakup,
  po_podujati: poPodujati,
  nove_podujatia: noveSuhrn,
  slaby_predaj: slabyPredajPropagacia,
};

/**
 * `nasucho` = kontrolný beh: všetky pravidlá (aj vypnuté), bez ohľadu na čas,
 * nič sa nepošle ani nezapíše. `kazdyKupujuci` (len nanečisto) berie ako
 * odberateľa každého, kto kedy zaplatil — aby sa dali overiť dotazy aj
 * s prázdnym zoznamom odberateľov.
 */
export async function spustiAutomacie(
  opts: { now?: Date; nasucho?: boolean; kazdyKupujuci?: boolean } = {},
): Promise<VysledokAutomacii> {
  const now = opts.now ?? new Date();
  TERAZ = now;
  const { data: nastavenia, error } = await supabaseAdmin
    .from("marketing_automacie")
    .select("pravidlo, zapnute");
  if (error) throw new Error(error.message);
  const zapnute = opts.nasucho
    ? new Set<string>(PRAVIDLA.map((p) => p.id))
    : new Set((nastavenia ?? []).filter((r) => r.zapnute).map((r) => r.pravidlo));
  if (!zapnute.size) return { stav: "vypnute", pravidla: {} };
  if (!opts.nasucho && jeTichyCas(now)) return { stav: "tichy_cas", pravidla: {} };
  if (!opts.nasucho && !isMailConfigured()) return { stav: "bez_mailu", pravidla: {} };

  const odb = await odberatelia();
  if (opts.nasucho && opts.kazdyKupujuci) {
    const kupy = await vsetkyStrany<{
      customer_email: string | null;
      customer_name: string | null;
    }>((o, d) =>
      supabaseAdmin
        .from("orders")
        .select("customer_email, customer_name")
        .in("status", ["paid", "expired"])
        .order("id")
        .range(o, d),
    );
    for (const k of kupy) {
      const email = (k.customer_email ?? "").trim().toLowerCase();
      if (email && !odb.has(email)) odb.set(email, { email, meno: krstneMeno(k.customer_name) });
    }
  }
  if (!odb.size) return { stav: "bez_odberatelov", pravidla: {} };

  const os = await Odosielac.vytvor();
  os.nasucho = !!opts.nasucho;
  const vysledok: VysledokAutomacii = { stav: "hotovo", pravidla: {} };
  // Poradie = priorita pri strope na adresu: najprv to, čo sa týka konkrétneho
  // nákupu človeka, súhrn a propagácia až potom.
  for (const p of PRAVIDLA.map((x) => x.id)) {
    if (!zapnute.has(p)) continue;
    try {
      vysledok.pravidla[p] = await BEH[p](odb, os);
    } catch (e) {
      vysledok.pravidla[p] = { chyba: errorMessage(e) };
    }
  }
  return vysledok;
}
