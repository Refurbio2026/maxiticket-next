// Rozcestník vstupných stránok: mestá, kategórie a miesta konania s počtom
// podujatí v predaji. Odkazuje naň päta, takže robot sa k vstupným stránkam
// dostane cez bežné odkazy, nielen cez sitemapu.
import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Omrvinky } from "@/components/landing/Omrvinky";
import { landingPrehlad } from "@/lib/landing.functions";
import { verejnaAdresa } from "@/lib/site-url.server";
import { strukturovaneOmrvinky } from "@/lib/landing";
import { useI18n } from "@/hooks/use-i18n";

const TITULOK = "Vstupenky podľa miest a kategórií | eticketo.eu";
const POPIS =
  "Program podujatí podľa miest, kategórií a miest konania na Slovensku. Divadlo, koncerty a kultúra — vstupenky online, hneď v e-maile.";
const OMRVINKY = [
  { nazov: "Domov", cesta: "/" },
  { nazov: "Vstupenky podľa miest", cesta: "/vstupenky" },
];

export const Route = createFileRoute("/vstupenky/")({
  loader: async () => {
    const [p, origin] = await Promise.all([landingPrehlad(), verejnaAdresa()]);
    return { p, origin };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: TITULOK },
      { name: "description", content: POPIS },
      { property: "og:title", content: TITULOK.replace(" | eticketo.eu", "") },
      { property: "og:description", content: POPIS },
      { property: "og:url", content: `${loaderData?.origin ?? ""}/vstupenky` },
    ],
    links: [{ rel: "canonical", href: `${loaderData?.origin ?? ""}/vstupenky` }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(strukturovaneOmrvinky(loaderData?.origin ?? "", OMRVINKY)),
      },
    ],
  }),
  component: Rozcestnik,
});

function Zoznam({
  nadpis,
  polozky,
}: {
  nadpis: string;
  polozky: { nazov: string; cesta: string; pocet: number; doplnok?: string }[];
}) {
  if (!polozky.length) return null;
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl font-semibold">{nadpis}</h2>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {polozky.map((x) => (
          <li key={x.cesta}>
            <a
              href={x.cesta}
              className="flex items-center justify-between rounded-xl border border-border/60 bg-card/60 px-4 py-3 hover:border-primary/50"
            >
              <span>
                {x.nazov}
                {x.doplnok && <span className="text-muted-foreground"> · {x.doplnok}</span>}
              </span>
              <span className="text-sm text-muted-foreground">{x.pocet}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Rozcestnik() {
  const { t } = useI18n();
  const { p } = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-32 pb-20">
        <Omrvinky polozky={OMRVINKY} />
        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight md:text-5xl">
          {t("ui.vstupenky_podla_miest_a_kategorii")}
        </h1>
        <p className="mt-4 max-w-3xl text-muted-foreground">
          {t("ui.x_podujati_v_predaji_vyberte_mesto_druh_podu", { spolu: p.spolu })}
        </p>
        <Zoznam
          nadpis={t("ui.mesta")}
          polozky={p.mesta.map((m) => ({
            nazov: m.nazov,
            cesta: `/vstupenky/${m.kluc}`,
            pocet: m.pocet,
          }))}
        />
        <Zoznam
          nadpis={t("ui.kategorie")}
          polozky={p.kategorie.map((k) => ({
            nazov: k.nazov,
            cesta: `/kategoria/${k.kluc}`,
            pocet: k.pocet,
          }))}
        />
        <Zoznam
          nadpis={t("ui.kategorie_v_mestach")}
          polozky={p.mestoKategoria.map((x) => ({
            nazov: x.nazov,
            cesta: `/vstupenky/${x.mesto}/${x.kategoria}`,
            pocet: x.pocet,
          }))}
        />
        <Zoznam
          nadpis={t("ui.miesta_konania")}
          polozky={p.miesta.map((m) => ({
            nazov: m.nazov,
            doplnok: m.mesto,
            cesta: `/miesto/${m.kluc}`,
            pocet: m.pocet,
          }))}
        />
      </main>
      <Footer />
    </div>
  );
}
