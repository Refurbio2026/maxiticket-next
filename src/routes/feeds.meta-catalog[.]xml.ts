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
import { polozkyKatalogu, xmlKatalogu } from "@/lib/meta-katalog";

async function handler() {
  const origin = siteUrl();
  const podujatia = await listEvents({ data: { limit: 500 } });
  const polozky = polozkyKatalogu(podujatia, origin, dnesVBratislave(), `${origin}/og.png`);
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
