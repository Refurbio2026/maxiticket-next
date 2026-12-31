// Vstupná stránka pre vyhľadávače: nadpis, úvod, celý zoznam podujatí
// v HTML zo servera a odkazy na súvisiace mestá, kategórie a miesta.
import { Link } from "@tanstack/react-router";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { Calendar, MapPin } from "lucide-react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Plagat } from "@/components/events/Plagat";
import { Omrvinky } from "./Omrvinky";
import { cn } from "@/lib/utils";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { odznakKategorie } from "@/lib/kategorie";
import { popisTerminov } from "@/lib/terminy-popis";
import { nadpisLandingu, omrvinkyLandingu, uvodLandingu } from "@/lib/landing";
import type { LandingData } from "@/lib/landing.functions";
import { fotkaMesta } from "@/lib/fotky-miest";
import type { EventRecord } from "@/lib/events.functions";
import { useI18n } from "@/hooks/use-i18n";

function cenaOd(e: EventRecord): number {
  const ceny = [e.base_price, ...(e.tickets ?? []).map((t) => t.price)]
    .map((c) => Number(c ?? 0))
    .filter((c) => c > 0);
  return ceny.length ? Math.min(...ceny) : 0;
}

export function LandingStranka({ d }: { d: LandingData }) {
  const { t } = useI18n();
  const nadpis = nadpisLandingu(d.druh, d.popisky);
  const foto = d.popisky.mesto ? fotkaMesta(d.popisky.mesto) : null;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-32 pb-20">
        <Omrvinky polozky={omrvinkyLandingu(d.druh, d.filter, d.popisky)} />
        {foto && (
          <div className="relative mt-4 h-40 overflow-hidden rounded-2xl border border-border md:h-56">
            <img
              src={foto.src}
              alt={d.popisky.mesto ?? ""}
              width={800}
              height={500}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
            {foto.kredit && (
              <div className="absolute bottom-1 right-2 max-w-[95%] truncate text-[10px] text-white/70">
                {foto.kredit}
              </div>
            )}
          </div>
        )}
        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight md:text-5xl">
          {nadpis}
        </h1>
        <p className="mt-4 max-w-3xl text-muted-foreground">
          {uvodLandingu(d.druh, d.popisky, d.podujatia, d.dnes, d.adresa)}
        </p>

        {d.suvisiace.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {d.suvisiace.map((s) => (
              <a
                key={s.cesta}
                href={s.cesta}
                className="rounded-full border border-border/60 bg-card/60 px-3 py-1.5 text-sm hover:border-primary/50 hover:text-primary"
              >
                {s.nazov} <span className="text-muted-foreground">({s.pocet})</span>
              </a>
            ))}
          </div>
        )}

        <h2 className="sr-only">{t("ui.podujatia")}</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {d.podujatia.map((e) => {
            const kedy = popisTerminov(
              e.dates,
              { event_date: e.event_date, event_time: e.event_time },
              d.dnes,
            );
            const cena = cenaOd(e);
            return (
              <Card
                key={e.id}
                className="overflow-hidden bg-card/60 border-border/50 hover:border-primary/40 hover:shadow-glow transition group"
              >
                <Link
                  {...odkazNaPodujatie(e)}
                  className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                    <h3 className="font-display font-semibold text-lg leading-tight">{e.title}</h3>
                    <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
                      <Calendar className="size-3.5 shrink-0" />
                      <span>{kedy.text}</span>
                      {kedy.viac && (
                        <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 font-medium">
                          {kedy.viac}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {e.venue}, {e.city}
                      </span>
                    </div>
                    <div className="pt-2 flex items-center justify-between">
                      <div className="text-sm">
                        {cena > 0 && (
                          <>
                            <span className="text-muted-foreground">{t("ui.od_afc7")} </span>
                            <span className="font-display font-bold text-base">
                              €{cena.toFixed(2)}
                            </span>
                          </>
                        )}
                      </div>
                      <span
                        className={cn(
                          buttonVariants({ size: "sm" }),
                          "bg-gradient-flame text-primary-foreground shadow-glow",
                        )}
                      >
                        {t("ui.vstupenky")}
                      </span>
                    </div>
                  </div>
                </Link>
              </Card>
            );
          })}
        </div>

        <div className="mt-12">
          <Link to="/events" className={cn(buttonVariants({ variant: "outline" }))}>
            {t("ui.vsetky_podujatia_na_eticketo_eu")}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
