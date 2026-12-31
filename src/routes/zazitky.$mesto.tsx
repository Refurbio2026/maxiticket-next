// Zážitky v jednom meste. Každý partner má vlastný blok — Tiqets a
// GetYourGuide sa nezlučujú ani neporovnávajú. Partner s importom ukáže
// karty, partner len s odkazom (bez kľúča k API, Classictic, tickadoo) blok
// s odkazom na vyhľadávanie. Všetko cez /go so zápisom kliku.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { lazy, Suspense } from "react";
import { ArrowLeft, ExternalLink, Star } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import {
  getExternalConfig,
  listExperiencesForCity,
  type ExperienceCard,
} from "@/lib/external-events.functions";
import { AFFILIATE_REL, goHref } from "@/lib/affiliate/go";

const AffiliateWidget = lazy(() => import("@/components/affiliate/AffiliateWidget"));

export const Route = createFileRoute("/zazitky/$mesto")({
  loader: async ({ params }) => {
    const mesto = params.mesto.trim();
    if (!mesto || mesto.length > 120) throw notFound();
    const [data, config] = await Promise.all([
      listExperiencesForCity({ data: { city: mesto } }),
      getExternalConfig(),
    ]);
    if (!data) throw notFound();
    // Mesto bez zážitkov aj bez partnera s odkazom by bola prázdna stránka.
    if (data.bloky.length === 0 && config.odkazy.length === 0) throw notFound();
    return { data, config };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `Atrakcie a zážitky – ${loaderData?.data.city ?? ""} · eticketo.eu` },
      {
        name: "description",
        content: `Múzeá, prehliadky a zážitky v meste ${loaderData?.data.city ?? ""}. Vstupenky predávajú partneri eticketo.eu.`,
      },
    ],
  }),
  component: MestoPage,
});

function cena(x: ExperienceCard, lang: string) {
  if (x.price_from == null) return null;
  return new Intl.NumberFormat(lang, {
    style: "currency",
    currency: x.currency || "EUR",
    maximumFractionDigits: 2,
  }).format(x.price_from);
}

function MestoPage() {
  const { t, lang } = useI18n();
  const { data, config } = Route.useLoaderData();
  const sImportom = new Set(data.bloky.map((b) => b.provider));
  const lenOdkaz = config.odkazy.filter((o) => !sImportom.has(o.id));

  return (
    <PageShell
      eyebrow={t("ext.eyebrow")}
      title={t("exp.cityTitle", { city: data.city })}
      description={t("exp.subtitle")}
    >
      <Link
        to="/zazitky"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4"
      >
        <ArrowLeft className="size-4" /> {t("exp.back")}
      </Link>
      <p className="mb-8 text-sm text-muted-foreground border-l-2 border-primary/60 pl-3">
        {t("ext.disclaimer")}
      </p>

      <div className="space-y-10">
        {data.bloky.map((b) => (
          <section key={b.provider}>
            <h2 className="font-display text-xl font-bold mb-4">
              {t("ext.soldBy", { provider: b.label })}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {b.items.map((x) => (
                <a
                  key={x.id}
                  href={goHref(x.provider, x.id)}
                  target="_blank"
                  rel={AFFILIATE_REL}
                  className="group rounded-2xl overflow-hidden border border-border/50 bg-card/60 hover:border-primary transition flex flex-col"
                >
                  <div className="aspect-[4/3] bg-muted overflow-hidden">
                    {x.image_url && (
                      <img
                        src={zmensenyObrazok(x.image_url, 700)}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-1.5">
                    <div className="font-medium leading-snug">{x.title}</div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground mt-auto pt-2">
                      <span>{cena(x, lang) && t("exp.from", { price: cena(x, lang)! })}</span>
                      {x.rating != null && (
                        <span className="inline-flex items-center gap-1">
                          <Star className="size-3 fill-current" /> {x.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-primary">
                      {t("ext.moreOn", { provider: b.label })} <ExternalLink className="size-3" />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ))}

        {lenOdkaz.length > 0 && (
          <div className="grid md:grid-cols-2 gap-4">
            <Suspense fallback={null}>
              {lenOdkaz.map((o) => (
                <AffiliateWidget
                  key={o.id}
                  provider={o.id}
                  label={o.label}
                  city={data.city}
                  partnerId={o.id === "gyg" ? config.gygPartnerId : null}
                />
              ))}
            </Suspense>
          </div>
        )}
      </div>
    </PageShell>
  );
}
