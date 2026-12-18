// Blokovanie miest na jeden termín — tá istá sála, na každý termín iný počet
// miest v predaji (napr. 330 a 400 z 500).
//
// Mapa je tá istá, akú vidí zákazník: predané a práve rezervované miesta sú
// sivé a nedajú sa kliknúť, zablokované sa ukazujú ako „vybrané“. Uloženie
// pošle len rozdiel oproti stavu v databáze; zablokovať sa dá len voľné
// miesto (rozhoduje databázová funkcia `zablokuj_miesta`).
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Lock, LockOpen } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLayout } from "@/hooks/use-layouts";
import { nacitajBlokovanieMiest, ulozBlokovanieMiest } from "@/lib/event-dates.functions";
import { kapacitaMapy, skupinyMiest, type SkupinaMiest } from "@/lib/miesta-saly";
import type { SeatInventoryRow } from "@/lib/ticketing-db";

const CustomerSeatingMap = lazy(() =>
  import("@/components/CustomerSeatingMap").then((m) => ({ default: m.CustomerSeatingMap })),
);

export function BlokovanieMiestDialog({
  eventDateId,
  nazov,
  onClose,
}: {
  eventDateId: string | null;
  nazov: string;
  onClose: () => void;
}) {
  const nacitaj = useServerFn(nacitajBlokovanieMiest);
  const uloz = useServerFn(ulozBlokovanieMiest);
  const qc = useQueryClient();
  const stav = useQuery({
    queryKey: ["blokovanie-miest", eventDateId],
    enabled: !!eventDateId,
    queryFn: () => nacitaj({ data: { event_date_id: eventDateId! } }),
  });
  const { data: layout, isLoading: layoutNacitava } = useLayout(
    stav.data?.venue_layout_id ?? undefined,
  );

  const [blok, setBlok] = useState<Set<string>>(new Set());
  const [ukladam, setUkladam] = useState(false);
  useEffect(() => {
    if (stav.data) setBlok(new Set(stav.data.zablokovane));
  }, [stav.data]);

  const obsadene = useMemo(() => new Set(stav.data?.obsadene ?? []), [stav.data]);
  const inventory = useMemo<SeatInventoryRow[]>(
    () =>
      [...obsadene].map((seat_id) => ({
        event_date_id: eventDateId ?? "",
        seat_id,
        status: "sold",
        price: 0,
      })),
    [obsadene, eventDateId],
  );
  const skupiny = useMemo(() => (layout ? skupinyMiest(layout.shapes) : []), [layout]);
  const kapacita = layout ? kapacitaMapy(layout.shapes) : 0;
  const povodne = useMemo(() => new Set(stav.data?.zablokovane ?? []), [stav.data]);
  const zmeny =
    [...blok].filter((id) => !povodne.has(id)).length +
    [...povodne].filter((id) => !blok.has(id)).length;

  const nastav = (miesta: string[], zablokovat: boolean) =>
    setBlok((prev) => {
      const next = new Set(prev);
      for (const id of miesta) {
        if (zablokovat) {
          if (!obsadene.has(id)) next.add(id);
        } else next.delete(id);
      }
      return next;
    });

  /** Plocha sa blokuje počtom: od konca, aby sa predávali nižšie miesta. */
  const nastavPocetPlochy = (sk: SkupinaMiest, pocet: number) =>
    setBlok((prev) => {
      const next = new Set(prev);
      for (const id of sk.miesta) next.delete(id);
      let zostava = Math.max(0, pocet);
      for (let i = sk.miesta.length - 1; i >= 0 && zostava > 0; i--) {
        const id = sk.miesta[i];
        if (obsadene.has(id)) continue;
        next.add(id);
        zostava--;
      }
      return next;
    });

  const ulozit = async () => {
    if (!eventDateId) return;
    setUkladam(true);
    try {
      const res = await uloz({
        data: {
          event_date_id: eventDateId,
          zablokovat: [...blok].filter((id) => !povodne.has(id)),
          odblokovat: [...povodne].filter((id) => !blok.has(id)),
        },
      });
      if (res.nezablokovane.length) {
        toast.warning(
          `${res.nezablokovane.length} miest sa nepodarilo zablokovať — medzitým ich niekto kúpil alebo práve drží v košíku.`,
        );
      } else {
        toast.success(
          `Uložené: zablokovaných ${res.zablokovane}, odblokovaných ${res.odblokovane}.`,
        );
      }
      await stav.refetch();
      qc.invalidateQueries({ queryKey: ["seat-availability", eventDateId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Uloženie zlyhalo");
    } finally {
      setUkladam(false);
    }
  };

  const nacitava = stav.isLoading || (!!stav.data?.venue_layout_id && layoutNacitava);

  return (
    <Dialog open={!!eventDateId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[min(1200px,96vw)] max-h-[94vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Blokovanie miest</DialogTitle>
          <DialogDescription>
            {nazov}. Zablokované miesto sa na tomto termíne nepredá na webe ani v pokladni. Ostatné
            termíny sa nemenia.
          </DialogDescription>
        </DialogHeader>

        {nacitava ? (
          <div className="flex items-center gap-2 py-16 justify-center text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Načítavam sálu…
          </div>
        ) : stav.error ? (
          <p className="text-sm text-destructive">{(stav.error as Error).message}</p>
        ) : !layout ? (
          <p className="text-sm text-muted-foreground">
            Podujatie nemá priradenú sálu s miestami, nie je čo blokovať.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="min-w-0">
              <Suspense fallback={<div className="h-[520px] rounded-xl bg-muted animate-pulse" />}>
                <CustomerSeatingMap
                  layout={layout}
                  basePrice={0}
                  vipPrice={0}
                  inventory={inventory}
                  selected={[...blok]}
                  onToggle={(s) => nastav([s.seat_id], !blok.has(s.seat_id))}
                  popisVybranych="Zablokované"
                />
              </Suspense>
              <p className="mt-2 text-xs text-muted-foreground">
                Klik na miesto ho zablokuje alebo uvoľní. Klik na plochu zablokuje jedno jej miesto
                — počet na ploche nastavíš vpravo.
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div className="rounded-lg border border-border/60 p-3 space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Miest v sále</span>
                  <span className="tabular-nums font-medium">{kapacita}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Zablokované</span>
                  <span className="tabular-nums font-medium">{blok.size}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Predané a rezervované</span>
                  <span className="tabular-nums font-medium">{obsadene.size}</span>
                </div>
                <div className="flex justify-between border-t border-border/40 pt-1 mt-1">
                  <span className="font-medium">V predaji</span>
                  <span className="tabular-nums font-semibold">
                    {Math.max(0, kapacita - blok.size)} z {kapacita}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() =>
                    nastav(
                      skupiny.flatMap((s) => s.miesta),
                      true,
                    )
                  }
                >
                  <Lock className="size-3.5 mr-1" /> Všetko voľné
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setBlok(new Set())}
                >
                  <LockOpen className="size-3.5 mr-1" /> Uvoľniť všetko
                </Button>
              </div>

              <div className="max-h-[440px] overflow-y-auto space-y-2 pr-1">
                {skupiny.map((sk) => {
                  const zabl = sk.miesta.filter((id) => blok.has(id)).length;
                  return (
                    <div key={sk.id} className="rounded-lg border border-border/60 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{sk.nazov}</div>
                          <div className="text-xs text-muted-foreground">
                            zablokované {zabl} z {sk.miesta.length}
                            {sk.plocha ? " · plocha" : ""}
                          </div>
                        </div>
                        {!sk.plocha && (
                          <div className="flex gap-1 shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="Zablokovať celý blok"
                              onClick={() => nastav(sk.miesta, true)}
                            >
                              <Lock className="size-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="Uvoľniť celý blok"
                              onClick={() => nastav(sk.miesta, false)}
                            >
                              <LockOpen className="size-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                      {sk.plocha && (
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span className="text-muted-foreground">Zablokovať miest</span>
                          <Input
                            type="number"
                            min={0}
                            max={sk.miesta.length}
                            value={zabl}
                            onChange={(e) => nastavPocetPlochy(sk, Number(e.target.value) || 0)}
                            className="h-7 w-24"
                          />
                        </div>
                      )}
                      {sk.rady.length > 1 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {sk.rady.map((rad) => {
                            const vsetky = rad.miesta.every(
                              (id) => blok.has(id) || obsadene.has(id),
                            );
                            const niektore = rad.miesta.some((id) => blok.has(id));
                            return (
                              <button
                                key={rad.nazov}
                                type="button"
                                onClick={() => nastav(rad.miesta, !vsetky)}
                                title={vsetky ? "Uvoľniť rad" : "Zablokovať rad"}
                                className={`rounded px-1.5 py-0.5 text-[11px] border ${
                                  vsetky && niektore
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : niektore
                                      ? "border-primary/60 bg-primary/10"
                                      : "border-border/60 hover:border-primary/50"
                                }`}
                              >
                                {rad.nazov.replace(/^Rad /, "")}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Zavrieť
          </Button>
          <Button onClick={ulozit} disabled={ukladam || zmeny === 0 || !layout}>
            {ukladam && <Loader2 className="size-4 mr-2 animate-spin" />}
            Uložiť{zmeny ? ` (${zmeny} zmien)` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
