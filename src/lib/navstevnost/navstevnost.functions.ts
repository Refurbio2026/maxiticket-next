// Počítadlo zobrazení detailu podujatia. Verejné — volá ho prehliadač
// návštevníka, aj neprihláseného. Ukladá sa len súčet za podujatie a deň
// (viď migrácia `navstevnost_podujati`), takže to nepotrebuje súhlas
// s cookies a nič osobné sa nezapisuje.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipBucket } from "@/lib/client-ip.server";
import { jeRobot } from "./roboty";

export const zapocitajZobrazenie = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ event_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    // Zlyhanie počítadla nesmie nikdy pokaziť stránku podujatia.
    try {
      let ua: string | null = null;
      try {
        ua = getRequest()?.headers.get("user-agent") ?? null;
      } catch {
        ua = null;
      }
      if (jeRobot(ua)) return { ok: false };

      // Brzda proti skriptu, ktorý by počítadlo nafukoval. Na IP sa dá brzdiť
      // len vtedy, keď ju perimeter neprepisuje (viď client-ip.server.ts).
      const kluc = ipBucket("views:ip:");
      if (kluc) {
        const { data: smie } = await supabaseAdmin.rpc("hit_rate_limit", {
          p_bucket: kluc,
          p_limit: 300,
          p_window_seconds: 3600,
        });
        if (smie === false) return { ok: false };
      }

      const { error } = await supabaseAdmin.rpc("zapocitaj_zobrazenie", {
        p_event_id: data.event_id,
      });
      if (error) {
        console.error("zapocitaj_zobrazenie", error.message);
        return { ok: false };
      }
      return { ok: true };
    } catch (err) {
      console.error("zapocitaj_zobrazenie", err);
      return { ok: false };
    }
  });
