// POST /api/skener/sync — skeny urobené bez internetu. Telo: { skeny: SkenZariadenia[] }.
// Skeny sa spracujú v poradí, v akom vznikli; opakované poslanie je neškodné.
import { createFileRoute } from "@tanstack/react-router";
import type { OdpovedSkenu, SkenZariadenia } from "@/lib/skener/protokol";
import { chybaAkoOdpoved, overSkenera, spracujSken } from "@/lib/skener/skener.server";

const NAJVIAC = 500;

export const Route = createFileRoute("/api/skener/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const s = await overSkenera(request);
          const telo = (await request.json().catch(() => null)) as {
            skeny?: SkenZariadenia[];
          } | null;
          const skeny = Array.isArray(telo?.skeny) ? telo.skeny : [];
          if (skeny.length > NAJVIAC) {
            return Response.json({ chyba: `Najviac ${NAJVIAC} skenov naraz.` }, { status: 400 });
          }
          const zoradene = [...skeny].sort((a, b) => String(a.cas).localeCompare(String(b.cas)));
          const terminy = new Map();
          const vysledky: OdpovedSkenu[] = [];
          for (const sken of zoradene) {
            if (typeof sken?.kod !== "string" || typeof sken?.event_date_id !== "string") continue;
            try {
              vysledky.push(
                await spracujSken(s, sken, {
                  offline: true,
                  userAgent: request.headers.get("user-agent"),
                  terminy,
                }),
              );
            } catch (e) {
              // Jeden pokazený sken (napr. termín, ku ktorému už nemá prístup)
              // nesmie zastaviť zvyšok — zariadenie ho skúsi poslať znova.
              console.error("sync skenu", e);
            }
          }
          return Response.json({ vysledky });
        } catch (e) {
          return chybaAkoOdpoved(e);
        }
      },
    },
  },
});
