// Zahraničné podujatia od affiliate partnerov — zoznam s filtrami.
//
// Úplne oddelené od vlastných podujatí (/events): iná tabuľka, iná sekcia,
// nikdy v jednom zozname. Vykresľuje sa na serveri (loader) kvôli SEO.
//
// Ceny sa v zozname zámerne neukazujú: podmienky Eventimu nepripúšťajú
// porovnávanie jeho cien s inými predajcami na jednej stránke. Cena je len
// na detaile, kde je vždy jediný predajca.
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { z } from "zod";
import { CalendarDays, MapPin } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import {
  getExternalConfig,
  listExternalEvents,
  listExternalFilters,
  type ExternalEventCard,
} from "@/lib/external-events.functions";

const AffiliateWidget = lazy(() => import("@/components/affiliate/AffiliateWidget"));

const Hladanie = z.object({
  krajina: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional()
    .catch(undefined),
  mesto: z.string().max(120).optional().catch(undefined),
  kategoria: z.string().max(120).optional().catch(undefined),
  predajca: z
    .string()
    .regex(/^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$/)
    .optional()
    .catch(undefined),
  od: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  do: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  strana: z.number().int().min(1).max(500).optional().catch(undefined),
});
type Hladanie = z.infer<typeof Hladanie>;

export const Route = createFileRoute("/zahranicie/")({
  validateSearch: Hladanie,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [zoznam, filtre, config] = await Promise.all([
      listExternalEvents({
        data: {
          country: deps.krajina,
          city: deps.mesto,
          category: deps.kategoria,
          provider: deps.predajca,
          from: deps.od,
          to: deps.do,
          page: deps.strana ?? 1,
        },
      }),
      listExternalFilters(),
      getExternalConfig(),
    ]);
    // Vypnutá sekcia sa tvári, že neexistuje.
    if (!zoznam || !filtre) throw notFound();
    return { zoznam, filtre, config };
  },
  head: ({ match }) => {
    const filtrovane = Object.values(match.search ?? {}).some((v) => v !== undefined);
    return {
      meta: [
        { title: "Zahraničné podujatia · eticketo.eu" },
        {
          name: "description",
          content:
            "Koncerty, šport a predstavenia v Rakúsku, Česku, Poľsku, Maďarsku a Nemecku. Vstupenky predávajú partneri eticketo.eu.",
        },
        // Kombinácie filtrov sú nekonečné a takmer rovnaké — indexuje sa len
        // základná stránka, filtre áno pre ľudí, nie pre vyhľadávač.
        ...(filtrovane ? [{ name: "robots", content: "noindex,follow" }] : []),
      ],
      links: [{ rel: "canonical", href: "/zahranicie" }],
    };
  },
  component: ZahraniciePage,
});

function datum(ev: ExternalEventCard, lang: string) {
  try {
    return new Intl.DateTimeFormat(lang, {
      timeZone: ev.timezone ?? "Europe/Bratislava",
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ev.start_at));
  } catch {
    return new Date(ev.start_at).toLocaleString(lang);
  }
}

function nazovKrajiny(kod: string, lang: string) {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(kod) ?? kod;
  } catch {
    return kod;
  }
}

