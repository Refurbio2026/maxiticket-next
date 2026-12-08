// Odhlásenie z noviniek — sem vedie odkaz z pätky marketingových e-mailov.
// Odhlasuje sa až tlačidlom: poštové filtre odkazy prednačítavajú a pri
// odhlásení už pri otvorení by sa ľudia odhlasovali sami od seba.
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CheckCircle2, Loader2, MailX, XCircle } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { odhlasitNewsletter } from "@/lib/marketing-auto/odhlasenie.functions";

export const Route = createFileRoute("/newsletter/odhlasit")({
  validateSearch: z.object({ e: z.string().optional(), t: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Odhlásenie z noviniek · eticketo.eu" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const { e, t: token } = Route.useSearch();
  const odhlas = useServerFn(odhlasitNewsletter);
  const [stav, setStav] = useState<"caka" | "pracuje" | "ok" | "chyba">(
    e && token ? "caka" : "chyba",
  );

  const potvrd = async () => {
    if (!e || !token) return;
    setStav("pracuje");
    try {
      const r = await odhlas({ data: { e, t: token } });
      setStav(r.ok ? "ok" : "chyba");
    } catch {
      setStav("chyba");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-lg px-4 pt-32 pb-24 text-center">
        {stav === "ok" ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
            <h1 className="mt-4 font-display text-2xl font-bold">{t("odhlasenie.hotovoNadpis")}</h1>
            <p className="mt-2 text-muted-foreground">{t("odhlasenie.hotovoText")}</p>
          </>
        ) : stav === "chyba" ? (
          <>
            <XCircle className="mx-auto size-12 text-destructive" />
            <h1 className="mt-4 font-display text-2xl font-bold">{t("odhlasenie.chybaNadpis")}</h1>
            <p className="mt-2 text-muted-foreground">{t("odhlasenie.chybaText")}</p>
          </>
        ) : (
          <>
            <MailX className="mx-auto size-12 text-muted-foreground" />
            <h1 className="mt-4 font-display text-2xl font-bold">{t("odhlasenie.nadpis")}</h1>
            <p className="mt-2 text-muted-foreground">{t("odhlasenie.text")}</p>
            <Button className="mt-6" onClick={potvrd} disabled={stav === "pracuje"}>
              {stav === "pracuje" && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t("odhlasenie.tlacidlo")}
            </Button>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
