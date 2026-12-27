// Verejné API v1: GET /api/public/v1/events/<id>/sales — súčty predaja podujatia.
import { createFileRoute } from "@tanstack/react-router";
import { apiChyba, apiOdpoved, apiPredaj, overKluc } from "@/lib/verejne-api.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/public/v1/events/$id/sales")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const org = await overKluc(request);
          if (!UUID.test(params.id)) return apiOdpoved({ error: "Podujatie sa nenašlo." }, 404);
          return apiOdpoved({ data: await apiPredaj(org, params.id) });
        } catch (e) {
          return apiChyba(e);
        }
      },
    },
  },
});
