// Titulka.
//
// Sekcie „Hovoria o nás" a „Newsletter" sú zámerne odstránené: prvá mala
// vymyslené referencie (jedna z nich pripísaná Pohoda Festivalu, ktorý u nás
// nikdy nič nepredával), druhá formulár, ktorý e-mail nikam neukladal a
// sľuboval zľavové kódy a early access, ktoré neexistujú. Vrátiť ich možno
// vtedy, keď bude čo zobraziť a kam adresu uložiť.
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { verejnaAdresa } from "@/lib/site-url.server";
import { Navbar } from "@/components/site/Navbar";
import { Hero } from "@/components/site/Hero";
import { Odporucane, Trending } from "@/components/site/Trending";
import { Categories } from "@/components/site/Categories";
import { Cities } from "@/components/site/Cities";
import { Letenky } from "@/components/site/Letenky";
import { Organizers } from "@/components/site/Organizers";
import { Faq } from "@/components/site/Faq";
import { Footer } from "@/components/site/Footer";
import { prvePodujatia } from "@/lib/podujatia-ssr";
import { getSubdomainContext } from "@/lib/subdomena.server";
import { getKanonickaOrganizatora } from "@/lib/subdomena-seo.functions";
import { getPublicOrganizer } from "@/lib/organizers-public.functions";
import { hlavaOrganizatora, StrankaOrganizatora } from "./o.$subdomena";

export const Route = createFileRoute("/")({
  head: ({ loaderData }) =>
    loaderData?.organizator
      ? // Koreň subdomény organizátora: jeho titulok, popis, kanonická adresa
        // a overenie Google Search Console.
        hlavaOrganizatora(loaderData.organizator, true)
      : {
          // Filtre (?city=, ?category=) sú tá istá stránka — kanonická je bez nich.
          links: [{ rel: "canonical", href: `${loaderData?.origin ?? ""}/` }],
          meta: [
            { title: "eticketo.eu — Vstupenky na koncerty, festivaly a kultúru" },
            {
              name: "description",
              content:
                "Slovenská platforma na predaj vstupeniek. Koncerty, festivaly, divadlo a kultúra — kúp vstupenku a máš ju okamžite v e-maile aj v účte.",
            },
            { property: "og:title", content: "eticketo.eu — Každý zážitok má svoj vstup" },
            {
              property: "og:description",
              content:
                "Vstupenky na koncerty, festivaly, divadlo a kultúru. Cena vstupenky je konečná.",
            },
          ],
        },
  // Podujatia už v HTML zo servera (vyhľadávače, overovatelia bez JS).
  //
  // Subdoména organizátora (napr. bbd.eticketo.eu) ukáže priamo jeho stránku
  // s podujatiami — bez presmerovania na /o/<subdoména>, aby mala vlastnú
  // adresu vo vyhľadávači. Neznáma subdoména a hlavná adresa ostávajú na titulke.
  loader: async () => {
    const kontext = await getSubdomainContext().catch(() => null);
    if (kontext?.organizer_id && kontext.subdomena) {
      const [data, kanonicka] = await Promise.all([
        getPublicOrganizer({ data: { subdomena: kontext.subdomena } }).catch(() => null),
        getKanonickaOrganizatora({ data: kontext.subdomena }).catch(() => ""),
      ]);
      if (data) {
        return {
          organizator: { ...data, kanonicka: kanonicka || "" },
          pociatocne: [],
          origin: "",
        };
      }
    }
    const [pociatocne, origin] = await Promise.all([
      prvePodujatia(),
      verejnaAdresa().catch(() => ""),
    ]);
    return { organizator: null, pociatocne, origin };
  },
  component: Index,
});

const korenApi = getRouteApi("__root__");

function Index() {
  const data = Route.useLoaderData();
  const root = korenApi.useLoaderData();
  if (data.organizator) return <StrankaOrganizatora data={data.organizator} />;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        <Hero pociatocne={data.pociatocne} />
        {/* Letenky len na eticketo.com, hneď pod vyhľadávaním podujatí.
        Predvolený jazyk domény je „en“ práve vtedy, keď ide o eticketo.com
        (`jazykDomeny` stojí na `jeEticketoCom`). */}
        {root.predvolenyJazyk === "en" && <Letenky />}
        <Odporucane pociatocne={data.pociatocne} />
        <Trending pociatocne={data.pociatocne} />
        <Categories />
        <Cities />
        <Organizers />
        <Faq />
      </main>
      <Footer />
    </div>
  );
}
