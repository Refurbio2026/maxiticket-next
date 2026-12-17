// Manuály v admine — stiahnutie PDF. Text je ten istý markdown, ktorý
// zobrazuje stránka /admin/manualy/*; PDF kreslí manual-pdf.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseManual } from "./manual-markdown";
import { MANUALY, type ManualKey } from "./manualy";
import { generateManualPdfBase64 } from "./manual-pdf.server";

/** Kto smie čítať ktorý manuál: adminský len admin, organizátorský aj organizátor. */
const ROLY_MANUALU: Record<ManualKey, readonly ("admin" | "organizer")[]> = {
  admin: ["admin"],
  organizator: ["admin", "organizer"],
};

async function assertSmieCitat(userId: string, manual: ManualKey) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", [...ROLY_MANUALU[manual]]);
  if (!data?.length) throw new Error("Na tento manuál nemáš oprávnenie.");
}

export const renderManualPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ manual: z.enum(["admin", "organizator"]) }).parse(input))
  .handler(async ({ data, context }): Promise<{ filename: string; base64: string }> => {
    await assertSmieCitat(context.userId, data.manual);
    const m = MANUALY[data.manual];
    const base64 = generateManualPdfBase64(parseManual(m.text), m);
    return { filename: m.pdfFilename, base64 };
  });
