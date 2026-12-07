// Reklamné kampane, reklamné účty a meracie kódy.
//
// Napojenie na Google Ads, Meta a TikTok je zatiaľ **evidencia, nie
// integrácia** — žiadne API sa nevolá. Výdavky, zobrazenia a kliky preto
// zapisuje človek. NÁKUPY A TRŽBU ale nie: tie sa počítajú z objednávok podľa
// `utm_campaign`, ktorý nesie odkaz v reklame (viď zdroj/kampan.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { novaUtmKampane, TVAR_UTM } from "@/lib/zdroj/kampan";

export type AdPlatform = "google" | "meta" | "tiktok";
export type CampaignStatus = "draft" | "active" | "paused" | "ended";

export type AdAccountRecord = {
  id: string;
  organizer_id: string;
  platform: AdPlatform;
  account_id: string;
  account_name: string | null;
  business_account_id: string | null;
  pixel_id: string | null;
  page_name: string | null;
  status: "connected" | "disconnected";
  credit_eur: number;
  last_sync_at: string | null;
  connected_at: string;
};

export type CampaignRecord = {
  id: string;
  organizer_id: string;
  organizer_name: string | null;
  event_id: string | null;
  event_title: string | null;
  platform: AdPlatform;
  name: string;
  goal: string;
  budget_eur: number;
  status: CampaignStatus;
  /** Voľná štruktúra cielenia a kreatívy — do JSONB sa nedotazujeme. */
  audience: Json;
  creative: Json;
  impressions: number;
  clicks: number;
  spend_eur: number;
  /** Nákupy (objednávky) s utm_campaign tejto kampane — merané, nie zapísané. */
  conversions: number;
  /** Tržba z týchto nákupov po refundáciách — meraná. */
  revenue_eur: number;
  /** Predané vstupenky v týchto nákupoch. */
  tickets: number;
  utm_campaign: string | null;
  budget_type: "daily" | "total";
  starts_on: string | null;
  ends_on: string | null;
  ads_manager_url: string | null;
  post_url: string | null;
  audience_note: string | null;
  auto_generated: boolean;
  created_at: string;
};

async function isAdmin(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return !!data;
}

async function resolveOrganizer(userId: string, requested?: string | null): Promise<string> {
  if (requested && requested !== userId) {
    if (!(await isAdmin(userId))) throw new Error("Forbidden: cudzí reklamný účet");
    return requested;
  }
  return userId;
}

// --- Reklamné účty ------------------------------------------------------

export const listAdAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ organizer_id: z.string().uuid().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<AdAccountRecord[]> => {
    const admin = await isAdmin(context.userId);
    let q = supabaseAdmin
      .from("ad_accounts")
      .select("*")
      .order("connected_at", { ascending: false });
    if (!(admin && !data.organizer_id)) {
      q = q.eq("organizer_id", await resolveOrganizer(context.userId, data.organizer_id));
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows || []).map((a) => ({
      id: a.id,
      organizer_id: a.organizer_id,
      platform: a.platform as AdPlatform,
      account_id: a.account_id,
      account_name: a.account_name,
      business_account_id: a.business_account_id,
      pixel_id: a.pixel_id,
      page_name: a.page_name,
      status: a.status as "connected" | "disconnected",
      credit_eur: Number(a.credit_eur),
      last_sync_at: a.last_sync_at,
      connected_at: a.connected_at,
    }));
  });

