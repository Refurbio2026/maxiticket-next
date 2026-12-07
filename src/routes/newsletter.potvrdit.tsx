// Potvrdenie odberu newslettera — sem vedie odkaz z potvrdzovacieho e-mailu.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { potvrditNewsletter } from "@/lib/brevo/newsletter.functions";

export const Route = createFileRoute("/newsletter/potvrdit")({
  validateSearch: z.object({
    id: z.string().optional(),
    t: z.string().optional(),
  }),
  head: () => ({
    meta: [{ title: "Newsletter · eticketo.eu" }, { name: "robots", content: "noindex" }],
  }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const { id, t: token } = Route.useSearch();
  const potvrd = useServerFn(potvrditNewsletter);
  const [stav, setStav] = useState<"caka" | "ok" | "chyba">("caka");

  useEffect(() => {
    if (!id || !token) {
      setStav("chyba");
      return;
    }
    potvrd({ data: { id, t: token } })
      .then((r) => setStav(r.ok ? "ok" : "chyba"))
      .catch(() => setStav("chyba"));
  }, [id, token, potvrd]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-lg px-4 pt-32 pb-24 text-center">
        {stav === "caka" ? (
          <Loader2 className="mx-auto size-8 animate-spin text-muted-foreground" />
        ) : stav === "ok" ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
            <h1 className="mt-4 font-display text-2xl font-bold">
              {t("newsletter.potvrdeneNadpis")}
            </h1>
            <p className="mt-2 text-muted-foreground">{t("newsletter.potvrdeneText")}</p>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-12 text-destructive" />
            <h1 className="mt-4 font-display text-2xl font-bold">{t("newsletter.chybaNadpis")}</h1>
            <p className="mt-2 text-muted-foreground">{t("newsletter.chybaText")}</p>
          </>
        )}
        <Button asChild className="mt-8">
          <Link to="/events">{t("newsletter.naPodujatia")}</Link>
        </Button>
      </main>
      <Footer />
    </div>
  );
}
