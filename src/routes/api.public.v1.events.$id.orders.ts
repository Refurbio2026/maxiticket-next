// Verejné API v1: GET /api/public/v1/events/<id>/orders?since=<ISO> — zaplatené
// objednávky podujatia bez osobných údajov kupujúcich (najviac 1000, od `since`).
import { createFileRoute } from "@tanstack/react-router";
import { apiChyba, apiObjednavky, apiOdpoved, overKluc } from "@/lib/verejne-api.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/public/v1/events/$id/orders")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const org = await overKluc(request);
          if (!UUID.test(params.id)) return apiOdpoved({ error: "Podujatie sa nenašlo." }, 404);
          const since = new URL(request.url).searchParams.get("since");
          const od =
            since && !Number.isNaN(Date.parse(since)) ? new Date(since).toISOString() : null;
          return apiOdpoved({ data: await apiObjednavky(org, params.id, od) });
        } catch (e) {
          return apiChyba(e);
        }
      },
    },
  },
});
