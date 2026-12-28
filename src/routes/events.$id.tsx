// Stará adresa detailu podujatia `/events/<uuid>`.
//
// Publikované podujatie s textovou adresou sa odtiaľto trvalo presmeruje (301)
// na `/podujatia/<slug>` — staré odkazy z e-mailov, reklám a od partnerov
// fungujú ďalej a vyhľadávač zbiera jednu adresu. Koncept (náhľad pre
// organizátora) a podujatie bez adresy sa zobrazia priamo tu.
import { originPodujatia } from "@/lib/krajina";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { EventDetail } from "@/components/events/DetailPodujatia";
import { getEventById } from "@/lib/events.functions";
import { verejnaAdresa } from "@/lib/site-url.server";
import { dnesSk, hlavickaPodujatia } from "@/lib/seo-podujatia";

export const Route = createFileRoute("/events/$id")({
  // Podujatie načítame už na serveri, aby mal titulok, popis aj náhľad pri
  // zdieľaní skutočné údaje. Bez toho vidí Google aj Facebook len „Podujatie".
  loader: async ({ params, location }) => {
    let event: Awaited<ReturnType<typeof getEventById>> | null = null;
    let origin = "";
    try {
      event = await getEventById({ data: { id: params.id } });
      // Adresu webu berieme zo servera — schema.org chce absolútne odkazy
      // a `head` beží aj v prehliadači, kde by sme ju už nezistili.
      origin = await verejnaAdresa();
    } catch {
      // Výpadok servera nie je to isté ako „neexistuje" — stránka si poradí
      // sama a vráti 200, aby sa pri krátkom zlyhaní podujatie nevypadlo
      // z indexu vyhľadávača ako neexistujúce.
      return { event: null, origin: "", dnes: dnesSk() };
    }
    // Zámerne mimo `try`, inak by `catch` zhltol aj `notFound()` a `redirect()`.
    if (!event) throw notFound();
    if (event.slug && event.status === "published") {
      throw redirect({
        to: "/podujatia/$slug",
        params: { slug: event.slug },
        // UTM a iné parametre kampane ostanú — inak by sa stratil zdroj návštevy.
        search: location.search as never,
        statusCode: 301,
      });
    }
    return { event, origin, dnes: dnesSk() };
  },
  head: ({ loaderData }) => {
    const e = loaderData?.event ?? null;
    if (!e) return { meta: [{ title: "Podujatie · eticketo.eu" }] };
    // Kanonická adresa na domovskej doméne podujatia: SK/CZ eticketo.eu,
    // zahraničné eticketo.com (ET-160).
    const origin = loaderData?.origin ?? "";
    return hlavickaPodujatia(
      e,
      origin ? originPodujatia(e.country, origin) : "",
      loaderData?.dnes ?? dnesSk(),
    );
  },
  component: StaraAdresa,
});

function StaraAdresa() {
  const { id } = Route.useParams();
  const data = Route.useLoaderData();
  return <EventDetail id={id} pociatocne={data?.event} />;
}
