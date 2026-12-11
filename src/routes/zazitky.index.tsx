// Atrakcie a zážitky od partnerov (Tiqets, GetYourGuide …) — zoznam miest.
// Oddelené od podujatí: zážitky nemajú pevný dátum. Vykresľuje sa na serveri.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import { listExperienceCities } from "@/lib/external-events.functions";

export const Route = createFileRoute("/zazitky/")({
  loader: async () => {
    const mesta = await listExperienceCities();
    if (!mesta) throw notFound();
    return { mesta };
  },
  head: () => ({
    meta: [
      { title: "Atrakcie a zážitky · eticketo.eu" },
      {
        name: "description",
        content:
          "Múzeá, prehliadky a zážitky vo Viedni, Prahe, Budapešti a Krakove. Vstupenky predávajú partneri eticketo.eu.",
      },
    ],
    links: [{ rel: "canonical", href: "/zazitky" }],
  }),
  component: ZazitkyPage,
});

function ZazitkyPage() {
  const { t } = useI18n();
  const { mesta } = Route.useLoaderData();
  return (
    <PageShell eyebrow={t("ext.eyebrow")} title={t("exp.title")} description={t("exp.subtitle")}>
      <p className="mb-6 text-sm text-muted-foreground border-l-2 border-primary/60 pl-3">
        {t("ext.disclaimer")}
      </p>
      {mesta.length === 0 ? (
        <Card className="p-10 text-center bg-card/60 border-dashed text-muted-foreground">
          {t("exp.empty")}
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {mesta.map((m) => (
            <Link
              key={m.city}
              to="/zazitky/$mesto"
              params={{ mesto: m.city }}
              className="rounded-2xl border border-border/50 bg-card/60 p-5 hover:border-primary transition"
            >
              <div className="flex items-center gap-2 font-display font-semibold text-lg">
                <MapPin className="size-4 text-primary" /> {m.city}
              </div>
              {m.count > 0 && (
                <div className="text-xs text-muted-foreground mt-1">
                  {t("exp.count", { count: m.count })}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </PageShell>
  );
}