export const upsertAdAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().optional(),
        organizer_id: z.string().uuid().optional(),
        platform: z.enum(["google", "meta", "tiktok"]),
        account_id: z.string().min(1).max(120),
        account_name: z.string().max(200).optional().nullable(),
        business_account_id: z.string().max(120).optional().nullable(),
        pixel_id: z.string().max(120).optional().nullable(),
        page_name: z.string().max(200).optional().nullable(),
        status: z.enum(["connected", "disconnected"]).default("connected"),
        credit_eur: z.number().nonnegative().default(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const organizerId = await resolveOrganizer(context.userId, data.organizer_id);
    const row = {
      organizer_id: organizerId,
      platform: data.platform,
      account_id: data.account_id.trim(),
      account_name: data.account_name || null,
      business_account_id: data.business_account_id || null,
      pixel_id: data.pixel_id || null,
      page_name: data.page_name || null,
      status: data.status,
      credit_eur: data.credit_eur,
      updated_at: new Date().toISOString(),
    };
    if (data.id) {
      // Len vlastný účet — inak by sa dal prepísať cudzí, stačilo poznať id.
      const { data: zmenene, error } = await supabaseAdmin
        .from("ad_accounts")
        .update(row)
        .eq("id", data.id)
        .eq("organizer_id", row.organizer_id)
        .select("id");
      if (!error && (zmenene?.length ?? 0) === 0) throw new Error("Reklamný účet sa nenašiel");
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: created, error } = await supabaseAdmin
      .from("ad_accounts")
      .insert(row)
      .select("id")
      .single();
    if (error || !created) {
      throw new Error(
        error?.message.includes("ad_accounts_unique")
          ? "Tento reklamný účet je už pripojený."
          : error?.message || "Uloženie zlyhalo",
      );
    }
    return { id: created.id };
  });

export const deleteAdAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: acc } = await supabaseAdmin
      .from("ad_accounts")
      .select("organizer_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!acc) throw new Error("Účet sa nenašiel");
    await resolveOrganizer(context.userId, acc.organizer_id);
    const { error } = await supabaseAdmin.from("ad_accounts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// --- Meracie kódy -------------------------------------------------------

export const getPixelSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ organizer_id: z.string().uuid().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const organizerId = await resolveOrganizer(context.userId, data.organizer_id);
    const { data: row } = await supabaseAdmin
      .from("pixel_settings")
      .select("*")
      .eq("organizer_id", organizerId)
      .maybeSingle();
    return {
      organizer_id: organizerId,
      ga4_measurement_id: row?.ga4_measurement_id ?? "",
      gtm_id: row?.gtm_id ?? "",
      google_ads_conversion_id: row?.google_ads_conversion_id ?? "",
      google_ads_conversion_label: row?.google_ads_conversion_label ?? "",
      meta_pixel_id: row?.meta_pixel_id ?? "",
      auto_promote: row?.auto_promote ?? false,
      updated_at: row?.updated_at ?? null,
    };
  });

