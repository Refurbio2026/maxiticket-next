// Burza vstupeniek — verejný prehľad podujatí, na ktoré niekto ponúka
// vstupenku za pôvodnú cenu (ET-170). Zoznam je v HTML zo servera (loader),
// samotný nákup prebieha v bloku burzy na stránke podujatia (#burza).
import { createFileRoute, Link } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { CalendarDays, MapPin, Repeat } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { burzaVsetky } from "@/lib/burza.functions";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { formatCena } from "@/lib/meny";

export const Route = createFileRoute("/burza")({
  loader: () => burzaVsetky(),
  // Ponuky sa menia, nech sa pri návrate na stránku načítajú znova.
  staleTime: 30_000,
  head: () => ({
    meta: [
      { title: "Burza vstupeniek · eticketo.eu" },
      {
        name: "description",
        content:
          "Vstupenky od iných kupujúcich za pôvodnú cenu. Po zaplatení dostanete novú vstupenku s vlastným QR kódom.",
      },
      { property: "og:title", content: "Burza vstupeniek · eticketo.eu" },
    ],
  }),
  component: BurzaPage,
});

const den = (d: string, c: string | null) =>
  `${new Date(`${d}T00:00:00`).toLocaleDateString("sk-SK")}${c ? ` ${c.slice(0, 5)}` : ""}`;

function BurzaPage() {
  const { t } = useI18n();
  const podujatia = Route.useLoaderData();
  return (
    <PageShell
      eyebrow={t("burza.title")}
      title={t("burza.title")}
      description={t("burza.description")}
    >
      {podujatia.length === 0 ? (
        <Card className="p-8 text-center">
          <Repeat className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 text-muted-foreground">{t("burza.empty")}</p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/events">{t("burza.allEvents")}</Link>
          </Button>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {podujatia.map((e) => (
            <li key={e.id}>
              <Card className="flex h-full flex-col overflow-hidden">
                {e.image_url && (
                  <img
                    src={zmensenyObrazok(e.image_url, 700)}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/9] w-full object-cover"
                  />
                )}
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h2 className="font-display text-lg font-semibold leading-snug">{e.title}</h2>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarDays className="size-4" /> {den(e.najblizsi, e.cas)}
                  </p>
                  {(e.venue || e.city) && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="size-4" />
                      {[e.venue, e.city].filter(Boolean).join(", ")}
                    </p>
                  )}
                  <p className="mt-auto pt-2 text-sm">
                    {t("burza.offers", { n: String(e.pocet) })} ·{" "}
                    <span className="font-semibold">
                      {t("burza.from", { cena: formatCena(e.od, e.mena) })}
                    </span>
                  </p>
                  <Button asChild size="sm" className="mt-2 self-start">
                    <Link {...odkazNaPodujatie(e)} hash="burza">
                      {t("burza.show")}
                    </Link>
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card className="mt-8 max-w-3xl p-6">
        <h2 className="font-display text-lg font-semibold">{t("burza.howTitle")}</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>{t("burza.how1")}</li>
          <li>{t("burza.how2")}</li>
          <li>{t("burza.how3")}</li>
        </ul>
      </Card>
    </PageShell>
  );
}
