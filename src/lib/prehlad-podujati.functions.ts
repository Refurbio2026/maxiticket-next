// Prehľad podujatí pre dashboard a jeho export.
//
// Organizátor vidí VÝHRADNE svoje podujatia — `organizer_id` od neho server
// ignoruje a dosadí prihláseného. Admin smie poslať `organizer_id` a pozerať
// sa za konkrétneho organizátora, alebo nechať prázdne a vidieť všetko.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { nacitajPrehladPodujati, type PrehladPodujati } from "./prehlad-podujati.server";
import { prehladDoExcelu, prehladDoPdf } from "./prehlad-podujati-export.server";

export type {
  DenPredaja,
  PodujatieVPrehlade,
  PrehladPodujati,
  Rozsah,
} from "./prehlad-podujati.server";

const Den = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .nullable();

const Vstup = z
  .object({
    rozsah: z.enum(["nadchadzajuce", "odohrane", "vsetky"]).default("nadchadzajuce"),
    organizer_id: z.string().uuid().optional().nullable(),
    od: Den,
    do: Den,
  })
  .refine((v) => !v.od || !v.do || v.od <= v.do, "Začiatok obdobia je po jeho konci.")
  .refine(
    // Dlhšie obdobie by ťahalo zbytočne veľké pole dní na každé podujatie.
    (v) => !v.od || !v.do || Date.parse(v.do) - Date.parse(v.od) <= 3 * 366 * 86_400_000,
    "Obdobie môže mať najviac tri roky.",
  );

/** Za koho sa volajúci smie pozerať. `null` = všetci (admin). */
async function rozsahOpravnenia(
  userId: string,
  ziadany: string | null | undefined,
): Promise<{ organizerId: string | null; admin: boolean }> {
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  const roly = new Set((data || []).map((r) => r.role));
  if (roly.has("admin")) return { organizerId: ziadany ?? null, admin: true };
  if (roly.has("organizer")) return { organizerId: userId, admin: false };
  throw new Error("Forbidden: prehľad predaja je len pre organizátora alebo admina");
}

export const prehladPodujati = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => Vstup.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<PrehladPodujati> => {
    const { organizerId, admin } = await rozsahOpravnenia(context.userId, data.organizer_id);
    return nacitajPrehladPodujati({
      organizerId,
      rozsah: data.rozsah,
      od: data.od,
      do: data.do,
      sMenami: admin && !organizerId,
    });
  });

export const exportPrehladuPodujati = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ format: z.enum(["xlsx", "pdf"]), vstup: Vstup }).parse(input),
  )
  .handler(
    async ({ data, context }): Promise<{ filename: string; mime: string; base64: string }> => {
      const { organizerId, admin } = await rozsahOpravnenia(
        context.userId,
        data.vstup.organizer_id,
      );
      const prehlad = await nacitajPrehladPodujati({
        organizerId,
        rozsah: data.vstup.rozsah,
        od: data.vstup.od,
        do: data.vstup.do,
        sMenami: admin && !organizerId,
      });
      const nazov = `prehlad-podujati-${prehlad.od}-${prehlad.do}`;
      if (data.format === "xlsx") {
        return {
          filename: `${nazov}.xlsx`,
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          base64: Buffer.from(prehladDoExcelu(prehlad)).toString("base64"),
        };
      }
      return {
        filename: `${nazov}.pdf`,
        mime: "application/pdf",
        base64: prehladDoPdf(prehlad),
      };
    },
  );
