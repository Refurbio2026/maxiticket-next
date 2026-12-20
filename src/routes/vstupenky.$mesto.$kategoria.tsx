// Kategória v meste (/vstupenky/bratislava/divadlo) — „divadlo Bratislava“ vo vyhľadávači.
import { createFileRoute, notFound } from "@tanstack/react-router";
import { LandingStranka } from "@/components/landing/LandingStranka";
import { landingData } from "@/lib/landing.functions";
import { verejnaAdresa } from "@/lib/site-url.server";
import { hlavickaLandingu } from "@/lib/landing";
import { SLUG_PODUJATIA } from "@/lib/adresa-podujatia";

export const Route = createFileRoute("/vstupenky/$mesto/$kategoria")({
  loader: async ({ params }) => {
    const p = params as Record<string, string>;
    if (!Object.values(p).every((x) => SLUG_PODUJATIA.test(x))) throw notFound();
    const [d, origin] = await Promise.all([
      landingData({ data: { druh: "mesto-kategoria", mesto: p.mesto, kategoria: p.kategoria } }),
      verejnaAdresa(),
    ]);
    // Bez podujatí v predaji stránka neexistuje (404, nie prázdna 200).
    if (!d) throw notFound();
    return { d, origin };
  },
  head: ({ loaderData }) =>
    loaderData
      ? hlavickaLandingu(loaderData.d, loaderData.origin)
      : { meta: [{ title: "eticketo.eu" }] },
  component: Stranka,
});

function Stranka() {
  return <LandingStranka d={Route.useLoaderData().d} />;
}
