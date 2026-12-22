import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEvents } from "@/hooks/use-events";
import { useI18n } from "@/hooks/use-i18n";
import { sedi } from "@/lib/hladanie";
import { MarketingPodujatia } from "@/components/marketing/MarketingPodujatia";

export const Route = createFileRoute("/admin/events/marketing")({
  head: () => ({ meta: [{ title: "Marketing podujatí · eticketo.eu Admin" }] }),
  validateSearch: z.object({ event: z.string().uuid().optional() }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const { event } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: podujatia = [], isLoading } = useEvents({ scope: "all" });
  const [hladaj, setHladaj] = useState("");

  // Najprv nadchádzajúce od najbližšieho, potom odohrané od najnovšieho.
  const zoznam = useMemo(() => {
    const dnes = new Date().toISOString().slice(0, 10);
    return podujatia
      .filter((e) => sedi(hladaj, [e.title, e.city, e.venue]))
      .sort((a, b) => {
        const ab = (a.event_date ?? "") >= dnes;
        const bb = (b.event_date ?? "") >= dnes;
        if (ab !== bb) return ab ? -1 : 1;
        return ab
          ? (a.event_date ?? "").localeCompare(b.event_date ?? "")
          : (b.event_date ?? "").localeCompare(a.event_date ?? "");
      });
  }, [podujatia, hladaj]);

  const vybrane = podujatia.find((e) => e.id === event);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("mktEv.nadpis")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("mktEv.popis")}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="p-3 bg-card/60 border-border/50 lg:max-h-[75vh] lg:overflow-y-auto">
          <Input
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
            placeholder={t("mktEv.vyberPodujatie")}
            className="mb-2"
          />
          {isLoading ? null : zoznam.length === 0 && podujatia.length > 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              {t("ui.nic_sa_nenaslo")}
            </p>
          ) : (
            <div className="space-y-0.5">
              {zoznam.slice(0, 200).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => navigate({ search: { event: e.id } })}
                  className={`w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${
                    e.id === event ? "bg-primary/10 text-primary" : ""
                  }`}
                >
                  <div className="truncate font-medium">{e.title}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {e.event_date} · {e.city}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <div className="min-w-0">
          {vybrane ? (
            <>
              <h2 className="mb-3 font-display text-xl font-semibold">{vybrane.title}</h2>
              <MarketingPodujatia eventId={vybrane.id} />
            </>
          ) : (
            <Card className="p-10 text-center text-sm text-muted-foreground border-dashed">
              {t("mktEv.vyberPodujatie")}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
