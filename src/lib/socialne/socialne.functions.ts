// Príspevky na sociálne siete a Google pre marketing — server funkcie adminu.
// Tajomstvá (tokeny, client secret) sa do prehliadača nikdy nevracajú.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pripravPristupy } from "@/lib/pristupy.server";
import { vsetkyStrany } from "@/lib/db-davky.server";
import { metaSocialStav } from "./meta.server";
import {
  nacitajAnalytics,
  nacitajAnalyticsPodrobne,
  type PodrobnostiAnalytics,
  odkazNaSuhlasGoogle,
  odpojGoogle,
  presmerovanieGoogle,
  stavGoogleMarketing,
  type PrehladAnalytics,
  type StavGoogleMarketing,
} from "./google.server";
import { zaberPrispevok, zverejniZabraty } from "./publikovanie.server";
import { PLATFORMY, chybyPrispevku, type Platforma, type Prispevok } from "./prispevky";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

async function menoPouzivatela(userId: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("display_name, full_name")
    .eq("id", userId)
    .maybeSingle();
  const meno = data?.display_name || data?.full_name;
  if (meno) return meno.slice(0, 120);
  const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
  return (u.user?.email ?? "admin").slice(0, 120);
}

export type StavSieti = {
  facebook: boolean;
  instagram: boolean;
  metaDetail: string;
  google: StavGoogleMarketing & { presmerovanie: string };
};

async function stavSieti(): Promise<StavSieti> {
  await pripravPristupy();
  const meta = metaSocialStav();
  return {
    facebook: meta.facebook,
    instagram: meta.instagram,
    metaDetail: meta.detail,
    google: { ...(await stavGoogleMarketing()), presmerovanie: presmerovanieGoogle() },
  };
}

function pripravenePlatformy(s: StavSieti): Record<Platforma, boolean> {
  return {
    facebook: s.facebook,
    instagram: s.instagram,
    google_profil: s.google.firemnyProfil,
    youtube: s.google.youtube,
  };
}

export const prehladPrispevkov = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ prispevky: Prispevok[]; siete: StavSieti }> => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("socialne_prispevky")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { prispevky: (data ?? []) as Prispevok[], siete: await stavSieti() };
  });

const vstupPrispevku = z.object({
  id: z.string().uuid().optional(),
  text: z.string().max(63206),
  odkaz: z.string().url().max(2000).nullable().optional(),
  obrazok_url: z.string().url().max(2000).nullable().optional(),
  video_cesta: z.string().max(500).nullable().optional(),
  video_nazov: z.string().max(200).nullable().optional(),
  platformy: z.array(z.enum(PLATFORMY)).min(1).max(4),
  naplanovane_na: z.string().datetime({ offset: true }).nullable().optional(),
  event_id: z.string().uuid().nullable().optional(),
});

export const ulozPrispevok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => vstupPrispevku.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await assertAdmin(context.userId);
    if (data.video_cesta && !/^[\w./-]+$/.test(data.video_cesta))
      throw new Error("Neplatná cesta k videu.");
    const riadok = {
      text: data.text,
      odkaz: data.odkaz || null,
      obrazok_url: data.obrazok_url || null,
      video_cesta: data.video_cesta || null,
      video_nazov: data.video_nazov || null,
      platformy: [...new Set(data.platformy)],
      naplanovane_na: data.naplanovane_na || null,
      event_id: data.event_id || null,
    };
    const chyby = chybyPrispevku(riadok);
    if (chyby.length) throw new Error(chyby.join(" "));
    if (data.id) {
      // Meniť sa smie len návrh alebo neúspešný príspevok; po úprave treba nové schválenie.
      const { data: r, error } = await supabaseAdmin
        .from("socialne_prispevky")
        .update({
          ...riadok,
          stav: "navrh",
          schvalil: null,
          schvalene_at: null,
          schvalil_user_id: null,
        })
        .eq("id", data.id)
        .in("stav", ["navrh", "chyba"])
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!r) throw new Error("Príspevok sa už nedá upraviť (je schválený alebo zverejnený).");
      return { id: r.id };
    }
    const { data: r, error } = await supabaseAdmin
      .from("socialne_prispevky")
      .insert({
        ...riadok,
        zdroj: "admin",
        vytvoril_user_id: context.userId,
        vytvoril: await menoPouzivatela(context.userId),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: r.id };
  });

