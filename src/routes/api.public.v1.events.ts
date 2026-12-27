// Verejné API v1: GET /api/public/v1/events — podujatia organizátora s termínmi.
// Autorizácia: hlavička `Authorization: Bearer et_live_…` (kľúč z portálu organizátora).
import { createFileRoute } from "@tanstack/react-router";
import { apiChyba, apiOdpoved, apiPodujatia, overKluc } from "@/lib/verejne-api.server";

export const Route = createFileRoute("/api/public/v1/events")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const org = await overKluc(request);
          return apiOdpoved({ data: await apiPodujatia(org) });
        } catch (e) {
          return apiChyba(e);
        }
      },
    },
  },
});
