import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarHeart, ShieldCheck } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/manualy/")({
  head: () => ({ meta: [{ title: "Manuály · eticketo.eu Admin" }] }),
  component: Page,
});

// Nový manuál: markdown do src/content/manualy/, route ako admin.manualy.admin.tsx
// a karta sem aj do AdminSidebar.
const MANUALY = [
  {
    to: "/admin/manualy/admin" as const,
    title: "Manuál pre adminov",
    text: "Podujatia, predaj a refundácie, pokladňa a skener, vyúčtovanie organizátorov, marketing a nastavenia systému.",
    icon: ShieldCheck,
    meta: "9 kapitol",
  },
  {
    to: "/admin/manualy/organizator" as const,
    title: "Manuál pre organizátorov",
    text: "Ten istý text, aký organizátor vidí vo svojom rozhraní: podujatia, pokladňa, skener, predaj a výplaty.",
    icon: CalendarHeart,
    meta: "pre organizátorov",
  },
];

function Page() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
          {t("ui.manualy")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("ui.navody_na_pracu_s_eticketom_pisane_podla_toh")}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {MANUALY.map((m) => (
          <Link
            key={m.to}
            to={m.to}
            className="group relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-6 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5"
          >
            <div className="flex items-start justify-between">
              <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                <m.icon className="size-6" />
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-xs text-muted-foreground">
                <BookOpen className="size-3.5" /> {t(m.meta)}
              </span>
            </div>
            <h2 className="mt-5 font-display text-xl font-bold tracking-tight">{t(m.title)}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(m.text)}</p>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              {t("ui.otvorit_manual")}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
