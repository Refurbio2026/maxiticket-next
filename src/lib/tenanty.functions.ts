// Whitelabel — správa tenantov v admine (Zmluvy → Whitelabel tenanti).
//
// Len admin platformy (a obmedzený admin so sekciou Systém). Tabuľky tenantov
// nemajú RLS politiky — číta a píše ich výhradne tento súbor cez service role.
//
// Pozor: tenant založený tu sa na svojej doméne začne obsluhovať až vo fáze 2
// (resolveTenant podľa Host). Dovtedy je to register: kto je tenant, aké má
// domény, vzhľad a správcov. Prístupy k platobnej bráne a fakturácii sem
// nepatria — prídu šifrované vo fáze 4.
import { vymazCacheZnacky } from "./znacka/znacka.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  IP_SERVERA,
  ROLY_CLENA,
  SLUG_ETICKETO,
  STAVY_TENANTA,
  chybaDomeny,
  chybaSlugu,
  normalizujDomenu,
  type RolaClena,
  type StavTenanta,
} from "./tenanty";

export type Tenant = {
  id: string;
  slug: string;
  nazov: string;
  stav: StavTenanta;
  whitelabel_ziadost_id: string | null;
  poznamka: string | null;
  created_at: string;
  updated_at: string;
};

export type TenantDomena = {
  id: string;
  tenant_id: string;
  domena: string;
  primarna: boolean;
  overena_at: string | null;
  created_at: string;
};

export type TenantNastavenia = {
  tenant_id: string;
  nazov_znacky: string | null;
  logo_url: string | null;
  logo_tmave_url: string | null;
  favicon_url: string | null;
  pata_loga: { src: string; alt: string }[];
  pata_text: string | null;
  farba_primarna: string | null;
  farba_akcent: string | null;
  email_odosielatel: string | null;
  email_podpora: string | null;
  predvoleny_jazyk: "sk" | "en" | "de" | "hu";
  mena: string;
  funkcie: Record<string, boolean>;
  fakturacne_udaje: Record<string, string>;
};

export type TenantClen = {
  user_id: string;
  email: string | null;
  rola: RolaClena;
  created_at: string;
};

export type TenantPrehlad = Tenant & {
  domeny: TenantDomena[];
  pocet_clenov: number;
};

/** Tabuľky tenantov ešte nie sú v generovaných typoch — klient bez typov. */
async function db(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

async function overAdmina(userId: string) {
  const sb = await db();
  const { data } = await sb
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

async function audit(actor: string, action: string, entityId: string, after: unknown) {
  const { zapisAudit } = await import("./bank/audit.server");
  await zapisAudit({ actor, action, entity: "tenant", entityId, after });
}

/** Čitateľná hláška z chyby databázy (stráže a unikátne indexy). */
function hlaska(e: { message?: string; code?: string } | null, predvolena: string): string {
  const m = e?.message ?? "";
  if (m.includes("TENANT_SLUG_OBSADENY")) return "Tento slug už používa organizátor ako subdoménu.";
  if (m.includes("tenants_slug_unique")) return "Tenant s týmto slugom už existuje.";
  if (m.includes("tenant_domains_domena_unique")) return "Táto doména je už priradená tenantovi.";
  if (m.includes("tenant_domains_primarna_unique")) return "Tenant už má primárnu doménu.";
  if (m.includes("tenants_nazov_check")) return "Názov musí mať 2 až 120 znakov.";
  return predvolena;
}

const Slug = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((s, ctx) => {
    const chyba = chybaSlugu(s);
    if (chyba) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chyba });
  });

const Farba = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Farba v tvare #RRGGBB")
  .nullable()
  .optional();

const prazdne = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

export const zoznamTenantov = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TenantPrehlad[]> => {
    await overAdmina(context.userId);
    const sb = await db();
    const [t, d, c] = await Promise.all([
      sb.from("tenants").select("*").order("created_at", { ascending: true }),
      sb.from("tenant_domains").select("*").order("domena"),
      sb.from("tenant_members").select("tenant_id"),
    ]);
    if (t.error) throw new Error("Tenantov sa nepodarilo načítať.");
    const domeny = (d.data ?? []) as TenantDomena[];
    const clenovia = (c.data ?? []) as { tenant_id: string }[];
    return ((t.data ?? []) as Tenant[]).map((x) => ({
      ...x,
      domeny: domeny.filter((y) => y.tenant_id === x.id),
      pocet_clenov: clenovia.filter((y) => y.tenant_id === x.id).length,
    }));
  });

