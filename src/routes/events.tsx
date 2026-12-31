import { Plagat } from "@/components/events/Plagat";
import { verejnaAdresa } from "@/lib/site-url.server";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { createFileRoute, Link, Outlet, useRouterState, useSearch } from "@tanstack/react-router";
import { den, popisTerminov, rozsah, vRozsahu } from "@/lib/terminy-popis";
import { pocetMiest, popisMiest, zoskupPodujatia } from "@/lib/serie";
import { useEffect, useMemo, useState } from "react";
import { useEvents, type EventRecord } from "@/hooks/use-events";
import { prvePodujatia } from "@/lib/podujatia-ssr";
import { pocetPodujati } from "@/lib/plural";
import { kategoriaKluc, nazovKategorie, odznakKategorie } from "@/lib/kategorie";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Calendar, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/events")({
  head: ({ loaderData }) => ({
    // Filtre (?city=, ?category=) sú tá istá stránka — kanonická je bez nich.
    links: [{ rel: "canonical", href: `${loaderData?.origin ?? ""}/events` }],
    meta: [
      { title: "Podujatia · eticketo.eu" },
      {
        name: "description",
        content: "Objavte všetky podujatia, koncerty, festivaly a kultúru na eticketo.eu.",
      },
    ],
  }),
  // Prvé podujatia už v HTML zo servera; plný zoznam dotiahne prehliadač.
  loader: async () => {
    const [pociatocne, origin] = await Promise.all([
      prvePodujatia(),
      verejnaAdresa().catch(() => ""),
    ]);
    return { pociatocne, origin };
  },
  component: EventsPage,
});

const ALL = "__all__";

function priceOf(e: EventRecord) {
  return Number(e.base_price ?? e.tickets?.[0]?.price ?? 0);
}

