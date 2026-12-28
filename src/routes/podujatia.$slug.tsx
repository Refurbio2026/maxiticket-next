// Detail podujatia na textovej adrese `/podujatia/<nazov>-<mesto>-<rok>`.
//
// Adresu vytvára databáza (migrácia 20261217160000). Keď ju niekto v admine
// zmení, stará adresa sa zapíše do `event_slug_redirects` a odtiaľto sa trvalo
// presmeruje (301) na novú. Stará cesta `/events/<uuid>` presmeruje sem.
import { originPodujatia } from "@/lib/krajina";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { EventDetail } from "@/components/events/DetailPodujatia";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { getEventBySlug, type PodujatiePodlaAdresy } from "@/lib/events.functions";
import { verejnaAdresa } from "@/lib/site-url.server";
import { SLUG_PODUJATIA } from "@/lib/adresa-podujatia";
import { dnesSk, hlavickaPodujatia } from "@/lib/seo-podujatia";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/podujatia/$slug")({
  loader: async ({ params, location }) => {
    // Adresa s veľkými písmenami (ručne prepísaná) → kanonický tvar.
    const maly = params.slug.toLowerCase();
    if (maly !== params.slug && SLUG_PODUJATIA.test(maly)) {
      throw redirect({
        to: "/podujatia/$slug",
        params: { slug: maly },
        search: location.search as never,
        statusCode: 301,
      });
    }
    if (!SLUG_PODUJATIA.test(params.slug)) throw notFound();

    let vysledok: PodujatiePodlaAdresy = null;
    let origin = "";
    try {
      vysledok = await getEventBySlug({ data: { slug: params.slug } });
      origin = await verejnaAdresa();
    } catch {
      // Výpadok servera nie je „neexistuje" — 200 so správou, nech podujatie
      // pri krátkom zlyhaní nevypadne z indexu.
      return { event: null, origin: "", dnes: dnesSk() };
    }
    if (!vysledok) throw notFound();
    if ("presmeruj" in vysledok) {
      throw redirect({
        to: "/podujatia/$slug",
        params: { slug: vysledok.presmeruj },
        search: location.search as never,
        statusCode: 301,
      });
    }
    return { event: vysledok.event, origin, dnes: dnesSk() };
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
  component: StrankaPodujatia,
});

function StrankaPodujatia() {
  const data = Route.useLoaderData();
  if (!data?.event) return <Nedostupne />;
  return <EventDetail id={data.event.id} pociatocne={data.event} />;
}

/** Server práve nevie podujatie načítať — nie je to „neexistuje". */
function Nedostupne() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 pt-40 pb-24 text-center">
        <h1 className="font-display text-2xl font-semibold">
          {t("ui.podujatie_sa_nepodarilo_nacitat")}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {t("ui.skus_to_o_chvilu_znova_ak_problem_pretrvava_")}
        </p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          {t("ui.nacitat_znova")}
        </Button>
      </main>
      <Footer />
    </div>
  );
}
