// GET /api/skener/stav?termin=<event_date_id> — počty a posledné skeny termínu.
import { createFileRoute } from "@tanstack/react-router";
import { chybaAkoOdpoved, overSkenera, stavTerminuSkenera } from "@/lib/skener/skener.server";

export const Route = createFileRoute("/api/skener/stav")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const s = await overSkenera(request);
          const termin = new URL(request.url).searchParams.get("termin") ?? "";
          return Response.json(await stavTerminuSkenera(s, termin, 20), {
            headers: { "cache-control": "no-store" },
          });
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
