// Detail umelca: fotka, popis, úvod z Wikipédie (s uvedením zdroja a licencie)
// a jeho vystúpenia. Verejné, vykreslené na serveri kvôli vyhľadávačom.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { ArrowLeft, CalendarDays, ExternalLink, Globe, MapPin } from "lucide-react";
import { verejnaAdresa } from "@/lib/site-url.server";
import { getPerformerBySlug, type PerformerEventRef } from "@/lib/performers.functions";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/artists_/$slug")({
  loader: async ({ params }) => {
    const [umelec, origin] = await Promise.all([
      getPerformerBySlug({ data: { slug: params.slug } }).catch(() => null),
      verejnaAdresa().catch(() => ""),
    ]);
    if (!umelec) throw notFound();
    return { umelec, origin };
  },
  head: ({ loaderData }) => {
    const u = loaderData?.umelec;
    if (!u) return { meta: [{ title: "Umelec · eticketo.eu" }] };
    const origin = loaderData?.origin ?? "";
    const popis = skrat(
      u.bio || u.wiki?.extract || `${u.name} — vystúpenia a vstupenky na eticketo.eu.`,
      160,
    );
    const url = `${origin}/artists/${u.slug}`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "PerformingGroup",
      name: u.name,
      url,
      ...(u.image_url ? { image: u.image_url } : {}),
      ...(u.genre ? { genre: u.genre } : {}),
      description: popis,
      ...(u.website && /^https?:\/\//.test(u.website) ? { sameAs: [u.website] } : {}),
    };
    return {
      meta: [
        { title: `${u.name} · vstupenky a vystúpenia · eticketo.eu` },
        { name: "description", content: popis },
        { property: "og:title", content: `${u.name} · eticketo.eu` },
        { property: "og:description", content: popis },
        { property: "og:url", content: url },
        ...(u.image_url ? [{ property: "og:image", content: u.image_url }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }],
    };
  },
  notFoundComponent: NenajdenyUmelec,
  component: DetailUmelca,
});

function skrat(t: string, n: number) {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s;
}

function odseky(t: string) {
  return t
    .split(/\n\s*\n/)
    .map((o) => o.trim())
    .filter(Boolean);
}

function NenajdenyUmelec() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className="container mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-bold">{t("ui.umelec_sa_nenasiel")}</h1>
        <Link to="/artists" className="mt-6 inline-block text-primary hover:underline">
          {t("ui.spat_na_umelcov")}
        </Link>
      </div>
      <Footer />
    </div>
  );
}

function DetailUmelca() {
  const { umelec: u } = Route.useLoaderData();
  const { t } = useI18n();
  const web = u.website && /^https?:\/\//.test(u.website) ? u.website : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className="container mx-auto max-w-5xl px-4 pb-20 pt-28">
        <Link
          to="/artists"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t("ui.spat_na_umelcov")}
        </Link>

        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/60">
            {u.image_url ? (
              <img
                src={zmensenyObrazok(u.image_url, 600)}
                alt={u.name}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="grid aspect-square w-full place-items-center bg-gradient-flame font-display text-6xl font-bold text-primary-foreground">
                {u.name.slice(0, 1)}
              </div>
            )}
          </div>

          <div>
            <h1 className="font-display text-4xl font-bold tracking-tight">{u.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {u.genre && <Badge variant="secondary">{u.genre}</Badge>}
              {u.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {u.city}
                </span>
              )}
              {web && (
                <a
                  href={web}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <Globe className="size-3.5" /> {t("ui.webova_stranka")}
                </a>
              )}
            </div>

            {u.bio && (
              <div className="mt-6 space-y-3 leading-relaxed text-foreground/90">
                {odseky(u.bio).map((o, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {o}
                  </p>
                ))}
              </div>
            )}

            {u.wiki && (
              <Card className="mt-6 border-border/60 bg-card/60 p-5">
                <h2 className="font-display text-lg font-semibold">{t("ui.z_wikipedie")}</h2>
                <div className="mt-2 space-y-2 text-sm leading-relaxed text-foreground/85">
                  {odseky(u.wiki.extract).map((o, i) => (
                    <p key={i}>{o}</p>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t("ui.zdroj_wikipedia")}{" "}
                  <a
                    href={u.wiki.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-foreground"
                  >
                    „{u.wiki.title}“
                  </a>{" "}
                  ·{" "}
                  <a
                    href="https://creativecommons.org/licenses/by-sa/4.0/deed.sk"
                    target="_blank"
                    rel="noopener noreferrer license"
                    className="underline hover:text-foreground"
                  >
                    CC BY-SA 4.0
                  </a>
                </p>
              </Card>
            )}
          </div>
        </div>

        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold">{t("ui.najblizsie_vystupenia")}</h2>
          {u.upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("ui.zatial_bez_terminu")}</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {u.upcoming.map((e) => (
                <Vystupenie key={e.id} e={e} kupit />
              ))}
            </div>
          )}
        </section>

        {u.past.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-xl font-semibold text-muted-foreground">
              {t("ui.odohrane")}
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {u.past.map((e) => (
                <Vystupenie key={e.id} e={e} />
              ))}
            </div>
          </section>
        )}
      </div>
      <Footer />
    </div>
  );
}

function Vystupenie({ e, kupit }: { e: PerformerEventRef; kupit?: boolean }) {
  const { t } = useI18n();
  const obsah = (
    <Card
      className={`flex items-center justify-between gap-3 border-border/60 bg-card/60 p-4 ${kupit ? "transition-colors hover:border-primary/50" : "opacity-70"}`}
    >
      <div className="min-w-0">
        <div className="truncate font-semibold">{e.title}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 shrink-0" />
          <span className="truncate">
            {e.event_date.split("-").reverse().join(". ")} · {e.city}
          </span>
        </div>
      </div>
      {kupit && (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
          {t("nav2.buyTickets")} <ExternalLink className="size-3" />
        </span>
      )}
    </Card>
  );
  return kupit ? (
    <Link to="/events/$id" params={{ id: e.id }}>
      {obsah}
    </Link>
  ) : (
    obsah
  );
}
