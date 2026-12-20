// Meracie kódy pre verejný web.
//
// Bez prihlásenia zámerne: identifikátor GA4 či Meta Pixelu nie je tajomstvo,
// na stránke s nimi beží skript a prečíta ich každý, kto si otvorí zdroj.
// Vracia sa len to, čo prešlo kontrolou tvaru — zle vyplnené pole sa chová,
// akoby nebolo vyplnené vôbec.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { meraniaPreWeb } from "./nastavenia.server";
import { overMeraniaOrganizatora, type MeraniaOrganizatora } from "./kody";

export const verejneMerania = createServerFn({ method: "GET" }).handler(async () => {
  const m = await meraniaPreWeb();
  return {
    gtm: m.gtm ?? null,
    ga4: m.ga4 ?? null,
    googleAds: m.googleAds ?? null,
    konverznaNavestie: m.konverznaNavestie ?? null,
    navestieRegistracia: m.navestieRegistracia ?? null,
    metaPixel: m.metaPixel ?? null,
    tiktokPixel: m.tiktokPixel ?? null,
  };
});

/**
 * Meracie kódy organizátora podujatia (`pixel_settings`). Len pre
 * publikované podujatie a len overené tvary; Tag Manager organizátora sa
 * nevracia vôbec (viď kody.ts).
 */
export const meraniaOrganizatora = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ event_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<MeraniaOrganizatora | null> => {
    const { data: e } = await supabaseAdmin
      .from("events")
      .select("organizer_id, status")
      .eq("id", data.event_id)
      .maybeSingle();
    if (!e || e.status !== "published") return null;
    const { data: p } = await supabaseAdmin
      .from("pixel_settings")
      .select(
        "ga4_measurement_id, google_ads_conversion_id, google_ads_conversion_label, meta_pixel_id",
      )
      .eq("organizer_id", e.organizer_id)
      .maybeSingle();
    if (!p) return null;
    const o = overMeraniaOrganizatora({
      ga4: p.ga4_measurement_id,
      googleAds: p.google_ads_conversion_id,
      konverznaNavestie: p.google_ads_conversion_label,
      metaPixel: p.meta_pixel_id,
    });
    return o.ga4 || o.googleAds || o.metaPixel ? o : null;
  });
