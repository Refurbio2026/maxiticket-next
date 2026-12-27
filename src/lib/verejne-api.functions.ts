// Správa API kľúčov a webhookov v portáli organizátora.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function overOrganizatora(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["organizer", "admin"]);
  if (!data?.length) throw new Error("API je dostupné len organizátorom.");
}

export const mojeApi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await overOrganizatora(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: kluce }, { data: hooky }] = await Promise.all([
      supabaseAdmin
        .from("api_kluce")
        .select("id, nazov, prefix, created_at, last_used_at, revoked_at")
        .eq("organizer_id", context.userId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("webhooky")
        .select("id, url, aktivny, created_at, posledne_odoslanie, posledny_stav, posledna_chyba")
        .eq("organizer_id", context.userId)
        .order("created_at", { ascending: false }),
    ]);
    return { kluce: kluce ?? [], webhooky: hooky ?? [] };
  });

/** Vytvorí kľúč a vráti ho celý — jediný raz, v databáze ostáva len odtlačok. */
export const vytvorApiKluc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ nazov: z.string().trim().min(1).max(80) }).parse(i))
  .handler(async ({ data, context }) => {
    await overOrganizatora(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { novyKluc } = await import("./verejne-api.server");
    const { count } = await supabaseAdmin
      .from("api_kluce")
      .select("id", { count: "exact", head: true })
      .eq("organizer_id", context.userId)
      .is("revoked_at", null);
    if ((count ?? 0) >= 5) throw new Error("Najviac 5 aktívnych kľúčov. Najprv niektorý zrušte.");
    const k = novyKluc();
    const { error } = await supabaseAdmin.from("api_kluce").insert({
      organizer_id: context.userId,
      nazov: data.nazov,
      prefix: k.prefix,
      hash: k.hash,
    });
    if (error) throw new Error("Kľúč sa nepodarilo vytvoriť.");
    return { kluc: k.kluc };
  });

export const zrusApiKluc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("api_kluce")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("organizer_id", context.userId)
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
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await overOrganizatora(context.userId);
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
      .eq("organizer_id", context.userId);
    if ((count ?? 0) >= 5) throw new Error("Najviac 5 webhookov.");
    const tajomstvo = `whsec_${randomBytes(24).toString("base64url")}`;
    const { error } = await supabaseAdmin.from("webhooky").insert({
      organizer_id: context.userId,
      url: data.url,
      tajomstvo: zasifruj(tajomstvo),
    });
    if (error) throw new Error("Webhook sa nepodarilo uložiť.");
    return { tajomstvo };
  });

export const zmazWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("webhooky")
      .delete()
      .eq("id", data.id)
      .eq("organizer_id", context.userId);
    return { ok: true };
  });
