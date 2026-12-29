// Formulár podujatia zdieľaný adminom a organizátorom.
//
// Organizátor mal dovtedy len zakladanie (organizer.events.new) a raz vytvorené
// podujatie už nevedel opraviť — chýbajúci typ predaja, sálu ani ceny zón si
// nemal kde doplniť. Tento dialóg je ten istý formulár ako v adminovi; režim
// `organizer` z neho len uberá to, na čo organizátor nemá právo ani stránku:
// výber vlastníka a odkazy do administrácie.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ImageIcon, Loader2, Plus, Trash2, Upload } from "lucide-react";

import { type SaleType } from "@/lib/local-db";
import { useI18n } from "@/hooks/use-i18n";
import { useKopirujSalu, useLayouts } from "@/hooks/use-layouts";
import { VyberSHladanim } from "@/components/common/VyberSHladanim";
import { OdkazyEditor } from "@/components/events/OdkazyPodujatia";
import type { OdkazPodujatia } from "@/lib/odkazy-podujatia";
import { useUpsertEvent, type EventRecord } from "@/hooks/use-events";
import { MENY_PODUJATIA, NAZOV_MENY, type MenaPodujatia } from "@/lib/meny";
import { listVenues } from "@/lib/venues.functions";
import { listOrganizers } from "@/lib/events.functions";
import { POVOLENE_SADZBY, POPIS_SADZIEB } from "@/lib/dph";
import { listEventCategories } from "@/lib/event-categories.functions";
import { listEventGroups } from "@/lib/event-groups.functions";
import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import {
  listPriceCategories,
  listLayoutZones,
  listEventZonePrices,
  setEventZonePrices,
} from "@/lib/price-categories.functions";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { GaleriaEditor } from "@/components/events/GaleriaPodujatia";
import { SLUG_PODUJATIA, slugZTextu } from "@/lib/adresa-podujatia";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Riadok v editore typov vstupeniek. Čísla držíme ako text, nech sa dá pole vyprázdniť. */
export type TicketRow = {
  id?: string;
  name: string;
  price: string;
  quantity: string;
  /** Cenová vlna — `datetime-local` v čase prehliadača; prázdne = bez obmedzenia. */
  sale_from?: string;
  sale_to?: string;
  /**
   * „price“ = pevná cena, „pct“ = zľava v % z ceny sedadla / základnej ceny,
   * „suma“ = zľava o pevnú sumu (napr. −3 €) z tej istej ceny.
   */
  zlava?: "price" | "pct" | "suma";
  discount_pct?: string;
  discount_amount?: string;
  for_seats?: boolean;
  /** Dynamická cena: poradie vlny podľa predaja; prázdne = mimo radu. */
  poradie_vlny?: string;
};

