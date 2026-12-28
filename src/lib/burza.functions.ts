// Burza vstupeniek — serverové funkcie pre zákazníka (ponuka z účtu) a pre
// verejnú stránku podujatia (zoznam ponúk a nákup). Logika vysporiadania je
// v burza.server.ts. Cenu nikdy neberieme od klienta.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { presnyLike } from "./like";

async function emailPouzivatela(userId: string, claims: unknown): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let email = (claims as { email?: string } | undefined)?.email;
  if (!email) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    email = data.user?.email ?? undefined;
  }
  return email ?? null;
}

async function terminVPredaji(eventDateId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: d } = await supabaseAdmin
    .from("event_dates")
    .select("id, event_id, event_date, event_time, status, events!inner(status)")
    .eq("id", eventDateId)
    .maybeSingle();
  if (!d) return null;
  const ev = d.events as unknown as { status: string };
  const dnes = new Date().toISOString().slice(0, 10);
  if (ev.status !== "published" || d.status !== "on_sale" || d.event_date < dnes) return null;
  return d;
}

/** Ponúknuť vlastnú zaplatenú vstupenku na burzu. */
export const ponukniNaBurzu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ ticket_id: z.string().uuid(), nahlad: z.boolean().optional() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { nominalnaCena, nastavenieBurzy, sumaPrePredavajuceho } = await import("./burza.server");
    const { vyplataZBurzy } = await import("./burza-poplatok");
    const email = await emailPouzivatela(context.userId, context.claims);
    if (!email) throw new Error("Účet nemá e-mail.");

    const { data: t } = await supabaseAdmin
      .from("tickets")
      .select("id, order_id, event_id, event_date_id, seat_id, seat_label, used_at, refunded_at")
      .eq("id", data.ticket_id)
      .maybeSingle();
    if (!t) throw new Error("Vstupenka sa nenašla.");
    const { data: o } = await supabaseAdmin
      .from("orders")
      .select("id, status, customer_email, channel, payment_method, currency")
      .eq("id", t.order_id)
      .ilike("customer_email", presnyLike(email))
      .maybeSingle();
    // Cudzia vstupenka sa tvári ako neexistujúca.
    if (!o) throw new Error("Vstupenka sa nenašla.");
    if (o.status !== "paid") throw new Error("Ponúknuť sa dá len zaplatená vstupenka.");
    if (o.channel === "pos" && (o.payment_method === "cash" || o.payment_method === "free")) {
      throw new Error("Vstupenku kúpenú v hotovosti alebo zadarmo nie je možné ponúknuť na burze.");
    }
    if (t.refunded_at) throw new Error("Vstupenka bola vrátená.");
    if (t.used_at) throw new Error("Použitú vstupenku nie je možné ponúknuť.");
    if (!(await terminVPredaji(t.event_date_id))) {
      throw new Error("Na tento termín sa už nepredáva — burza je zatvorená.");
    }
    const nom = await nominalnaCena(t);
    if (!nom) throw new Error("K vstupenke sa nenašla cena — kontaktujte podporu.");
    // Predávajúci vidí pred ponukou, koľko mu po predaji vrátime; poplatok sa
    // zafixuje k ponuke, neskoršia zmena nastavenia ho už nezmení.
    const rozpis = vyplataZBurzy(
      await sumaPrePredavajuceho(t.order_id, nom.cena),
      await nastavenieBurzy(),
    );
    if (data.nahlad) {
      return { id: null, cena: nom.cena, mena: o.currency || "EUR", ...rozpis };
    }

    const { data: p, error } = await supabaseAdmin
      .from("burza_ponuky")
      .insert({
        ticket_id: t.id,
        order_id: t.order_id,
        event_id: t.event_id,
        event_date_id: t.event_date_id,
        ticket_type_id: nom.ticket_type_id,
        seat_id: t.seat_id || null,
        label: t.seat_label || nom.label,
        cena: nom.cena,
        mena: o.currency || "EUR",
        predavajuci_id: context.userId,
        poplatok: rozpis.poplatok,
        vyplata: rozpis.vyplata,
      })
      .select("id, cena, mena, poplatok, vyplata")
      .single();
    if (error?.code === "23505") throw new Error("Vstupenka už na burze je.");
    if (error || !p) throw new Error("Ponuku sa nepodarilo uložiť.");
    return {
      id: p.id as string | null,
      cena: Number(p.cena),
      mena: p.mena,
      suma: rozpis.suma,
      poplatok: Number(p.poplatok ?? 0),
      vyplata: Number(p.vyplata ?? 0),
    };
  });

