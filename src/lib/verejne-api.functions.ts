// Správa API kľúčov a webhookov — v portáli organizátora (svoje) a v admine
// (Systém → Verejné API: prehľad všetkých a správa za vybraného organizátora).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function roly(userId: string): Promise<string[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["organizer", "admin"]);
  return (data ?? []).map((r) => r.role as string);
}

/**
 * Za koho sa koná. Bez `organizerId` (alebo s vlastným id) za seba — to smie
 * organizátor aj admin. Za iného organizátora len admin.
 */
async function cielovyOrganizator(userId: string, organizerId?: string | null): Promise<string> {
  const r = await roly(userId);
  if (r.length === 0) throw new Error("API je dostupné len organizátorom.");
  if (!organizerId || organizerId === userId) return userId;
  if (!r.includes("admin")) throw new Error("Forbidden: vyžaduje sa rola admin");
  return organizerId;
}

const ZaKoho = { organizer_id: z.string().uuid().optional().nullable() };

export const mojeApi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object(ZaKoho).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    const org = await cielovyOrganizator(context.userId, data.organizer_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: kluce }, { data: hooky }] = await Promise.all([
      supabaseAdmin
        .from("api_kluce")
        .select("id, nazov, prefix, created_at, last_used_at, revoked_at")
        .eq("organizer_id", org)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("webhooky")
        .select("id, url, aktivny, created_at, posledne_odoslanie, posledny_stav, posledna_chyba")
        .eq("organizer_id", org)
        .order("created_at", { ascending: false }),
    ]);
    return { kluce: kluce ?? [], webhooky: hooky ?? [] };
  });

/** Vytvorí kľúč a vráti ho celý — jediný raz, v databáze ostáva len odtlačok. */
export const vytvorApiKluc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ nazov: z.string().trim().min(1).max(80), ...ZaKoho }).parse(i))
  .handler(async ({ data, context }) => {
    const org = await cielovyOrganizator(context.userId, data.organizer_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { novyKluc } = await import("./verejne-api.server");
    const { count } = await supabaseAdmin
      .from("api_kluce")
      .select("id", { count: "exact", head: true })
      .eq("organizer_id", org)
      .is("revoked_at", null);
    if ((count ?? 0) >= 5) throw new Error("Najviac 5 aktívnych kľúčov. Najprv niektorý zrušte.");
    const k = novyKluc();
    const { error } = await supabaseAdmin.from("api_kluce").insert({
      organizer_id: org,
      nazov: data.nazov,
      prefix: k.prefix,
      hash: k.hash,
    });
    if (error) throw new Error("Kľúč sa nepodarilo vytvoriť.");
    return { kluc: k.kluc };
  });

export const zrusApiKluc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), ...ZaKoho }).parse(i))
  .handler(async ({ data, context }) => {
    const org = await cielovyOrganizator(context.userId, data.organizer_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("api_kluce")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("organizer_id", org)
      .is("revoked_at", null);
    return { ok: true };
  });

/** Pridá webhook; tajomstvo na overenie podpisu vráti celé len teraz. */
export const pridajWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        url: z
          .string()
          .trim()
          .url()
          .max(500)
          .refine((u) => u.startsWith("https://"), "Adresa musí začínať https://"),
        ...ZaKoho,
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const org = await cielovyOrganizator(context.userId, data.organizer_id);
    const host = new URL(data.url).hostname;
    // Webhook nesmie mieriť do vnútornej siete servera.
    if (
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1|0\.)/i.test(
        host,
      ) ||
      !host.includes(".")
    ) {
      throw new Error("Adresa webhooku musí byť verejná doména.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { zasifruj } = await import("./secrets.server");
    const { randomBytes } = await import("node:crypto");
    const { count } = await supabaseAdmin
      .from("webhooky")
      .select("id", { count: "exact", head: true })
      .eq("organizer_id", org);
    if ((count ?? 0) >= 5) throw new Error("Najviac 5 webhookov.");
    const tajomstvo = `whsec_${randomBytes(24).toString("base64url")}`;
    const { error } = await supabaseAdmin.from("webhooky").insert({
      organizer_id: org,
      url: data.url,
      tajomstvo: zasifruj(tajomstvo),
    });
    if (error) throw new Error("Webhook sa nepodarilo uložiť.");
    return { tajomstvo };
  });

export const zmazWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), ...ZaKoho }).parse(i))
  .handler(async ({ data, context }) => {
    const org = await cielovyOrganizator(context.userId, data.organizer_id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("webhooky").delete().eq("id", data.id).eq("organizer_id", org);
    return { ok: true };
  });

export type ApiPrehladRiadok = {
  organizer_id: string;
  organizator: string;
  aktivne_kluce: number;
  zrusene_kluce: number;
  posledne_pouzitie: string | null;
  webhooky: number;
  webhooky_s_chybou: number;
};

/** Admin: kto má API kľúče a webhooky, kedy sa naposledy použili, chyby doručenia. */
export const adminApiPrehlad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ApiPrehladRiadok[]> => {
    if (!(await roly(context.userId)).includes("admin")) {
      throw new Error("Forbidden: vyžaduje sa rola admin");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: kluce }, { data: hooky }] = await Promise.all([
      supabaseAdmin.from("api_kluce").select("organizer_id, last_used_at, revoked_at"),
      supabaseAdmin.from("webhooky").select("organizer_id, posledna_chyba"),
    ]);
    const m = new Map<string, ApiPrehladRiadok>();
    const riadok = (id: string) => {
      let r = m.get(id);
      if (!r) {
        r = {
          organizer_id: id,
          organizator: id,
          aktivne_kluce: 0,
          zrusene_kluce: 0,
          posledne_pouzitie: null,
          webhooky: 0,
          webhooky_s_chybou: 0,
        };
        m.set(id, r);
      }
      return r;
    };
    for (const k of kluce ?? []) {
      const r = riadok(k.organizer_id);
      if (k.revoked_at) r.zrusene_kluce += 1;
      else r.aktivne_kluce += 1;
      if (k.last_used_at && (!r.posledne_pouzitie || k.last_used_at > r.posledne_pouzitie)) {
        r.posledne_pouzitie = k.last_used_at;
      }
    }
    for (const w of hooky ?? []) {
      const r = riadok(w.organizer_id);
      r.webhooky += 1;
      if (w.posledna_chyba) r.webhooky_s_chybou += 1;
    }
    const ids = [...m.keys()];
    if (ids.length > 0) {
      const { data: profily } = await supabaseAdmin
        .from("profiles")
        .select("id, display_name, company_name, full_name")
        .in("id", ids);
      for (const p of profily ?? []) {
        const r = m.get(p.id);
        if (r) r.organizator = p.display_name || p.company_name || p.full_name || p.id;
      }
    }
    return [...m.values()].sort((a, b) => a.organizator.localeCompare(b.organizator, "sk"));
  });
