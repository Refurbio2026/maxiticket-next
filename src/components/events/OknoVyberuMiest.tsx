// Okno s mapou sály na detaile podujatia so sedadlami (30. 12. 2026).
//
// Mapa je na stránke len raz — tu — a načíta sa až pri otvorení okna. Stav
// výberu drží detail podujatia (košík), okno ho len zobrazuje a mení cez
// `onToggle`, takže zatvorenie (krížik, Esc, klik mimo, späť na mobile) nič
// nezmaže. Fokus drží Radix Dialog v okne a po zavretí ho vráti na tlačidlo,
// ktoré okno otvorilo.
import { Suspense, lazy, useEffect, useRef, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import type { CustomerSeatingMap as MapaTyp } from "@/components/CustomerSeatingMap";

const CustomerSeatingMap = lazy(() =>
  import("@/components/CustomerSeatingMap").then((m) => ({ default: m.CustomerSeatingMap })),
);

type MapaProps = Omit<React.ComponentProps<typeof MapaTyp>, "plnaVyska" | "customerSeatMapMode">;

export type CenovaPolozka = { nazov: string; cena: string };

export function OknoVyberuMiest({
  open,
  onOpenChange,
  nazov,
  podnazov,
  mapa,
  ceny,
  zoznam,
  pocet,
  suma,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nazov: string;
  /** Dátum, čas a miesto konania. */
  podnazov: string;
  mapa: MapaProps;
  ceny: CenovaPolozka[];
  /** Zoznam vybraných miest (rovnaký ako v košíku). */
  zoznam: ReactNode;
  pocet: number;
  suma: string;
}) {
  const { t } = useI18n();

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

  const pokracovat = (
    <Button
      type="button"
      size="lg"
      disabled={pocet === 0}
      onClick={() => onOpenChange(false)}
      className="bg-gradient-flame text-primary-foreground shadow-glow"
    >
      {t("ui.pokracovat")}
    </Button>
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
          className="fixed inset-0 z-[70] flex flex-col bg-background outline-none md:inset-auto md:left-1/2 md:top-1/2 md:h-[90vh] md:w-[min(1280px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-2xl md:border md:border-border/60 md:shadow-2xl"
        >
          <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3 md:px-6 md:py-4">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="font-display text-lg font-semibold leading-tight md:text-xl">
                {nazov}
              </DialogPrimitive.Title>
              <p className="mt-0.5 text-sm text-muted-foreground">{podnazov}</p>
            </div>
            <DialogPrimitive.Close
              aria-label={t("ui.zavriet")}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-h-0 flex-1 p-2 md:p-4">
              <Suspense fallback={<div className="h-full rounded-xl bg-muted animate-pulse" />}>
                <CustomerSeatingMap {...mapa} customerSeatMapMode plnaVyska />
              </Suspense>
            </div>

            {/* Desktop: legenda cien, vybrané miesta, suma a Pokračovať vpravo. */}
            <aside className="hidden min-h-0 flex-col border-l border-border/60 md:flex">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
                {ceny.length > 0 && (
                  <section>
                    <h3 className="mb-2 text-sm font-semibold">{t("ui.ceny")}</h3>
                    <ul className="space-y-1.5 text-sm">
                      {ceny.map((c) => (
                        <li key={c.nazov} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 break-words text-muted-foreground">
                            {c.nazov}
                          </span>
                          <span className="shrink-0 font-semibold">{c.cena}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <section>
                  <h3 className="mb-2 text-sm font-semibold">
                    {t("ui.vybrane_miesta")} ({pocet})
                  </h3>
                  {pocet === 0 ? (
                    <p className="rounded-lg border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
                      {t("ui.klikni_na_volne_miesto")}
                    </p>
                  ) : (
                    zoznam
                  )}
                </section>
              </div>
              <div className="border-t border-border/60 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{t("ui.celkova_cena")}</span>
                  <span className="font-display text-2xl font-bold">{suma}</span>
                </div>
                <div className="grid">{pokracovat}</div>
              </div>
            </aside>
          </div>

          {/* Mobil: pevný panel dole s počtom miest, sumou a Pokračovať. */}
          <div className="flex items-center gap-3 border-t border-border/60 bg-background px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:hidden">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">{t("ui.vybrane_x", { pocet })}</div>
              <div className="font-display text-xl font-bold leading-tight">{suma}</div>
            </div>
            {pokracovat}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
