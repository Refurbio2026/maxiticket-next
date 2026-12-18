// GET /api/skener/podujatia — podujatia prihláseného organizátora s termínmi od včera.
import { createFileRoute } from "@tanstack/react-router";
import { VERZIA_PROTOKOLU } from "@/lib/skener/protokol";
import { chybaAkoOdpoved, overSkenera, podujatiaSkenera } from "@/lib/skener/skener.server";

export const Route = createFileRoute("/api/skener/podujatia")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const s = await overSkenera(request);
          const podujatia = await podujatiaSkenera(s);
          return Response.json(
            { verzia: VERZIA_PROTOKOLU, admin: s.admin, podujatia },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
