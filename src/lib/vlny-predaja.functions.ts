// Verejný stav radu vĺn (dynamická cena) pre stránku podujatia: ktorý typ sa
// práve predáva a koľko kusov za túto cenu ostáva. Bez osobných údajov.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { aktivnaVlna } from "./cenove-vlny";
import { predaneVTermine } from "./vlny-predaja.server";

export type StavVlnyPredaja = {
  aktivna: string | null;
  /** Kusy, ktoré za aktuálnu cenu ešte ostávajú (null = neobmedzené). */
  zostatok: number | null;
  /** Typy z radu, ktoré sa práve nepredávajú (vypredané alebo čakajúce). */
  skryte: string[];
};

export const vlnyPredaja = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ event_date_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<StavVlnyPredaja> => {
    const { data: termin } = await supabaseAdmin
      .from("event_dates")
      .select("event_id")
      .eq("id", data.event_date_id)
      .maybeSingle();
    if (!termin) return { aktivna: null, zostatok: null, skryte: [] };
    const { data: typy } = await supabaseAdmin
      .from("ticket_types")
      .select("id, quantity, sale_from, sale_to, poradie_vlny")
      .eq("event_id", termin.event_id)
      .not("poradie_vlny", "is", null);
    const rad = typy || [];
    if (rad.length === 0) return { aktivna: null, zostatok: null, skryte: [] };
    const predane = await predaneVTermine(
      data.event_date_id,
      rad.map((t) => t.id),
    );
    const aktivna = aktivnaVlna(rad, predane);
    const akt = rad.find((t) => t.id === aktivna);
    return {
      aktivna,
      zostatok:
        akt && akt.quantity > 0 ? Math.max(0, akt.quantity - (predane.get(akt.id) ?? 0)) : null,
      skryte: rad.filter((t) => t.id !== aktivna).map((t) => t.id),
    };
  });