export const detailTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const [t, d, n, c] = await Promise.all([
      sb.from("tenants").select("*").eq("id", data.id).maybeSingle(),
      sb.from("tenant_domains").select("*").eq("tenant_id", data.id).order("domena"),
      sb.from("tenant_settings").select("*").eq("tenant_id", data.id).maybeSingle(),
      sb.from("tenant_members").select("user_id, rola, created_at").eq("tenant_id", data.id),
    ]);
    if (t.error || !t.data) throw new Error("Tenant neexistuje.");
    const clenovia = (c.data ?? []) as { user_id: string; rola: RolaClena; created_at: string }[];
    const emaily = new Map<string, string | null>();
    for (const cl of clenovia) {
      const { data: u } = await sb.auth.admin.getUserById(cl.user_id);
      emaily.set(cl.user_id, u?.user?.email ?? null);
    }
    return {
      tenant: t.data as Tenant,
      domeny: (d.data ?? []) as TenantDomena[],
      nastavenia: (n.data ?? null) as TenantNastavenia | null,
      clenovia: clenovia.map((cl) => ({
        ...cl,
        email: emaily.get(cl.user_id) ?? null,
      })) as TenantClen[],
    };
  });

export const ulozTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid().optional(),
        slug: Slug,
        nazov: z.string().trim().min(2).max(120),
        stav: z.enum(STAVY_TENANTA),
        poznamka: z.string().trim().max(3000).nullable().optional(),
        whitelabel_ziadost_id: z.string().uuid().nullable().optional(),
        domena: z.string().trim().max(253).nullable().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();

    if (data.id) {
      const { data: pred } = await sb
        .from("tenants")
        .select("slug")
        .eq("id", data.id)
        .maybeSingle();
      if (!pred) throw new Error("Tenant neexistuje.");
      if (pred.slug === SLUG_ETICKETO && data.slug !== SLUG_ETICKETO) {
        throw new Error("Slug tenanta eTicketo sa meniť nedá.");
      }
      if (pred.slug === SLUG_ETICKETO && data.stav !== "aktivny") {
        throw new Error("Tenant eTicketo musí ostať aktívny.");
      }
      const { error } = await sb
        .from("tenants")
        .update({
          slug: data.slug,
          nazov: data.nazov,
          stav: data.stav,
          poznamka: prazdne(data.poznamka),
        })
        .eq("id", data.id);
      if (error) throw new Error(hlaska(error, "Tenanta sa nepodarilo uložiť."));
      await audit(context.userId, "tenant.updated", data.id, data);
      return { id: data.id };
    }

    // Prvá doména (napr. z žiadosti) sa overí ešte pred založením tenanta.
    const domena = data.domena ? normalizujDomenu(data.domena) : null;
    if (domena) {
      const chyba = chybaDomeny(domena, data.slug);
      if (chyba) throw new Error(chyba);
    }

    const { data: novy, error } = await sb
      .from("tenants")
      .insert({
        slug: data.slug,
        nazov: data.nazov,
        stav: data.stav,
        poznamka: prazdne(data.poznamka),
        whitelabel_ziadost_id: data.whitelabel_ziadost_id ?? null,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error || !novy) throw new Error(hlaska(error, "Tenanta sa nepodarilo založiť."));

    await sb
      .from("tenant_settings")
      .insert({ tenant_id: novy.id, nazov_znacky: data.nazov, funkcie: { affiliate: false } });

    let chybaDomenyText: string | null = null;
    if (domena) {
      const { error: e2 } = await sb
        .from("tenant_domains")
        .insert({ tenant_id: novy.id, domena, primarna: true });
      if (e2) chybaDomenyText = hlaska(e2, "Doménu sa nepodarilo pridať.");
    }

    if (data.whitelabel_ziadost_id) {
      await sb
        .from("whitelabel_ziadosti")
        .update({ stav: "prijata", vybavil: context.userId })
        .eq("id", data.whitelabel_ziadost_id);
    }

    await audit(context.userId, "tenant.created", novy.id, { ...data, domena });
    return { id: novy.id as string, chybaDomeny: chybaDomenyText };
  });

