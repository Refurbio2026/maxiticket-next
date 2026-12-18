// Živý prehľad vstupov pre organizátora (/organizer/vstupy). Tie isté dáta
// ako mobilný skener, len cez prihlásenie webu.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function skener(userId: string) {
  const { jeAdmin } = await import("@/integrations/supabase/auth-middleware");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = await jeAdmin(userId);
  if (!admin) {
    const { data } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "organizer")
      .maybeSingle();
    if (!data) throw new Error("Prehľad vstupov je len pre organizátora.");
  }
  return { userId, admin };
}

export const podujatiaPreVstupy = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { podujatiaSkenera } = await import("./skener.server");
    return podujatiaSkenera(await skener(context.userId));
  });

export const vstupyTerminu = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ event_date_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { stavTerminuSkenera, ChybaSkenera } = await import("./skener.server");
    try {
      return await stavTerminuSkenera(await skener(context.userId), data.event_date_id, 100);
    } catch (e) {
      if (e instanceof ChybaSkenera) throw new Error(e.message);
      throw e;
    }
  });
