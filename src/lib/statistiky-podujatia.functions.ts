// Štatistiky jedného podujatia (okno z „Predaj podujatí").
//
// Oprávnenia sa rozhodujú TU, nie v rozhraní:
//   - admin vidí každé podujatie a všetky tri záložky vrátane nákupov,
//   - organizátor len svoje podujatia a bez jednotlivých nákupov — server mu
//     mená zákazníkov ani nenačíta, takže nie sú v odpovedi ani v exporte,
//   - detail objednávky je len pre admina.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  nacitajDetailObjednavky,
  nacitajPodujatieStatistik,
  nacitajStatistikyPodujatia,
  type DetailObjednavky,
  type StatistikyPodujatia,
} from "./statistiky-podujatia.server";
import { statistikyDoExcelu, statistikyDoPdf } from "./statistiky-podujatia-export.server";

export type {
  DetailObjednavky,
  StatDen,
  StatNakup,
  StatRiadokDna,
  StatistikyPodujatia,
} from "./statistiky-podujatia.server";

const Den = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .nullable();

const Vstup = z
  .object({ event_id: z.string().uuid(), od: Den, do: Den })
  .refine((v) => !v.od || !v.do || v.od <= v.do, "Začiatok obdobia je po jeho konci.");

async function roly(userId: string): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return new Set((data || []).map((r) => r.role as string));
}

/** Overí prístup k podujatiu a povie, či volajúci smie vidieť nákupy. */
async function pristup(userId: string, eventId: string) {
  const [r, event] = await Promise.all([roly(userId), nacitajPodujatieStatistik(eventId)]);
  if (!event) throw new Error("Podujatie sa nenašlo.");
  if (r.has("admin")) return { event, admin: true };
  if (r.has("organizer") && event.organizer_id === userId) return { event, admin: false };
  throw new Error("Forbidden: k štatistikám tohto podujatia nemáte prístup");
}

export const statistikyPodujatia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => Vstup.parse(input))
  .handler(async ({ data, context }): Promise<StatistikyPodujatia> => {
    const { event, admin } = await pristup(context.userId, data.event_id);
    return nacitajStatistikyPodujatia({
      event,
      od: data.od ?? null,
      do: data.do ?? null,
      sNakupmi: admin,
    });
  });

export const exportStatistikPodujatia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ format: z.enum(["xlsx", "pdf"]), vstup: Vstup }).parse(input),
  )
  .handler(
    async ({ data, context }): Promise<{ filename: string; mime: string; base64: string }> => {
      const { event, admin } = await pristup(context.userId, data.vstup.event_id);
      const s = await nacitajStatistikyPodujatia({
        event,
        od: data.vstup.od ?? null,
        do: data.vstup.do ?? null,
        sNakupmi: admin,
      });
      const slug =
        event.title
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 50) || "podujatie";
      const nazov = `statistiky-${slug}`;
      if (data.format === "xlsx") {
        return {
          filename: `${nazov}.xlsx`,
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          base64: Buffer.from(statistikyDoExcelu(s)).toString("base64"),
        };
      }
      return { filename: `${nazov}.pdf`, mime: "application/pdf", base64: statistikyDoPdf(s) };
    },
  );

export const detailObjednavkyStatistik = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ event_id: z.string().uuid(), order_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<DetailObjednavky> => {
    const r = await roly(context.userId);
    if (!r.has("admin")) throw new Error("Forbidden: detail objednávky vidí len admin");
    return nacitajDetailObjednavky(data.order_id, data.event_id);
  });
