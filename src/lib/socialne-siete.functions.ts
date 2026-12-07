// Profily eticketo.eu na sociálnych sieťach — čítanie pre pätku, zápis pre admina.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { overProfil, overProfily, SIETE, type Siet } from "./socialne-siete";

export const verejneSocialneSiete = createServerFn({ method: "GET" }).handler(
  async (): Promise<Partial<Record<Siet, string>>> => {
    const { data } = await supabaseAdmin
      .from("platform_settings")
      .select("social_links")
      .eq("id", true)
      .maybeSingle();
    return overProfily(data?.social_links);
  },
);

export const ulozSocialneSiete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.record(z.string(), z.string().max(300)).parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!admin) throw new Error("Forbidden: vyžaduje sa rola admin");

    const zle: string[] = [];
    const ulozit: Partial<Record<Siet, string>> = {};
    for (const k of Object.keys(SIETE) as Siet[]) {
      const v = (data[k] ?? "").trim();
      if (!v) continue;
      const ok = overProfil(k, v);
      if (ok) ulozit[k] = ok;
      else zle.push(SIETE[k].nazov);
    }
    if (zle.length) {
      throw new Error(
        `Neplatný odkaz: ${zle.join(", ")}. Zadaj celú adresu https:// na doménu danej siete.`,
      );
    }
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .update({ social_links: ulozit, updated_at: new Date().toISOString() })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return ulozit;
  });