export const ulozNastaveniaTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        tenant_id: z.string().uuid(),
        nazov_znacky: z.string().trim().max(120).nullable().optional(),
        logo_url: z
          .string()
          .trim()
          .max(1000)
          .refine((v) => !v || /^https:\/\//.test(v), "Logo musí byť adresa https://")
          .nullable()
          .optional(),
        logo_tmave_url: z
          .string()
          .trim()
          .max(1000)
          .refine((v) => !v || /^https:\/\//.test(v), "Tmavé logo musí byť adresa https://")
          .nullable()
          .optional(),
        favicon_url: z
          .string()
          .trim()
          .max(1000)
          .refine((v) => !v || /^https:\/\//.test(v), "Ikona musí byť adresa https://")
          .nullable()
          .optional(),
        pata_loga: z
          .array(
            z.object({
              src: z
                .string()
                .trim()
                .max(1000)
                .refine((v) => /^https:\/\//.test(v), "Logo v pätke musí byť adresa https://"),
              alt: z.string().trim().max(120),
            }),
          )
          .max(6, "Najviac 6 log v pätke")
          .optional(),
        pata_text: z.string().trim().max(200).nullable().optional(),
        farba_primarna: Farba,
        farba_akcent: Farba,
        email_odosielatel: z
          .string()
          .trim()
          .email("Neplatný e-mail odosielateľa")
          .max(200)
          .nullable()
          .optional()
          .or(z.literal("")),
        email_podpora: z
          .string()
          .trim()
          .email("Neplatný e-mail podpory")
          .max(200)
          .nullable()
          .optional()
          .or(z.literal("")),
        predvoleny_jazyk: z.enum(["sk", "en", "de", "hu"]),
        mena: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/, "Mena ako trojpísmenový kód, napr. EUR"),
        affiliate: z.boolean(),
        fakturacne_udaje: z.object({
          firma: z.string().trim().max(200).optional(),
          ico: z.string().trim().max(40).optional(),
          dic: z.string().trim().max(40).optional(),
          ic_dph: z.string().trim().max(40).optional(),
          adresa: z.string().trim().max(400).optional(),
        }),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { data: t } = await sb
      .from("tenants")
      .select("slug")
      .eq("id", data.tenant_id)
      .maybeSingle();
    if (!t) throw new Error("Tenant neexistuje.");
    // Affiliate je len pre eTicketo (rozhodnutie k fáze 5).
    const affiliate = t.slug === SLUG_ETICKETO ? data.affiliate : false;
    const { data: pred } = await sb
      .from("tenant_settings")
      .select("funkcie")
      .eq("tenant_id", data.tenant_id)
      .maybeSingle();
    const funkcie = { ...((pred?.funkcie as Record<string, boolean>) ?? {}), affiliate };
    const { error } = await sb.from("tenant_settings").upsert(
      {
        tenant_id: data.tenant_id,
        nazov_znacky: prazdne(data.nazov_znacky),
        logo_url: prazdne(data.logo_url),
        logo_tmave_url: prazdne(data.logo_tmave_url),
        favicon_url: prazdne(data.favicon_url),
        ...(data.pata_loga ? { pata_loga: data.pata_loga } : {}),
        ...(data.pata_text !== undefined ? { pata_text: prazdne(data.pata_text) } : {}),
        farba_primarna: prazdne(data.farba_primarna),
        farba_akcent: prazdne(data.farba_akcent),
        email_odosielatel: prazdne(data.email_odosielatel),
        email_podpora: prazdne(data.email_podpora),
        predvoleny_jazyk: data.predvoleny_jazyk,
        mena: data.mena,
        funkcie,
        fakturacne_udaje: Object.fromEntries(
          Object.entries(data.fakturacne_udaje).filter(([, v]) => v && v.trim()),
        ),
      },
      { onConflict: "tenant_id" },
    );
    if (error) throw new Error("Nastavenia sa nepodarilo uložiť.");
    await audit(context.userId, "tenant.settings_updated", data.tenant_id, { ...data, affiliate });
    vymazCacheZnacky();
    return { ok: true };
  });

export const pridajDomenuTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ tenant_id: z.string().uuid(), domena: z.string().trim().min(3).max(253) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { data: t } = await sb
      .from("tenants")
      .select("slug")
      .eq("id", data.tenant_id)
      .maybeSingle();
    if (!t) throw new Error("Tenant neexistuje.");
    const domena = normalizujDomenu(data.domena);
    const chyba = chybaDomeny(domena, t.slug as string);
    if (chyba) throw new Error(chyba);
    const { count } = await sb
      .from("tenant_domains")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", data.tenant_id)
      .eq("primarna", true);
    const { error } = await sb
      .from("tenant_domains")
      .insert({ tenant_id: data.tenant_id, domena, primarna: !count });
    if (error) throw new Error(hlaska(error, "Doménu sa nepodarilo pridať."));
    await audit(context.userId, "tenant.domain_added", data.tenant_id, { domena });
    vymazCacheZnacky();
    return { ok: true, domena };
  });

