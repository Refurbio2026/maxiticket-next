import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { TurnstileWidget, useTurnstile } from "@/components/auth/Turnstile";
import { Wordmark } from "@/components/site/Wordmark";
import { useEffect, useState } from "react";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { User as UserIcon, Building2, ShoppingCart, Shield, ChevronLeft } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

type Section = "user" | "organizer" | "cashier" | "admin";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Prihlásenie · eticketo.eu" }] }),
  // Návratový typ má kľúč voliteľný — inak by TanStack vyžadoval `search`
  // pri každom <Link to="/login">.
  validateSearch: (s: Record<string, unknown>): { section?: Section } => ({
    section: (s.section as Section | undefined) ?? undefined,
  }),
  component: LoginPage,
});

const SECTIONS: Record<
  Section,
  {
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    allowedRoles: AppRole[];
    redirect: "/account" | "/organizer" | "/organizer/pos" | "/admin";
  }
> = {
  user: {
    title: "Používateľský účet",
    description: "Moje vstupenky, objednávky a profil.",
    icon: UserIcon,
    allowedRoles: ["user", "organizer", "admin"],
    redirect: "/account",
  },
  organizer: {
    title: "Organizátor",
    description: "Spravuj svoje podujatia a predaj.",
    icon: Building2,
    allowedRoles: ["organizer", "admin"],
    redirect: "/organizer",
  },
  cashier: {
    title: "Pokladňa",
    description: "POS predaj vstupeniek na mieste.",
    icon: ShoppingCart,
    allowedRoles: ["organizer", "admin"],
    redirect: "/organizer/pos",
  },
  admin: {
    title: "Admin",
    description: "Interná administrácia platformy.",
    icon: Shield,
    allowedRoles: ["admin"],
    redirect: "/admin",
  },
};

function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const section = search.section as Section | undefined;
  const { user, loading, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const turnstile = useTurnstile();
  const [overenie, setOverenie] = useState<string | null>(null);
  const [resetOverenia, setResetOverenia] = useState(0);

  useEffect(() => {
    if (loading || !user || !section) return;
    const cfg = SECTIONS[section];
    if (cfg.allowedRoles.includes(user.role)) {
      navigate({ to: cfg.redirect });
    }
  }, [user, loading, section, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!section) return;
    if (turnstile.zapnute && !overenie) {
      toast.error(t("ui.potvrd_ze_nie_si_robot"));
      return;
    }
    setBusy(true);
    const res = await signIn(
      email,
      password,
      turnstile.zapnute ? { turnstile: overenie } : undefined,
    );
    setBusy(false);
    if (!res.ok) {
      // Token z Turnstile platí na jeden pokus.
      if (turnstile.zapnute) setResetOverenia((n) => n + 1);
      toast.error(res.error);
      return;
    }
    const cfg = SECTIONS[section];
    if (!cfg.allowedRoles.includes(res.user.role)) {
      toast.error(t("ui.nemate_opravnenie_pre_tuto_sekciu"));
      return;
    }
    toast.success(t("ui.prihlaseny"));
    navigate({ to: cfg.redirect });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4 py-10">
      <Toaster />
      <div className="w-full max-w-3xl">
        <Link to="/" className="flex items-center gap-2 mb-8 justify-center">
          <Wordmark className="h-10" />
        </Link>

        {!section ? (
          <SectionPicker />
        ) : (
          <Card className="max-w-md mx-auto p-8 bg-card/60 backdrop-blur-xl border-border/50">
            <button
              type="button"
              onClick={() => navigate({ to: "/login" })}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-4"
            >
              <ChevronLeft className="size-3.5" /> {t("ui.spat_na_vyber_sekcie")}
            </button>
            <div className="mb-6">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold mb-1">
                {t("ui.prihlasenie_x", { title: SECTIONS[section].title })}
              </div>
              <h1 className="font-display text-2xl font-bold">{t(SECTIONS[section].title)}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                {t(SECTIONS[section].description)}
              </p>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">{t("ui.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t("ui.heslo")}</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {turnstile.siteKey && (
                <TurnstileWidget
                  siteKey={turnstile.siteKey}
                  akcia="login"
                  onToken={setOverenie}
                  resetKluc={resetOverenia}
                />
              )}
              <Button
                type="submit"
                disabled={busy || turnstile.nacitava || (turnstile.zapnute && !overenie)}
                className="w-full bg-gradient-flame text-primary-foreground shadow-glow"
              >
                {busy ? t("ui.prihlasujem") : t("ui.prihlasit_sa")}
              </Button>
            </form>
            <div className="mt-6 text-sm text-muted-foreground text-center">
              {t("ui.este_nemas_ucet")}{" "}
              <Link to="/register" className="text-primary hover:underline">
                {t("ui.registruj_sa")}
              </Link>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function SectionPicker() {
  const { t } = useI18n();
  return (
    <div>
      <div className="text-center mb-8">
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
          {t("ui.kam_sa_chces_prihlasit")}
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          {t("ui.vyber_sekciu_eticketo_eu_do_ktorej_patri_tvo")}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {(Object.keys(SECTIONS) as Section[]).map((key) => {
          const s = SECTIONS[key];
          const Icon = s.icon;
          return (
            <Link
              key={key}
              to="/login"
              search={{ section: key }}
              className="group rounded-2xl border border-border/60 bg-card/60 backdrop-blur-xl p-6 hover:border-primary/60 hover:bg-card transition-all hover:-translate-y-0.5 hover:shadow-card-premium"
            >
              <div className="flex items-start gap-4">
                <div className="size-12 rounded-xl bg-gradient-flame grid place-items-center shadow-glow shrink-0">
                  <Icon className="size-6 text-primary-foreground" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-lg font-bold group-hover:text-primary transition-colors">
                    {t(s.title)}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{t(s.description)}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-8 text-center text-sm text-muted-foreground">
        {t("ui.este_nemas_ucet")}{" "}
        <Link to="/register" className="text-primary hover:underline">
          {t("ui.zaregistrovat_sa")}
        </Link>
      </div>
    </div>
  );
}
