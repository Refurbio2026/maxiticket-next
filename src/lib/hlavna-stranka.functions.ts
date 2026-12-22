// Nastavenie hlavnej stránky: ručne vybrané odporúčané podujatia a či sa
// ukazujú verejné štatistiky. Uložené v jedinom riadku platform_settings.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const MAX_ODPORUCANYCH = 8;

export type NastavenieHlavnej = { odporucane: string[]; verejneStatistiky: boolean };

async function nacitaj(): Promise<NastavenieHlavnej> {
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("odporucane_podujatia, verejne_statistiky")
    .eq("id", true)
    .maybeSingle();
  const r = data as {
    odporucane_podujatia?: string[] | null;
    verejne_statistiky?: boolean | null;
  } | null;
  return {
    odporucane: r?.odporucane_podujatia ?? [],
    verejneStatistiky: r?.verejne_statistiky ?? false,
  };
}

/** Verejné — číta titulka. Výpadok nesmie zhodiť stránku. */
export const nastavenieHlavnej = createServerFn({ method: "GET" }).handler(
  async (): Promise<NastavenieHlavnej> => {
    try {
      return await nacitaj();
    } catch (e) {
      console.error("Nastavenie hlavnej stránky sa nepodarilo načítať", e);
      return { odporucane: [], verejneStatistiky: false };
    }
  },
);

export const ulozHlavnuStranku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        odporucane: z.array(z.string().uuid()).max(MAX_ODPORUCANYCH),
        verejneStatistiky: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<NastavenieHlavnej> => {
    const { data: admin } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!admin) throw new Error("Forbidden: vyžaduje sa rola admin");
    const odporucane = [...new Set(data.odporucane)];
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .update({
        odporucane_podujatia: odporucane,
        verejne_statistiky: data.verejneStatistiky,
        updated_at: new Date().toISOString(),
      })
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { odporucane, verejneStatistiky: data.verejneStatistiky };
  });
