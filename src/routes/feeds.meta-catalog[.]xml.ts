// Feed pre Meta katalóg: https://eticketo.eu/feeds/meta-catalog.xml
//
// Skladá sa pri každom stiahnutí z aktuálnej databázy, takže Commerce
// Manager dostane vždy kompletnú ponuku (nové podujatia, zmeny cien, termínov
// a obrázkov, vypredané ako „out of stock", odohrané a zrušené vypadnú).
// Hodinová cache stačí — Meta si feed sťahuje raz denne.
import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "@/lib/site-url.server";
import { listEvents } from "@/lib/events.functions";
import { dnesVBratislave } from "@/lib/podujatia-v-predaji.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { polozkyKatalogu, xmlKatalogu, type DoplnokKatalogu } from "@/lib/meta-katalog";
import { vsetkyPreHodnoty } from "@/lib/db-davky.server";

/**
 * Štítky, ktoré `listEvents` nenesie: kraj a krajina miesta konania, žánre
 * účinkujúcich a názvy kategórií z číselníka. Zlyhanie tu feed nezhodí —
 * štítok ostane prázdny, položky aj ceny pôjdu ďalej.
 */
async function doplnky(
  podujatia: { id: string; venue_id?: string }[],
): Promise<{ mapa: Map<string, DoplnokKatalogu>; kategorie: string[] }> {
  const mapa = new Map<string, DoplnokKatalogu>();
  try {
    const venueIds = [...new Set(podujatia.map((p) => p.venue_id).filter(Boolean))] as string[];
    const [miesta, vazby, kat] = await Promise.all([
      vsetkyPreHodnoty<{ id: string; region: string | null; country: string | null }, string>(
        venueIds,
        (ids, od, po) =>
          supabaseAdmin.from("venues").select("id, region, country").in("id", ids).range(od, po),
      ),
      vsetkyPreHodnoty<{ event_id: string; performer_id: string }, string>(
        podujatia.map((p) => p.id),
        (ids, od, po) =>
          supabaseAdmin
            .from("event_performers")
            .select("event_id, performer_id")
            .in("event_id", ids)
            .range(od, po),
      ),
      supabaseAdmin.from("event_categories").select("name"),
    ]);
    const miestoPodlaId = new Map(miesta.map((m) => [m.id, m]));
    for (const p of podujatia) {
      const m = p.venue_id ? miestoPodlaId.get(p.venue_id) : undefined;
      mapa.set(p.id, {
        kraj: m?.region ?? null,
        krajina: m?.country ?? null,
        zanreUcinkujucich: [],
      });
    }
    const ucinkujuci = await vsetkyPreHodnoty<{ id: string; genre: string | null }, string>(
      [...new Set(vazby.map((v) => v.performer_id))],
      (ids, od, po) =>
        supabaseAdmin.from("performers").select("id, genre").in("id", ids).range(od, po),
    );
    const zanerPodlaId = new Map(ucinkujuci.map((u) => [u.id, u.genre]));
    for (const v of vazby) {
      const z = zanerPodlaId.get(v.performer_id);
      if (z) mapa.get(v.event_id)?.zanreUcinkujucich?.push(z);
    }
    return { mapa, kategorie: (kat.data ?? []).map((k) => k.name as string) };
  } catch (e) {
    console.error("[meta-katalog] doplnky štítkov zlyhali:", e);
    return { mapa, kategorie: [] };
  }
}

async function handler() {
  const origin = siteUrl();
  const podujatia = await listEvents({ data: { limit: 500 } });
  const { mapa, kategorie } = await doplnky(podujatia);
  const polozky = polozkyKatalogu(
    podujatia,
    origin,
    dnesVBratislave(),
    `${origin}/og.png`,
    mapa,
    kategorie,
  );
  return new Response(xmlKatalogu(polozky, origin), {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

export const Route = createFileRoute("/feeds/meta-catalog.xml")({
  server: { handlers: { GET: handler } },
});