function ZahraniciePage() {
  const { t, lang } = useI18n();
  const { zoznam, filtre, config } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/zahranicie/" });
  const [mesto, setMesto] = useState(search.mesto ?? "");

  const nastav = (zmena: Partial<Hladanie>) =>
    navigate({ search: (s: Hladanie) => ({ ...s, ...zmena, strana: undefined }) });

  const odosli = (e: FormEvent) => {
    e.preventDefault();
    nastav({ mesto: mesto.trim() || undefined });
  };

  const selectCls =
    "h-10 w-full rounded-lg bg-background border border-border/50 px-3 text-sm focus:outline-none focus:border-primary";

  return (
    <PageShell eyebrow={t("ext.eyebrow")} title={t("ext.title")} description={t("ext.subtitle")}>
      <p className="mb-6 text-sm text-muted-foreground border-l-2 border-primary/60 pl-3">
        {t("ext.disclaimer")} {t("ext.ownNote")}
      </p>

      <Card className="p-4 mb-6 bg-card/60 border-border/50">
        <form
          onSubmit={odosli}
          className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 items-end"
        >
          <label className="text-xs text-muted-foreground">
            {t("ext.country")}
            <select
              className={selectCls}
              value={search.krajina ?? ""}
              onChange={(e) => nastav({ krajina: e.target.value || undefined })}
            >
              <option value="">{t("ext.all")}</option>
              {filtre.countries.map((k) => (
                <option key={k} value={k}>
                  {nazovKrajiny(k, lang)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            {t("ext.city")}
            <Input
              list="ext-mesta"
              value={mesto}
              onChange={(e) => setMesto(e.target.value)}
              onBlur={() =>
                mesto.trim() !== (search.mesto ?? "") &&
                nastav({ mesto: mesto.trim() || undefined })
              }
              className="h-10"
            />
            <datalist id="ext-mesta">
              {filtre.cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          {filtre.providers.length > 1 && (
            <label className="text-xs text-muted-foreground">
              {t("ext.seller")}
              <select
                className={selectCls}
                value={search.predajca ?? ""}
                onChange={(e) => nastav({ predajca: e.target.value || undefined })}
              >
                <option value="">{t("ext.all")}</option>
                {filtre.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-xs text-muted-foreground">
            {t("ext.category")}
            <select
              className={selectCls}
              value={search.kategoria ?? ""}
              onChange={(e) => nastav({ kategoria: e.target.value || undefined })}
            >
              <option value="">{t("ext.all")}</option>
              {filtre.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            {t("ext.from")}
            <Input
              type="date"
              className="h-10"
              value={search.od ?? ""}
              onChange={(e) => nastav({ od: e.target.value || undefined })}
            />
          </label>
          <label className="text-xs text-muted-foreground">
            {t("ext.to")}
            <Input
              type="date"
              className="h-10"
              value={search.do ?? ""}
              onChange={(e) => nastav({ do: e.target.value || undefined })}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" className="h-10 flex-1">
              {t("ext.filter")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => {
                setMesto("");
                navigate({ search: {} });
              }}
            >
              {t("ext.reset")}
            </Button>
          </div>
        </form>
      </Card>

      <div className="text-sm text-muted-foreground mb-4">
        {t("ext.count", { count: zoznam.total })}
      </div>

      {zoznam.items.length === 0 ? (
        <Card className="p-10 text-center bg-card/60 border-dashed text-muted-foreground">
          {t("ext.empty")}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {zoznam.items.map((ev) => (
            <Link
              key={ev.id}
              to="/zahranicie/$id"
              params={{ id: ev.id }}
              className="group rounded-2xl overflow-hidden border border-border/50 bg-card/60 hover:border-primary transition flex flex-col"
            >
              <div className="aspect-[16/9] bg-muted overflow-hidden">
                {ev.image_url && (
                  <img
                    src={zmensenyObrazok(ev.image_url, 700)}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex gap-2 flex-wrap">
                  {ev.category && <Badge variant="outline">{ev.category}</Badge>}
                  <Badge variant="secondary">
                    {t("ext.soldBy", { provider: ev.provider_label })}
                  </Badge>
                </div>
                <div className="font-display font-semibold leading-tight">{ev.title}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" /> {datum(ev, lang)}
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="size-3.5" />
                  {[ev.venue_name, ev.city, ev.country_code && nazovKrajiny(ev.country_code, lang)]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {zoznam.pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-8">
          <Button
            variant="outline"
            disabled={zoznam.page <= 1}
            onClick={() =>
              navigate({
                search: (s: Hladanie) => ({ ...s, strana: zoznam.page - 1 || undefined }),
              })
            }
          >
            {t("ext.prev")}
          </Button>
          <span className="text-sm text-muted-foreground">
            {t("ext.pageOf", { page: zoznam.page, pages: zoznam.pages })}
          </span>
          <Button
            variant="outline"
            disabled={zoznam.page >= zoznam.pages}
            onClick={() =>
              navigate({ search: (s: Hladanie) => ({ ...s, strana: zoznam.page + 1 }) })
            }
          >
            {t("ext.next")}
          </Button>
        </div>
      )}

      {/* Zážitky v meste — samostatné bloky partnerov, odkaz cez /go. */}
      {search.mesto && config.odkazy.length > 0 && (
        <div className="grid md:grid-cols-2 gap-4 mt-10">
          <Suspense fallback={null}>
            {config.odkazy.map((o) => (
              <AffiliateWidget
                key={o.id}
                provider={o.id}
                label={o.label}
                city={search.mesto!}
                partnerId={o.id === "gyg" ? config.gygPartnerId : null}
              />
            ))}
          </Suspense>
        </div>
      )}
    </PageShell>
  );
}