export const odoberDomenuTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { data: d } = await sb
      .from("tenant_domains")
      .select("tenant_id, domena, tenants(slug)")
      .eq("id", data.id)
      .maybeSingle();
    if (!d) throw new Error("Doména neexistuje.");
    const slug = (d.tenants as unknown as { slug: string } | null)?.slug;
    if (slug === SLUG_ETICKETO && ["eticketo.eu", "eticketo.com"].includes(d.domena as string)) {
      throw new Error("Hlavné domény eTicketa sa odobrať nedajú.");
    }
    const { error } = await sb.from("tenant_domains").delete().eq("id", data.id);
    if (error) throw new Error("Doménu sa nepodarilo odobrať.");
    await audit(context.userId, "tenant.domain_removed", d.tenant_id as string, {
      domena: d.domena,
    });
    vymazCacheZnacky();
    return { ok: true };
  });

export const nastavPrimarnuDomenu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { data: d } = await sb
      .from("tenant_domains")
      .select("tenant_id, domena")
      .eq("id", data.id)
      .maybeSingle();
    if (!d) throw new Error("Doména neexistuje.");
    // Najprv zhodiť starú primárnu (unikátny index dovolí len jednu).
    const { error: e1 } = await sb
      .from("tenant_domains")
      .update({ primarna: false })
      .eq("tenant_id", d.tenant_id)
      .eq("primarna", true);
    if (e1) throw new Error("Primárnu doménu sa nepodarilo zmeniť.");
    const { error: e2 } = await sb
      .from("tenant_domains")
      .update({ primarna: true })
      .eq("id", data.id);
    if (e2) throw new Error("Primárnu doménu sa nepodarilo zmeniť.");
    await audit(context.userId, "tenant.domain_primary", d.tenant_id as string, {
      domena: d.domena,
    });
    vymazCacheZnacky();
    return { ok: true };
  });

/** Overí A záznam domény (musí ukazovať na server) a pri zhode zapíše overena_at. */
export const overDomenuTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { data: d } = await sb
      .from("tenant_domains")
      .select("domena")
      .eq("id", data.id)
      .maybeSingle();
    if (!d) throw new Error("Doména neexistuje.");
    const { resolve4, resolve6 } = await import("node:dns/promises");
    const a = await resolve4(d.domena as string).catch(() => [] as string[]);
    const aaaa = await resolve6(d.domena as string).catch(() => [] as string[]);
    const ok = a.length > 0 && a.every((ip) => ip === IP_SERVERA);
    await sb
      .from("tenant_domains")
      .update({ overena_at: ok ? new Date().toISOString() : null })
      .eq("id", data.id);
    return {
      ok,
      a,
      aaaa,
      hlaska: ok
        ? aaaa.length
          ? `A záznam sedí. Pozor: doména má aj AAAA (${aaaa.join(", ")}) — ak neukazuje na nás, treba ho zmazať.`
          : "Doména smeruje na náš server."
        : a.length
          ? `A záznam ukazuje na ${a.join(", ")}, má ukazovať na ${IP_SERVERA}.`
          : `Doména nemá A záznam. Nastav A záznam na ${IP_SERVERA}.`,
    };
  });

export const pridajClenaTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        tenant_id: z.string().uuid(),
        email: z.string().trim().toLowerCase().email("Neplatný e-mail"),
        rola: z.enum(ROLY_CLENA),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    let userId: string | null = null;
    for (let page = 1; page <= 20 && !userId; page++) {
      const { data: l, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error("Účty sa nepodarilo prehľadať.");
      userId = l.users.find((u) => u.email?.toLowerCase() === data.email)?.id ?? null;
      if (l.users.length < 1000) break;
    }
    if (!userId) {
      throw new Error("Účet s týmto e-mailom neexistuje. Najprv ho založ v Systém → Používatelia.");
    }
    const { error } = await sb
      .from("tenant_members")
      .upsert(
        { tenant_id: data.tenant_id, user_id: userId, rola: data.rola, created_by: context.userId },
        { onConflict: "tenant_id,user_id" },
      );
    if (error) throw new Error("Správcu sa nepodarilo pridať.");
    await audit(context.userId, "tenant.member_added", data.tenant_id, {
      email: data.email,
      rola: data.rola,
    });
    vymazCacheZnacky();
    return { ok: true };
  });

export const odoberClenaTenanta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ tenant_id: z.string().uuid(), user_id: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const sb = await db();
    const { error } = await sb
      .from("tenant_members")
      .delete()
      .eq("tenant_id", data.tenant_id)
      .eq("user_id", data.user_id);
    if (error) throw new Error("Správcu sa nepodarilo odobrať.");
    await audit(context.userId, "tenant.member_removed", data.tenant_id, { user_id: data.user_id });
    vymazCacheZnacky();
    return { ok: true };
  });