export const updatePixelSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        organizer_id: z.string().uuid().optional(),
        ga4_measurement_id: z.string().max(120).optional().nullable(),
        gtm_id: z.string().max(120).optional().nullable(),
        google_ads_conversion_id: z.string().max(120).optional().nullable(),
        google_ads_conversion_label: z.string().max(120).optional().nullable(),
        meta_pixel_id: z.string().max(120).optional().nullable(),
        /** Automaticky propagovať nové podujatia. */
        auto_promote: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const organizerId = await resolveOrganizer(context.userId, data.organizer_id);
    const { error } = await supabaseAdmin.from("pixel_settings").upsert(
      {
        organizer_id: organizerId,
        ga4_measurement_id: data.ga4_measurement_id || null,
        gtm_id: data.gtm_id || null,
        google_ads_conversion_id: data.google_ads_conversion_id || null,
        google_ads_conversion_label: data.google_ads_conversion_label || null,
        meta_pixel_id: data.meta_pixel_id || null,
        ...(data.auto_promote === undefined ? {} : { auto_promote: data.auto_promote }),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organizer_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// --- Kampane ------------------------------------------------------------

export const listCampaigns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        organizer_id: z.string().uuid().optional(),
        status: z.enum(["draft", "active", "paused", "ended", "all"]).default("all"),
        limit: z.number().int().positive().max(500).default(200),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<CampaignRecord[]> => {
    const admin = await isAdmin(context.userId);
    let q = supabaseAdmin
      .from("ad_campaigns")
      .select("*, events ( title )")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (!(admin && !data.organizer_id)) {
      q = q.eq("organizer_id", await resolveOrganizer(context.userId, data.organizer_id));
    }
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    const ids = [...new Set((rows || []).map((r) => r.organizer_id))];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, company_name")
        .in("id", ids);
      for (const p of profiles || []) {
        names.set(p.id, p.company_name || p.full_name || "");
      }
    }

    type Joined = (typeof rows extends (infer R)[] ? R : never) & {
      events?: { title?: string } | null;
    };
    const zoznam = (rows || []) as unknown as Joined[];
    const meranie = await zmerajKampane(
      zoznam.map((c) => ({ organizer_id: c.organizer_id, utm_campaign: c.utm_campaign })),
    );
    return zoznam.map((c) => ({
      id: c.id,
      organizer_id: c.organizer_id,
      organizer_name: names.get(c.organizer_id) || null,
      event_id: c.event_id,
      event_title: c.events?.title ?? null,
      platform: c.platform as AdPlatform,
      name: c.name,
      goal: c.goal,
      budget_eur: Number(c.budget_eur),
      status: c.status as CampaignStatus,
      audience: (c.audience as Json) ?? {},
      creative: (c.creative as Json) ?? {},
      impressions: c.impressions,
      clicks: c.clicks,
      spend_eur: Number(c.spend_eur),
      conversions: meranie.get(kluc(c.organizer_id, c.utm_campaign))?.nakupy ?? 0,
      revenue_eur: meranie.get(kluc(c.organizer_id, c.utm_campaign))?.trzba ?? 0,
      tickets: meranie.get(kluc(c.organizer_id, c.utm_campaign))?.vstupenky ?? 0,
      utm_campaign: c.utm_campaign,
      budget_type: (c.budget_type as "daily" | "total") ?? "total",
      starts_on: c.starts_on,
      ends_on: c.ends_on,
      ads_manager_url: c.ads_manager_url,
      post_url: c.post_url,
      audience_note: c.audience_note,
      auto_generated: c.auto_generated,
      created_at: c.created_at,
    }));
  });

