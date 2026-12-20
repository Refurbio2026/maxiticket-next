// GET /api/app/vstupenky — platné vstupenky prihláseného zákazníka (Bearer JWT).
import { createFileRoute } from "@tanstack/react-router";
import { chybaAkoOdpoved, vstupenkyZakaznika } from "@/lib/appka/appka.server";

export const Route = createFileRoute("/api/app/vstupenky")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          return Response.json(await vstupenkyZakaznika(request), {
            headers: { "cache-control": "no-store" },
          });
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
