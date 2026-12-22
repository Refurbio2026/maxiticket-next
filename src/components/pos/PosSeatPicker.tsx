import { lazy, Suspense, useMemo } from "react";
import { jePredajnaPlocha, kapacitaMapy } from "@/lib/miesta-saly";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLayout } from "@/hooks/use-layouts";
import type { HallLayout } from "@/lib/layout-types";
import type { SeatInventoryRow } from "@/lib/ticketing-db";
import { getSeatAvailability } from "@/lib/event-dates.functions";
import { listEventZonePrices } from "@/lib/price-categories.functions";
import type { CustomerSeat } from "@/components/CustomerSeatingMap";
import { useI18n } from "@/hooks/use-i18n";

// Konva je ťažká — načíta sa len pri podujatí, ktoré má sálu.
const CustomerSeatingMap = lazy(() =>
  import("@/components/CustomerSeatingMap").then((m) => ({ default: m.CustomerSeatingMap })),
);

export type PosSeat = CustomerSeat;

function maSedadla(layout?: HallLayout | null): layout is HallLayout {
  return !!layout?.shapes.some((s) => (s.kind === "seats" && !s.blocked) || jePredajnaPlocha(s));
}

/** Či podujatie predáva miesta z mapy sály (rovnaké pravidlo ako web, bez náhradnej sály). */
export function usePosLayout(event?: {
  venue_layout_id?: string | null;
  sale_type?: string | null;
}) {
  const layoutId =
    event && event.sale_type !== "standing" ? (event.venue_layout_id ?? undefined) : undefined;
  const { data, isLoading } = useLayout(layoutId);
  return { layout: maSedadla(data) ? data : null, isLoading: !!layoutId && isLoading };
}

/**
 * Mapa sály v pokladni. Pokladník vidí obsadené miesta (predané aj práve
 * držané webom) a klikom pridá sedadlo do košíka. Sedadlo sa tu nedrží —
 * záväzne ho rezervuje `createPosSale` cez `reserve_seats`; keď ho medzitým
 * kúpi web, predaj skončí hláškou a mapa sa obnoví.
 *
 * Ceny zobrazuje rovnako ako web (zóna → VIP → základ), účtuje ich server.
 */
export function PosSeatPicker({
  eventId,
  eventDateId,
  layout,
  basePrice,
  vipPrice,
  selected,
  onToggle,
}: {
  eventId: string;
  eventDateId: string;
  layout: HallLayout;
  basePrice: number;
  vipPrice: number;
  selected: PosSeat[];
  onToggle: (seat: PosSeat) => void;
}) {
  const { t: tr } = useI18n();
  const fetchZonePrices = useServerFn(listEventZonePrices);
  const zonePricesQuery = useQuery({
    queryKey: ["event-zone-prices", eventId],
    queryFn: () => fetchZonePrices({ data: { event_id: eventId } }),
  });
  const zonePrices = useMemo(() => {
    const map: Record<string, number> = {};
    for (const z of zonePricesQuery.data ?? []) map[z.name.toLowerCase()] = z.price;
    return map;
  }, [zonePricesQuery.data]);

  const fetchAvailability = useServerFn(getSeatAvailability);
  const availability = useQuery({
    queryKey: ["seat-availability", eventDateId],
    refetchInterval: 5_000,
    queryFn: () => fetchAvailability({ data: { event_date_id: eventDateId } }),
  });

  const vybrane = useMemo(() => new Set(selected.map((s) => s.seat_id)), [selected]);
  const inventory = useMemo<SeatInventoryRow[]>(
    () =>
      (availability.data?.taken ?? []).map((t) => ({
        event_date_id: eventDateId,
        seat_id: t.seat_id,
        status: t.status,
        price: 0,
      })),
    [availability.data, eventDateId],
  );

  const kapacita = kapacitaMapy(layout.shapes);
  const obsadene = inventory.length;

  return (
    <Card className="p-5 bg-card/60 border-border/50">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">
          {tr("ui.sala_x", { name: layout.name })}
        </div>
        <div className="flex gap-2">
          <Badge variant="outline">
            {tr("ui.volne_x_x", { obsadene: Math.max(0, kapacita - obsadene), kapacita: kapacita })}
          </Badge>
          {vybrane.size > 0 && <Badge>{tr("ui.vybrane_x", { size: vybrane.size })}</Badge>}
        </div>
      </div>
      <Suspense fallback={<div className="h-[520px] rounded-xl bg-muted animate-pulse" />}>
        <CustomerSeatingMap
          layout={layout}
          basePrice={basePrice}
          vipPrice={vipPrice}
          zonePrices={zonePrices}
          inventory={inventory.filter((r) => !vybrane.has(r.seat_id))}
          selected={[...vybrane]}
          onToggle={onToggle}
          customerSeatMapMode
        />
      </Suspense>
    </Card>
  );
}
