// Detail zahraničného podujatia od affiliate partnera.
//
// Na stránke je vždy len JEDEN predajca (podmienka Eventimu: žiadne
// porovnávanie cien s inými predajcami). Kúpa ide cez /go/<provider>/<id>,
// ktorá zapíše klik a presmeruje — priamy odkaz partnera klient nedostane.
//
// Detail je `noindex`: tisíce stránok s textom prevzatým od partnera by
// vyhľadávač bral ako duplicitný obsah a mohlo by to poškodiť celú doménu.
// Indexuje sa zoznam /zahranicie.
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { ArrowLeft, CalendarDays, ExternalLink, MapPin, Ticket } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import { getExternalEvent, type ExternalEventDetail } from "@/lib/external-events.functions";
import { AFFILIATE_REL, goHladaj, goHref } from "@/lib/affiliate/go";

export const Route = createFileRoute("/zahranicie/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const ev = await getExternalEvent({ data: { id: params.id } });
    if (!ev) throw notFound();
    return { ev };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.ev
          ? `${loaderData.ev.title} · Zahraničné podujatia · eticketo.eu`
          : "eticketo.eu",
      },
      { name: "robots", content: "noindex,follow" },
    ],
  }),
  component: Detail,
});

function cas(ev: ExternalEventDetail, iso: string, lang: string) {
  try {
    return new Intl.DateTimeFormat(lang, {
      timeZone: ev.timezone ?? "Europe/Bratislava",
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString(lang);
  }
}

function cena(ev: ExternalEventDetail, lang: string): string | null {
  if (ev.price_min == null) return null;
  const f = (n: number) =>
    new Intl.NumberFormat(lang, {
      style: "currency",
      currency: ev.currency || "EUR",
      maximumFractionDigits: 2,
    }).format(n);
  return ev.price_max != null && ev.price_max > ev.price_min
    ? `${f(ev.price_min)} – ${f(ev.price_max)}`
    : f(ev.price_min);
}

function Detail() {
  const { t, lang } = useI18n();
  const { ev } = Route.useLoaderData();
  const krajina = (() => {
    if (!ev.country_code) return null;
    try {
      return new Intl.DisplayNames([lang], { type: "region" }).of(ev.country_code);
    } catch {
      return ev.country_code;
    }
  })();
  const suma = cena(ev, lang);

  return (
    <PageShell eyebrow={t("ext.eyebrow")} title={ev.title} description="">
      <Link
        to="/zahranicie"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className="size-4" /> {t("ext.back")}
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {ev.image_url && (
            <img
              src={zmensenyObrazok(ev.image_url, 1400)}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full rounded-2xl border border-border/50 object-cover max-h-[460px]"
            />
          )}
          {ev.description && (
            <Card className="p-6 bg-card/60 border-border/50">
              <h2 className="font-display font-semibold text-lg mb-3">{t("ext.about")}</h2>
              <p className="text-sm leading-relaxed text-foreground/80 whitespace-pre-line">
                {ev.description}
              </p>
            </Card>
          )}
        </div>

        <Card className="p-6 bg-card/60 border-border/50 h-fit lg:sticky lg:top-24 space-y-4">
          <div className="flex gap-2 flex-wrap">
            {ev.category && <Badge variant="outline">{ev.category}</Badge>}
            <Badge variant="secondary">{t("ext.soldBy", { provider: ev.provider_label })}</Badge>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("ext.date")}
            </div>
            <div className="flex items-start gap-2 mt-1 text-sm">
              <CalendarDays className="size-4 mt-0.5 shrink-0" />
              <span>
                {cas(ev, ev.start_at, lang)}
                {ev.end_at && ` – ${cas(ev, ev.end_at, lang)}`}
              </span>
            </div>
          </div>
          {(ev.venue_name || ev.city) && (
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("ext.venue")}
              </div>
              <div className="flex items-start gap-2 mt-1 text-sm">
                <MapPin className="size-4 mt-0.5 shrink-0" />
                <span>{[ev.venue_name, ev.city, krajina].filter(Boolean).join(", ")}</span>
              </div>
            </div>
          )}
          {suma && (
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("ext.price")}
              </div>
              <div className="font-display text-xl font-bold mt-1">{suma}</div>
              <div className="text-[11px] text-muted-foreground">{t("ext.priceNote")}</div>
            </div>
          )}
          <Button
            asChild
            size="lg"
            className="w-full bg-gradient-flame text-primary-foreground shadow-glow"
          >
            <a href={goHref(ev.provider, ev.id)} target="_blank" rel={AFFILIATE_REL}>
              <Ticket className="size-4 mr-2" /> {t("ext.buyOn", { provider: ev.provider_label })}
              <ExternalLink className="size-3.5 ml-2 opacity-70" />
            </a>
          </Button>
          <p className="text-xs text-muted-foreground border-l-2 border-primary/60 pl-3">
            {t("ext.disclaimer")}
          </p>
          {/* Sekundárny trh: samostatný blok, len pri vypredanom podujatí
              Ticketmastera (nikdy pri Eventime) — rozhoduje server. */}
          {ev.sekundarny_trh && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-2">
              <div className="font-medium text-sm">{t("ext.resaleTitle")}</div>
              <p className="text-xs text-muted-foreground">{t("ext.resaleNote")}</p>
              <a
                href={goHladaj("stubhub", ev.title)}
                target="_blank"
                rel={AFFILIATE_REL}
                className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
              >
                {t("ext.resaleCta", { provider: "StubHub" })}
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