const DenAleboNic = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dátum v tvare RRRR-MM-DD")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));
const HttpsAleboNic = z
  .string()
  .trim()
  .max(1000)
  .regex(/^https:\/\//i, "Odkaz musí začínať https://")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

const CampaignInput = z
  .object({
    id: z.string().uuid().optional(),
    organizer_id: z.string().uuid().optional(),
    event_id: z.string().uuid().optional().nullable(),
    platform: z.enum(["google", "meta", "tiktok"]),
    // Prázdne = vygeneruje sa z názvu. Vlastné, keď už kampaň beží s iným
    // označením v odkaze.
    utm_campaign: z
      .string()
      .trim()
      .toLowerCase()
      .regex(TVAR_UTM, "Označenie kampane: len malé písmená bez diakritiky, čísla, bodka, - a _")
      .optional()
      .nullable(),
    name: z.string().min(1).max(300),
    // Bez predvolených hodnôt: pri úprave sa mení len to, čo prišlo. Inak by
    // úprava dátumov z adminu vymazala cielenie a text reklamy organizátora.
    goal: z.enum(["sales", "traffic", "remarketing", "awareness"]).optional(),
    budget_eur: z.number().nonnegative().max(10_000_000).optional(),
    budget_type: z.enum(["daily", "total"]).optional(),
    starts_on: DenAleboNic,
    ends_on: DenAleboNic,
    ads_manager_url: HttpsAleboNic,
    post_url: HttpsAleboNic,
    audience_note: z.string().trim().max(1000).nullable().optional(),
    status: z.enum(["draft", "active", "paused", "ended"]).optional(),
    audience: z.record(z.string(), z.any()).optional(),
    creative: z.record(z.string(), z.any()).optional(),
    auto_generated: z.boolean().optional(),
  })
  .refine(
    (v) => !v.starts_on || !v.ends_on || v.ends_on >= v.starts_on,
    "Koniec kampane je pred jej začiatkom.",
  );

export type CampaignInputData = z.input<typeof CampaignInput>;

export const upsertCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CampaignInput.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const admin = await isAdmin(context.userId);
    let organizerId: string;
    if (data.id) {
      // Úprava: vlastník sa berie z existujúcej kampane, nie z požiadavky.
      // Predtým sa update robil len podľa id, takže organizátor vedel
      // prepísať cudziu kampaň.
      const { data: c } = await supabaseAdmin
        .from("ad_campaigns")
        .select("organizer_id")
        .eq("id", data.id)
        .maybeSingle();
      if (!c) throw new Error("Kampaň sa nenašla");
      organizerId = await resolveOrganizer(context.userId, c.organizer_id);
    } else if (admin && !data.organizer_id && data.event_id) {
      // Admin zakladá kampaň k podujatiu — patrí organizátorovi podujatia.
      const { data: e } = await supabaseAdmin
        .from("events")
        .select("organizer_id")
        .eq("id", data.event_id)
        .maybeSingle();
      if (!e) throw new Error("Podujatie sa nenašlo");
      organizerId = e.organizer_id;
    } else {
      organizerId = await resolveOrganizer(context.userId, data.organizer_id);
    }
    if (data.event_id) {
      const { data: e } = await supabaseAdmin
        .from("events")
        .select("organizer_id")
        .eq("id", data.event_id)
        .maybeSingle();
      if (!e || e.organizer_id !== organizerId) {
        throw new Error("Podujatie nepatrí organizátorovi kampane");
      }
    }
    // Len polia, ktoré prišli — `undefined` sa do zápisu nedostane.
    const volitelne = Object.fromEntries(
      Object.entries({
        goal: data.goal,
        budget_eur: data.budget_eur,
        budget_type: data.budget_type,
        starts_on: data.starts_on,
        ends_on: data.ends_on,
        ads_manager_url: data.ads_manager_url,
        post_url: data.post_url,
        audience_note: data.audience_note === undefined ? undefined : data.audience_note || null,
        status: data.status,
        audience: data.audience,
        creative: data.creative,
        auto_generated: data.auto_generated,
      }).filter(([, v]) => v !== undefined),
    );
    const row = {
      organizer_id: organizerId,
      // Pri úprave bez podujatia v požiadavke sa väzba nemení.
      ...(data.event_id !== undefined || !data.id ? { event_id: data.event_id || null } : {}),
      platform: data.platform,
      name: data.name.trim(),
      ...volitelne,
      updated_at: new Date().toISOString(),
      ...(data.utm_campaign ? { utm_campaign: data.utm_campaign } : {}),
    };
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("ad_campaigns")
        .update(row)
        .eq("id", data.id)
        .eq("organizer_id", organizerId);
      if (error) throw new Error(chybaUtm(error));
      return { id: data.id };
    }
    const { data: created, error } = await supabaseAdmin
      .from("ad_campaigns")
      .insert({
        ...row,
        utm_campaign: data.utm_campaign || novaUtmKampane(data.name, crypto.randomUUID()),
      })
      .select("id")
      .single();
    if (error || !created) {
      throw new Error(error ? chybaUtm(error) : "Kampaň sa nepodarilo uložiť");
    }
    return { id: created.id };
  });