export const schvalPrispevok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        naplanovane_na: z.string().datetime({ offset: true }).nullable().optional(),
        hned: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ stav: Prispevok["stav"] }> => {
    await assertAdmin(context.userId);
    const { data: p, error } = await supabaseAdmin
      .from("socialne_prispevky")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) throw new Error("Príspevok neexistuje.");
    const prispevok = p as Prispevok;
    if (prispevok.stav !== "navrh") throw new Error("Schváliť sa dá len návrh.");
    const chyby = chybyPrispevku(prispevok);
    if (chyby.length) throw new Error(chyby.join(" "));
    const pripravene = pripravenePlatformy(await stavSieti());
    const nenastavene = prispevok.platformy.filter((pl) => !pripravene[pl]);
    if (nenastavene.length)
      throw new Error(`Nie je nastavené pripojenie: ${nenastavene.join(", ")}.`);

    const { data: schvaleny, error: e2 } = await supabaseAdmin
      .from("socialne_prispevky")
      .update({
        stav: "schvaleny",
        schvalil: await menoPouzivatela(context.userId),
        schvalil_user_id: context.userId,
        schvalene_at: new Date().toISOString(),
        naplanovane_na: data.hned ? null : (data.naplanovane_na ?? prispevok.naplanovane_na),
      })
      .eq("id", data.id)
      .eq("stav", "navrh")
      .select("id")
      .maybeSingle();
    if (e2) throw new Error(e2.message);
    if (!schvaleny) throw new Error("Príspevok medzitým zmenil stav.");
    if (!data.hned) return { stav: "schvaleny" };
    const zabraty = await zaberPrispevok(data.id);
    if (!zabraty) return { stav: "schvaleny" };
    return { stav: await zverejniZabraty(zabraty) };
  });

/** Neúspešný príspevok späť do frontu (schválenie ostáva, úspešné siete sa preskočia). */
export const skusZnova = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: r, error } = await supabaseAdmin
      .from("socialne_prispevky")
      .update({ stav: "schvaleny", chyba: null, naplanovane_na: null })
      .eq("id", data.id)
      .eq("stav", "chyba")
      .not("schvalene_at", "is", null)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) throw new Error("Znova sa dá skúsiť len schválený príspevok s chybou.");
    const zabraty = await zaberPrispevok(data.id);
    return { stav: zabraty ? await zverejniZabraty(zabraty) : "schvaleny" };
  });

export const zrusPrispevok = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: r, error } = await supabaseAdmin
      .from("socialne_prispevky")
      .update({ stav: "zruseny" })
      .eq("id", data.id)
      .in("stav", ["navrh", "schvaleny", "chyba"])
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) throw new Error("Zverejnený príspevok sa tu zrušiť nedá — zmažte ho priamo na sieti.");
    return { ok: true };
  });

export const pripojGoogleMarketing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ url: string }> => {
    await assertAdmin(context.userId);
    return { url: await odkazNaSuhlasGoogle(context.userId) };
  });

export const odpojGoogleMarketing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    await odpojGoogle(context.userId);
    return { ok: true };
  });

export const analyticsPrehlad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ dni: z.number().int().min(1).max(365) }).parse(input))
  .handler(async ({ data, context }): Promise<PrehladAnalytics> => {
    await assertAdmin(context.userId);
    return nacitajAnalytics(data.dni);
  });

export type PredajPodlaKampane = {
  kanal: string | null;
  platena: boolean;
  zdroj: string | null;
  kampan: string | null;
  objednavky: number;
  vstupenky: number;
  trzba: number;
};

/**
 * Podrobnosti z GA4 (kampane, Google Ads, nákupný lievik) a vedľa nich reálne
 * predaje z eTicketa podľa zdroja nákupu za to isté obdobie.
 */
export const analyticsPodrobne = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ dni: z.number().int().min(1).max(365) }).parse(input))
  .handler(
    async ({
      data,
      context,
    }): Promise<PodrobnostiAnalytics & { predaje: PredajPodlaKampane[] }> => {
      await assertAdmin(context.userId);
      const od = new Date(Date.now() - (data.dni - 1) * 86_400_000);
      od.setUTCHours(0, 0, 0, 0);
      const [ga, objednavky] = await Promise.all([
        nacitajAnalyticsPodrobne(data.dni),
        vsetkyStrany<{
          source_channel: string | null;
          source_paid: boolean | null;
          utm_source: string | null;
          utm_campaign: string | null;
          total_amount: number | null;
          refunded_amount: number | null;
          order_items: { quantity: number | null }[];
        }>(
          (a, b) =>
            supabaseAdmin
              .from("orders")
              .select(
                "source_channel, source_paid, utm_source, utm_campaign, total_amount, refunded_amount, order_items(quantity)",
              )
              .in("status", ["paid", "refunded"])
              .neq("channel", "pos")
              .gte("paid_at", od.toISOString())
              .order("paid_at")
              .range(a, b) as never,
        ),
      ]);
      const mapa = new Map<string, PredajPodlaKampane>();
      for (const o of objednavky) {
        const k = [o.source_channel, !!o.source_paid, o.utm_source, o.utm_campaign].join("|");
        const r = mapa.get(k) ?? {
          kanal: o.source_channel,
          platena: !!o.source_paid,
          zdroj: o.utm_source,
          kampan: o.utm_campaign,
          objednavky: 0,
          vstupenky: 0,
          trzba: 0,
        };
        r.objednavky += 1;
        r.vstupenky += (o.order_items || []).reduce((s, i) => s + (i.quantity || 0), 0);
        r.trzba += Number(o.total_amount || 0) - Number(o.refunded_amount || 0);
        mapa.set(k, r);
      }
      const predaje = [...mapa.values()].sort((a, b) => b.trzba - a.trzba);
      return { ...ga, predaje };
    },
  );
