// GET /api/skener/balik?termin=<event_date_id> — vstupenky termínu pre offline režim.
import { createFileRoute } from "@tanstack/react-router";
import { chybaAkoOdpoved, offlineBalik, overSkenera } from "@/lib/skener/skener.server";

export const Route = createFileRoute("/api/skener/balik")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const s = await overSkenera(request);
          const termin = new URL(request.url).searchParams.get("termin") ?? "";
          const balik = await offlineBalik(s, termin);
          return Response.json(balik, { headers: { "cache-control": "no-store" } });
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