export const setCampaignStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["draft", "active", "paused", "ended"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: c } = await supabaseAdmin
      .from("ad_campaigns")
      .select("organizer_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!c) throw new Error("Kampaň sa nenašla");
    await resolveOrganizer(context.userId, c.organizer_id);
    const { error } = await supabaseAdmin
      .from("ad_campaigns")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: c } = await supabaseAdmin
      .from("ad_campaigns")
      .select("organizer_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!c) throw new Error("Kampaň sa nenašla");
    await resolveOrganizer(context.userId, c.organizer_id);
    const { error } = await supabaseAdmin.from("ad_campaigns").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Výsledky kampane, ktoré pozná len reklamný systém: výdavky, zobrazenia,
 * kliky. Prepisuje ich človek z Google Ads / Meta / TikTok, kým sa API nevolá.
 */
export const ulozVysledkyKampane = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        spend_eur: z.number().nonnegative().max(10_000_000),
        impressions: z.number().int().nonnegative(),
        clicks: z.number().int().nonnegative(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: c } = await supabaseAdmin
      .from("ad_campaigns")
      .select("organizer_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!c) throw new Error("Kampaň sa nenašla");
    await resolveOrganizer(context.userId, c.organizer_id);
    const { error } = await supabaseAdmin
      .from("ad_campaigns")
      .update({
        spend_eur: Math.round(data.spend_eur * 100) / 100,
        impressions: data.impressions,
        clicks: data.clicks,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function chybaUtm(error: { message: string; code?: string }): string {
  if (error.code === "23505") return "Kampaň s týmto označením už existuje.";
  return error.message;
}

const kluc = (organizerId: string, utm: string | null) => `${organizerId}|${utm ?? ""}`;

type Meranie = { nakupy: number; vstupenky: number; trzba: number };

/**
 * Nákupy, vstupenky a tržba kampaní z objednávok podľa utm_campaign.
 *
 * Počítajú sa LEN objednávky na podujatia organizátora kampane — inak by si
 * organizátor mohol nastaviť cudzie označenie a čítať tržby iného.
 * Tržba je po odpočítaní refundácií, plne vrátená objednávka nie je nákup.
 */
async function zmerajKampane(
  kampane: { organizer_id: string; utm_campaign: string | null }[],
): Promise<Map<string, Meranie>> {
  const out = new Map<string, Meranie>();
  const utm = [...new Set(kampane.map((k) => k.utm_campaign).filter((x): x is string => !!x))];
  if (utm.length === 0) return out;

  type Obj = {
    id: string;
    utm_campaign: string | null;
    status: string;
    total_amount: number;
    refunded_amount: number | null;
    events: { organizer_id: string } | null;
  };
  const objednavky: Obj[] = [];
  for (let i = 0; i < utm.length; i += 50) {
    for (let od = 0; ; od += 1000) {
      const { data, error } = await supabaseAdmin
        .from("orders")
        .select(
          "id, utm_campaign, status, total_amount, refunded_amount, events!inner(organizer_id)",
        )
        .in("utm_campaign", utm.slice(i, i + 50))
        .in("status", ["paid", "refunded"])
        .order("id")
        .range(od, od + 999);
      if (error) throw new Error(error.message);
      objednavky.push(...((data || []) as unknown as Obj[]));
      if (!data || data.length < 1000) break;
    }
  }

  const vstupenky = new Map<string, number>();
  const ids = objednavky.map((o) => o.id);
  for (let i = 0; i < ids.length; i += 100) {
    for (let od = 0; ; od += 1000) {
      const { data, error } = await supabaseAdmin
        .from("tickets")
        .select("order_id")
        .in("order_id", ids.slice(i, i + 100))
        .is("refunded_at", null)
        .order("id")
        .range(od, od + 999);
      if (error) throw new Error(error.message);
      for (const t of data || []) {
        vstupenky.set(t.order_id, (vstupenky.get(t.order_id) ?? 0) + 1);
      }
      if (!data || data.length < 1000) break;
    }
  }

  for (const o of objednavky) {
    const org = o.events?.organizer_id;
    if (!org) continue;
    const k = kluc(org, o.utm_campaign);
    const x = out.get(k) ?? { nakupy: 0, vstupenky: 0, trzba: 0 };
    if (o.status !== "refunded") x.nakupy += 1;
    x.vstupenky += vstupenky.get(o.id) ?? 0;
    x.trzba =
      Math.round((x.trzba + Number(o.total_amount) - Number(o.refunded_amount ?? 0)) * 100) / 100;
    out.set(k, x);
  }
  return out;
}