/** ISO → hodnota pre `<input type="datetime-local">` v miestnom čase. */
function doVstupu(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Hodnota z `datetime-local` → ISO s časovou zónou, prázdne → null. */
function zVstupu(v: string | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export type EventFormState = {
  /** Prázdne = zakladá sa nové podujatie. */
  id?: string;
  title: string;
  category: string;
  /** Žáner (voľný text); prázdne = nevyplnený. */
  genre: string;
  /** Prázdne = predvolená sadzba platformy. */
  vat_rate: string;
  currency: string;
  permanentka: boolean;
  menne_vstupenky: boolean;
  /** Prázdne = bez vlastného stropu. */
  max_per_person: string;
  /** Odkaz na Facebook udalosť; prázdne = žiadna. */
  facebook_event_url: string;
  /** Textová adresa `/podujatia/<slug>`; prázdne = vytvorí ju databáza z názvu. */
  slug: string;
  /** Video, sociálne siete a ďalšie odkazy; prázdne riadky sa pri uložení zahodia. */
  media_links: OdkazPodujatia[];
  gallery: string[];
  group_id: string;
  /** Za koho admin podujatie zakladá; prázdne = za seba. */
  organizer_id: string;
  event_date: string;
  event_time: string;
  venue_id: string;
  /** Miesto nie je v číselníku — názov a mesto sa píšu ručne. */
  venue_manual: boolean;
  venue: string;
  city: string;
  description: string;
  image_url: string;
  status: "draft" | "published";
  sale_type: SaleType;
  venue_layout_id: string;
  base_price: string;
  vip_price: string;
  total_tickets: string;
  tickets: TicketRow[];
  /**
   * Cena zóny sály; kľúč je názov zóny malými písmenami (tak ho nesie
   * rozloženie), prázdny reťazec = zóna sa neúčtuje zvlášť.
   */
  zone_prices: Record<string, string>;
  /** Koľko termínov podujatie má — riadi, či sa dátum vo formulári vôbec uloží. */
  date_count: number;
};

/** Musí sedieť s bucketom `event-images` a s `pripravNahratieObrazka`. */
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Hodnota pre „miesto nie je v číselníku" — Select neznesie prázdny string. */
const CUSTOM_VENUE = "__custom__";
/** Hodnota pre „podujatie zakladám sám za seba". */
const OWN_ACCOUNT = "__me__";

// Predvolený stav nového podujatia. Admin zakladá najmä sály so sedením a
// publikuje rovno; organizátor mal doteraz vlastný formulár bez typu predaja
// (server ho ukladal ako státie) a s konceptom, aby si podujatie nezverejnil
// omylom — to mu tu ostáva.
const NAVRHY_ZANROV = [
  "Rock",
  "Metal",
  "Pop",
  "Jazz",
  "Blues",
  "Folk",
  "Country",
  "Hip-hop",
  "Elektronická hudba",
  "Klasická hudba",
  "Dychovka",
  "Činohra",
  "Komédia",
  "Muzikál",
  "Opera",
  "Balet",
  "Detské",
  "Bábkové divadlo",
  "Stand-up",
];

const blankEventForm = (mode: "admin" | "organizer"): EventFormState => ({
  title: "",
  category: "Koncert",
  genre: "",
  vat_rate: "",
  currency: "EUR",
  permanentka: false,
  menne_vstupenky: false,
  max_per_person: "",
  facebook_event_url: "",
  slug: "",
  media_links: [],
  gallery: [],
  group_id: "",
  organizer_id: OWN_ACCOUNT,
  event_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  event_time: "19:00",
  venue_id: "",
  venue_manual: false,
  venue: "",
  city: "",
  description: "",
  image_url: "",
  status: mode === "admin" ? "published" : "draft",
  sale_type: mode === "admin" ? "seating_map" : "standing",
  venue_layout_id: "",
  base_price: "25",
  vip_price: "55",
  total_tickets: "100",
  tickets: [{ name: "Štandard", price: "25", quantity: "100" }],
  zone_prices: {},
  date_count: 0,
});

/** Naplní formulár existujúcim podujatím. */
function eventToForm(e: EventRecord): EventFormState {
  return {
    id: e.id,
    title: e.title,
    category: e.category,
    genre: e.genre ?? "",
    vat_rate: e.vat_rate != null ? String(e.vat_rate) : "",
    currency: e.currency || "EUR",
    permanentka: !!e.permanentka,
    menne_vstupenky: !!e.menne_vstupenky,
    max_per_person: e.max_tickets_per_person != null ? String(e.max_tickets_per_person) : "",
    facebook_event_url: e.facebook_event_url ?? "",
    slug: e.slug ?? "",
    media_links: e.media_links ?? [],
    gallery: e.gallery ?? [],
    group_id: e.group_id ?? "",
    organizer_id: e.organizer_id,
    event_date: e.event_date,
    event_time: (e.event_time || "").slice(0, 5),
    venue_id: e.venue_id ?? "",
    // Bez väzby na číselník sa názov aj mesto píšu ručne — inak by ich uloženie
    // prepísalo prázdnymi hodnotami.
    venue_manual: !e.venue_id,
    venue: e.venue ?? "",
    city: e.city ?? "",
    description: e.description ?? "",
    image_url: e.image_url ?? "",
    // Zrušené podujatie sa vo formulári needituje ako stav; zrušenie sa
    // robí vlastnou akciou a späť sa vracia publikovaním.
    status: e.status === "cancelled" ? "draft" : e.status,
    sale_type: (e.sale_type ?? "standing") as SaleType,
    venue_layout_id: e.venue_layout_id ?? "",
    base_price: e.base_price != null ? String(e.base_price) : "0",
    vip_price: e.vip_price != null ? String(e.vip_price) : "0",
    total_tickets: e.total_tickets != null ? String(e.total_tickets) : "0",
    tickets: (e.tickets ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      price: String(t.price),
      quantity: String(t.quantity),
      sale_from: doVstupu(t.sale_from),
      sale_to: doVstupu(t.sale_to),
      zlava: t.discount_pct ? "pct" : t.discount_amount ? "suma" : "price",
      discount_pct: t.discount_pct ? String(t.discount_pct) : "",
      discount_amount: t.discount_amount ? String(t.discount_amount) : "",
      for_seats: !!t.for_seats,
      poradie_vlny: t.poradie_vlny != null ? String(t.poradie_vlny) : "",
    })),
    zone_prices: {},
    date_count: e.dates?.length ?? 0,
  };
}

export type EventFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = zakladá sa nové podujatie. */
  event: EventRecord | null;
  /** `organizer` skryje výber vlastníka a odkazy do administrácie. */
  mode: "admin" | "organizer";
  onSaved?: (id: string) => void;
};

