import { vlnyPredaja } from "@/lib/vlny-predaja.functions";
import { BurzaPodujatia } from "@/components/events/BurzaPodujatia";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { formatCena } from "@/lib/meny";
import { Plagat } from "@/components/events/Plagat";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { zapocitajZobrazenie } from "@/lib/navstevnost/navstevnost.functions";
import { prvyRaz } from "@/lib/navstevnost/prehliadac";
import { MeraniaOrganizatora } from "@/components/site/MeraniaOrganizatora";
import { useEvent, type EventRecord } from "@/hooks/use-events";
import { CakackaBox } from "@/components/events/CakackaBox";
import { jeMiestoPlochy, jePredajnaPlocha, kapacitaMapy } from "@/lib/miesta-saly";
import {
  predajOnline,
  STAV_TERMINU_TEXT,
  STAV_TERMINU_ZAKAZNIK,
  viditelnyTermin,
  type StavTerminu,
} from "@/lib/stav-terminu";
import { casVlny, jeVPredaji, stavVlny } from "@/lib/cenove-vlny";
import { cenaTypu } from "@/lib/typ-vstupenky";
import { GaleriaVerejna } from "@/components/events/GaleriaPodujatia";
import { CestovanieKPodujatiu } from "@/components/events/CestovanieKPodujatiu";
import { OdkazyPodujatiaVerejne } from "@/components/events/OdkazyPodujatia";
import {
  getSeatAvailability,
  holdSeats,
  releaseHolds,
  extendHolds,
} from "@/lib/event-dates.functions";
import { getCart } from "@/lib/cart.functions";
import { listEventZonePrices } from "@/lib/price-categories.functions";
import { listEventPerformers } from "@/lib/performers.functions";
import { useLayout, useLayouts } from "@/hooks/use-layouts";
import type { HallLayout } from "@/lib/layout-types";
import {
  getInventory,
  INV_EVENT,
  releaseExpired,
  createOrder,
  getCartSessionId,
  type SeatInventoryRow,
} from "@/lib/ticketing-db";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Calendar,
  MapPin,
  Facebook,
  ArrowLeft,
  Ticket,
  Minus,
  Plus,
  X,
  Clock,
  User,
  ShieldCheck,
  QrCode,
  Mail,
  Info,
  Music,
  Layers,
  Armchair,
} from "lucide-react";
import { HLAVNE_TLACIDLO, OknoVyberuMiest } from "@/components/events/OknoVyberuMiest";
import { Toaster } from "@/components/ui/sonner";
import { tvarPoctu, zonyLegendy } from "@/lib/farby-mapy";
import { ZdielatPodujatie } from "@/components/events/ZdielatPodujatie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { metaPixelUdalost } from "@/lib/merania/prehliadac";

type Selected = { seat_id: string; label: string; price: number; is_vip: boolean };

/**
 * Ako dlho sa sedadlo drží počas prezerania.
 *
 * Bývali to dve minúty, obnovované každú minútu — kým bol výber vidieť len na
 * tejto stránke, stačilo to a sálu to blokovalo minimálne. Odkedy je košík
 * v hlavičke a má prežiť prechod na inú stránku, dve minúty sú málo: košík by
 * zmizol skôr, než sa človek vráti. Desať minút je bežné rezervačné okno
 * a zodpovedá aj držaniu pri platení.
 *
 * Cena za to: opustený výber blokuje miesta desať minút namiesto dvoch. Pri
 * dnešnej obsadenosti to nie je problém a odpočet v košíku to kupujúcemu
 * povie na rovinu.
 */
const DRZANIE_MINUT = 10;

const dayNames = ["nedeľa", "pondelok", "utorok", "streda", "štvrtok", "piatok", "sobota"];
const monthNames = [
  "januára",
  "februára",
  "marca",
  "apríla",
  "mája",
  "júna",
  "júla",
  "augusta",
  "septembra",
  "októbra",
  "novembra",
  "decembra",
];

function formatLongDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${dayNames[d.getDay()]} ${d.getDate()}. ${monthNames[d.getMonth()]} ${d.getFullYear()}`;
}

function formatShortDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
}

function parseSeatLabel(label: string) {
  const parts = label.split("·").map((part) => part.trim());
  const sector = parts.find((part) => !part.toLowerCase().startsWith("rad")) ?? "Sektor";
  const row =
    parts.find((part) => part.toLowerCase().startsWith("rad"))?.replace(/^Rad\s*/i, "") ?? "—";
  const number =
    parts[parts.length - 1] && /^\d+$/.test(parts[parts.length - 1])
      ? parts[parts.length - 1]
      : "—";
  return { sector, row, number };
}

function defaultLayoutForEvent(event: EventRecord): HallLayout {
  const now = new Date().toISOString();
  return {
    id: `default-layout-${event.id}`,
    name: event.venue || "Sála",
    type: "koncertna-hala",
    city: event.city,
    capacity: 120,
    shapes: [
      {
        id: `stage-${event.id}`,
        kind: "stage",
        x: 120,
        y: 20,
        width: 420,
        height: 58,
        label: "PÓDIUM",
      },
      {
        id: `sector-main-${event.id}`,
        kind: "sector",
        x: 80,
        y: 110,
        width: 500,
        height: 330,
        label: "Hlavný sektor",
      },
      {
        id: `seats-main-${event.id}`,
        kind: "seats",
        x: 125,
        y: 140,
        width: 390,
        height: 300,
        rows: 10,
        cols: 12,
        seatSize: 22,
        startRow: 1,
        startSeat: 1,
        label: "Sektor A",
        priceCategory: "Regular",
      },
    ],
    curveGroups: [],
    created_at: now,
    updated_at: now,
  };
}

function hasSelectableSeats(layout?: HallLayout | null): layout is HallLayout {
  return !!layout?.shapes.some(
    (shape) => (shape.kind === "seats" && !shape.blocked) || jePredajnaPlocha(shape),
  );
}

/**
 * Detail podujatia — spoločný pre `/podujatia/$slug` aj `/events/$id`.
 * Podujatie načíta loader routy (SSR), komponent si ho drží cez `useEvent`.
 */
export function EventDetail({ id, pociatocne }: { id: string; pociatocne?: EventRecord | null }) {
  const { t: tr, lang } = useI18n();
  const navigate = useNavigate();
  // Podujatie prichádza z databázy; rozloženie sály a obsadenosť sedadiel
  // zatiaľ ostávajú v localStorage (migrujú sa v neskoršej fáze).
  const { data: eventData, isLoading } = useEvent(id, pociatocne);
  const event = eventData ?? undefined;

  // Návštevnosť podujatia: anonymný súčet zobrazení za deň, bez cookies.
  // Len publikované — náhľad konceptu organizátorom nie je návšteva.
  const zapocitaj = useServerFn(zapocitajZobrazenie);
  const publikovane = event?.status === "published";
  useEffect(() => {
    if (!publikovane || !prvyRaz(id)) return;
    zapocitaj({ data: { event_id: id } }).catch(() => {});
  }, [id, publikovane, zapocitaj]);
  // Meta Pixel: zobrazenie detailu podujatia (raz za načítanie stránky).
  const nazovPodujatia = event?.title;
  useEffect(() => {
    if (!publikovane) return;
    metaPixelUdalost(
      "ViewContent",
      {
        content_ids: [id],
        content_type: "product",
        content_name: nazovPodujatia,
        content_category: event?.category ?? undefined,
      },
      { kluc: `ViewContent:${id}` },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, publikovane]);
  // Zoznam sál sa ťahá len vtedy, keď podujatie nemá priradenú sálu a treba ju
  // dohľadať podľa názvu miesta — je to stovky položiek a na detaile podujatia
  // by to bola zbytočná záťaž. Samotný plán prichádza cez `useLayout` nižšie.
  const { data: layouts = [] } = useLayouts({
    enabled: !!eventData && !eventData.venue_layout_id,
  });
  const [layout, setLayout] = useState<HallLayout | null>(null);
  const [localHolds, setLocalHolds] = useState<SeatInventoryRow[]>([]);
  const [selected, setSelected] = useState<Selected[]>([]);
  const [qty, setQty] = useState(1);
  const [qtyTypu, setQtyTypu] = useState<Record<string, number>>({});
  // Typ vstupenky pri sedadle (ZŤP, dôchodca…) — len typy, ktoré to majú povolené.
  const [typSedadla, setTypSedadla] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [dateId, setDateId] = useState<string>("");
  const loaded = !isLoading;

  // Kupuje sa konkrétny termín. Ukazujú sa všetky neodohrané a nezrušené —
  // aj vypredané, pripravované a tie, ktoré sa predávajú len na pokladni;
  // kúpiť sa dá len termín v predaji. Predvolí sa najbližší v predaji, pri
  // jednodňovom podujatí je to jediná možnosť a výber sa vôbec nezobrazí.
  const sellableDates = useMemo(() => {
    // Odohraný termín sa nekupuje. Porovnávame na deň, aby dnešné večerné
    // predstavenie ostalo v predaji ešte aj popoludní.
    const today = new Date().toISOString().slice(0, 10);
    return (event?.dates ?? []).filter((d) => viditelnyTermin(d.status) && d.event_date >= today);
  }, [event]);
  const activeDate =
    sellableDates.find((d) => d.id === dateId) ??
    sellableDates.find((d) => predajOnline(d.status)) ??
    sellableDates[0];
  /** Stav vybraného termínu, keď sa online nepredáva (inak `null`). */
  const stavMimo =
    activeDate && !predajOnline(activeDate.status)
      ? (activeDate.status as Exclude<StavTerminu, "on_sale">)
      : null;

  useEffect(() => {
    if (!activeDate) return;
    if (dateId !== activeDate.id) setDateId(activeDate.id);
  }, [activeDate, dateId]);

  // Ceny cenových zón — mapa musí ukázať presne to, čo naúčtuje server.
  const fetchZonePrices = useServerFn(listEventZonePrices);
  const zonePricesQuery = useQuery({
    queryKey: ["event-zone-prices", id],
    queryFn: () => fetchZonePrices({ data: { event_id: id } }),
  });
  const zonePrices = useMemo(() => {
    const map: Record<string, number> = {};
    for (const z of zonePricesQuery.data ?? []) map[z.name.toLowerCase()] = z.price;
    return map;
  }, [zonePricesQuery.data]);

  // Obsadenosť ťaháme z databázy, aby dvaja kupujúci na dvoch počítačoch videli
  // ten istý stav; localStorage vie len o vlastnom prehliadači.
  const fetchAvailability = useServerFn(getSeatAvailability);
  const drzSedadla = useServerFn(holdSeats);
  const uvolniSedadla = useServerFn(releaseHolds);
  const predlzDrzanie = useServerFn(extendHolds);
  const availability = useQuery({
    queryKey: ["seat-availability", activeDate?.id ?? null],
    enabled: !!activeDate,
    // Päť sekúnd, nie pätnásť — odpoveď sa na serveri dve sekundy pamätá,
    // takže častejšie obnovovanie databázu nezaťaží a výber cudzieho
    // sedadla je vidieť takmer okamžite.
    refetchInterval: 5_000,
    queryFn: () => fetchAvailability({ data: { event_date_id: activeDate!.id } }),
  });

  const fetchPerformers = useServerFn(listEventPerformers);
  const performers = useQuery({
    queryKey: ["event-performers", id],
    enabled: !!id,
    queryFn: () => fetchPerformers({ data: { event_id: id } }),
  });

  // Sála sa vyberá podľa `venue_layout_id`, inak podľa zhody názvu miesta.
  // Náhradná „prvá sála v zozname" tu bola len dovtedy, kým boli v systéme dve;
  // s importovanými stovkami by podujatiu priradila cudziu sálu.
  const layoutId = useMemo(() => {
    if (!event) return undefined;
    if (event.venue_layout_id) return event.venue_layout_id;
    const venue = (event.venue ?? "").toLowerCase();
    return venue ? layouts.find((l) => l.name.toLowerCase() === venue)?.id : undefined;
  }, [event, layouts]);
  const { data: venueLayout } = useLayout(layoutId);

  useEffect(() => {
    const load = () => {
      releaseExpired();
      const e = event;
      if (!e || !activeDate) {
        setLayout(null);
        setLocalHolds([]);
        return;
      }
      const resolvedLayout = venueLayout ?? null;
      setLayout(
        hasSelectableSeats(resolvedLayout)
          ? resolvedLayout
          : e.sale_type !== "standing"
            ? defaultLayoutForEvent(e)
            : null,
      );
      setLocalHolds(getInventory(activeDate.id));
    };
    load();
    const t = setInterval(load, 15000);
    window.addEventListener(INV_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      clearInterval(t);
      window.removeEventListener(INV_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, [id, event, venueLayout, activeDate]);

  // Mapa vidí obsadené sedadlá z databázy aj tie, ktoré si práve drží tento
  // košík — inak by vlastný výber vyzeral ako voľné miesto.
  const inventory = useMemo<SeatInventoryRow[]>(() => {
    // Vlastné podržané sedadlá chodia zo servera medzi obsadenými — pre tohto
    // kupujúceho to však nie sú obsadené miesta, ale jeho vlastný výber.
    const moje = new Set(selected.map((s) => s.seat_id));
    const rows = new Map<string, SeatInventoryRow>();
    for (const t of availability.data?.taken ?? []) {
      if (moje.has(t.seat_id)) continue;
      rows.set(t.seat_id, {
        event_date_id: activeDate?.id ?? "",
        seat_id: t.seat_id,
        status: t.status,
        price: 0,
      });
    }
    for (const h of localHolds) if (!moje.has(h.seat_id)) rows.set(h.seat_id, h);
    return [...rows.values()];
  }, [availability.data, localHolds, activeDate, selected]);

  const isMap = !!layout && event?.sale_type !== "standing";
  const basePrice = event?.base_price ?? Number(event?.tickets?.[0]?.price ?? 0);
  const cena = (n: number) => formatCena(n, event?.currency);
  // Typy vstupeniek (aj cenové vlny) — bez mapy sály si ich zákazník vyberá
  // sám. Podujatie bez typov sa správa ako doteraz: jedna vstupenka za základnú cenu.
  const typy = useMemo(() => event?.tickets ?? [], [event?.tickets]);
  const maTypy = !isMap && typy.length > 0;
  // Dynamická cena: z radu vĺn podľa predaja sa ukáže len aktuálna vlna.
  const maVlny = typy.some((t) => t.poradie_vlny != null);
  const fetchVlny = useServerFn(vlnyPredaja);
  const vlny = useQuery({
    queryKey: ["vlny-predaja", dateId],
    queryFn: () => fetchVlny({ data: { event_date_id: dateId } }),
    enabled: maVlny && !!dateId,
    staleTime: 30_000,
  });
  const skryteVlny = useMemo(() => new Set(vlny.data?.skryte ?? []), [vlny.data]);
  const typyVPredaji = useMemo(
    () => typy.filter((t) => jeVPredaji(t) && !skryteVlny.has(t.id)),
    [typy, skryteVlny],
  );
  const typyNeskor = useMemo(
    () =>
      typy
        .filter((t) => stavVlny(t) === "pred")
        .sort((a, b) => (a.sale_from ?? "").localeCompare(b.sale_from ?? "")),
    [typy],
  );
  const typyPreSedadla = useMemo(
    () => (isMap ? typyVPredaji.filter((t) => t.for_seats) : []),
    [isMap, typyVPredaji],
  );
  const typPreSedadlo = (seatId: string) =>
    typyPreSedadla.find((t) => t.id === typSedadla[seatId]) ?? null;
  /** Cena sedadla po zvolenom type — rovnaký výpočet ako na serveri. */
  const cenaSedadla = (s: { seat_id: string; price: number }) => {
    const typ = typPreSedadlo(s.seat_id);
    return typ ? cenaTypu(typ, s.price) : s.price;
  };
  const pocetKusov = maTypy ? typyVPredaji.reduce((sum, t) => sum + (qtyTypu[t.id] ?? 0), 0) : qty;
  // Jediný druh vstupenky: rovno 1 ks v košíku, nech zákazník nemusí hľadať „+“.
  // Len kým výber nikto nezmenil (prázdny objekt) — obnovený košík ho prepíše.
  const jedinyTyp = maTypy && typyVPredaji.length === 1 ? typyVPredaji[0].id : null;
  useEffect(() => {
    if (jedinyTyp) setQtyTypu((q) => (Object.keys(q).length === 0 ? { [jedinyTyp]: 1 } : q));
  }, [jedinyTyp]);
  const vyberRef = useRef<HTMLDivElement | null>(null);
  const [zvyrazniVyber, setZvyrazniVyber] = useState(false);
  const ukazVyber = () => {
    vyberRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setZvyrazniVyber(true);
    window.setTimeout(() => setZvyrazniVyber(false), 2000);
  };
  const nastavTyp = (id: string, v: number) =>
    setQtyTypu((q) => ({ ...q, [id]: Math.max(0, Math.min(20, v)) }));
  const vipPrice = event?.vip_price ?? basePrice;
  // „Cena od" musí rátať aj s cenami zón — sála so zónami (typicky prenesená zo
  // starého systému) nemusí predať ani jedno sedadlo za základnú cenu.
  const priceFrom = useMemo(() => {
    const candidates: number[] = [];
    if (isMap && layout) {
      for (const shape of layout.shapes) {
        if (shape.kind !== "seats" && shape.kind !== "standing" && shape.kind !== "vip") continue;
        const zone = shape.priceCategory?.toLowerCase();
        const zonal = zone ? zonePrices[zone] : undefined;
        if (zonal !== undefined) candidates.push(zonal);
        else candidates.push(shape.kind === "vip" || zone === "vip" ? vipPrice : basePrice);
      }
    }
    if (candidates.length === 0) candidates.push(basePrice, vipPrice);
    const positive = candidates.filter((x) => x > 0);
    return positive.length > 0 ? Math.min(...positive) : basePrice;
  }, [isMap, layout, zonePrices, basePrice, vipPrice]);

  // Okno s mapou sály (mapa je na stránke len tam, načíta sa až pri otvorení).
  const [oknoMapy, setOknoMapy] = useState(false);
  const otvorMapu = () => setOknoMapy(true);
  // Legenda cien v okne — tie isté ceny a farby, ktoré mapa kreslí a server účtuje.
  const zony = useMemo(
    () =>
      isMap && layout
        ? zonyLegendy(layout.shapes, zonePrices, basePrice, vipPrice, tr("ui.zakladne_vstupne"))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMap, layout, zonePrices, basePrice, vipPrice, lang],
  );
  // Okno a košík sa farbia podľa témy (tmavá je predvolená).
  const [tmava, setTmava] = useState(true);
  useEffect(() => {
    const zisti = () => setTmava(document.documentElement.classList.contains("dark"));
    zisti();
    const mo = new MutationObserver(zisti);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  /** „1 miesto / 2 miesta / 5 miest“ */
  const pocetMiest = (n: number) => tr(`ui.miesta_pocet_${tvarPoctu(n)}`, { pocet: n });
  const pocetVolnych = (n: number) => tr(`ui.volnych_miest_${tvarPoctu(n)}`, { pocet: n });

  // Dostupnosť: pri mape sedadiel je kapacita počet sedadiel v rozložení,
  // inak kapacita termínu (a až keď nie je nastavená, kapacita podujatia).
  // POZOR na `?? 1`: sála naimportovaná zo starého systému drží každé sedadlo
  // ako samostatný tvar bez `rows`/`cols`. S nulou by kapacita takej sály vyšla
  // na nula a stránka by hlásila vypredané.
  // Kapacitu sály berieme LEN pri predaji s mapou. Podujatie bez sedadiel
  // (voľné sedenie, státie) si sálu dohľadá podľa názvu miesta, ale predáva sa
  // do kapacity termínu — inak by stránka hlásila počet sedadiel sály
  // (Katherine, Kino Záhoran: 159 namiesto 157 z termínu).
  const totalCapacity =
    (isMap && layout ? kapacitaMapy(layout.shapes) : undefined) ??
    activeDate?.total_tickets ??
    event?.total_tickets ??
    0;
  const takenCount = isMap
    ? inventory.filter((r) => r.status !== "available").length
    : (availability.data?.taken_count ?? 0);
  const availableCount = Math.max(0, totalCapacity - takenCount);
  /** Vypredané: ručne nastavený stav termínu, alebo už nie je voľná kapacita. */
  const vypredane = stavMimo === "sold_out" || (totalCapacity > 0 && availableCount === 0);
  const lowAvailability = totalCapacity > 0 && availableCount / totalCapacity < 0.2;

  // Výber sedadla ho hneď podrží v databáze, takže ho ostatní vidia obsadené.
  // Kým to bolo v localStorage, o vybranom mieste nikto iný nevedel a druhý
  // kupujúci narazil až pri odosielaní objednávky.
  // Hláška pri výbere miest: toast na stránke aj riadok priamo v okne s mapou
  // (okno prekrýva stránku a čítačka obrazovky vidí len jeho obsah).
  const [hlaskaOkna, setHlaskaOkna] = useState<string | null>(null);
  const hlaskaCas = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oznam = (text: string) => {
    toast.error(text);
    setHlaskaOkna(text);
    if (hlaskaCas.current) clearTimeout(hlaskaCas.current);
    hlaskaCas.current = setTimeout(() => setHlaskaOkna(null), 7000);
  };
  const oznamRef = useRef(oznam);
  oznamRef.current = oznam;

  const toggleSeat = async (s: Selected) => {
    if (!event || !activeDate) return;
    const already = selected.some((x) => x.seat_id === s.seat_id);
    if (already) {
      setSelected((prev) => prev.filter((x) => x.seat_id !== s.seat_id));
      try {
        await uvolniSedadla({
          data: { event_date_id: activeDate.id, session: getCartSessionId(), seat_id: s.seat_id },
        });
      } catch {
        /* Neuvoľnené sedadlo si po vypršaní platnosti vypýta uvoľnenie samo. */
      }
      availability.refetch();
      return;
    }
    try {
      const { held } = await drzSedadla({
        data: {
          event_id: event.id,
          event_date_id: activeDate.id,
          session: getCartSessionId(),
          seats: [{ seat_id: s.seat_id, price: s.price, label: s.label, is_vip: s.is_vip }],
          minutes: DRZANIE_MINUT,
        },
      });
      if (!held.includes(s.seat_id)) {
        oznam(tr("ui.sedadlo_si_prave_berie_iny_kupujuci_vyber_pr"));
        availability.refetch();
        return;
      }
    } catch {
      oznam(tr("ui.sedadlo_sa_nepodarilo_podrzat_skus_to_prosim"));
      return;
    }
    setSelected((prev) => [...prev, s]);
  };

  // Serverové funkcie držíme v referencii, aby efekt nižšie nezávisel od ich
  // identity — inak by sa interval predlžovania reštartoval pri každom
  // prekreslení a držanie by sa nepredĺžilo nikdy.
  const drzanieRef = useRef({ predlzDrzanie, uvolniSedadla });
  drzanieRef.current = { predlzDrzanie, uvolniSedadla };

  const qc = useQueryClient();
  const nacitajKosik = useServerFn(getCart);
  const obnovene = useRef<string | null>(null);

  // Návrat na stránku: výber obnovíme z toho, čo databáza drží pod našou
  // reláciou. Bez toho by človek prišiel z košíka v hlavičke a videl prázdnu
  // sálu, hoci miesta má podržané — výber totiž žije len v stave komponenty.
  //
  // Obnovuje sa raz na termín a len do prázdneho výberu, aby to nepreperalo to,
  // čo práve klikol.
  useEffect(() => {
    if (!isMap || !activeDate) return;
    if (obnovene.current === activeDate.id) return;
    obnovene.current = activeDate.id;
    const sid = getCartSessionId();
    if (sid === "ssr" || sid === "anon") return;
    void (async () => {
      try {
        const kosik = await nacitajKosik({ data: { session: sid } });
        const skupina = kosik.groups.find((g) => g.event_date_id === activeDate.id);
        if (!skupina || skupina.seats.length === 0) return;
        setSelected((prev) =>
          prev.length > 0
            ? prev
            : skupina.seats.map((x) => ({
                seat_id: x.seat_id,
                label: x.label ?? x.seat_id,
                price: x.price,
                is_vip: x.is_vip,
              })),
        );
      } catch {
        /* Košík je pomôcka, nie kritická cesta — stránka funguje ďalej. */
      }
    })();
  }, [isMap, activeDate, nacitajKosik]);

  // Keď sa výber zmení, počítadlo pri ikonke košíka musí ísť s ním.
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: ["cart"] });
  }, [selected.length, qc]);

  // Kým je stránka otvorená, držanie sa každú minútu predlžuje.
  //
  // Pri odchode zo stránky sa sedadlá **už neuvoľňujú.** Predtým sa uvoľňovali
  // v `beforeunload`, čo bolo správne, kým bol výber vidieť len tu — ale košík
  // v hlavičke má prežiť prechod na inú stránku, a uvoľnenie by ho zmazalo
  // v okamihu, keď sa naň človek chce pozrieť. Teraz držanie vyprší samo po
  // `DRZANIE_MINUT` a kupujúci vidí odpočet; vyhodiť sa dá z košíka.
  //
  // Pred predĺžením sa overí, čo databáza naozaj drží: keď držanie medzitým
  // vypršalo (uspaný počítač, karta na pozadí), miesto mohol kúpiť niekto iný.
  // Také miesta z výberu odoberieme a povieme to — predĺženie by inak „oživilo“
  // aj vypršané riadky, ktoré ešte neupratal `expire_stale_orders`.
  const vyberRefDrz = useRef(selected);
  vyberRefDrz.current = selected;
  const kosikRef = useRef(nacitajKosik);
  kosikRef.current = nacitajKosik;
  const trRef = useRef(tr);
  trRef.current = tr;
  const refetchRef = useRef(availability.refetch);
  refetchRef.current = availability.refetch;
  useEffect(() => {
    if (!activeDate || selected.length === 0) return;
    const held = activeDate.id;
    const sid = getCartSessionId();
    const over = async () => {
      if (vyberRefDrz.current.length === 0) return;
      try {
        const kosik = await kosikRef.current({ data: { session: sid } });
        const drzane = new Set(
          (kosik.groups.find((g) => g.event_date_id === held)?.seats ?? []).map((x) => x.seat_id),
        );
        const stratene = vyberRefDrz.current.filter((x) => !drzane.has(x.seat_id));
        if (stratene.length > 0) {
          setSelected((prev) => prev.filter((x) => drzane.has(x.seat_id)));
          oznamRef.current(trRef.current("ui.drzanie_vyprselo"));
          void refetchRef.current();
        }
        if (drzane.size > 0) {
          await drzanieRef.current.predlzDrzanie({
            data: { event_date_id: held, session: sid, minutes: DRZANIE_MINUT },
          });
        }
      } catch {
        /* Ďalší pokus o minútu. */
      }
    };
    const t = setInterval(() => void over(), 60_000);
    const priNavrate = () => {
      if (document.visibilityState === "visible") void over();
    };
    document.addEventListener("visibilitychange", priNavrate);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", priNavrate);
    };
  }, [activeDate, selected.length]);

  const total = isMap
    ? selected.reduce((sum, s) => sum + cenaSedadla(s), 0)
    : maTypy
      ? typyVPredaji.reduce((sum, t) => sum + (qtyTypu[t.id] ?? 0) * cenaTypu(t, basePrice), 0)
      : qty * basePrice;

  const checkout = () => {
    if (!event) return;
    if (!activeDate) {
      toast.error(tr("ui.toto_podujatie_nema_termin_v_predaji"));
      return;
    }
    if (stavMimo) {
      toast.error(STAV_TERMINU_ZAKAZNIK[stavMimo]);
      return;
    }
    if (maTypy && pocetKusov === 0) {
      toast.error(tr("ui.vyber_aspon_jednu_vstupenku"));
      ukazVyber();
      return;
    }
    setSubmitting(true);
    try {
      const items = isMap
        ? selected.map((s) => {
            const typ = typPreSedadlo(s.seat_id);
            return {
              seat_id: s.seat_id,
              label: typ ? `${s.label} · ${typ.name}` : s.label,
              price: cenaSedadla(s),
              is_vip: s.is_vip,
              ...(typ ? { ticket_type_id: typ.id } : {}),
            };
          })
        : maTypy
          ? typyVPredaji.flatMap((t) =>
              Array.from({ length: qtyTypu[t.id] ?? 0 }).map(() => ({
                ticket_type_id: t.id,
                label: t.name,
                price: cenaTypu(t, basePrice),
              })),
            )
          : Array.from({ length: qty }).map((_, i) => ({
              label: tr("ui.vstupenka_x_b439", { p0: i + 1 }),
              price: basePrice,
            }));
      if (items.length === 0) {
        toast.error(tr("ui.vyber_aspon_jednu_vstupenku"));
        setSubmitting(false);
        return;
      }
      const order = createOrder({
        event_id: event.id,
        event_date_id: activeDate.id,
        items,
        total_amount: total,
      });
      metaPixelUdalost(
        "AddToCart",
        {
          content_ids: [event.id],
          content_type: "product",
          content_name: event.title,
          num_items: items.length,
          value: total,
          currency: (event.currency || "EUR").toUpperCase(),
        },
        { kluc: `AddToCart:${order.id}` },
      );
      if (isMap) {
        // Sedadlá už držíme v databáze od chvíle, keď na ne človek klikol.
        // Pred odchodom do pokladne im len predĺžime platnosť, nech stihne
        // vyplniť údaje — dve minúty na to nestačia.
        void predlzDrzanie({
          data: { event_date_id: activeDate.id, session: getCartSessionId(), minutes: 10 },
        });
      }
      navigate({ to: "/checkout/$orderId", params: { orderId: order.id } });
    } finally {
      setSubmitting(false);
    }
  };

  const sortedSelected = useMemo(
    () => [...selected].sort((a, b) => a.label.localeCompare(b.label)),
    [selected],
  );

  // Zoznam vybraných miest — rovnaký v košíku, v okne s mapou aj na mobile.
  const zoznamMiest = (
    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
      {sortedSelected.map((s) => {
        const meta = parseSeatLabel(s.label);
        return (
          <div key={s.seat_id} className="rounded-md border border-border/40 bg-muted/20 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-sm">
                <div className="font-medium truncate">{meta.sector}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {jeMiestoPlochy(s.seat_id)
                    ? tr("ui.miesto_bez_cisla")
                    : tr("ui.rad_x_sedadlo_x", {
                        row: meta.row,
                        number: meta.number,
                      })}
                </div>
                {s.is_vip && (
                  <div className="mt-1 text-[10px] font-semibold text-yellow-500">
                    {tr("ui.vip")}
                  </div>
                )}
              </div>
              <button
                aria-label={tr("ui.odstranit_sedadlo")}
                onClick={() => toggleSeat(s)}
                className="size-7 inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              >
                <X className="size-4" />
              </button>
            </div>
            {typyPreSedadla.length > 0 && (
              <select
                aria-label={tr("ui.druh_vstupenky")}
                className="mt-2 h-8 w-full rounded-md border border-border/60 bg-background px-2 text-sm"
                value={typSedadla[s.seat_id] ?? ""}
                onChange={(e) => setTypSedadla((m) => ({ ...m, [s.seat_id]: e.target.value }))}
              >
                <option value="">{tr("ui.plne_vstupne_x", { p1: s.price.toFixed(2) })}</option>
                {typyPreSedadla.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {cena(cenaTypu(t, s.price))}
                  </option>
                ))}
              </select>
            )}
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {typPreSedadlo(s.seat_id)?.name ??
                  (jeMiestoPlochy(s.seat_id) ? tr("ui.cena") : tr("ui.cena_sedadla"))}
              </span>
              <span className="font-display font-semibold">{cena(cenaSedadla(s))}</span>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Meracie kódy organizátora — len po súhlase s cookies. */}
      <MeraniaOrganizatora eventId={publikovane ? id : undefined} />
      {/* Verejný web nemá spoločný Toaster — bez neho sa hlášky pri výbere
      miest (obsadené iným, vypršané držanie) nezobrazili nikdy. */}
      <Toaster position="top-center" richColors closeButton />
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pt-28 pb-20">
        <Link
          to="/events"
          className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-6"
        >
          <ArrowLeft className="size-4" /> {tr("ui.spat_na_podujatia")}
        </Link>
        {!loaded ? (
          <div className="text-muted-foreground">{tr("ui.nacitavam")}</div>
        ) : !event ? (
          <Card className="p-12 text-center bg-card/60 border-dashed">
            <div className="font-semibold">{tr("ui.podujatie_sa_nenaslo")}</div>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-6">
                {/* Plagát 4:5 celý (formát Instagramu), vedľa neho údaje. Predtým
            pás 21:9 z plagátu na výšku nechal len úzky prúžok zo stredu. */}
                <div className="mb-2 grid gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-start">
                  <div className="min-w-0">
                    <Plagat
                      src={zmensenyObrazok(event.image_url, 1400)}
                      alt={event.title}
                      eager
                      className="mx-auto w-full max-w-[420px] rounded-2xl border border-border/50 md:max-w-none"
                    />
                    {/* Voľné miesta, organizátor a miesto v jednom paneli — text sa
                zalomí na dva riadky, neoreže sa. */}
                    <dl className="mt-4 divide-y divide-border/60 rounded-[20px] border border-border bg-card/60 text-sm dark:divide-white/[0.1] dark:border-white/[0.18] dark:bg-[#12121f]">
                      <InfoRiadok
                        icon={<Info className="size-4" />}
                        label={tr("ui.volne_miesta")}
                        value={
                          stavMimo && stavMimo !== "sold_out"
                            ? STAV_TERMINU_TEXT[stavMimo]
                            : vypredane
                              ? tr("ui.vypredane")
                              : totalCapacity > 0
                                ? pocetVolnych(availableCount)
                                : tr("ui.k_dispozicii")
                        }
                        warn={lowAvailability || vypredane}
                      />
                      <InfoRiadok
                        icon={<User className="size-4" />}
                        label={tr("ui.organizator_c9f9")}
                        value={event.organizer_name || "eticketo.eu partner"}
                      />
                      <InfoRiadok
                        icon={<MapPin className="size-4" />}
                        label={tr("ui.miesto")}
                        value={[event.venue, event.city].filter(Boolean).join(", ")}
                      />
                    </dl>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <Badge className="bg-primary text-primary-foreground border-0">
                        {event.category}
                      </Badge>
                      {lowAvailability && availableCount > 0 && (
                        <Badge variant="destructive" className="border-0">
                          {tr("ui.posledne_vstupenky")}
                        </Badge>
                      )}
                      {vypredane && (
                        <Badge variant="secondary" className="border-0">
                          {tr("ui.vypredane")}
                        </Badge>
                      )}
                      {stavMimo && stavMimo !== "sold_out" && (
                        <Badge variant="secondary" className="border-0">
                          {STAV_TERMINU_TEXT[stavMimo]}
                        </Badge>
                      )}
                    </div>
                    <h1 className="font-display text-3xl md:text-4xl lg:text-[42px] font-bold tracking-tight [overflow-wrap:anywhere]">
                      {event.title}
                    </h1>
                    <div className="flex flex-wrap gap-4 mt-3 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="size-4" />
                        {activeDate ? formatLongDate(activeDate.event_date) : event.event_date}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-4" /> {activeDate?.event_time ?? event.event_time}
                      </span>
                      {sellableDates.length > 1 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Ticket className="size-4" /> {sellableDates.length}{" "}
                          {sellableDates.length <= 4 ? tr("ui.terminy_8627") : tr("ui.terminov")}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-4" /> {event.venue}, {event.city}
                      </span>
                      {event.facebook_event_url && (
                        <a
                          href={event.facebook_event_url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex items-center gap-1.5 underline-offset-2 hover:underline"
                        >
                          <Facebook className="size-4" /> {tr("ui.udalost_na_facebooku")}
                        </a>
                      )}
                      <ZdielatPodujatie nazov={event.title} />
                    </div>
                  </div>
                </div>

                {event.description && (
                  <div>
                    <h2 className="font-display font-semibold text-lg mb-2">
                      {tr("ui.o_podujati")}
                    </h2>
                    <p className="text-foreground/80 leading-relaxed whitespace-pre-line">
                      {event.description}
                    </p>
                  </div>
                )}

                {(event.media_links ?? []).length > 0 && (
                  <OdkazyPodujatiaVerejne odkazy={event.media_links} />
                )}

                {event.group_name && (
                  <Link
                    to="/events"
                    search={{ group: event.group_name }}
                    className="inline-flex items-center gap-2 rounded-tlacidlo border border-border/60 bg-card/60 px-4 py-2 text-sm hover:border-primary/50 transition-colors"
                  >
                    <Layers className="size-4 text-primary" />
                    {tr("ui.sucast_serie")} <strong>{event.group_name}</strong>
                    <span className="text-muted-foreground">{tr("ui.zobrazit_celu")}</span>
                  </Link>
                )}

                {(performers.data ?? []).length > 0 && (
                  <div>
                    <h2 className="font-display font-semibold text-lg mb-3">{tr("ui.ucinkuju")}</h2>
                    <div className="flex flex-wrap gap-3">
                      {(performers.data ?? []).map((p) => (
                        <Link
                          key={p.id}
                          to="/artists"
                          className="flex items-center gap-2.5 rounded-tlacidlo border border-border/60 bg-card/60 pl-1.5 pr-4 py-1.5 hover:border-primary/50 transition-colors"
                        >
                          {p.image_url ? (
                            <img
                              src={zmensenyObrazok(p.image_url, 400)}
                              alt=""
                              className="size-8 rounded-full object-cover"
                            />
                          ) : (
                            <div className="size-8 rounded-full bg-muted/50 grid place-items-center">
                              <Music className="size-3.5 text-muted-foreground" />
                            </div>
                          )}
                          <div className="leading-tight">
                            <div className="text-sm font-semibold">{p.name}</div>
                            {p.genre && (
                              <div className="text-[11px] text-muted-foreground">{p.genre}</div>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {sellableDates.length > 1 && (
                  <div>
                    <h2 className="font-display font-semibold text-lg mb-3">
                      {tr("ui.vyber_termin")}
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {sellableDates.map((d) => {
                        const active = d.id === activeDate?.id;
                        return (
                          <button
                            key={d.id}
                            onClick={() => {
                              if (active) return;
                              // Sedadlá platia vždy len pre jeden termín, takže
                              // pri prepnutí sa výber aj držané miesta zahodia.
                              if (activeDate)
                                void uvolniSedadla({
                                  data: {
                                    event_date_id: activeDate.id,
                                    session: getCartSessionId(),
                                  },
                                });
                              setSelected([]);
                              setDateId(d.id);
                            }}
                            className={`rounded-xl border px-4 py-2.5 text-left transition ${
                              active
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border/50 bg-card/40 hover:border-primary/50"
                            }`}
                          >
                            <div className="font-display font-semibold">
                              {formatShortDate(d.event_date)}{" "}
                              <span className="text-sm font-normal text-muted-foreground">
                                {d.event_time}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {dayNames[new Date(`${d.event_date}T00:00:00`).getDay()]}
                              {d.note ? ` · ${d.note}` : ""}
                            </div>
                            {!predajOnline(d.status) && (
                              <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                {STAV_TERMINU_TEXT[d.status]}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {sellableDates.length === 0 && (
                  <Card className="p-6 bg-card/60 border-dashed text-sm text-muted-foreground">
                    {tr("ui.podujatie_momentalne_nema_termin_v_predaji")}
                  </Card>
                )}

                {stavMimo ? (
                  <Card className="p-6 bg-card/60 border-border/50">
                    <h2 className="font-display font-semibold text-lg mb-2">
                      {STAV_TERMINU_TEXT[stavMimo]}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {STAV_TERMINU_ZAKAZNIK[stavMimo]}
                    </p>
                    {stavMimo === "sold_out" && (
                      <CakackaBox
                        eventId={event.id}
                        eventDateId={activeDate?.id ?? null}
                        className="mt-4 lg:hidden"
                      />
                    )}
                  </Card>
                ) : isMap && layout ? (
                  // Mapa je len v okne (otvorí sa tlačidlom); na mobile tu je
                  // prehľad vybraných miest, košík vpravo je len na desktope.
                  <Card className="p-5 lg:hidden rounded-[24px] border border-border bg-card dark:border-white/[0.18] dark:bg-[#12121f]">
                    <h2 className="font-display font-semibold text-lg mb-3">
                      {tr("ui.vstupenky")}
                    </h2>
                    {selected.length === 0 ? (
                      vypredane ? (
                        <p className="text-sm text-muted-foreground">{tr("ui.vypredane")}</p>
                      ) : (
                        <button
                          type="button"
                          onClick={otvorMapu}
                          className="w-full rounded-2xl border border-dashed border-border p-4 text-left dark:border-white/[0.22]"
                        >
                          <span className="block text-sm font-medium">
                            {tr("ui.zatial_nemas_vybrane_miesto")}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {tr("ui.otvor_mapu_saly")}
                          </span>
                        </button>
                      )
                    ) : (
                      <>
                        {zoznamMiest}
                        <button
                          type="button"
                          onClick={otvorMapu}
                          className="mt-2 text-sm font-medium text-primary hover:underline"
                        >
                          {tr("ui.zmenit_miesta")}
                        </button>
                      </>
                    )}
                  </Card>
                ) : (
                  <Card
                    ref={vyberRef}
                    className={`p-6 bg-card/60 border-border/50 transition-shadow ${
                      zvyrazniVyber ? "ring-2 ring-primary shadow-glow" : ""
                    }`}
                  >
                    <h2 className="font-display font-semibold text-lg mb-3">
                      {tr("ui.vstupenky")}
                    </h2>
                    {maTypy ? (
                      <div className="space-y-3">
                        {typyVPredaji.length === 0 && (
                          <p className="text-sm text-muted-foreground">
                            {tr("ui.momentalne_sa_nepredava_ziadna_vstupenka")}
                          </p>
                        )}
                        {typyVPredaji.map((t) => {
                          const n = qtyTypu[t.id] ?? 0;
                          const nastav = (v: number) => nastavTyp(t.id, v);
                          return (
                            <div key={t.id} className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-medium">{t.name}</div>
                                <div className="text-sm text-muted-foreground">
                                  {tr("ui.x_ks_68ae", { p1: cenaTypu(t, basePrice).toFixed(2) })}
                                  {t.sale_to && (
                                    <span className="text-primary">
                                      {" "}
                                      {tr("ui.tato_cena_do_x", { sale_to: casVlny(t.sale_to) })}
                                    </span>
                                  )}
                                  {t.id === vlny.data?.aktivna && vlny.data.zostatok != null && (
                                    <span className="text-primary">
                                      {" "}
                                      · za túto cenu ešte {vlny.data.zostatok} ks
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <Button
                                  size="icon"
                                  variant="outline"
                                  onClick={() => nastav(n - 1)}
                                  disabled={n === 0}
                                  aria-label={tr("ui.ubrat_x", { name: t.name })}
                                >
                                  <Minus className="size-4" />
                                </Button>
                                <div className="w-8 text-center font-semibold">{n}</div>
                                <Button
                                  size="icon"
                                  variant="outline"
                                  onClick={() => nastav(n + 1)}
                                  aria-label={tr("ui.pridat_x", { name: t.name })}
                                >
                                  <Plus className="size-4" />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                        {typyNeskor.length > 0 && (
                          <div className="border-t border-border/40 pt-3 space-y-1.5">
                            {typyNeskor.map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-3 text-sm text-muted-foreground"
                              >
                                <span>{t.name}</span>
                                <span>
                                  {tr("ui.x_od_x", {
                                    p1: cenaTypu(t, basePrice).toFixed(2),
                                    sale_from: casVlny(t.sale_from!),
                                  })}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-medium">
                            {event.sale_type === "standing" ? tr("ui.statie") : tr("ui.sedenie")}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {tr("ui.x_ks_68ae", { p1: basePrice.toFixed(2) })}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => setQty(Math.max(1, qty - 1))}
                          >
                            <Minus className="size-4" />
                          </Button>
                          <div className="w-10 text-center font-semibold">{qty}</div>
                          <Button size="icon" variant="outline" onClick={() => setQty(qty + 1)}>
                            <Plus className="size-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </Card>
                )}

                {/* Venue map */}
                <div>
                  <h2 className="font-display font-semibold text-lg mb-3">
                    {tr("ui.ako_sa_tam_dostat")}
                  </h2>
                  <div className="rounded-xl overflow-hidden border border-border/50 aspect-[16/9] bg-muted">
                    <iframe
                      title={tr("ui.mapa_miesta")}
                      width="100%"
                      height="100%"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      src={`https://www.google.com/maps?q=${encodeURIComponent(
                        `${event.venue}, ${event.address ?? ""} ${event.city}`,
                      )}&output=embed`}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {event.venue}
                    {event.address ? `, ${event.address}` : ""}, {event.city}
                  </p>
                </div>

                <CestovanieKPodujatiu eventId={event.id} mesto={event.city ?? null} />

                <GaleriaVerejna obrazky={event.gallery ?? []} nazov={event.title} />

                {/* Conditions + FAQ */}
                <div>
                  <h2 className="font-display font-semibold text-lg mb-3">
                    {tr("ui.podmienky_vstupu_a_caste_otazky")}
                  </h2>
                  <Accordion
                    type="single"
                    collapsible
                    className="rounded-xl border border-border/50 bg-card/40"
                  >
                    <AccordionItem value="entry" className="px-4">
                      <AccordionTrigger className="text-sm font-semibold">
                        {tr("ui.podmienky_vstupu")}
                      </AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground space-y-1">
                        <p>{tr("ui.vstup_je_povoleny_od_16_rokov_deti_do_12_rok")}</p>
                        <p>{tr("ui.pri_vstupe_ukaz_qr_kod_z_emailu_alebo_z_tejt")}</p>
                        <p>{tr("ui.dvere_sa_otvaraju_60_minut_pred_zaciatkom_po")}</p>
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="ticket" className="px-4">
                      <AccordionTrigger className="text-sm font-semibold">
                        {tr("ui.musim_vstupenku_tlacit")}
                      </AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        {tr("ui.nie_staci_qr_kod_na_mobile_ak_chces_vstupenk")}
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="refund" className="px-4">
                      <AccordionTrigger className="text-sm font-semibold">
                        {tr("ui.mozem_vstupenku_vratit_alebo_vymenit")}
                      </AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        {tr("ui.vstupenku_na_podujatie_s_pevnym_terminom_nem")}
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="payment" className="px-4 border-b-0">
                      <AccordionTrigger className="text-sm font-semibold">
                        {tr("ui.ake_sposoby_platby_akceptujete")}
                      </AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        {tr("ui.platobnou_kartou_visa_mastercard_a_bankovym_")}
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </div>

              <Card
                className={`hidden lg:block p-6 h-fit lg:sticky lg:top-[120px] ${
                  isMap
                    ? "rounded-[24px] border border-border bg-card dark:border-white/[0.18] dark:bg-[#12121f]"
                    : "bg-card/60 border-border/50"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="font-display font-semibold text-xl">
                    {isMap ? tr("ui.vstupenky") : tr("ui.kosik")}
                  </h2>
                  {isMap ? (
                    <span className="text-sm text-muted-foreground">
                      {tr("ui.od_cena", { cena: cena(priceFrom) })}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      {pocetKusov} {tr("ui.ks_05f3")}
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground mb-4">
                  <div className="line-clamp-1">{event.title}</div>
                  {activeDate && (
                    <div className="mt-0.5">
                      {formatLongDate(activeDate.event_date)} · {activeDate.event_time}
                    </div>
                  )}
                </div>

                {isMap ? (
                  selected.length === 0 ? (
                    vypredane || stavMimo ? null : (
                      <button
                        type="button"
                        onClick={otvorMapu}
                        className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-border p-4 text-left transition-colors hover:border-primary/60 dark:border-white/[0.22]"
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                          <Armchair className="size-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {tr("ui.zatial_nemas_vybrane_miesto")}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {tr("ui.otvor_mapu_saly")}
                          </span>
                        </span>
                      </button>
                    )
                  ) : (
                    <div>
                      <div className="mb-2 text-sm text-muted-foreground">
                        {pocetMiest(selected.length)}
                      </div>
                      {zoznamMiest}
                      <button
                        type="button"
                        onClick={otvorMapu}
                        className="mt-2 text-sm font-medium text-primary hover:underline"
                      >
                        {tr("ui.zmenit_miesta")}
                      </button>
                    </div>
                  )
                ) : (
                  <div className="rounded-md border border-border/40 bg-muted/20 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        {tr("ui.pocet_vstupeniek_7ec0")}
                      </span>
                      <span className="font-semibold">{pocetKusov}</span>
                    </div>
                    {maTypy ? (
                      // Výber priamo v košíku — skôr bol len súhrn a „+“ bolo ďaleko
                      // v obsahu stránky, zákazník ho prehliadol (30. 12. 2026).
                      typyVPredaji.map((t) => {
                        const n = qtyTypu[t.id] ?? 0;
                        return (
                          <div key={t.id} className="mt-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-medium">{t.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {cena(cenaTypu(t, basePrice))}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <Button
                                size="icon"
                                variant="outline"
                                className="size-8"
                                onClick={() => nastavTyp(t.id, n - 1)}
                                disabled={n === 0}
                                aria-label={tr("ui.ubrat_x", { name: t.name })}
                              >
                                <Minus className="size-3.5" />
                              </Button>
                              <div className="w-6 text-center font-semibold">{n}</div>
                              <Button
                                size="icon"
                                variant="outline"
                                className="size-8"
                                onClick={() => nastavTyp(t.id, n + 1)}
                                aria-label={tr("ui.pridat_x", { name: t.name })}
                              >
                                <Plus className="size-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-muted-foreground">{tr("ui.cena_za_kus")}</span>
                        <span className="font-display font-semibold">{cena(basePrice)}</span>
                      </div>
                    )}
                  </div>
                )}

                {!(isMap && selected.length === 0) && (
                  <>
                    <div className="mt-4 pt-4 border-t border-border/40 flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">{tr("ui.celkova_cena")}</span>
                      <span className="font-display text-2xl font-bold">{cena(total)}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground text-right mt-0.5">
                      {tr("ui.vratane_dph_ziadne_skryte_poplatky")}
                    </div>
                  </>
                )}

                {stavMimo && stavMimo !== "sold_out" ? (
                  <p className="mt-5 rounded-lg border border-dashed border-border/60 p-4 text-sm text-muted-foreground">
                    {STAV_TERMINU_ZAKAZNIK[stavMimo]}
                  </p>
                ) : vypredane ? (
                  <>
                    {isMap && (
                      <button type="button" disabled className={`${HLAVNE_TLACIDLO} mt-5 w-full`}>
                        {tr("ui.vypredane")}
                      </button>
                    )}
                    <CakackaBox
                      eventId={event.id}
                      eventDateId={activeDate?.id ?? null}
                      className="mt-5"
                    />
                  </>
                ) : isMap && selected.length === 0 ? (
                  <button
                    type="button"
                    data-navrat-fokusu
                    onClick={otvorMapu}
                    disabled={!activeDate || !layout}
                    className={`${HLAVNE_TLACIDLO} mt-4 w-full`}
                  >
                    <Armchair className="size-5" />
                    {tr("ui.vybrat_miesta")}
                  </button>
                ) : isMap ? (
                  <button
                    type="button"
                    data-navrat-fokusu
                    onClick={checkout}
                    disabled={submitting || !activeDate}
                    className={`${HLAVNE_TLACIDLO} mt-5 w-full`}
                  >
                    <Ticket className="size-5" />
                    {tr("ui.kupit_vstupenky")}
                  </button>
                ) : (
                  <Button
                    data-navrat-fokusu
                    onClick={checkout}
                    disabled={submitting || !activeDate}
                    className="w-full mt-5 bg-gradient-flame text-primary-foreground shadow-glow"
                    size="lg"
                  >
                    <Ticket className="size-4 mr-2" />
                    {tr("ui.kupit_vstupenky")}
                  </Button>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] text-muted-foreground">
                  <div className="flex flex-col items-center text-center gap-1 p-1.5 rounded-md border border-border/40">
                    <ShieldCheck className="size-3.5 text-emerald-500" />
                    {tr("ui.bezpecna_platba")}
                  </div>
                  <div className="flex flex-col items-center text-center gap-1 p-1.5 rounded-md border border-border/40">
                    <QrCode className="size-3.5 text-primary" />
                    {tr("ui.qr_vstupenka")}
                  </div>
                  <div className="flex flex-col items-center text-center gap-1 p-1.5 rounded-md border border-border/40">
                    <Mail className="size-3.5 text-primary" />
                    {tr("ui.email_do_1_min")}
                  </div>
                </div>
              </Card>
              {event?.id && <BurzaPodujatia eventId={event.id} />}
            </div>

            {/* Mobilná spodná lišta. Pri mape sály: od X €, voľné miesta a Vybrať
            miesta; s výberom suma, „2 miesta, zmeniť“ a Kúpiť vstupenky. */}
            {isMap ? (
              <div
                data-spodna-lista
                className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-center gap-3 border-t border-border bg-background/95 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.15)] backdrop-blur dark:border-white/[0.18] dark:bg-[#12121f]/95"
              >
                <div className="min-w-0 flex-1">
                  {selected.length === 0 ? (
                    <>
                      <div className="font-display text-xl font-bold leading-tight">
                        {tr("ui.od_cena", { cena: cena(priceFrom) })}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {stavMimo && stavMimo !== "sold_out"
                          ? STAV_TERMINU_TEXT[stavMimo]
                          : vypredane
                            ? tr("ui.vypredane")
                            : pocetVolnych(availableCount)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-display text-xl font-bold leading-tight">
                        {cena(total)}
                      </div>
                      <button
                        type="button"
                        data-navrat-fokusu
                        onClick={otvorMapu}
                        className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {tr("ui.x_zmenit", { miesta: pocetMiest(selected.length) })}
                      </button>
                    </>
                  )}
                </div>
                {selected.length === 0 ? (
                  <button
                    type="button"
                    data-navrat-fokusu
                    onClick={otvorMapu}
                    disabled={!activeDate || !layout || vypredane || !!stavMimo}
                    className={`${HLAVNE_TLACIDLO} shrink-0`}
                  >
                    {vypredane ? (
                      tr("ui.vypredane")
                    ) : (
                      <>
                        <Armchair className="size-5" />
                        {tr("ui.vybrat_miesta")}
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={checkout}
                    disabled={submitting || !activeDate || !!stavMimo}
                    className={`${HLAVNE_TLACIDLO} shrink-0`}
                  >
                    {tr("ui.kupit_vstupenky")}
                  </button>
                )}
              </div>
            ) : (
              <div
                data-spodna-lista
                className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] flex items-center gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.15)]"
              >
                <div className="flex-1 min-w-0">
                  {!(isMap && selected.length === 0) && (
                    <div className="text-[11px] text-muted-foreground">
                      {isMap
                        ? tr("ui.vybrane_x", { pocet: selected.length })
                        : tr("ui.x_ks_vstupeniek", { pocetKusov: pocetKusov })}
                    </div>
                  )}
                  <div className="font-display text-xl font-bold leading-none">
                    {isMap && selected.length === 0
                      ? tr("ui.od_cena", { cena: cena(priceFrom) })
                      : cena(total)}
                  </div>
                </div>
                {isMap && !stavMimo && !vypredane && (
                  <Button
                    data-navrat-fokusu
                    variant={selected.length === 0 ? "default" : "outline"}
                    onClick={otvorMapu}
                    disabled={!activeDate || !layout}
                    className={
                      selected.length === 0
                        ? "bg-gradient-flame text-primary-foreground shadow-glow"
                        : ""
                    }
                  >
                    {selected.length === 0 ? (
                      <>
                        <Armchair className="size-4 mr-2" />
                        {tr("ui.vybrat_miesta")}
                      </>
                    ) : (
                      tr("ui.zmenit")
                    )}
                  </Button>
                )}
                {!(isMap && selected.length === 0) && (
                  <Button
                    onClick={checkout}
                    disabled={
                      submitting || !activeDate || !!stavMimo || (isMap && selected.length === 0)
                    }
                    className="bg-gradient-flame text-primary-foreground shadow-glow"
                  >
                    <Ticket className="size-4 mr-2" />
                    {tr("ui.do_checkoutu")}
                  </Button>
                )}
              </div>
            )}
            {isMap && layout && activeDate && (
              <OknoVyberuMiest
                open={oknoMapy}
                onOpenChange={setOknoMapy}
                nazov={event.title}
                datum={`${formatLongDate(activeDate.event_date)} · ${activeDate.event_time}`}
                miesto={[event.venue, event.city].filter(Boolean).join(", ")}
                mapa={{
                  layout,
                  basePrice,
                  vipPrice,
                  zonePrices,
                  inventory,
                  selected: selected.map((x) => x.seat_id),
                  onToggle: toggleSeat,
                }}
                zony={zony}
                formatCeny={cena}
                tmavy={tmava}
                zoznam={zoznamMiest}
                pocet={selected.length}
                pocetText={pocetMiest(selected.length)}
                hlaska={hlaskaOkna}
                suma={cena(total)}
              />
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

function InfoRiadok({
  icon,
  label,
  value,
  warn,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd
          className={`mt-0.5 line-clamp-2 break-words font-medium ${warn ? "text-amber-500" : ""}`}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}