function EventsPage() {
  const { t, lang } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const search = useSearch({ strict: false }) as {
    q?: string;
    city?: string;
    category?: string;
    group?: string;
    date?: string;
    /** Koniec rozsahu (napr. „Tento víkend“ z hero na titulke). */
    do?: string;
  };
  // Katalóg číta publikované podujatia z databázy (server ich už radí podľa dátumu).
  const { pociatocne } = Route.useLoaderData();
  const { data: events = [], isLoading } = useEvents({ pociatocne });

  // filters (prefilled from URL search params on first render)
  const [q, setQ] = useState(search.q ?? "");
  const [city, setCity] = useState<string>(search.city || ALL);
  const [category, setCategory] = useState<string>(
    search.category ? kategoriaKluc(search.category) : ALL,
  );
  const [group, setGroup] = useState<string>(search.group || ALL);
  const [dateFrom, setDateFrom] = useState(search.date ?? "");
  const [dateTo, setDateTo] = useState(search.do ?? search.date ?? "");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // keep filters in sync if user navigates with new search params
  useEffect(() => {
    if (search.q !== undefined) setQ(search.q);
    if (search.city !== undefined) setCity(search.city || ALL);
    if (search.category !== undefined)
      setCategory(search.category ? kategoriaKluc(search.category) : ALL);
    if (search.group !== undefined) setGroup(search.group || ALL);
    if (search.date !== undefined) {
      setDateFrom(search.date);
      setDateTo(search.do ?? search.date);
    }
  }, [search.q, search.city, search.category, search.group, search.date, search.do]);

  const { cities, categories, groups, priceCeiling } = useMemo(() => {
    const c = new Set<string>();
    const k = new Set<string>();
    const g = new Set<string>();
    let max = 0;
    events.forEach((e) => {
      if (e.city) c.add(e.city);
      // Kľúč, nie surový text — „divadlo" a „Divadlo" je jeden žáner.
      if (e.category) k.add(kategoriaKluc(e.category));
      // Séria sa v ponuke objaví, len keď do nej niečo naozaj patrí.
      if (e.group_name) g.add(e.group_name);
      const p = priceOf(e);
      if (p > max) max = p;
    });
    return {
      cities: Array.from(c).sort(),
      categories: Array.from(k).sort((a, b) =>
        nazovKategorie(a).localeCompare(nazovKategorie(b), "sk"),
      ),
      groups: Array.from(g).sort(),
      priceCeiling: Math.max(50, Math.ceil(max / 10) * 10),
    };
  }, [events]);

  const filtered = useMemo(() => {
    // Bez ohľadu na diakritiku — „bratislavske babkove“ nájde aj „Bratislavské bábkové“.
    const bez = (x: string) =>
      x
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const qq = bez(q.trim());
    return events.filter((e) => {
      if (qq && !bez(`${e.title} ${e.venue} ${e.city} ${e.category ?? ""}`).includes(qq))
        return false;
      if (city !== ALL && e.city !== city) return false;
      if (category !== ALL && kategoriaKluc(e.category) !== kategoriaKluc(category)) return false;
      if (group !== ALL && e.group_name !== group) return false;
      // Podľa termínov, nie podľa `event_date` — ten je len najbližší z nich,
      // takže podujatie, ktoré v hľadanom období hrá, podľa neho vypadlo.
      if (!vRozsahu(e.dates, { event_date: e.event_date }, dateFrom, dateTo)) return false;
      if (maxPrice != null && priceOf(e) > maxPrice) return false;
      return true;
    });
  }, [events, q, city, category, group, dateFrom, dateTo, maxPrice]);

  // Turné (to isté predstavenie vo viacerých mestách) je u nás viac podujatí,
  // lebo termín nemá vlastné miesto. V katalógu z nich robíme jednu kartu —
  // tri rovnaké karty bez súvislosti vyzerali ako duplicita. Podujatie bez
  // série sa chová ako doteraz.
  const polozky = useMemo(() => zoskupPodujatia(filtered, priceOf), [filtered]);

  const reset = () => {
    setQ("");
    setCity(ALL);
    setCategory(ALL);
    setGroup(ALL);
    setDateFrom("");
    setDateTo("");
    setMaxPrice(null);
  };
  const activeFilters =
    (q ? 1 : 0) +
    (city !== ALL ? 1 : 0) +
    (category !== ALL ? 1 : 0) +
    (group !== ALL ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0) +
    (maxPrice != null ? 1 : 0);

  if (pathname !== "/events") return <Outlet />;

  const filterPanel = (
    <div className="space-y-5">
      <FilterBlock label={t("ui.vyhladavanie")}>
        <div className="relative">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("ui.nazov_miesto")}
            className="pl-9"
          />
        </div>
      </FilterBlock>

      <FilterBlock label={t("ui.mesto_3eab")}>
        <Select value={city} onValueChange={setCity}>
          <SelectTrigger>
            <SelectValue placeholder={t("ui.vsetky")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("ui.vsetky_mesta")}</SelectItem>
            {cities.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBlock>

      <FilterBlock label={t("ui.kategoria_b7e8")}>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger>
            <SelectValue placeholder={t("ui.vsetky")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("ui.vsetky_kategorie")}</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>
                {nazovKategorie(c)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBlock>

      {groups.length > 0 && (
        <FilterBlock label={t("ui.seria")}>
          <Select value={group} onValueChange={setGroup}>
            <SelectTrigger>
              <SelectValue placeholder={t("ui.vsetky")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("ui.vsetky_serie")}</SelectItem>
              {groups.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterBlock>
      )}

      <FilterBlock label={t("ui.datum_od")}>
        <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
      </FilterBlock>
      <FilterBlock label={t("ui.datum_do")}>
        <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </FilterBlock>

      <FilterBlock label={t("ui.max_cena_x", { priceCeiling: maxPrice ?? priceCeiling })}>
        <Slider
          min={0}
          max={priceCeiling}
          step={5}
          value={[maxPrice ?? priceCeiling]}
          onValueChange={(v) => setMaxPrice(v[0])}
        />
      </FilterBlock>

      {activeFilters > 0 && (
        <Button variant="outline" size="sm" onClick={reset} className="w-full gap-1.5">
          <X className="size-3.5" /> {t("ui.vycistit_filtre_x", { activeFilters: activeFilters })}
        </Button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-32 pb-20">
        <div className="mb-8">
          <h1 className="font-display text-5xl font-bold tracking-tight">{t("ui.podujatia")}</h1>
          <p className="text-muted-foreground mt-2">
            {t("ui.x_vsetko_na_jednom_mieste", { length: pocetPodujati(filtered.length, lang) })}
          </p>
        </div>

        <div className="lg:hidden mb-4">
          <Button
            variant="outline"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="gap-2 w-full"
          >
            <SlidersHorizontal className="size-4" />
            {t("ui.filtre")}{" "}
            {activeFilters > 0 && (
              <span className="ml-1 rounded-full bg-primary text-primary-foreground text-[10px] px-2 py-0.5">
                {activeFilters}
              </span>
            )}
          </Button>
          {showMobileFilters && (
            <Card className="mt-3 p-5 bg-card/60 border-border/50">{filterPanel}</Card>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8">
          <aside className="hidden lg:block">
            <Card className="p-5 bg-card/60 border-border/50 sticky top-24">{filterPanel}</Card>
          </aside>

          <div>
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Card key={i} className="h-72 animate-pulse bg-card/40 border-border/40" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <Card className="p-12 text-center bg-card/60 border-dashed border-border/50">
                <Calendar className="size-10 text-muted-foreground mx-auto mb-3" />
                <div className="font-semibold">
                  {t("ui.ziadne_podujatia_nezodpovedaju_filtrom")}
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {t("ui.skus_zmenit_kriteria_vyhladavania")}
                </p>
                {activeFilters > 0 && (
                  <Button variant="outline" size="sm" onClick={reset} className="mt-4 gap-1.5">
                    <X className="size-3.5" /> {t("ui.vycistit_filtre")}
                  </Button>
                )}
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {polozky.map((item) =>
                  item.druh === "seria" ? (
                    <KartaSerie key={item.kluc} s={item} />
                  ) : (
                    ((e) => (
                      <Card
                        key={e.id}
                        className="overflow-hidden bg-card/60 border-border/50 hover:border-primary/40 hover:shadow-glow transition group"
                      >
                        <Link
                          {...odkazNaPodujatie(e)}
                          className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                          <Plagat
                            src={zmensenyObrazok(e.image_url, 700)}
                            alt={e.title}
                            imgClassName="group-hover:scale-[1.02] transition-transform"
                          />
                          <div className="p-5 space-y-2">
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                              {odznakKategorie(e.category)}
                            </span>
                            <h3 className="font-display font-semibold text-lg leading-tight">
                              {e.title}
                            </h3>
                            {/* Pri podujatí s viacerými termínmi rozsah a počet,
                            nie jeden dátum zo stĺpca podujatia — ten je len
                            najbližší z nich a kupujúci sa z karty nedozvedel,
                            že sa to hrá aj inokedy. Výber termínu je na
                            detaile, tak to robí aj Ticketportal. */}
                            {(() => {
                              const kedy = popisTerminov(e.dates, {
                                event_date: e.event_date,
                                event_time: e.event_time,
                              });
                              return (
                                <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
                                  <Calendar className="size-3.5 shrink-0" />
                                  <span>{kedy.text}</span>
                                  {kedy.viac && (
                                    <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 font-medium">
                                      {kedy.viac}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <MapPin className="size-3.5" /> {e.venue}, {e.city}
                            </div>
                            <div className="pt-2 flex items-center justify-between">
                              <div className="text-sm">
                                <span className="text-muted-foreground">{t("ui.od_afc7")} </span>
                                <span className="font-display font-bold text-base">
                                  €{priceOf(e).toFixed(2)}
                                </span>
                              </div>
                              <span
                                className={cn(
                                  buttonVariants({ size: "sm" }),
                                  "bg-gradient-flame text-primary-foreground shadow-glow",
                                )}
                              >
                                {t("ui.kupit_vstupenky")}
                              </span>
                            </div>
                          </div>
                        </Link>
                      </Card>
                    ))(item.podujatie)
                  ),
                )}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

/**
 * Karta turné. Namiesto dátumu rozsah, namiesto mesta počet miest — a klik
 * vedie na stránku série so zoznamom predstavení, nie do prvého mesta.
 */
function KartaSerie({
  s,
}: {
  s: Extract<ReturnType<typeof zoskupPodujatia<EventRecord>>[number], { druh: "seria" }>;
}) {
  const { t, lang } = useI18n();
  const odDo = s.od === s.po ? den(s.od) : rozsah(s.od, s.po);
  return (
    <Card className="overflow-hidden bg-card/60 border-border/50 hover:border-primary/40 hover:shadow-glow transition group">
      <Link
        to="/seria/$slug"
        params={{ slug: s.podujatia[0].group_slug ?? "" }}
        className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Plagat
          src={s.obrazok}
          alt={s.nazov}
          imgClassName="group-hover:scale-[1.02] transition-transform"
        />
        <div className="p-5 space-y-2">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">
            {s.kategoria}
          </span>
          <h3 className="font-display font-semibold text-lg leading-tight">{s.nazov}</h3>
          <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
            <Calendar className="size-3.5 shrink-0" />
            <span>{odDo}</span>
            <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 font-medium">
              {pocetMiest(s.mesta.length)}
            </span>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{popisMiest(s.mesta)}</span>
          </div>
          <div className="pt-2 flex items-center justify-between">
            <div className="text-sm">
              {s.cenaOd > 0 && (
                <>
                  <span className="text-muted-foreground">{t("ui.od_afc7")} </span>
                  <span className="font-display font-bold text-base">€{s.cenaOd.toFixed(2)}</span>
                </>
              )}
            </div>
            <span
              className={cn(
                buttonVariants({ size: "sm" }),
                "bg-gradient-flame text-primary-foreground shadow-glow",
              )}
            >
              {t("ui.vybrat_mesto")}
            </span>
          </div>
        </div>
      </Link>
    </Card>
  );
}

function FilterBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
