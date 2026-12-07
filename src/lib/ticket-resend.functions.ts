// Opätovné odoslanie vstupeniek zákazníkom zo stránky s potvrdením.
//
// Predtým tu bolo tlačidlo, ktoré nič neposielalo — po sekunde len ukázalo
// „Vstupenky odoslané". Zákazník, ktorému e-mail neprišiel, tak dostal
// klamlivé potvrdenie.
//
// Autorizuje sa podpísaným prístupovým tokenom objednávky (ako PDF
// vstupeniek), posiela sa VÝHRADNE na e-mail z objednávky — adresu z
// požiadavky neberieme — a limit 3 za hodinu na objednávku bráni tomu,
// aby sa z nás stal nástroj na zahltenie cudzej schránky.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyOrderAccess } from "./order-access.server";
import { sendTicketsEmail } from "./ticket-mail.server";

export const znovaPoslatVstupenky = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({ order_id: z.string().uuid(), access_token: z.string().min(1).max(200) })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; sprava: string }> => {
    if (!verifyOrderAccess(data.order_id, data.access_token)) {
      return { ok: false, sprava: "Odkaz na objednávku je neplatný." };
    }
    const { data: smie } = await supabaseAdmin.rpc("hit_rate_limit", {
      p_bucket: `resend:${data.order_id}`,
      p_limit: 3,
      p_window_seconds: 3600,
    });
    if (smie === false) {
      return {
        ok: false,
        sprava: "Vstupenky sme poslali už niekoľkokrát. Skús to prosím o hodinu.",
      };
    }
    const r = await sendTicketsEmail(data.order_id, { force: true });
    if (r.sent) return { ok: true, sprava: "Vstupenky sme poslali znova." };
    const dovody: Record<string, string> = {
      not_configured:
        "Odosielanie e-mailov momentálne nie je zapnuté. Vstupenky si stiahni ako PDF.",
      not_paid: "Objednávka ešte nie je zaplatená.",
      order_not_found: "Objednávka sa nenašla.",
    };
    return {
      ok: false,
      sprava:
        dovody[r.reason ?? ""] ?? "E-mail sa nepodarilo odoslať. Vstupenky si stiahni ako PDF.",
    };
  });
