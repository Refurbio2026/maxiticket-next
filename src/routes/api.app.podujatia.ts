// GET /api/app/podujatia — katalóg pre zákaznícku appku (verejný, bez prihlásenia).
import { createFileRoute } from "@tanstack/react-router";
import { chybaAkoOdpoved, podujatiaPreAppku } from "@/lib/appka/appka.server";

export const Route = createFileRoute("/api/app/podujatia")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await podujatiaPreAppku(), {
            // Katalóg sa mení po minútach; appka si ho drží aj offline.
            headers: { "cache-control": "public, max-age=300" },
          });
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
