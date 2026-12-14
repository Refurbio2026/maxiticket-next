// Manuály v admine — stiahnutie PDF. Text je ten istý markdown, ktorý
// zobrazuje stránka /admin/manualy/*; PDF kreslí manual-pdf.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseManual } from "./manual-markdown";
import { MANUALY } from "./manualy";
import { generateManualPdfBase64 } from "./manual-pdf.server";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export const renderManualPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ manual: z.enum(["admin"]) }).parse(input))
  .handler(async ({ data, context }): Promise<{ filename: string; base64: string }> => {
    await assertAdmin(context.userId);
    const m = MANUALY[data.manual];
    const base64 = generateManualPdfBase64(parseManual(m.text), m);
    return { filename: m.pdfFilename, base64 };
  });
