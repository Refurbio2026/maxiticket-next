// Verejná dokumentácia API pre organizátorov a ich vývojárov. Kľúč si
// organizátor vytvorí v portáli (API a webhooky); bez kľúča API nič nevráti.
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { ApiDokumentacia } from "@/components/api/ApiDokumentacia";

const POPIS =
  "REST API a webhooky eticketo.eu: podujatia, predaj a objednávky organizátora bez osobných údajov kupujúcich.";

export const Route = createFileRoute("/api-dokumentacia")({
  head: () => ({
    meta: [
      { title: "API dokumentácia · eticketo.eu" },
      { name: "description", content: POPIS },
      { property: "og:title", content: "API dokumentácia · eticketo.eu" },
      { property: "og:description", content: POPIS },
    ],
    links: [{ rel: "canonical", href: "https://eticketo.eu/api-dokumentacia" }],
  }),
  component: ApiDokumentaciaStranka,
});

function ApiDokumentaciaStranka() {
  return (
    <PageShell eyebrow="Pre vývojárov" title="API a webhooky" description={POPIS}>
      <div className="max-w-4xl space-y-8">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-display text-lg font-semibold">Ako začať</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Prihláste sa ako organizátor a v portáli otvorte <strong>API a webhooky</strong>. Ak
              ešte nepredávate cez eTicketo,{" "}
              <Link to="/organizer" className="underline">
                zaregistrujte sa ako organizátor
              </Link>
              .
            </li>
            <li>
              Vytvorte <strong>API kľúč</strong> (zobrazí sa len raz) a pošlite ho v hlavičke každej
              požiadavky.
            </li>
            <li>
              Ak chcete správu pri každej zaplatenej objednávke, pridajte <strong>webhook</strong>{" "}
              (adresa https na vašom serveri) a overujte jeho podpis.
            </li>
          </ol>
          <p className="text-muted-foreground">
            API vidí len podujatia organizátora, ktorému kľúč patrí, a nikdy nevracia mená, e-maily
            ani telefóny kupujúcich. Otázky k napojeniu posielajte na{" "}
            <a className="underline" href="mailto:podpora@eticketo.eu">
              podpora@eticketo.eu
            </a>
            .
          </p>
        </Card>
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Referencia</h2>
          <ApiDokumentacia base="https://eticketo.eu" />
        </section>
      </div>
    </PageShell>
  );
}