/** Stiahnuť vlastnú ponuku (len kým ju nikto nekupuje). */
export const stiahniZBurzy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ ponuka_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const teraz = new Date().toISOString();
    const { data: r } = await supabaseAdmin
      .from("burza_ponuky")
      .update({ stav: "withdrawn" })
      .eq("id", data.ponuka_id)
      .eq("predavajuci_id", context.userId)
      .or(`stav.eq.offered,and(stav.eq.reserved,rezervovane_do.lt.${teraz})`)
      .select("id");
    if (!r?.length)
      throw new Error("Ponuku nie je možné stiahnuť — práve ju niekto kupuje alebo je predaná.");
    return { ok: true };
  });

/** Moje ponuky na burze (pre účet zákazníka). */
export const mojePonukyNaBurze = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("burza_ponuky")
      .select(
        "id, ticket_id, stav, cena, mena, rezervovane_do, sold_at, poplatok, vyplata, refund_chyba",
      )
      .eq("predavajuci_id", context.userId)
      .neq("stav", "withdrawn")
      .order("created_at", { ascending: false })
      .limit(200);
    const teraz = Date.now();
    return (data ?? []).map((p) => ({
      ...p,
      cena: Number(p.cena),
      poplatok: p.poplatok == null ? null : Number(p.poplatok),
      vyplata: p.vyplata == null ? null : Number(p.vyplata),
      // Text chyby je pre admina; predávajúci vie len, že vrátenie rieši podpora.
      refund_chyba: Boolean(p.refund_chyba),
      // Prepadnutá rezervácia je pre predávajúceho znova „ponúknutá“.
      stav:
        p.stav === "reserved" && p.rezervovane_do && Date.parse(p.rezervovane_do) < teraz
          ? "offered"
          : p.stav,
    }));
  });

/** Verejný zoznam ponúk k podujatiu — bez osobných údajov. */
export const burzaPodujatia = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ event_id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const teraz = new Date().toISOString();
    const dnes = teraz.slice(0, 10);
    const { data: rows } = await supabaseAdmin
      .from("burza_ponuky")
      .select(
        "id, event_date_id, label, cena, mena, event_dates!inner(event_date, event_time, status)",
      )
      .eq("event_id", data.event_id)
      .or(`stav.eq.offered,and(stav.eq.reserved,rezervovane_do.lt.${teraz})`)
      .order("cena")
      .limit(200);
    return (rows ?? [])
      .map((r) => {
        const d = r.event_dates as unknown as {
          event_date: string;
          event_time: string | null;
          status: string;
        };
        return {
          id: r.id,
          event_date_id: r.event_date_id,
          datum: d.event_date,
          cas: d.event_time,
          stav_terminu: d.status,
          label: r.label,
          cena: Number(r.cena),
          mena: r.mena,
        };
      })
      .filter((r) => r.datum >= dnes && r.stav_terminu === "on_sale")
      .map(({ stav_terminu: _s, ...r }) => r);
  });

/**
 * Verejná stránka /burza: podujatia s aktívnymi ponukami (zverejnené, termín
 * v predaji a v budúcnosti), zoskupené po podujatiach — bez osobných údajov.
 */
export const burzaVsetky = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const teraz = new Date().toISOString();
  const dnes = teraz.slice(0, 10);
  const { data: rows } = await supabaseAdmin
    .from("burza_ponuky")
    .select(
      "event_id, cena, mena, event_dates!inner(event_date, event_time, status), events!inner(id, slug, title, city, venue, image_url, status)",
    )
    .or(`stav.eq.offered,and(stav.eq.reserved,rezervovane_do.lt.${teraz})`)
    .gte("event_dates.event_date", dnes)
    .eq("event_dates.status", "on_sale")
    .eq("events.status", "published")
    .limit(1000);
  type Riadok = {
    id: string;
    slug: string | null;
    title: string;
    city: string | null;
    venue: string | null;
    image_url: string | null;
    pocet: number;
    od: number;
    mena: string;
    najblizsi: string;
    cas: string | null;
  };
  const mapa = new Map<string, Riadok>();
  for (const r of rows ?? []) {
    const d = r.event_dates as unknown as { event_date: string; event_time: string | null };
    const e = r.events as unknown as {
      id: string;
      slug: string | null;
      title: string;
      city: string | null;
      venue: string | null;
      image_url: string | null;
    };
    const cena = Number(r.cena);
    const x = mapa.get(e.id);
    if (!x) {
      mapa.set(e.id, {
        id: e.id,
        slug: e.slug,
        title: e.title,
        city: e.city,
        venue: e.venue,
        image_url: e.image_url,
        pocet: 1,
        od: cena,
        mena: r.mena,
        najblizsi: d.event_date,
        cas: d.event_time,
      });
    } else {
      x.pocet += 1;
      x.od = Math.min(x.od, cena);
      if (d.event_date < x.najblizsi) {
        x.najblizsi = d.event_date;
        x.cas = d.event_time;
      }
    }
  }
  return [...mapa.values()].sort((a, b) => a.najblizsi.localeCompare(b.najblizsi));
});

