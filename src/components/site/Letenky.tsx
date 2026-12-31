// Akciové letenky a obľúbené destinácie z Bratislavy (homepage).
//
// Volá výhradne vlastný endpoint /api/flights/homepage — nikdy Travelpayouts
// priamo (token je len na serveri). Ceny sú orientačné, spiatočné, v EUR.
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plane } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";
import { NAZVY_SK, PRAZDNA_ODPOVED, type OdpovedLetov, type PolozkaLetu } from "@/lib/letenky/data";

async function nacitajLetenky(): Promise<OdpovedLetov> {
  try {
    const r = await fetch("/api/flights/homepage", { headers: { accept: "application/json" } });
    if (!r.ok) return PRAZDNA_ODPOVED;
    return (await r.json()) as OdpovedLetov;
  } catch {
    return PRAZDNA_ODPOVED;
  }
}

const datum = (iso: string | null, lang: string) =>
  iso
    ? new Date(iso).toLocaleDateString(lang === "sk" ? "sk-SK" : lang, {
        day: "numeric",
        month: "numeric",
        year: "numeric",
        timeZone: "Europe/Bratislava",
      })
    : "";

const datumKratky = (iso: string | null, lang: string) =>
  iso
    ? new Date(iso).toLocaleDateString(lang === "sk" ? "sk-SK" : lang, {
        day: "numeric",
        month: "numeric",
        timeZone: "Europe/Bratislava",
      })
    : "";

function KartaLetu({ l }: { l: PolozkaLetu }) {
  const { t, lang } = useI18n();
  return (
    <a
      href={l.url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="group flex h-full flex-col rounded-[20px] border border-border bg-card p-5 transition-colors hover:border-primary/60 dark:border-white/[0.14] dark:bg-[#12121f]"
    >
      <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground">
        <span>{l.origin}</span>
        <Plane className="size-3.5 text-primary" />
        <span>{l.destination}</span>
        {l.direct && (
          <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold tracking-normal text-emerald-600 dark:text-emerald-400">
            {t("ui.priamy_let")}
          </span>
        )}
      </div>
      <h3 className="mt-2 font-display text-xl font-semibold leading-tight">
        {lang === "sk" ? (NAZVY_SK[l.destination] ?? l.city) : l.city}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {datumKratky(l.departAt, lang)}
        {l.returnAt ? ` – ${datum(l.returnAt, lang)}` : ""}
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">{l.airline.name}</p>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="font-display text-2xl font-bold">
          {t("ui.od_cena", { cena: `${l.price} €` })}
        </div>
        <span className="inline-flex h-10 items-center gap-1.5 rounded-tlacidlo bg-[linear-gradient(100deg,#ff6a2b,#ffb612)] px-4 text-sm font-semibold text-[#140a02]">
          {t("ui.zobrazit_let")}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </a>
  );
}

function SekciaLetov({
  nadpis,
  polozky,
  nacitava,
  snimok,
}: {
  nadpis: string;
  polozky: PolozkaLetu[];
  nacitava: boolean;
  snimok: string | null;
}) {
  const { t } = useI18n();
  return (
    <div>
      <h2 className="mb-6 font-display text-3xl font-bold tracking-tight md:text-4xl">{nadpis}</h2>
      {nacitava ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-[196px] animate-pulse rounded-[20px] bg-muted" />
          ))}
        </div>
      ) : polozky.length === 0 ? (
        <p className="rounded-[20px] border border-dashed border-border p-6 text-muted-foreground dark:border-white/[0.18]">
          {t("ui.ceny_su_momentalne_nedostupne")}
        </p>
      ) : (
        <>
          {/* Mobil: vodorovné posúvanie kariet (stránka sama do strán nejde),
          od sm mriežka. */}
          <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
            {polozky.map((l) => (
              <div
                key={`${l.origin}-${l.destination}`}
                className="w-[82%] shrink-0 snap-start sm:w-auto"
              >
                <KartaLetu l={l} />
              </div>
            ))}
          </div>
          {snimok && (
            <p className="mt-3 text-xs text-muted-foreground">
              {t("ui.orientacna_spiatocna_cena", {
                datum: snimok.split("-").reverse().join("."),
              })}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function Letenky() {
  const { t } = useI18n();
  const { data, isPending } = useQuery({
    queryKey: ["letenky-homepage"],
    queryFn: nacitajLetenky,
    staleTime: 10 * 60_000,
  });
  const d = data ?? PRAZDNA_ODPOVED;
  return (
    <section className="py-20" aria-label={t("ui.akciove_letenky")}>
      <div className="mx-auto max-w-7xl space-y-14 px-4">
        <SekciaLetov
          nadpis={t("ui.akciove_letenky")}
          polozky={d.deals}
          nacitava={isPending}
          snimok={d.snapshot_date}
        />
        <SekciaLetov
          nadpis={t("ui.oblubene_destinacie_z_bratislavy")}
          polozky={d.destinations}
          nacitava={isPending}
          snimok={d.snapshot_date}
        />
      </div>
    </section>
  );
}
