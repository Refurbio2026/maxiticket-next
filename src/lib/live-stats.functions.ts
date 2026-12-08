import { createServerFn } from "@tanstack/react-start";

// Úvodná stránka sa pýta každých 30 s za každého návštevníka. Výsledok je pre
// všetkých rovnaký, takže sa drží v pamäti procesu a databáza dostane najviac
// jeden dotaz za 30 s bez ohľadu na počet ľudí na webe.
let pamat: { kedy: number; count: number } | null = null;

export const getLiveBuyersCount = createServerFn({ method: "GET" }).handler(async () => {
  if (pamat && Date.now() - pamat.kedy < 30_000) return { count: pamat.count };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  // Distinct users with pending/paid orders in the last 15 minutes
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("user_id")
    .gte("created_at", since)
    .not("user_id", "is", null)
    .limit(1000);

  if (error) return { count: 0 };
  const unique = new Set((data ?? []).map((o) => o.user_id).filter(Boolean));
  pamat = { kedy: Date.now(), count: unique.size };
  return { count: unique.size };
});
