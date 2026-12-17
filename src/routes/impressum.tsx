// Impressum — identifikácia prevádzkovateľa na samostatnej stránke.
//
// Celá stránka je statická, takže je v HTML zo servera bez jediného dotazu —
// overovatelia (affiliate siete, platobné brány) ju prečítajú aj bez JS.
// Zápis v obchodnom registri sa zámerne neuvádza, kým sa nepotvrdí z orsr.sk
// (obchodné podmienky majú iný údaj než register, viď `kontakt.ts`).
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { IMPRESSUM_EMAIL, PREVADZKOVATEL } from "@/lib/kontakt";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/impressum")({
  head: () => ({
    meta: [
      { title: "Impressum · eticketo.eu" },
      {
        name: "description",
        content: `Prevádzkovateľ eticketo.eu: ${PREVADZKOVATEL.nazov}, ${PREVADZKOVATEL.ulica}, ${PREVADZKOVATEL.psc} ${PREVADZKOVATEL.mesto}, IČO ${PREVADZKOVATEL.ico}.`,
      },
      { property: "og:title", content: "Impressum · eticketo.eu" },
    ],
  }),
  component: ImpressumPage,
});

function ImpressumPage() {
  const { t } = useI18n();
  const p = PREVADZKOVATEL;
  return (
    <PageShell
      eyebrow={t("impressum.title")}
      title={t("impressum.title")}
      description={t("impressum.description")}
    >
      <Card className="p-6 md:p-8 max-w-2xl">
        <dl className="grid gap-5 sm:grid-cols-[10rem_1fr] text-sm">
          <dt className="text-muted-foreground">{t("impressum.operator")}</dt>
          <dd className="font-semibold">{p.nazov}</dd>
          <dt className="text-muted-foreground">{t("impressum.address")}</dt>
          <dd>
            {p.ulica}, {p.psc} {p.mesto}
          </dd>
          <dt className="text-muted-foreground">{t("impressum.ico")}</dt>
          <dd>{p.ico}</dd>
          <dt className="text-muted-foreground">{t("impressum.email")}</dt>
          <dd>
            <a className="underline hover:text-foreground" href={`mailto:${IMPRESSUM_EMAIL}`}>
              {IMPRESSUM_EMAIL}
            </a>
          </dd>
        </dl>
        <p className="mt-8 text-sm text-muted-foreground">
          {t("impressum.support", { email: p.email })}
        </p>
        <p className="mt-2 text-sm">
          <Link
            to="/p/$slug"
            params={{ slug: "obchodne-podmienky" }}
            className="underline hover:text-foreground"
          >
            {t("footer.terms")}
          </Link>
        </p>
      </Card>
    </PageShell>
  );
}
