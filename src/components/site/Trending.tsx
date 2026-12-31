// Najbližšie podujatia na titulke.
//
// Predtým tu boli štyri **vymyslené** podujatia s cudzími názvami („Calypso
// Festival 2026", „Iné Kafe — Akustika Tour", „HC Slovan vs. Sparta") a
// vymyslenou dostupnosťou („12 voľných", „Posledné kusy"). Nič z toho sa
// nepredávalo a odkaz viedol na všeobecný zoznam podujatí.
//
// Teraz sú to skutočné podujatia z databázy, zoradené od najbližšieho, a
// karta vedie na svoje podujatie. Keď nie je čo predávať, sekcia sa nezobrazí
// — prázdna mriežka je lepšia správa než štyri cudzie značky.
import { useMemo } from "react";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { Calendar, MapPin, Flame, Star } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { nastavenieHlavnej } from "@/lib/hlavna-stranka.functions";
import { useEvents, type EventRecord } from "@/hooks/use-events";
import { odznakKategorie } from "@/lib/kategorie";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { useI18n } from "@/hooks/use-i18n";
import { useHeroKarty } from "@/hooks/use-hero-karty";

const MotionLink = motion(Link);

/** „12. jún", s rokom len keď nie je tento. */
function datum(iso: string): string {
  try {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    const tentoRok = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString("sk-SK", {
      day: "numeric",
      month: "long",
      ...(tentoRok ? {} : { year: "numeric" }),
    });
  } catch {
    return iso;
  }
}

function cena(
  od: number | null | undefined,
  t: (k: string, v?: Record<string, string>) => string,
): string | null {
  if (od === null || od === undefined || !Number.isFinite(od)) return null;
  if (od === 0) return t("vstup zdarma");
  return t("od {{cena}} €", { cena: od.toFixed(2).replace(".", ",") });
}

/**
 * Odporúčané podujatia — vyberá ich admin ručne (Admin → Marketing → Hlavná
 * stránka). Zobrazia sa len tie, ktoré sú zverejnené a ešte sa neodohrali,
 * v poradí, aké nastavil admin. Bez výberu sa sekcia neukáže.
 */
export function Odporucane({ pociatocne }: { pociatocne?: EventRecord[] } = {}) {
  const { t } = useI18n();
  const { data: podujatia = [] } = useEvents({ pociatocne });
  const nacitaj = useServerFn(nastavenieHlavnej);
  const { data: nastavenie } = useQuery({
    queryKey: ["nastavenie-hlavnej"],
    queryFn: () => nacitaj(),
    staleTime: 60_000,
  });
  const karty = useMemo(() => {
    const dnes = new Date().toISOString().slice(0, 10);
    const podlaId = new Map(podujatia.map((e) => [e.id, e]));
    return (nastavenie?.odporucane ?? [])
      .map((id) => podlaId.get(id))
      .filter((e): e is EventRecord => !!e && e.event_date >= dnes);
  }, [podujatia, nastavenie]);
  if (karty.length === 0) return null;
  return (
    <SekciaPodujati
      ikona={<Star className="size-4" />}
      nadtitul={t("Výber redakcie")}
      nadpis={t("Odporúčané podujatia")}
      karty={karty}
    />
  );
}

export function Trending({ pociatocne }: { pociatocne?: EventRecord[] } = {}) {
  const { t } = useI18n();
  const { data: podujatia = [] } = useEvents({ pociatocne });
  // Podujatia z dvoch kariet v hero sa tu neopakujú (vrátane zlúčených poukazov).
  const heroKarty = useHeroKarty(pociatocne);
  const vHero = useMemo(() => new Set(heroKarty.flatMap((k) => k.ids)), [heroKarty]);

  const karty = useMemo(() => {
    const dnes = new Date().toISOString().slice(0, 10);
    const buduce = podujatia
      .filter((e) => e.event_date >= dnes && !vHero.has(e.id))
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
    // Prednosť majú podujatia s obrázkom — karta s prázdnym miestom na obrázok
    // vyzerá v mriežke ako chyba. Bez obrázka sa doplní farebná plocha.
    return [...buduce.filter((e) => e.image_url), ...buduce.filter((e) => !e.image_url)].slice(
      0,
      4,
    );
  }, [podujatia, vHero]);

  if (karty.length === 0) return null;

  return (
    <SekciaPodujati ikona={<Flame className="size-4" />} nadpis={t("ui.v_predaji")} karty={karty} />
  );
}

function SekciaPodujati({
  ikona,
  nadtitul,
  nadpis,
  karty,
}: {
  ikona: React.ReactNode;
  nadtitul?: string;
  nadpis: string;
  karty: EventRecord[];
}) {
  const { t } = useI18n();
  return (
    <section className="relative py-16 md:py-20">
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex items-end justify-between mb-8">
          <div>
            {nadtitul && (
              <div className="inline-flex items-center gap-2 text-accent text-sm font-medium mb-3">
                {ikona} {nadtitul}
              </div>
            )}
            <h2 className="font-display text-3xl md:text-5xl font-bold tracking-tight">{nadpis}</h2>
          </div>
          <Link
            to="/events"
            className="text-sm text-muted-foreground hover:text-foreground hidden sm:inline"
          >
            {t("ui.vsetky_podujatia_bb59")}
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {karty.map((e, i) => (
            <KartaPodujatia key={e.id} e={e} i={i} />
          ))}
        </div>
        <div className="mt-6 sm:hidden">
          <Link to="/events" className="text-sm text-muted-foreground hover:text-foreground">
            {t("ui.vsetky_podujatia_bb59")}
          </Link>
        </div>
      </div>
    </section>
  );
}

function KartaPodujatia({ e, i }: { e: EventRecord; i: number }) {
  const { t } = useI18n();
  return (
    <MotionLink
      // `motion(Link)` stráca typ parametrov cesty; samotná adresa je správna.
      {...(odkazNaPodujatie(e) as object)}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ delay: i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
      className="group relative overflow-hidden rounded-3xl bg-card border border-border shadow-card-premium"
    >
      <div className="relative aspect-[4/5] overflow-hidden">
        {e.image_url ? (
          <img
            src={zmensenyObrazok(e.image_url, 700)}
            alt={e.title}
            loading="lazy"
            className="size-full object-cover transition-transform duration-700 group-hover:scale-110"
          />
        ) : (
          <div className="size-full bg-gradient-to-br from-primary/25 via-accent/15 to-transparent" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-card via-card/60 to-transparent" />
        {e.category && (
          <div className="absolute top-3 left-3 glass rounded-full px-3 py-1 text-xs font-medium">
            {odznakKategorie(e.category)}
          </div>
        )}
      </div>
      <div className="p-5 -mt-16 relative">
        <h3 className="font-display text-lg font-semibold leading-tight line-clamp-2">{e.title}</h3>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="size-3.5" />
            {datum(e.event_date)}
          </span>
          {e.city && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" />
              {e.city}
            </span>
          )}
        </div>
        {/* Cena vľavo, „Kúpiť“ vpravo na jej úrovni. Celá karta je odkaz —
                    tlačidlo je len vizuálny pokyn, nie samostatný odkaz v odkaze. */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-gradient-flame">
            {cena(e.base_price, t) ?? ""}
          </div>
          <span className="inline-flex shrink-0 items-center rounded-full bg-gradient-flame px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-glow transition-opacity group-hover:opacity-90">
            {t("Kúpiť")}
          </span>
        </div>
      </div>
    </MotionLink>
  );
}