export function EventFormDialog({
  open,
  onOpenChange,
  event,
  mode,
  onSaved,
}: EventFormDialogProps) {
  const { t: tr } = useI18n();
  const { t } = useI18n();
  const isAdmin = mode === "admin";
  const upsert = useUpsertEvent();
  const { data: layouts = [] } = useLayouts();
  const kopiruSalu = useKopirujSalu();

  const fetchVenues = useServerFn(listVenues);
  const { data: venues = [] } = useQuery({
    queryKey: ["venues"],
    queryFn: () => fetchVenues({ data: undefined as never }),
  });
  // Kategórie sú číselník v databáze — spravujú sa v Dáta → Kategórie podujatí.
  const fetchCategories = useServerFn(listEventCategories);
  const { data: categories = [] } = useQuery({
    queryKey: ["event-categories", "active"],
    queryFn: () => fetchCategories({ data: { only_active: true } }),
  });
  // Skupiny (série) sú číselník v databáze — spravujú sa v Dáta → Skupiny podujatí.
  const fetchGroups = useServerFn(listEventGroups);
  const { data: groups = [] } = useQuery({
    queryKey: ["event-groups", "active"],
    queryFn: () => fetchGroups({ data: { only_active: true } }),
  });
  // Cenové zóny; cenu dostávajú až tu, v konkrétnom podujatí.
  //
  // Prednosť majú zóny vybranej sály — rozloženie si názov zóny nesie v tvaroch
  // a ocenenie ho podľa názvu aj hľadá. Platformový číselník je len záloha pre
  // sály, ktoré zóny nemajú rozkreslené.
  const fetchZones = useServerFn(listPriceCategories);
  const { data: catalogZones = [] } = useQuery({
    queryKey: ["price-categories", "active"],
    queryFn: () => fetchZones({ data: { only_active: true } }),
  });
  const fetchLayoutZones = useServerFn(listLayoutZones);
  const fetchZonePrices = useServerFn(listEventZonePrices);
  const saveZonePrices = useServerFn(setEventZonePrices);
  // Zoznam organizátorov smie čítať len admin — organizátorovi by server
  // odpovedal chybou, tak sa naň vôbec nepýtame.
  const fetchOrganizers = useServerFn(listOrganizers);
  const { data: organizers = [] } = useQuery({
    queryKey: ["organizers"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
    enabled: isAdmin,
  });

  const [form, setForm] = useState<EventFormState>(() => blankEventForm(mode));
  const { data: layoutZones = [] } = useQuery({
    queryKey: ["layout-zones", form.venue_layout_id],
    queryFn: () => fetchLayoutZones({ data: { layout_id: form.venue_layout_id } }),
    enabled: open && form.sale_type === "seating_map" && !!form.venue_layout_id,
  });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pripravObrazok = useServerFn(pripravNahratieObrazka);

  // Súbor ide priamo do úložiska — cez server by ho nginx nad 1 MB odmietol.
  const onPickImage = async (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return toast.error(t("eventForm.imageBadType"));
    if (file.size > MAX_IMAGE_BYTES) return toast.error(t("eventForm.imageTooLarge"));
    setUploading(true);
    try {
      const url = await nahrajObrazok(pripravObrazok, file);
      setForm((f) => ({ ...f, image_url: url }));
      toast.success(t("eventForm.imageUploaded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("eventForm.imageFailed"));
    } finally {
      setUploading(false);
      // Nech sa dá ten istý súbor vybrať znova, keď nahrávanie zlyhá.
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // Formulár sa napĺňa pri otvorení. Zámerne visí na `event?.id`, nie na celom
  // zázname — inak by refetch zoznamu prepísal rozpísané zmeny.
  const eventId = event?.id ?? null;
  useEffect(() => {
    if (!open) return;
    if (!event) {
      const fresh = blankEventForm(mode);
      if (layouts.length > 0) fresh.venue_layout_id = layouts[0].id;
      setForm(fresh);
      return;
    }
    setForm(eventToForm(event));
    let cancelled = false;
    fetchZonePrices({ data: { event_id: event.id } })
      .then((prices) => {
        if (cancelled) return;
        setForm((f) =>
          f.id === event.id
            ? {
                ...f,
                zone_prices: Object.fromEntries(
                  prices.map((p) => [p.name.trim().toLowerCase(), String(p.price)]),
                ),
              }
            : f,
        );
      })
      .catch(() => {
        /* ceny zón sú doplnok — bez nich sa formulár stále dá uložiť */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eventId]);

  // Zóny, ktoré má formulár ponúknuť: čo je rozkreslené v sále, plus čo už na
  // podujatí cenu má (aby sa uložením ticho nezmazalo), plus číselník ako
  // záloha pre sály bez zón.
  const zoneOptions = useMemo(() => {
    const out = new Map<string, { key: string; name: string; color?: string; seats?: number }>();
    const add = (name: string, color?: string, seats?: number) => {
      const key = name.trim().toLowerCase();
      if (!key || out.has(key)) return;
      out.set(key, { key, name: name.trim(), color, seats });
    };
    for (const z of layoutZones) add(z.name, z.color, z.seats);
    if (out.size === 0) for (const z of catalogZones) add(z.name, z.color);
    for (const key of Object.keys(form.zone_prices)) add(key);
    return [...out.values()];
  }, [layoutZones, catalogZones, form.zone_prices]);

  const editing = !!form.id;

  const setTicket = (index: number, patch: Partial<TicketRow>) =>
    setForm((f) => ({
      ...f,
      tickets: f.tickets.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }));
  const addTicket = () =>
    setForm((f) => ({ ...f, tickets: [...f.tickets, { name: "", price: "0", quantity: "0" }] }));
  const removeTicket = (index: number) =>
    setForm((f) => ({ ...f, tickets: f.tickets.filter((_, i) => i !== index) }));

  const submit = async () => {
    if (!form.title.trim()) return toast.error(t("eventForm.errName"));
    if (!form.venue_id && (!form.venue.trim() || !form.city.trim())) {
      return toast.error(t("eventForm.errVenue"));
    }
    if (form.sale_type === "seating_map" && !form.venue_layout_id) {
      return toast.error(t("eventForm.errLayout"));
    }
    if (form.tickets.some((x) => !x.name.trim())) {
      return toast.error(t("eventForm.errTicketName"));
    }
    try {
      const saved = await upsert.mutateAsync({
        id: form.id,
        // `organizer_id` rešpektuje server len adminovi; prázdne = podujatie
        // ostane tomu, komu patrí (resp. pri zakladaní prihlásenému).
        organizer_id: isAdmin && form.organizer_id !== OWN_ACCOUNT ? form.organizer_id : undefined,
        title: form.title.trim(),
        category: form.category,
        genre: form.genre.trim() || null,
        vat_rate: form.vat_rate.trim() === "" ? null : Number(form.vat_rate),
        currency: form.currency as MenaPodujatia,
        permanentka: form.permanentka,
        menne_vstupenky: form.menne_vstupenky,
        max_tickets_per_person:
          form.max_per_person.trim() === "" ? null : Number(form.max_per_person),
        facebook_event_url: form.facebook_event_url.trim() || null,
        slug: form.slug.trim() || null,
        media_links: form.media_links.filter((o) => o.url.trim()),
        gallery: form.gallery,
        group_id: form.group_id || null,
        event_date: form.event_date,
        event_time: form.event_time,
        venue_id: form.venue_id || null,
        venue: form.venue.trim(),
        city: form.city.trim(),
        description: form.description.trim() || null,
        image_url: form.image_url.trim() || null,
        status: form.status,
        sale_type: form.sale_type,
        venue_layout_id: form.sale_type === "seating_map" ? form.venue_layout_id : null,
        base_price: Number(form.base_price) || 0,
        vip_price: Number(form.vip_price) || 0,
        total_tickets: Number(form.total_tickets) || 0,
        // Zoznam typov je úplný: čo tu nie je, server zmaže. Preto sa pri
        // úprave posielajú aj s `id` — bez neho by sa predané typy zahodili.
        tickets: form.tickets.map((x) => ({
          id: x.id,
          name: x.name.trim(),
          // Pri zľave sa pevná cena nepoužíva; stĺpec je povinný, tak 0.
          price: x.zlava === "pct" || x.zlava === "suma" ? 0 : Number(x.price) || 0,
          quantity: Number(x.quantity) || 0,
          sale_from: zVstupu(x.sale_from),
          sale_to: zVstupu(x.sale_to),
          discount_pct: x.zlava === "pct" ? Number(x.discount_pct) || null : null,
          discount_amount: x.zlava === "suma" ? Number(x.discount_amount) || null : null,
          for_seats: !!x.for_seats,
          poradie_vlny: Number(x.poradie_vlny) >= 1 ? Math.floor(Number(x.poradie_vlny)) : null,
        })),
      });
      // Ceny zón sa ukladajú zvlášť — potrebujú id podujatia, ktoré pri
      // zakladaní vzniká až teraz.
      const zoneName = new Map(zoneOptions.map((z) => [z.key, z.name]));
      const zonePrices = Object.entries(form.zone_prices)
        .filter(([, v]) => v.trim() !== "")
        .map(([key, v]) => ({ name: zoneName.get(key) ?? key, price: Number(v) || 0 }));
      if (zonePrices.length > 0 || editing) {
        await saveZonePrices({ data: { event_id: saved.id, prices: zonePrices } });
      }

      onOpenChange(false);
      toast.success(editing ? t("eventForm.toastSaved") : t("eventForm.toastCreated"));
      onSaved?.(saved.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("eventForm.toastFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? t("eventForm.titleEdit") : t("eventForm.titleNew")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
          <Field label={t("eventForm.name")} className="sm:col-span-2">
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label={t("eventForm.category")}>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
                {/* Kategória zrušená v číselníku by inak z formulára zmizla
                    a uloženie by ju podujatiu ticho prepísalo. */}
                {form.category && !categories.some((c) => c.name === form.category) && (
                  <SelectItem value={form.category}>{form.category}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </Field>
          <Field label={tr("ui.zaner")}>
            <Input
              list="zanre-podujatia"
              value={form.genre}
              maxLength={120}
              placeholder={tr("ui.zaner_napr_rock_pop_detske")}
              onChange={(e) => setForm({ ...form, genre: e.target.value })}
            />
            {/* Len návrhy, aby sa ten istý žáner nepísal zakaždým inak —
                Meta katalóg z neho skladá produktové skupiny. */}
            <datalist id="zanre-podujatia">
              {NAVRHY_ZANROV.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </Field>
          <Field label={tr("ui.sadzba_dph")}>
            <Select
              value={form.vat_rate === "" ? "default" : form.vat_rate}
              onValueChange={(v) => setForm({ ...form, vat_rate: v === "default" ? "" : v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">{tr("ui.predvolena_sadzba_platformy")}</SelectItem>
                {POVOLENE_SADZBY.map((s) => (
                  <SelectItem key={s} value={String(s)}>
                    {s} % — {POPIS_SADZIEB[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              {tr("ui.vstup_na_divadlo_do_muzea_ci_na_sportove_pod")}
            </p>
          </Field>
          <Field label="Mena">
            <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MENY_PODUJATIA.map((m) => (
                  <SelectItem key={m} value={m}>
                    {NAZOV_MENY[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              Ceny vstupeniek zadávate v tejto mene. Po prvej objednávke sa mena nedá zmeniť.
            </p>
          </Field>
          <Field label={tr("ui.limit_vstupeniek_na_osobu")}>
            <Input
              type="number"
              min={1}
              value={form.max_per_person}
              onChange={(e) => setForm({ ...form, max_per_person: e.target.value })}
              placeholder={tr("ui.bez_vlastneho_stropu")}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              {tr("ui.kolko_vstupeniek_smie_jedna_e_mailova_adresa")}
            </p>
          </Field>
          <Field label={t("eventForm.facebookEvent")}>
            <Input
              type="url"
              value={form.facebook_event_url}
              onChange={(e) => setForm({ ...form, facebook_event_url: e.target.value })}
              placeholder="https://www.facebook.com/events/…"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              {t("eventForm.facebookEventHint")}
            </p>
          </Field>
          <Field label={tr("ui.adresa_podujatia_url")} className="sm:col-span-2">
            <div className="flex items-stretch overflow-hidden rounded-md border border-input focus-within:ring-2 focus-within:ring-ring">
              <span className="flex items-center bg-muted px-3 text-xs text-muted-foreground whitespace-nowrap">
                {tr("ui.eticketo_eu_podujatia")}
              </span>
              <input
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm outline-none"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                onBlur={() => form.slug.trim() && setForm({ ...form, slug: slugZTextu(form.slug) })}
                placeholder={
                  slugZTextu(`${form.title} ${form.city}`) ||
                  tr("ui.vytvori_sa_automaticky_z_nazvu")
                }
                aria-invalid={!!form.slug.trim() && !SLUG_PODUJATIA.test(form.slug.trim())}
              />
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {editing
                ? tr("ui.zmena_adresy_je_bezpecna_stara_adresa_presme")
                : tr("ui.nechaj_prazdne_a_adresa_sa_vytvori_sama_z_na")}
            </p>
          </Field>
          <Field label={tr("ui.video_a_odkazy")} className="sm:col-span-2">
            <OdkazyEditor
              odkazy={form.media_links}
              onChange={(media_links) => setForm({ ...form, media_links })}
            />
          </Field>
          <Field label={t("eventForm.gallery")} className="sm:col-span-2">
            <GaleriaEditor
              obrazky={form.gallery}
              onChange={(gallery) => setForm((f) => ({ ...f, gallery }))}
            />
            <p className="text-[11px] text-muted-foreground mt-1">{t("eventForm.galleryHint")}</p>
          </Field>
          <Field label={t("eventForm.group")}>
            <Select
              value={form.group_id || "none"}
              onValueChange={(v) =>
                setForm({
                  ...form,
                  group_id: v === "none" ? "" : v,
                  permanentka: v === "none" ? false : form.permanentka,
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("eventForm.groupNone")}</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="mt-2 flex items-start gap-2 text-sm">
              <Checkbox
                checked={form.permanentka}
                disabled={!form.group_id}
                onCheckedChange={(v) => setForm({ ...form, permanentka: v === true })}
              />
              <span>
                Predáva permanentky
                <span className="block text-[11px] text-muted-foreground">
                  Vstupenky tohto podujatia platia na všetky podujatia skupiny, na každý termín raz.
                  {!form.group_id && " Najprv vyberte skupinu."}
                </span>
              </span>
            </label>
            <label className="mt-2 flex items-start gap-2 text-sm">
              <Checkbox
                checked={form.menne_vstupenky}
                onCheckedChange={(v) => setForm({ ...form, menne_vstupenky: v === true })}
              />
              <span>
                Menné vstupenky
                <span className="block text-[11px] text-muted-foreground">
                  Pri nákupe na webe sa zadáva meno pri každej vstupenke. Meno je na vstupenke a
                  skener ho ukáže pri vstupe — proti priekupníkom.
                </span>
              </span>
            </label>
          </Field>
          {isAdmin && (
            <Field label={t("eventForm.organizer")}>
              <VyberSHladanim
                value={form.organizer_id}
                onChange={(v) => setForm({ ...form, organizer_id: v })}
                hladajText="Meno, firma alebo e-mail…"
                moznosti={[
                  { value: OWN_ACCOUNT, label: t("eventForm.organizerSelf") },
                  ...organizers.map((o) => ({
                    value: o.id,
                    label: o.company_name || o.full_name || o.email || "—",
                    popis: [o.company_name ? o.full_name : null, o.email]
                      .filter(Boolean)
                      .join(" · "),
                  })),
                  // Vlastník bez roly organizátora by inak zo zoznamu vypadol
                  // a uloženie by podujatie ticho prepísalo na iného.
                  ...(form.organizer_id !== OWN_ACCOUNT &&
                  !organizers.some((o) => o.id === form.organizer_id)
                    ? [{ value: form.organizer_id, label: t("eventForm.organizerCurrent") }]
                    : []),
                ]}
              />
            </Field>
          )}
          <Field label={t("eventForm.date")}>
            <Input
              type="date"
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              disabled={form.date_count > 1}
            />
            <p className="text-[11px] text-muted-foreground">
              {form.date_count > 1 ? (
                isAdmin ? (
                  <>
                    {t("eventForm.datesMany", { count: form.date_count })}{" "}
                    <Link to="/admin/events/dates" className="text-primary hover:underline">
                      {t("eventForm.datesLink")}
                    </Link>
                    .
                  </>
                ) : (
                  t("eventForm.datesManyOrganizer", { count: form.date_count })
                )
              ) : isAdmin ? (
                <>
                  {editing ? t("eventForm.datesOne") : t("eventForm.datesFirst")}{" "}
                  {t("eventForm.datesMoreIn")}{" "}
                  <Link to="/admin/events/dates" className="text-primary hover:underline">
                    {t("eventForm.datesLink")}
                  </Link>
                  .
                </>
              ) : editing ? (
                t("eventForm.datesOne")
              ) : (
                t("eventForm.datesFirst")
              )}
            </p>
          </Field>
          <Field label={t("eventForm.time")}>
            <Input
              type="time"
              value={form.event_time}
              onChange={(e) => setForm({ ...form, event_time: e.target.value })}
              disabled={form.date_count > 1}
            />
          </Field>
          <Field label={t("eventForm.venue")} className="sm:col-span-2">
            <Select
              value={form.venue_id || (form.venue_manual ? CUSTOM_VENUE : "")}
              onValueChange={(v) => {
                if (v === CUSTOM_VENUE) {
                  setForm({ ...form, venue_id: "", venue_manual: true });
                  return;
                }
                // Z miesta si vezmeme adresu aj jeho predvolenú sálu, nech sa
                // to nemusí klikať druhýkrát.
                const place = venues.find((x) => x.id === v);
                setForm({
                  ...form,
                  venue_id: v,
                  venue_manual: false,
                  venue: place?.name ?? form.venue,
                  city: place?.city ?? form.city,
                  venue_layout_id: place?.default_layout_id ?? form.venue_layout_id,
                  sale_type: place?.default_layout_id ? "seating_map" : form.sale_type,
                });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("eventForm.venuePick")} />
              </SelectTrigger>
              <SelectContent>
                {venues.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.name} · {v.city}
                    {v.default_layout_name ? ` · ${v.default_layout_name}` : ""}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM_VENUE}>{t("eventForm.venueCustom")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {form.venue_manual && (
            <>
              <Field label={t("eventForm.venueName")}>
                <Input
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                />
              </Field>
              <Field label={t("eventForm.city")}>
                <Input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label={t("eventForm.image")} className="sm:col-span-2">
            <div className="flex items-start gap-3">
              {form.image_url ? (
                // Náhľad zároveň prezradí nefunkčný odkaz — pri chybe sa skryje.
                <img
                  src={form.image_url}
                  alt=""
                  className="h-28 w-[5.6rem] shrink-0 rounded-md border border-border/50 bg-muted object-contain"
                  onError={(e) => {
                    e.currentTarget.style.visibility = "hidden";
                  }}
                />
              ) : (
                <div className="grid h-28 w-[5.6rem] shrink-0 place-items-center rounded-md border border-dashed border-border/60 text-muted-foreground">
                  <ImageIcon className="size-5" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    {uploading ? t("eventForm.imageUploading") : t("eventForm.imageUpload")}
                  </Button>
                  {form.image_url && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setForm({ ...form, image_url: "" })}
                    >
                      {t("eventForm.imageRemove")}
                    </Button>
                  )}
                </div>
                <Input
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="https://…"
                />
                <p className="text-[11px] text-muted-foreground">{t("eventForm.imageHint")}</p>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED_IMAGE_TYPES.join(",")}
              className="hidden"
              onChange={(e) => onPickImage(e.target.files?.[0])}
            />
          </Field>
          <Field label={t("eventForm.description")} className="sm:col-span-2">
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <Field label={t("eventForm.status")}>
            <Select
              value={form.status}
              onValueChange={(v) => setForm({ ...form, status: v as "draft" | "published" })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">{t("eventForm.statusDraft")}</SelectItem>
                <SelectItem value="published">{t("eventForm.statusPublished")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("eventForm.saleType")}>
            <Select
              value={form.sale_type}
              onValueChange={(v) => setForm({ ...form, sale_type: v as SaleType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standing">{t("eventForm.saleStanding")}</SelectItem>
                <SelectItem value="seating">{t("eventForm.saleSeating")}</SelectItem>
                <SelectItem value="seating_map">{t("eventForm.saleSeatingMap")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {form.sale_type === "seating_map" && (
            <Field label={t("eventForm.layout")} className="sm:col-span-2">
              {layouts.length === 0 ? (
                <div className="text-xs text-destructive">
                  {isAdmin ? (
                    <>
                      {t("eventForm.layoutNone")}{" "}
                      <Link to="/admin/events/venue-layouts" className="underline">
                        {t("eventForm.layoutEditorLink")}
                      </Link>
                      .
                    </>
                  ) : (
                    t("eventForm.layoutNoneOrganizer")
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex gap-2">
                    <div className="min-w-0 flex-1">
                      <VyberSHladanim
                        value={form.venue_layout_id}
                        onChange={(v) => setForm({ ...form, venue_layout_id: v })}
                        moznosti={layouts.map((l) => ({
                          value: l.id,
                          label: l.name,
                          popis: [l.city, l.capacity ? `${l.capacity}` : null]
                            .filter(Boolean)
                            .join(" · "),
                        }))}
                        placeholder={t("eventForm.layoutPick")}
                        hladajText={t("eventForm.layoutSearch")}
                        prazdne={t("eventForm.layoutNone")}
                      />
                    </div>
                    {isAdmin && form.venue_layout_id && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={kopiruSalu.isPending}
                        onClick={async () => {
                          try {
                            const { id } = await kopiruSalu.mutateAsync({
                              id: form.venue_layout_id,
                              name: form.title
                                ? `${layouts.find((l) => l.id === form.venue_layout_id)?.name ?? "Sála"} – ${form.title}`
                                : undefined,
                            });
                            setForm((f) => ({ ...f, venue_layout_id: id }));
                            toast.success(t("eventForm.layoutCopied"));
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : String(err));
                          }
                        }}
                        title={t("eventForm.layoutCopyHint")}
                      >
                        {t("eventForm.layoutCopy")}
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {isAdmin ? (
                      t("eventForm.layoutCopyHint")
                    ) : (
                      <>
                        {t("eventForm.layoutOwnHint")}{" "}
                        <Link to="/organizer/saly" className="underline">
                          {t("orgNav.halls")}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
              )}
            </Field>
          )}
          <Field label={t("eventForm.basePrice")}>
            <Input
              type="number"
              min={0}
              step={0.5}
              value={form.base_price}
              onChange={(e) => setForm({ ...form, base_price: e.target.value })}
            />
          </Field>
          <Field label={t("eventForm.vipPrice")}>
            <Input
              type="number"
              min={0}
              step={0.5}
              value={form.vip_price}
              onChange={(e) => setForm({ ...form, vip_price: e.target.value })}
            />
          </Field>
          <Field label={t("eventForm.totalTickets")}>
            <Input
              type="number"
              min={0}
              step={1}
              value={form.total_tickets}
              onChange={(e) => setForm({ ...form, total_tickets: e.target.value })}
            />
          </Field>

          {form.sale_type === "seating_map" && zoneOptions.length > 0 && (
            <div className="sm:col-span-2 space-y-2">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("eventForm.zonesTitle")}
              </Label>
              <p className="text-[11px] text-muted-foreground">
                {isAdmin ? t("eventForm.zonesHint") : t("eventForm.zonesHintOrganizer")}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {zoneOptions.map((z) => (
                  <div key={z.key} className="flex items-center gap-2">
                    <span
                      className="size-3 shrink-0 rounded-full border border-border/50"
                      style={{ background: z.color ?? "transparent" }}
                    />
                    <span className="flex-1 min-w-0 truncate text-sm">
                      {z.name}
                      {z.seats ? (
                        <span className="ml-1 text-[11px] text-muted-foreground">({z.seats})</span>
                      ) : null}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step={0.5}
                      placeholder="—"
                      className="w-28"
                      value={form.zone_prices[z.key] ?? ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          zone_prices: { ...form.zone_prices, [z.key]: e.target.value },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("eventForm.ticketTypes")}
              </Label>
              <Button size="sm" variant="outline" onClick={addTicket} className="gap-1.5">
                <Plus className="size-3.5" /> {t("eventForm.addTicketType")}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">{t("eventForm.ticketTypesHint")}</p>
            <p className="text-[11px] text-muted-foreground">{t("eventForm.wavesHint")}</p>
            {form.tickets.length === 0 ? (
              <p className="rounded-md border border-dashed border-border/60 p-3 text-xs text-muted-foreground">
                {t("eventForm.ticketTypesEmpty")}
              </p>
            ) : (
              <div className="space-y-2">
                {form.tickets.map((x, i) => (
                  <div
                    key={x.id ?? `new-${i}`}
                    className="space-y-2 rounded-md border border-border/40 p-2"
                  >
                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0 space-y-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {t("eventForm.ticketName")}
                        </Label>
                        <Input
                          value={x.name}
                          placeholder={t("eventForm.ticketNamePlaceholder")}
                          onChange={(e) => setTicket(i, { name: e.target.value })}
                        />
                      </div>
                      <div className="w-36 space-y-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {x.zlava === "pct"
                            ? t("eventForm.ticketDiscount")
                            : x.zlava === "suma"
                              ? t("eventForm.ticketDiscountAmount")
                              : t("eventForm.ticketPrice")}
                        </Label>
                        <div className="flex">
                          <Input
                            type="number"
                            min={0}
                            max={x.zlava === "pct" ? 100 : undefined}
                            step={x.zlava === "pct" ? 1 : 0.5}
                            className="rounded-r-none"
                            value={
                              x.zlava === "pct"
                                ? (x.discount_pct ?? "")
                                : x.zlava === "suma"
                                  ? (x.discount_amount ?? "")
                                  : x.price
                            }
                            onChange={(e) =>
                              setTicket(
                                i,
                                x.zlava === "pct"
                                  ? { discount_pct: e.target.value }
                                  : x.zlava === "suma"
                                    ? { discount_amount: e.target.value }
                                    : { price: e.target.value },
                              )
                            }
                          />
                          <select
                            aria-label={t("eventForm.ticketPriceMode")}
                            className="h-9 rounded-r-md border border-l-0 border-input bg-muted/40 px-1.5 text-sm"
                            value={x.zlava ?? "price"}
                            onChange={(e) =>
                              setTicket(i, { zlava: e.target.value as "price" | "pct" | "suma" })
                            }
                          >
                            <option value="price">€</option>
                            <option value="pct">%</option>
                            <option value="suma">−€</option>
                          </select>
                        </div>
                      </div>
                      <div className="w-24 space-y-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {t("eventForm.ticketCapacity")}
                        </Label>
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          value={x.quantity}
                          onChange={(e) => setTicket(i, { quantity: e.target.value })}
                        />
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => removeTicket(i)}
                        title={t("eventForm.ticketRemove")}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {tr("ui.predaj_od")}
                        </Label>
                        <Input
                          type="datetime-local"
                          value={x.sale_from ?? ""}
                          onChange={(e) => setTicket(i, { sale_from: e.target.value })}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {tr("ui.predaj_do")}
                        </Label>
                        <Input
                          type="datetime-local"
                          value={x.sale_to ?? ""}
                          onChange={(e) => setTicket(i, { sale_to: e.target.value })}
                        />
                      </div>
                      <div className="w-28 space-y-1">
                        <Label
                          className="text-[10px] text-muted-foreground"
                          title="Typy s poradím sa predávajú postupne: vždy len prvý nevypredaný. Po vypredaní kapacity sa otvorí ďalší (napr. 1 = 10 €, 2 = 12 €)."
                        >
                          Vlna podľa predaja
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={99}
                          step={1}
                          placeholder="—"
                          value={x.poradie_vlny ?? ""}
                          onChange={(e) => setTicket(i, { poradie_vlny: e.target.value })}
                        />
                      </div>
                    </div>
                    {Number(x.poradie_vlny) >= 1 && !(Number(x.quantity) > 0) && (
                      <p className="text-[11px] text-muted-foreground">
                        Vlna bez kapacity sa nikdy nevypredá — ďalšie vlny za ňou sa neotvoria.
                      </p>
                    )}
                    {form.sale_type === "seating_map" && (
                      <label className="flex items-start gap-2 text-xs">
                        <Checkbox
                          className="mt-0.5"
                          checked={!!x.for_seats}
                          onCheckedChange={(v) => setTicket(i, { for_seats: v === true })}
                        />
                        <span>
                          {t("eventForm.ticketForSeats")}
                          <span className="block text-[11px] text-muted-foreground">
                            {t("eventForm.ticketForSeatsHint")}
                          </span>
                        </span>
                      </label>
                    )}
                    {x.zlava === "pct" &&
                      !(Number(x.discount_pct) > 0 && Number(x.discount_pct) <= 100) && (
                        <p className="text-[11px] text-destructive">
                          {t("eventForm.ticketDiscountInvalid")}
                        </p>
                      )}
                    {x.zlava === "suma" && !(Number(x.discount_amount) > 0) && (
                      <p className="text-[11px] text-destructive">
                        {t("eventForm.ticketDiscountAmountInvalid")}
                      </p>
                    )}
                    {x.zlava === "suma" && Number(x.discount_amount) > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        {t("eventForm.ticketDiscountAmountHint", {
                          suma: Number(x.discount_amount).toFixed(2),
                        })}
                      </p>
                    )}
                    {x.sale_from && x.sale_to && x.sale_from >= x.sale_to && (
                      <p className="text-[11px] text-destructive">
                        {tr("ui.zaciatok_predaja_musi_byt_pred_jeho_koncom")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("eventForm.cancel")}
          </Button>
          <Button
            onClick={submit}
            disabled={upsert.isPending}
            className="bg-gradient-flame text-primary-foreground"
          >
            {upsert.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
            {editing ? t("eventForm.saveEdit") : t("eventForm.saveNew")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