/** Kúpiť vstupenku z burzy: rezervuje ponuku na 15 minút a založí objednávku na zaplatenie. */
export const kupitZBurzy = createServerFn({ method: "POST" })
  .inputValidator((i) =>
    z
      .object({
        ponuka_id: z.string().uuid(),
        customer: z.object({
          first_name: z.string().trim().min(1).max(80),
          last_name: z.string().trim().min(1).max(80),
          email: z.string().trim().email().max(200),
          phone: z.string().trim().max(40).optional(),
        }),
        terms: z.literal(true),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ipBucket } = await import("./client-ip.server");
    const { REZERVACIA_MIN } = await import("./burza.server");

    for (const [bucket, limit] of [
      [ipBucket("burza:ip:"), 20],
      [`burza:email:${data.customer.email.toLowerCase()}`, 10],
    ] as const) {
      if (!bucket) continue;
      const { data: ok, error } = await supabaseAdmin.rpc("hit_rate_limit", {
        p_bucket: bucket,
        p_limit: limit,
        p_window_seconds: 3600,
      });
      if (!error && ok === false) throw new Error("Príliš veľa pokusov. Skúste to o chvíľu znova.");
    }

    const teraz = new Date();
    const doKedy = new Date(teraz.getTime() + REZERVACIA_MIN * 60_000).toISOString();
    // Atomická rezervácia: vyhrá ju práve jeden kupujúci.
    const { data: rez } = await supabaseAdmin
      .from("burza_ponuky")
      .update({ stav: "reserved", rezervovane_do: doKedy, kupujuca_objednavka: null })
      .eq("id", data.ponuka_id)
      .or(`stav.eq.offered,and(stav.eq.reserved,rezervovane_do.lt.${teraz.toISOString()})`)
      .select("*");
    const p = rez?.[0];
    if (!p) throw new Error("Túto vstupenku už medzitým kúpil niekto iný.");

    const uvolni = () =>
      supabaseAdmin
        .from("burza_ponuky")
        .update({ stav: "offered", rezervovane_do: null, kupujuca_objednavka: null })
        .eq("id", p.id)
        .eq("stav", "reserved");

    if (!(await terminVPredaji(p.event_date_id))) {
      await uvolni();
      throw new Error("Na tento termín sa už nepredáva.");
    }
    const { data: povodna } = await supabaseAdmin
      .from("orders")
      .select("customer_email")
      .eq("id", p.order_id)
      .maybeSingle();
    if (povodna?.customer_email?.toLowerCase() === data.customer.email.toLowerCase()) {
      await uvolni();
      throw new Error("Vlastnú vstupenku z burzy kúpiť nemôžete — stiahnite ju v účte.");
    }

    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .insert({
        event_id: p.event_id,
        event_date_id: p.event_date_id,
        customer_name: `${data.customer.first_name} ${data.customer.last_name}`.trim(),
        customer_email: data.customer.email,
        customer_phone: data.customer.phone || null,
        total_amount: Number(p.cena),
        discount_amount: 0,
        currency: p.mena,
        status: "pending",
        channel: "burza",
        expires_at: doKedy,
      })
      .select("id")
      .single();
    if (error || !order) {
      await uvolni();
      throw new Error("Objednávku sa nepodarilo založiť.");
    }
    const { error: chybaPolozky } = await supabaseAdmin.from("order_items").insert({
      order_id: order.id,
      ticket_type_id: p.ticket_type_id,
      seat_id: p.seat_id,
      label: p.label,
      unit_price: Number(p.cena),
      quantity: 1,
      // Pri mennom podujatí ide na novú vstupenku meno kupujúceho z burzy.
      mena_drzitelov: [`${data.customer.first_name} ${data.customer.last_name}`.trim()],
    });
    if (chybaPolozky) {
      await supabaseAdmin.from("orders").update({ status: "cancelled" }).eq("id", order.id);
      await uvolni();
      throw new Error("Objednávku sa nepodarilo založiť.");
    }
    await supabaseAdmin
      .from("burza_ponuky")
      .update({ kupujuca_objednavka: order.id })
      .eq("id", p.id);
    return {
      order_id: order.id,
      total_amount: Number(p.cena),
      currency: p.mena,
      rezervovane_do: doKedy,
    };
  });
