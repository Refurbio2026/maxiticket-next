import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { useEvents } from "@/hooks/use-events";
import { PrehladPodujati } from "@/components/stats/PrehladPodujati";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Calendar, ShoppingCart, Receipt, ClipboardList, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/organizer/")({
  head: () => ({ meta: [{ title: "Organizer dashboard · eticketo.eu" }] }),
  component: OrganizerHome,
});

function OrganizerHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: events = [] } = useEvents({ scope: "mine" });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">
          {t("orgHome.welcome", { name: user?.full_name || t("orgHome.organizerFallback") })}
        </h1>
        <p className="text-muted-foreground mt-1">{t("orgHome.subtitle")}</p>
      </div>

      {/* Big action cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ActionCard
          to="/organizer/events/new"
          title={t("orgHome.addEventTitle")}
          desc={t("orgHome.addEventDesc")}
          icon={<Plus className="size-6" />}
        />
        <ActionCard
          to="/organizer/pos"
          title={t("orgHome.openPosTitle")}
          desc={t("orgHome.openPosDesc")}
          icon={<ShoppingCart className="size-6" />}
          primary
        />
        <ActionCard
          to="/organizer/pos/sales"
          title={t("orgHome.salesTitle")}
          desc={t("orgHome.salesDesc")}
          icon={<Receipt className="size-6" />}
        />
        <ActionCard
          to="/organizer/pos/closing"
          title={t("orgHome.closingTitle")}
          desc={t("orgHome.closingDesc")}
          icon={<ClipboardList className="size-6" />}
        />
      </div>

      {events.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed border-border/50">
          <Calendar className="size-10 text-muted-foreground mx-auto mb-3" />
          <div className="font-semibold">{t("orgHome.noEventsTitle")}</div>
          <p className="text-sm text-muted-foreground mt-1">{t("orgHome.noEventsDesc")}</p>
          <Button asChild className="mt-5 bg-gradient-flame text-primary-foreground shadow-glow">
            <Link to="/organizer/events/new">
              <Plus className="size-4 mr-2" /> {t("orgHome.addEventButton")}
            </Link>
          </Button>
        </Card>
      ) : (
        // Predané, kapacita, obsadenosť a tržba zo servera. Predtým tu boli
        // čísla z localStorage pokladne a „kapacita" zo súčtu typov vstupeniek.
        <PrehladPodujati />
      )}
    </div>
  );
}

function ActionCard({
  to,
  title,
  desc,
  icon,
  primary,
}: {
  to: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  primary?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Link to={to} className="block group">
      <Card
        className={`p-6 h-full transition border-border/50 ${
          primary
            ? "bg-gradient-flame text-primary-foreground border-transparent shadow-glow hover:shadow-[0_0_50px_hsl(var(--primary)/0.5)]"
            : "bg-card/60 hover:border-primary/50 hover:bg-card"
        }`}
      >
        <div
          className={`size-12 rounded-xl grid place-items-center mb-4 ${primary ? "bg-background/15" : "bg-primary/15 text-primary"}`}
        >
          {icon}
        </div>
        <div className="font-display text-lg font-bold">{title}</div>
        <p
          className={`text-sm mt-1 ${primary ? "text-primary-foreground/80" : "text-muted-foreground"}`}
        >
          {desc}
        </p>
        <div
          className={`mt-4 inline-flex items-center gap-1 text-xs font-semibold ${primary ? "" : "text-primary"}`}
        >
          {t("orgHome.open")}{" "}
          <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
        </div>
      </Card>
    </Link>
  );
}
