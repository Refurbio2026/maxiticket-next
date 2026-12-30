// POST /api/flights/refresh — ručná obnova cien leteniek.
//
// Len so správnou hlavičkou `x-refresh-secret` (FLIGHTS_REFRESH_SECRET); bez
// premennej je obnova zamknutá úplne. Porovnáva sa v konštantnom čase.
import { createFileRoute } from "@tanstack/react-router";
import { heslaSedia } from "@/lib/letenky/heslo.server";

export const Route = createFileRoute("/api/flights/refresh")({
  server: {
    handlers: {
      GET: () =>
        Response.json({ error: "method not allowed" }, { status: 405, headers: { allow: "POST" } }),
      POST: async ({ request }) => {
        if (
          !heslaSedia(request.headers.get("x-refresh-secret"), process.env.FLIGHTS_REFRESH_SECRET)
        ) {
          return Response.json({ error: "forbidden" }, { status: 403 });
        }
        const { obnovLetenky } = await import("@/lib/letenky/letenky.server");
        const s = await obnovLetenky();
        return Response.json({
          generated_at: s.generated_at,
          stale: s.stale,
          deals: s.deals.length,
          destinations: s.destinations.length,
        });
      },
    },
  },
});
