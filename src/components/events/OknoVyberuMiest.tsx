// Okno s mapou sály na detaile podujatia so sedadlami (30. 12. 2026).
//
// Mapa je na stránke len raz — tu — a načíta sa až pri otvorení okna. Stav
// výberu drží detail podujatia (košík), okno ho len zobrazuje a mení cez
// `onToggle`, takže zatvorenie (krížik, Esc, klik mimo, späť na mobile) nič
// nezmaže. Fokus drží Radix Dialog v okne a po zavretí ho vráti na tlačidlo
// košíka.
import { Suspense, lazy, useEffect, useRef, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";
import type { CustomerSeatingMap as MapaTyp } from "@/components/CustomerSeatingMap";
import { farbyVzhladu, type ZonaLegendy } from "@/lib/farby-mapy";
import { cn } from "@/lib/utils";

const CustomerSeatingMap = lazy(() =>
  import("@/components/CustomerSeatingMap").then((m) => ({ default: m.CustomerSeatingMap })),
);

type MapaProps = Omit<
  React.ComponentProps<typeof MapaTyp>,
  "plnaVyska" | "customerSeatMapMode" | "vzhlad"
>;

/** Hlavné tlačidlo podľa návrhu: gradient, tmavý text, 54 px, radius 15 px. */
export const HLAVNE_TLACIDLO =
  "inline-flex h-[54px] items-center justify-center gap-2 rounded-tlacidlo bg-[linear-gradient(100deg,#ff6a2b,#ffb612)] px-5 text-base font-semibold text-[#140a02] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

export function OknoVyberuMiest({
  open,
  onOpenChange,
  nazov,
  datum,
  miesto,
  mapa,
  zony,
  formatCeny,
  tmavy,
  zoznam,
  pocet,
  pocetText,
  suma,
  hlaska,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nazov: string;
  datum: string;
  miesto: string;
  mapa: MapaProps;
  zony: ZonaLegendy[];
  formatCeny: (n: number) => string;
  tmavy: boolean;
  /** Zoznam vybraných miest (rovnaký ako v košíku). */
  zoznam: ReactNode;
  pocet: number;
  /** „2 miesta“ — skloňované. */
  pocetText: string;
  suma: string;
  /** Hláška pri výbere (miesto obsadené iným, vypršané držanie). */
  hlaska?: string | null;
}) {
  const { t } = useI18n();
  const fv = farbyVzhladu(tmavy);

  // Tlačidlo späť na mobile zavrie okno, nie stránku: pri otvorení pridáme
  // záznam do histórie, späť ho zoberie a okno sa zavrie. Keď sa okno zavrie
  // inak (krížik, Esc, Pokračovať), záznam odoberieme sami.
  const pridalZaznam = useRef(false);
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...(window.history.state ?? {}), oknoMiest: true }, "");
    pridalZaznam.current = true;
    const spat = () => {
      pridalZaznam.current = false;
      onOpenChange(false);
    };
    window.addEventListener("popstate", spat);
    return () => {
      window.removeEventListener("popstate", spat);
      if (pridalZaznam.current) {
        pridalZaznam.current = false;
        window.history.back();
      }
    };
  }, [open, onOpenChange]);

  const pokracovat = (siroke: boolean) => (
    <button
      type="button"
      disabled={pocet === 0}
      onClick={() => onOpenChange(false)}
      className={cn(HLAVNE_TLACIDLO, siroke ? "w-full" : "px-6")}
    >
      {t("ui.pokracovat")}
    </button>
  );

  const legenda = (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
      {zony.map((z) => (
        <li key={z.kluc} className="inline-flex items-center gap-1.5">
          <span className="size-3.5 rounded-[4px]" style={{ background: z.farba }} />
          <span>{z.nazov}</span>
          <span className="font-semibold">{formatCeny(z.cena)}</span>
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <span
          className="size-3.5 rounded-[4px] border-2"
          style={{ background: fv.vybrane, borderColor: fv.okrajVybraneho }}
        />
        {t("ui.vybrane_jedno")}
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span className="size-3.5 rounded-[4px]" style={{ background: fv.obsadene }} />
        {t("ui.obsadene")}
      </li>
    </ul>
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Fokus späť na tlačidlo košíka — po výbere miesta sa „Vybrať miesta“
          // zmení na „Kúpiť vstupenky“, takže pôvodné tlačidlo už neexistuje.
          onCloseAutoFocus={(e) => {
            const ciel = [...document.querySelectorAll<HTMLElement>("[data-navrat-fokusu]")].find(
              (el) => el.offsetParent !== null,
            );
            if (ciel) {
              e.preventDefault();
              ciel.focus();
            }
          }}
          className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground outline-none dark:bg-[#12121f] md:inset-auto md:left-1/2 md:top-1/2 md:h-[min(90vh,900px)] md:max-h-[90vh] md:w-[min(1280px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-[28px] md:border md:border-border dark:md:border-white/[0.18] md:shadow-2xl"
        >
          <div className="flex items-start gap-3 border-b border-border/70 px-4 py-3 dark:border-white/[0.12] md:px-7 md:py-5">
            <div className="min-w-0 flex-1">
              <div className="hidden text-xs font-semibold uppercase tracking-wider text-primary md:block">
                {t("ui.vyber_si_miesta")}
              </div>
              <DialogPrimitive.Title className="font-display text-lg font-semibold leading-tight md:mt-1 md:text-2xl">
                {nazov}
              </DialogPrimitive.Title>
              <p className="mt-0.5 hidden text-sm text-muted-foreground md:block">
                {datum} · {miesto}
              </p>
            </div>
            <DialogPrimitive.Close
              aria-label={t("ui.zavriet")}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 md:p-5">
              <div className="overflow-x-auto px-1">{legenda}</div>
              {hlaska && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
                >
                  {hlaska}
                </p>
              )}
              <div className="min-h-0 flex-1">
                <Suspense fallback={<div className="h-full rounded-xl bg-muted animate-pulse" />}>
                  <CustomerSeatingMap
                    {...mapa}
                    customerSeatMapMode
                    plnaVyska
                    vzhlad={{
                      tmavy,
                      farbyZon: Object.fromEntries(zony.map((z) => [z.kluc, z.farba])),
                    }}
                  />
                </Suspense>
              </div>
            </div>

            {/* Desktop: Tvoj výber, počet, suma a Pokračovať vpravo. */}
            <aside className="hidden min-h-0 flex-col border-l border-border/70 dark:border-white/[0.12] md:flex">
              <div className="min-h-0 flex-1 overflow-y-auto p-6">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold">{t("ui.tvoj_vyber")}</h3>
                  <span className="text-sm text-muted-foreground">{pocetText}</span>
                </div>
                {pocet === 0 ? (
                  <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground dark:border-white/[0.18]">
                    {t("ui.klikni_na_volne_miesto")}
                  </p>
                ) : (
                  zoznam
                )}
              </div>
              <div className="border-t border-border/70 p-6 dark:border-white/[0.12]">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{t("ui.celkova_cena")}</span>
                  <span className="font-display text-2xl font-bold">{suma}</span>
                </div>
                {pokracovat(true)}
              </div>
            </aside>
          </div>

          {/* Mobil: pevný panel dole s výberom, sumou a Pokračovať. */}
          <div className="flex items-center gap-3 border-t border-border/70 bg-background px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 dark:border-white/[0.12] dark:bg-[#12121f] md:hidden">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">{pocetText}</div>
              <div className="font-display text-xl font-bold leading-tight">{suma}</div>
            </div>
            {pokracovat(false)}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
