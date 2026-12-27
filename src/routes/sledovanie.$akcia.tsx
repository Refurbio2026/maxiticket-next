// Potvrdenie a zrušenie sledovania organizátora — sem vedú odkazy z e-mailov.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { potvrditSledovanie, zrusitSledovanie } from "@/lib/sledovanie/sledovanie.functions";

export const Route = createFileRoute("/sledovanie/$akcia")({
  validateSearch: z.object({ id: z.string().optional(), t: z.string().optional() }),
  head: () => ({
    meta: [{ title: "Sledovanie · eticketo.eu" }, { name: "robots", content: "noindex" }],
  }),
  component: Page,
});

function Page() {
  const { akcia } = Route.useParams();
  const { id, t } = Route.useSearch();
  const potvrd = useServerFn(potvrditSledovanie);
  const zrus = useServerFn(zrusitSledovanie);
  const [stav, setStav] = useState<"caka" | "ok" | "chyba">("caka");
  const [meno, setMeno] = useState<string | null>(null);
  const odhlasenie = akcia === "odhlasit";

  useEffect(() => {
    if (!id || !t || (akcia !== "potvrdit" && akcia !== "odhlasit")) {
      setStav("chyba");
      return;
    }
    (odhlasenie ? zrus : potvrd)({ data: { id, t } })
      .then((r) => {
        setMeno(r.organizator ?? null);
        setStav(r.ok ? "ok" : "chyba");
      })
      .catch(() => setStav("chyba"));
  }, [akcia, id, t, odhlasenie, potvrd, zrus]);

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
              {odhlasenie ? "Sledovanie je zrušené" : "Sledovanie je potvrdené"}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {odhlasenie
                ? `Už vám nebudeme posielať e-maily o nových podujatiach${meno ? ` (${meno})` : ""}.`
                : `Keď ${meno ?? "organizátor"} pridá nové podujatie, pošleme vám e-mail.`}
            </p>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-12 text-destructive" />
            <h1 className="mt-4 font-display text-2xl font-bold">Odkaz nie je platný</h1>
            <p className="mt-2 text-muted-foreground">
              Odkaz je neúplný alebo už neplatí. Skúste ho otvoriť znova z e-mailu.
            </p>
          </>
        )}
        <Button asChild className="mt-8">
          <Link to="/events">Pozrieť podujatia</Link>
        </Button>
      </main>
      <Footer />
    </div>
  );
}
