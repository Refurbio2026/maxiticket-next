// Katalóg podujatí z databázy (fáza 2 — nahrádza synchronné getEvents()
// z local-db). Dáta ťaháme cez server funkcie, cache rieši TanStack Query.
//
// MIGRAČNÁ POZNÁMKA: pôvodné volania boli synchronné a prekresľovali sa cez
// window event `EVENTS_EVENT`. Tu to nahrádza invalidácia query cache —
// po zápise zavolaj `useInvalidateEvents()`.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listEvents,
  listMyEvents,
  getEventById,
  getMyEventById,
  upsertEvent,
  deleteEvent,
  type EventRecord,
  type EventInputData,
} from "@/lib/events.functions";
import { useAuth } from "@/hooks/use-auth";
import { useSubdomena } from "@/hooks/use-subdomena";

export type { EventRecord };

const KEY = ["events"] as const;

/**
 * Zoznam podujatí. Predvolene len publikované (verejný katalóg).
 * `scope: "mine"` vráti podujatia prihláseného organizátora vrátane konceptov,
 * adminovi všetky.
 */
export function useEvents(opts?: {
  scope?: "public" | "mine" | "all";
  /** Prvé podujatia z loadera routy (HTML zo servera), kým nepríde plný zoznam. */
  pociatocne?: EventRecord[];
}) {
  const scope = opts?.scope ?? "public";
  const { user } = useAuth();
  const fn = useServerFn(listEvents);
  const fnMoje = useServerFn(listMyEvents);
  // Na subdoméne organizátora je verejný katalóg zúžený na jeho podujatia.
  // Čaká sa, kým je kontext známy — inak by na `bbd.eticketo.eu` najprv blikol
  // celý katalóg a až potom sa zúžil. Neznáma subdoména sa chová ako hlavná
  // adresa, nie ako prázdny obchod.
  const subdomena = useSubdomena();
  const organizerZoSubdomeny = subdomena.data?.organizer_id ?? null;

  return useQuery({
    queryKey: [...KEY, scope, user?.id ?? null, user?.role ?? null, organizerZoSubdomeny],
    enabled: scope === "public" ? !subdomena.isLoading : !!user,
    placeholderData: scope === "public" ? opts?.pociatocne : undefined,
    queryFn: async (): Promise<EventRecord[]> => {
      if (scope === "public") {
        return fn({
          data: organizerZoSubdomeny ? { organizer_id: organizerZoSubdomeny } : {},
        });
      }
      // Server sám rozhodne: admin dostane všetky, organizátor svoje.
      return fnMoje({ data: { status: "all" } });
    },
  });
}

/** Detail jedného podujatia. Koncept uvidí len vlastník alebo admin. */
export function useEvent(id: string | undefined, pociatocne?: EventRecord | null) {
  const { user } = useAuth();
  const fn = useServerFn(getEventById);
  const fnMoje = useServerFn(getMyEventById);

  return useQuery({
    queryKey: [...KEY, "detail", id ?? null, user?.id ?? null],
    enabled: !!id,
    // Prihlásený (organizátor, admin) môže vidieť aj koncept — divák sa
    // určí na serveri z prihlásenia, nie z id poslaného klientom.
    queryFn: async (): Promise<EventRecord | null> =>
      user ? fnMoje({ data: { id: id! } }) : fn({ data: { id: id! } }),
    // Podujatie z loadera routy (SSR) — obsah detailu je tak už v HTML zo
    // servera (vyhľadávače, náhľady) a prehliadač ho len obnoví.
    placeholderData: pociatocne ?? undefined,
  });
}

/**
 * Prevedie záznam z databázy späť na vstup pre `upsertEvent`. Použi pri
 * čiastočnej úprave (napr. len zmena stavu), aby sa ostatné polia neprepísali.
 */
export function toEventInput(e: EventRecord, patch?: Partial<EventInputData>): EventInputData {
  return {
    id: e.id,
    title: e.title,
    category: e.category,
    event_date: e.event_date,
    event_time: e.event_time,
    venue: e.venue,
    city: e.city,
    address: e.address ?? null,
    description: e.description ?? null,
    image_url: e.image_url ?? null,
    // Bez týchto troch polí by zverejnenie / stiahnutie podujatia tlačidlom
    // v zozname vymazalo sadzbu DPH, strop na osobu aj odkaz na FB udalosť —
    // `upsertEvent` zapisuje chýbajúce pole ako NULL.
    vat_rate: e.vat_rate,
    currency: (e.currency || "EUR") as "EUR" | "CZK",
    country: e.country || "SK",
    permanentka: !!e.permanentka,
    menne_vstupenky: !!e.menne_vstupenky,
    max_tickets_per_person: e.max_tickets_per_person,
    facebook_event_url: e.facebook_event_url,
    media_links: e.media_links ?? [],
    gallery: e.gallery ?? [],
    slug: e.slug ?? null,
    // Zrušenie sa robí vlastnou akciou, nie uložením formulára — späť do
    // predaja sa podujatie vracia publikovaním.
    status: e.status === "cancelled" ? "draft" : e.status,
    sale_type: e.sale_type ?? "standing",
    venue_id: e.venue_id ?? null,
    venue_layout_id: e.venue_layout_id ?? null,
    group_id: e.group_id ?? null,
    base_price: e.base_price ?? null,
    total_tickets: e.total_tickets ?? null,
    vip_price: e.vip_price ?? null,
    tickets: e.tickets,
    ...patch,
  };
}

/** Po zápise znovu natiahne všetky zoznamy aj detaily podujatí. */
export function useInvalidateEvents() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useUpsertEvent() {
  const fn = useServerFn(upsertEvent);
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (data: EventInputData) => fn({ data }),
    onSuccess: invalidate,
  });
}

export function useDeleteEvent() {
  const fn = useServerFn(deleteEvent);
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: invalidate,
  });
}
