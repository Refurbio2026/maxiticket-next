// Výsledky kampaní Google Ads pre admina platformy (len čítanie).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { prehladGoogleAds } from "./google-ads-api.server";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

const datum = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const nacitajGoogleAds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ od: datum, do: datum }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return prehladGoogleAds(data.od, data.do);
  });
