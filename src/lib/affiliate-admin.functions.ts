// Prehľad affiliate partnerov pre admina (/admin/system/affiliate) — len
// čítanie: ktorý provider je zapnutý, či má kľúče na import, posledný beh
// syncu (job_runs), počty záznamov a kliky. Hodnoty kľúčov sa nevracajú.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  chybyKonfiguracie,
  externalEventsEnabled,
  vsetciProvideri,
} from "@/lib/affiliate/index.ts";
import { prioritaProviderov } from "@/lib/affiliate/dedup.ts";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export type AffiliateProviderStav = {
  id: string;
  label: string;
  kind: "events" | "experiences" | "links";
  zapnuty: boolean;
  importuje: boolean;
  zaznamov: number;
  kliky7: number;
  kliky30: number;
  poslednyBeh: {
    started_at: string;
    finished_at: string | null;
    status: string;
    stats: Record<string, number | Record<string, number>> | null;
    error: string | null;
  } | null;
};

export type AffiliatePrehlad = {
  sekciaZapnuta: boolean;
  priorita: string[];
  chybyKonfiguracie: string[];
  provideri: AffiliateProviderStav[];
};

async function pocet(
  tabulka: "external_events" | "external_experiences" | "affiliate_clicks",
  provider: string,
  od?: string,
): Promise<number> {
  let q = supabaseAdmin
    .from(tabulka)
    .select("id", { count: "exact", head: true })
    .eq("provider", provider);
  if (od) q = q.gte("created_at", od);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export const getAffiliatePrehlad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AffiliatePrehlad> => {
    await assertAdmin(context.userId);
    const env = process.env;
    const teraz = Date.now();
    const pred7 = new Date(teraz - 7 * 86_400_000).toISOString();
    const pred30 = new Date(teraz - 30 * 86_400_000).toISOString();

    const { data: behy, error } = await supabaseAdmin
      .from("job_runs")
      .select("job, started_at, finished_at, status, stats, error")
      .like("job", "sync-external:%")
      .order("started_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    const posledny = new Map<string, NonNullable<AffiliateProviderStav["poslednyBeh"]>>();
    for (const b of behy ?? []) {
      const id = b.job.slice("sync-external:".length);
      if (!posledny.has(id))
        posledny.set(id, {
          ...b,
          stats: (b.stats ?? null) as NonNullable<AffiliateProviderStav["poslednyBeh"]>["stats"],
        });
    }

    const provideri = await Promise.all(
      vsetciProvideri(env).map(async (p): Promise<AffiliateProviderStav> => {
        const tabulka = p.kind === "experiences" ? "external_experiences" : "external_events";
        const [zaznamov, kliky7, kliky30] = await Promise.all([
          p.kind === "links" ? Promise.resolve(0) : pocet(tabulka, p.id),
          pocet("affiliate_clicks", p.id, pred7),
          pocet("affiliate_clicks", p.id, pred30),
        ]);
        return {
          id: p.id,
          label: p.label,
          kind: p.kind,
          zapnuty: p.isEnabled(),
          importuje: p.kind !== "links" && p.canImport(),
          zaznamov,
          kliky7,
          kliky30,
          poslednyBeh: posledny.get(p.id) ?? null,
        };
      }),
    );

    return {
      sekciaZapnuta: externalEventsEnabled(env),
      priorita: prioritaProviderov(env),
      chybyKonfiguracie: chybyKonfiguracie(env),
      provideri,
    };
  });
