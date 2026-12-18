// POST /api/skener/sken — jeden sken v online režime. Telo: SkenZariadenia.
import { createFileRoute } from "@tanstack/react-router";
import type { SkenZariadenia } from "@/lib/skener/protokol";
import { chybaAkoOdpoved, overSkenera, spracujSken } from "@/lib/skener/skener.server";

export const Route = createFileRoute("/api/skener/sken")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const s = await overSkenera(request);
          const telo = (await request.json().catch(() => null)) as SkenZariadenia | null;
          if (!telo || typeof telo.kod !== "string" || typeof telo.event_date_id !== "string") {
            return Response.json({ chyba: "Neúplný sken." }, { status: 400 });
          }
          const odpoved = await spracujSken(s, telo, {
            offline: false,
            userAgent: request.headers.get("user-agent"),
          });
          return Response.json(odpoved);
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
