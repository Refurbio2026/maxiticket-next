import { createFileRoute, Link } from "@tanstack/react-router";
import { predajNaPokladni } from "@/lib/stav-terminu";
import { jeVPredaji } from "@/lib/cenove-vlny";
import { cenaTypu } from "@/lib/typ-vstupenky";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { type Ticket } from "@/lib/local-db";
import { useEvents } from "@/hooks/use-events";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { getFiscalSettings } from "@/lib/fiscal.functions";
import {
  useActivePosSession,
  useClosePosSession,
  useCreatePosSale,
  usePosCashiers,
  usePosClosingPreview,
  usePosSales,
  useVoidPosSale,
  setActiveSessionId,
  type PosCashierRecord,
} from "@/hooks/use-pos";
import { emailPosSaleTickets, listPosKategorie, type PosSaleRecord } from "@/lib/pos.functions";
import { VyberPodujatiaPokladne } from "@/components/pos/VyberPodujatiaPokladne";
import { previewCoupon } from "@/lib/coupons.functions";
import { printTickets } from "@/lib/print-tickets";
import { getReceiptDocument } from "@/lib/pos-documents.functions";
import { downloadBase64 } from "@/lib/download";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Banknote,
  CreditCard,
  Building2,
  Gift,
  Plus,
  Minus,
  Trash2,
  Printer,
  Mail,
  Ticket as TicketIcon,
  Receipt,
  Calendar,
  TrendingUp,
  Ban,
  FileText,
  ShoppingCart,
  LogOut,
  UserCircle2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { CashierLoginGate } from "@/components/pos/CashierLoginGate";
import { BlokovanieMiestDialog } from "@/components/admin/BlokovanieMiestDialog";
import { PosSeatPicker, usePosLayout, type PosSeat } from "@/components/pos/PosSeatPicker";
import { useQueryClient } from "@tanstack/react-query";
import { dizajnPreTlac } from "@/lib/dizajn-vstupenky.functions";

export const Route = createFileRoute("/organizer/pos/")({
  head: () => ({ meta: [{ title: "Pokladňa · eticketo.eu" }] }),
  component: PosPage,
});

type CartItem = { ticket: Ticket; qty: number };

/** Id „virtuálnych“ položiek košíka: základné vstupné a cenová kategória. */
const ZAKLAD = "zaklad";
const KAT = "kat:";

/** Čo poslať serveru za položku košíka (typ, kategória alebo základné vstupné). */
function polozkaPreServer(id: string): { ticket_type_id?: string; kategoria_id?: string } {
  if (id === ZAKLAD) return {};
  if (id.startsWith(KAT)) return { kategoria_id: id.slice(KAT.length) };
  return { ticket_type_id: id };
}
type PaymentMethod = "cash" | "card" | "transfer" | "free";

function PosPage() {
  const { t: tr } = useI18n();
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: events = [] } = useEvents({ scope: "mine" });
  const [eventId, setEventId] = useState<string>("");
  const [dateId, setDateId] = useState<string>("");
  const [blokovanie, setBlokovanie] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  /** Sedadlá vybrané v mape sály — každé je samostatná položka s cenou podľa zóny. */
  const [seats, setSeats] = useState<PosSeat[]>([]);
  /** Typ vstupenky pri sedadle (ZŤP…) — len typy s povolením pre sedadlá. */
  const [typSedadla, setTypSedadla] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const [discountPct, setDiscountPct] = useState<number>(0);
  const [promo, setPromo] = useState<string>("");
  /**
   * Kupón overený serverom (`null` = nie je uplatnený). Držíme si aj typ zľavy,
   * aby sa suma prepočítala pri zmene košíka bez ďalšieho dotazu; záväzne ju
   * aj tak počíta server pri uložení predaja.
   */
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    /** Zľava, ktorú server vypočítal pre `preSumu` (pri poukaze aj zo zostatku). */
    zlava: number;
    preSumu: number;
  } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [lastSale, setLastSale] = useState<PosSaleRecord | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);

  // Pokladničný doklad sa generuje na serveri a odkladá k objednávke, takže sa
  // dá stiahnuť aj neskôr z prehľadu predajov — nielen hneď po predaji.
  const fetchReceipt = useServerFn(getReceiptDocument);
  const nacitajDizajnTlace = useServerFn(dizajnPreTlac);
  const emailTickets = useServerFn(emailPosSaleTickets);
  const [emailBusy, setEmailBusy] = useState(false);
  const posliEmailom = async (orderId: string) => {
    const email = prompt(t("orgPos.emailPrompt"))?.trim();
    if (!email) return;
    setEmailBusy(true);
    try {
      const r = await emailTickets({ data: { order_id: orderId, email } });
      if (r.sent) toast.success(r.message);
      else toast.error(r.message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setEmailBusy(false);
    }
  };
  const stiahniDoklad = async (orderId: string) => {
    setReceiptBusy(true);
    try {
      const doc = await fetchReceipt({ data: { order_id: orderId, refresh: false } });
      downloadBase64(doc.filename, doc.base64);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("posx.receiptFailed"));
    } finally {
      setReceiptBusy(false);
    }
  };

  // Smena aj tržby sú v databáze; prehliadač si pamätá len to, ktorá smena je
  // otvorená na tejto pokladni.
  const { session: activeSession, activate } = useActivePosSession();
  const { data: cashiers = [] } = usePosCashiers();
  const activeCashier: PosCashierRecord | null =
    cashiers.find((c) => c.id === activeSession?.cashier_id) ?? null;

  const checkCouponFn = useServerFn(previewCoupon);
  const createSale = useCreatePosSale();
  const voidSaleMutation = useVoidPosSale();

  // Bez `from` server vezme začiatok dnešného dňa v Bratislave.
  const { data: todayStats } = usePosClosingPreview({
    enabled: !!activeSession,
  });
  const { data: recentSales = [] } = usePosSales({ limit: 8 });

  const selectedEvent = useMemo(() => events.find((e) => e.id === eventId), [events, eventId]);
  const sellableDates = useMemo(() => {
    // Slovenský dátum, rovnako ako server — v UTC by pokladňa medzi polnocou
    // a 1:00/2:00 ponúkla včerajší termín a server by predaj odmietol.
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
    return (selectedEvent?.dates ?? []).filter(
      (d) => predajNaPokladni(d.status) && d.event_date >= today,
    );
  }, [selectedEvent]);
  const activeDate = sellableDates.find((d) => d.id === dateId) ?? sellableDates[0];
  const { layout: hallLayout } = usePosLayout(selectedEvent);
  const basePrice = Number(selectedEvent?.base_price ?? selectedEvent?.tickets?.[0]?.price ?? 0);
  const typyPreSedadla = (selectedEvent?.tickets ?? []).filter(
    (tk) => tk.for_seats && jeVPredaji(tk),
  );
  // Cenové kategórie organizátora (ZŤP, dieťa…) — platia na každé jeho
  // podujatie. V košíku sú to „virtuálne“ typy s id `kat:<uuid>`; server
  // dostane `kategoria_id` a cenu prepočíta sám.
  const fetchKategorie = useServerFn(listPosKategorie);
  const { data: kategorie = [] } = useQuery({
    queryKey: ["pos-kategorie", "me"],
    queryFn: () => fetchKategorie({ data: {} }),
  });
  const typyKategorii: Ticket[] = kategorie
    .filter((k) => k.aktivna)
    .map((k) => ({
      id: `${KAT}${k.id}`,
      name: k.nazov,
      price: 0,
      quantity: 0,
      discount_pct: k.zlava_pct,
      for_seats: true,
    }));
  // Podujatie bez sály a bez typov vstupeniek sa predáva za základnú cenu.
  const typyBezSedadla = (selectedEvent?.tickets ?? []).filter(
    (tk) => jeVPredaji(tk) && !(hallLayout && tk.for_seats),
  );
  const zakladneVstupne: Ticket | null =
    selectedEvent && !hallLayout && typyBezSedadla.length === 0 && basePrice > 0
      ? { id: ZAKLAD, name: "Vstupné", price: basePrice, quantity: 0 }
      : null;
  const typPreSedadlo = (seatId: string) =>
    [...typyPreSedadla, ...typyKategorii].find((tk) => tk.id === typSedadla[seatId]) ?? null;
  /** Rovnaký výpočet ako server (`cenaTypu`) — pokladník vidí, čo sa naúčtuje. */
  const cenaSedadla = (x: PosSeat) => {
    const typ = typPreSedadlo(x.seat_id);
    return typ ? cenaTypu(typ, x.price) : x.price;
  };
  const cenaListka = (tk: Ticket) => cenaTypu(tk, basePrice);
  const vipPrice = selectedEvent?.vip_price != null ? Number(selectedEvent.vip_price) : basePrice;

  // Sedadlo patrí termínu — po prepnutí podujatia alebo termínu výber neplatí.
  useEffect(() => {
    setSeats([]);
  }, [eventId, activeDate?.id]);

  const toggleSeat = (s: PosSeat) =>
    setSeats((prev) =>
      prev.some((x) => x.seat_id === s.seat_id)
        ? prev.filter((x) => x.seat_id !== s.seat_id)
        : [...prev, s],
    );
  const pocetPoloziek = cart.length + seats.length;

  // Pri prepnutí podujatia sa výber termínu prestaví na najbližší.
  useEffect(() => {
    setDateId(sellableDates[0]?.id ?? "");
  }, [eventId, sellableDates]);

  // Kupón môže platiť len na jedno podujatie — po prepnutí sa musí overiť znovu.
  useEffect(() => {
    setAppliedCoupon(null);
    setPromo("");
  }, [eventId]);

  const subtotal =
    cart.reduce((s, i) => s + cenaListka(i.ticket) * i.qty, 0) +
    seats.reduce((s, x) => s + cenaSedadla(x), 0);
  // Ceny po kusoch pre náhľad kupónu „N + M zdarma“ (záväzne počíta server).
  const cenyKusov = [
    ...cart.flatMap((i) => Array.from({ length: i.qty }, () => cenaListka(i.ticket))),
    ...seats.map((x) => cenaSedadla(x)),
  ];
  // Kupón má prednosť pred ručnou zľavou. Zľavu kupónu počíta server
  // (`previewCoupon`) — pri poukaze odráta len zostatok, nie nominál, a
  // pokladňa predtým ukazovala inú sumu, než sa zaúčtovala.
  const kuponAktualny = !!appliedCoupon && appliedCoupon.preSumu === subtotal;
  const discount = appliedCoupon
    ? kuponAktualny
      ? appliedCoupon.zlava
      : 0
    : Math.round(((subtotal * discountPct) / 100) * 100) / 100;
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  // Zmena košíka pri uplatnenom kupóne: zľavu treba nechať prepočítať serverom.
  // Kým nepríde odpoveď, predaj sa nedá dokončiť (`kuponAktualny`).
  useEffect(() => {
    if (!appliedCoupon || appliedCoupon.preSumu === subtotal || !eventId) return;
    let zrusene = false;
    checkCouponFn({
      data: {
        code: appliedCoupon.code,
        event_id: eventId,
        amount: subtotal,
        unit_prices: cenyKusov,
      },
    })
      .then((r) => {
        if (zrusene) return;
        if (!r.ok) {
          setAppliedCoupon(null);
          toast.error(r.message || t("orgPos.invalidPromo"));
          return;
        }
        setAppliedCoupon({ code: r.code, zlava: r.discount, preSumu: subtotal });
      })
      .catch(() => {
        if (!zrusene) setAppliedCoupon(null);
      });
    return () => {
      zrusene = true;
    };
    // `cenyKusov` je nové pole pri každom vykreslení; prepočet má zmysel len pri
    // zmene sumy košíka (zloženie sa bez zmeny sumy nemení).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedCoupon, subtotal, eventId, checkCouponFn, t]);

  const addToCart = (t: Ticket) => {
    setCart((c) => {
      const i = c.findIndex((x) => x.ticket.id === t.id);
      if (i >= 0) {
        const next = [...c];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...c, { ticket: t, qty: 1 }];
    });
  };
  const inc = (id: string) =>
    setCart((c) => c.map((i) => (i.ticket.id === id ? { ...i, qty: i.qty + 1 } : i)));
  const dec = (id: string) =>
    setCart((c) =>
      c.flatMap((i) => (i.ticket.id === id ? (i.qty <= 1 ? [] : [{ ...i, qty: i.qty - 1 }]) : [i])),
    );
  const remove = (id: string) => setCart((c) => c.filter((i) => i.ticket.id !== id));
  /**
   * Kupón overuje server nad tabuľkou `coupons`. Predtým tu bola trojica kódov
   * natvrdo v komponente — dala sa prečítať z JavaScriptu a použiť donekonečna.
   * Toto je len náhľad, záväzne kupón uplatní až `createPosSale`.
   */
  const applyPromo = async () => {
    const code = promo.trim().toUpperCase();
    if (!code || !eventId) return;
    setCheckingPromo(true);
    try {
      const result = await checkCouponFn({
        data: { code, event_id: eventId, amount: subtotal, unit_prices: cenyKusov },
      });
      if (!result.ok) {
        setAppliedCoupon(null);
        toast.error(result.message || t("orgPos.invalidPromo"));
        return;
      }
      setAppliedCoupon({ code: result.code, zlava: result.discount, preSumu: subtotal });
      setDiscountPct(0);
      toast.success(`${result.code}: −€${result.discount.toFixed(2)}`);
    } catch (e) {
      setAppliedCoupon(null);
      toast.error(e instanceof Error ? e.message : t("orgPos.invalidPromo"));
    } finally {
      setCheckingPromo(false);
    }
  };

  const clearPromo = () => {
    setPromo("");
    setAppliedCoupon(null);
  };

  const checkout = async (method: PaymentMethod) => {
    if (!user || !selectedEvent || pocetPoloziek === 0) return;
    if (!activeCashier || !activeSession) {
      toast.error(t("orgPos.loginCashierFirst"));
      return;
    }
    if (!activeCashier.permissions.includes("sale")) {
      toast.error(t("orgPos.noSalePermission"));
      return;
    }
    if (!activeDate) {
      toast.error(t("posx.noDateOnSale"));
      return;
    }
    // Platobný terminál nie je s pokladňou prepojený. Predtým „simulácia"
    // vždy schválila platbu s vymysleným autorizačným kódom a predaj sa uložil
    // ako zaplatený kartou, hoci nikto nič nestrhol. Teraz pokladník platbu
    // prevedie na vlastnom termináli a výslovne potvrdí, že prešla.
    if (method === "card" && !confirm(t("orgPos.cardConfirm", { suma: total.toFixed(2) }))) {
      return;
    }
    setProcessing(true);
    try {
      // Ceny počíta server z databázy — pokladňa posiela len to, ČO predáva.
      const sale = await createSale.mutateAsync({
        session_id: activeSession.id,
        event_id: selectedEvent.id,
        event_date_id: activeDate.id,
        payment_method: method,
        discount_pct: appliedCoupon ? 0 : discountPct,
        promo_code: appliedCoupon ? appliedCoupon.code : null,
        items: [
          ...cart.map((i) => ({ ...polozkaPreServer(i.ticket.id), quantity: i.qty })),
          ...seats.map((x) => ({
            seat_id: x.seat_id,
            seat_label: x.label,
            quantity: 1,
            ...(typPreSedadlo(x.seat_id) ? polozkaPreServer(typSedadla[x.seat_id]) : {}),
          })),
        ],
      });

      setLastSale({
        id: sale.order_id,
        receipt_number: sale.receipt_number,
        created_at: new Date().toISOString(),
        event_id: selectedEvent.id,
        event_title: selectedEvent.title,
        event_date: `${activeDate.event_date} ${activeDate.event_time}`,
        cashier_id: activeCashier.id,
        cashier_name: activeCashier.display_name,
        pos_session_id: activeSession.id,
        payment_method: method,
        status: "paid",
        subtotal: sale.subtotal,
        discount: sale.discount,
        total: sale.total,
        items: [
          ...cart.map((i) => ({
            label: i.ticket.name,
            quantity: i.qty,
            unit_price: cenaListka(i.ticket),
          })),
          ...seats.map((x) => ({
            label: typPreSedadlo(x.seat_id)
              ? `${x.label} · ${typPreSedadlo(x.seat_id)!.name}`
              : x.label,
            quantity: 1,
            unit_price: cenaSedadla(x),
          })),
        ],
        tickets: sale.tickets,
      });
      setCart([]);
      setSeats([]);
      setDiscountPct(0);
      clearPromo();
      toast.success(t("orgPos.saleCompleted", { number: sale.receipt_number }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("orgPos.paymentError"));
    } finally {
      setProcessing(false);
      // Predané (alebo medzitým cudzím predajom obsadené) sedadlá sa ukážu hneď.
      if (seats.length > 0 && activeDate) {
        void queryClient.invalidateQueries({ queryKey: ["seat-availability", activeDate.id] });
      }
    }
  };

  const recent = recentSales;

  const voidLast = async (id: string) => {
    if (!activeSession) return;
    const reason = prompt(t("orgPos.voidReasonPrompt")) || "";
    if (!reason) return;
    try {
      await voidSaleMutation.mutateAsync({
        order_id: id,
        session_id: activeSession.id,
        reason,
      });
      toast.success(t("orgPos.saleVoided"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("ui.storno_zlyhalo"));
    }
  };

  // Cashier login gate — must happen before everything else.
  if (user && !activeSession) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-4xl font-bold tracking-tight">{t("orgPos.titleEkasa")}</h1>
        <CashierLoginGate organizerId={user.id} onAuthed={(_c, s) => activate(s.id)} />
      </div>
    );
  }

  const logoutCashier = async () => {
    if (!activeSession) return;
    if (!confirm(t("orgPos.logoutConfirm"))) return;
    // Odhlásenie smenu NEZATVÁRA — predtým ju zavrelo bez uzávierky aj bez
    // oprávnenia `close_register` a smena už uzávierku nedostala. Smena beží
    // ďalej (po prihlásení sa pokladník vráti do nej) a zatvára ju uzávierka.
    setActiveSessionId(null);
    activate(null);
    setCart([]);
    setSeats([]);
    setEventId("");
    toast.success(t("orgPos.cashierLoggedOut"));
  };

  // No events at all
  if (events.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-4xl font-bold tracking-tight">{t("orgPos.titlePos")}</h1>
        <Card className="p-12 text-center bg-card/60 border-dashed border-border/50 max-w-xl mx-auto">
          <TicketIcon className="size-12 text-muted-foreground mx-auto mb-4" />
          <div className="font-display text-xl font-bold">{t("orgPos.createEventFirst")}</div>
          <p className="text-sm text-muted-foreground mt-2">{t("orgPos.createEventDesc")}</p>
          <Button asChild className="mt-6 bg-gradient-flame text-primary-foreground shadow-glow">
            <Link to="/organizer/events/new">{t("orgPos.createEvent")}</Link>
          </Button>
        </Card>
      </div>
    );
  }

  // POS not opened yet — show event picker gate
  if (!eventId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">{t("orgPos.openPos")}</h1>
          <p className="text-muted-foreground mt-1">{t("orgPos.openPosDesc")}</p>
        </div>
        <Card className="p-8 bg-card/60 border-border/50 max-w-2xl">
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
            {t("orgPos.selectEvent")}
          </div>
          <VyberPodujatiaPokladne
            events={events}
            vybrane={eventId}
            onVyber={(id) => {
              setEventId(id);
              toast.success(t("orgPos.posOpened"));
            }}
          />
          <p className="text-xs text-muted-foreground mt-4 text-center">
            {t("orgPos.afterOpenDesc")}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">{t("orgPos.titlePos")}</h1>
          <p className="text-muted-foreground mt-1">{t("orgPos.posSubtitle")}</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {activeCashier && (
            <Badge
              variant="default"
              className="gap-1.5 bg-primary/15 text-primary border-primary/30"
            >
              <UserCircle2 className="size-3.5" /> {activeCashier.display_name}
            </Badge>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to="/organizer/pos/closing">
              <FileText className="size-4 mr-2" /> {t("orgPos.dailyClosing")}
            </Link>
          </Button>
          <Button size="sm" variant="outline" onClick={logoutCashier}>
            <LogOut className="size-4 mr-2" /> {t("orgPos.logoutCashier")}
          </Button>
        </div>
      </div>

      {/* Dashboard tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat
          label={t("orgPos.statRevenue")}
          value={`€${(todayStats ? todayStats.cash_total + todayStats.card_total + todayStats.transfer_total : 0).toLocaleString("sk-SK")}`}
          icon={<TrendingUp className="size-4 text-primary" />}
        />
        <Stat
          label={t("orgPos.statCash")}
          value={`€${todayStats?.cash_total.toLocaleString("sk-SK") ?? 0}`}
          icon={<Banknote className="size-4 text-primary" />}
        />
        <Stat
          label={t("orgPos.statCard")}
          value={`€${todayStats?.card_total.toLocaleString("sk-SK") ?? 0}`}
          icon={<CreditCard className="size-4 text-primary" />}
        />
        <Stat
          label={t("orgPos.statTickets")}
          value={String(todayStats?.tickets_count ?? 0)}
          icon={<TicketIcon className="size-4 text-primary" />}
        />
        <Stat
          label={t("orgPos.statVoids")}
          value={`€${todayStats?.voided_total.toLocaleString("sk-SK") ?? 0}`}
          icon={<Ban className="size-4 text-destructive" />}
        />
      </div>

      {/* ORP / eKasa card */}
      <OrpStatusCard />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT: event + tickets */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5 bg-card/60 border-border/50">
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
              {t("orgPos.selectEvent")}
            </div>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("orgPos.noEvents")}{" "}
                <Link to="/organizer/events/new" className="text-primary underline">
                  {t("orgPos.addEvent")}
                </Link>
              </p>
            ) : (
              <VyberPodujatiaPokladne
                events={events}
                vybrane={eventId}
                kompaktne
                onVyber={(id) => {
                  setEventId(id);
                  setCart([]);
                }}
              />
            )}
            {sellableDates.length > 1 && (
              <div className="mt-4">
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                  {tr("ui.termin_0e01")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sellableDates.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => {
                        setDateId(d.id);
                        setCart([]);
                      }}
                      className={`px-3 py-2 rounded-lg text-sm border transition ${
                        activeDate?.id === d.id
                          ? "bg-primary/15 border-primary text-foreground"
                          : "bg-muted/40 border-border/50 hover:border-primary/50"
                      }`}
                    >
                      {d.event_date} · {d.event_time}
                      {d.note && (
                        <span className="block text-[11px] text-muted-foreground">{d.note}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {selectedEvent && activeDate && hallLayout && (
            <div className="flex justify-end -mb-2">
              <Button variant="outline" size="sm" onClick={() => setBlokovanie(true)}>
                <Lock className="size-4 mr-1.5" /> {t("Blokovať miesta")}
              </Button>
            </div>
          )}
          {selectedEvent && activeDate && hallLayout && (
            <BlokovanieMiestDialog
              eventDateId={blokovanie ? activeDate.id : null}
              nazov={`${selectedEvent.title} · ${activeDate.event_date} ${activeDate.event_time ?? ""}`}
              onClose={() => setBlokovanie(false)}
            />
          )}

          {selectedEvent && activeDate && hallLayout && (
            <PosSeatPicker
              eventId={selectedEvent.id}
              eventDateId={activeDate.id}
              layout={hallLayout}
              basePrice={basePrice}
              vipPrice={vipPrice}
              selected={seats}
              onToggle={toggleSeat}
            />
          )}

          {!(hallLayout && typyBezSedadla.length === 0) && (
            <Card className="p-5 bg-card/60 border-border/50">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
                {t("orgPos.ticketTypes")}
              </div>
              {!selectedEvent ? (
                <p className="text-sm text-muted-foreground">{t("orgPos.selectEventFirst")}</p>
              ) : typyBezSedadla.length === 0 && !zakladneVstupne ? (
                <p className="text-sm text-muted-foreground">{t("orgPos.noTicketsConfigured")}</p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {[
                    // Typ pre sedadlá (ZŤP…) sa pri sále vyberá pri sedadle v košíku.
                    ...typyBezSedadla,
                    ...(zakladneVstupne ? [zakladneVstupne] : []),
                    // Kategórie (ZŤP, dieťa…) bez sály z základnej ceny podujatia.
                    ...(!hallLayout && basePrice > 0 ? typyKategorii : []),
                  ].map((tk) => (
                    <button
                      key={tk.id}
                      onClick={() => addToCart(tk)}
                      className="group p-4 rounded-xl border border-border/50 bg-background hover:border-primary hover:shadow-glow transition text-left"
                    >
                      <div className="font-display font-semibold leading-tight">{tk.name}</div>
                      <div className="text-2xl font-bold mt-2">€{cenaListka(tk).toFixed(2)}</div>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        {tk.id.startsWith(KAT)
                          ? tr("ui.zlava_x_e4d8", {
                              SK: Number(tk.discount_pct ?? 0).toLocaleString("sk-SK"),
                            })
                          : tk.id === ZAKLAD
                            ? tr("ui.zakladna_cena_podujatia")
                            : t("orgPos.capacity", { count: tk.quantity })}
                      </div>
                      <div className="mt-3 text-xs text-primary opacity-0 group-hover:opacity-100 transition">
                        {t("orgPos.addToCart")}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* RIGHT: cart */}
        <Card className="p-5 bg-card/60 border-border/50 flex flex-col h-fit lg:sticky lg:top-24">
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
            {t("orgPos.cart")}
          </div>
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {seats.map((x) => (
              <div key={x.seat_id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/40">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{x.label}</div>
                  {typyPreSedadla.length + typyKategorii.length > 0 && (
                    <select
                      aria-label={tr("ui.druh_vstupenky")}
                      className="mt-1 h-7 w-full rounded-md border border-border/60 bg-background px-1.5 text-xs"
                      value={typSedadla[x.seat_id] ?? ""}
                      onChange={(e) =>
                        setTypSedadla((m) => ({ ...m, [x.seat_id]: e.target.value }))
                      }
                    >
                      <option value="">
                        {tr("ui.plne_vstupne_x", { p1: x.price.toFixed(2) })}
                      </option>
                      {[...typyPreSedadla, ...typyKategorii].map((tk) => (
                        <option key={tk.id} value={tk.id}>
                          {tk.name} · €{cenaTypu(tk, x.price).toFixed(2)}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="text-xs text-muted-foreground">€{cenaSedadla(x).toFixed(2)}</div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-destructive"
                  onClick={() => toggleSeat(x)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
            {pocetPoloziek === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                {t("orgPos.cartEmpty")}
              </p>
            ) : (
              cart.map((i) => (
                <div
                  key={i.ticket.id}
                  className="flex items-center gap-2 p-2 rounded-lg bg-muted/40"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{i.ticket.name}</div>
                    <div className="text-xs text-muted-foreground">
                      €{cenaListka(i.ticket).toFixed(2)} × {i.qty}
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => dec(i.ticket.id)}
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <span className="w-6 text-center text-sm">{i.qty}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => inc(i.ticket.id)}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 text-destructive"
                    onClick={() => remove(i.ticket.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>

          <Separator className="my-4" />
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input
                placeholder={t("orgPos.promoPlaceholder")}
                value={promo}
                onChange={(e) => setPromo(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && applyPromo()}
                className="h-9 font-mono"
                disabled={!!appliedCoupon}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={appliedCoupon ? clearPromo : applyPromo}
                disabled={checkingPromo || (!promo.trim() && !appliedCoupon)}
              >
                {appliedCoupon ? t("orgPos.remove") : t("orgPos.apply")}
              </Button>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t("orgPos.subtotal")}</span>
              <span>€{subtotal.toFixed(2)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm text-primary">
                <span>
                  {appliedCoupon ? appliedCoupon.code : t("orgPos.discount", { pct: discountPct })}
                </span>
                <span>−€{discount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-display text-2xl font-bold pt-1">
              <span>{t("orgPos.total")}</span>
              <span>€{total.toFixed(2)}</span>
            </div>
          </div>

          <Separator className="my-4" />
          <div className="grid grid-cols-2 gap-2">
            <PayBtn
              icon={<Banknote className="size-5" />}
              label={t("orgPos.payCash")}
              onClick={() => checkout("cash")}
              disabled={processing || pocetPoloziek === 0 || (!!appliedCoupon && !kuponAktualny)}
            />
            <PayBtn
              icon={<CreditCard className="size-5" />}
              label={t("orgPos.payCardExternal")}
              onClick={() => checkout("card")}
              disabled={processing || pocetPoloziek === 0 || (!!appliedCoupon && !kuponAktualny)}
              primary
            />
            <PayBtn
              icon={<Building2 className="size-5" />}
              label={t("orgPos.payTransfer")}
              onClick={() => checkout("transfer")}
              disabled={processing || pocetPoloziek === 0 || (!!appliedCoupon && !kuponAktualny)}
            />
            <PayBtn
              icon={<Gift className="size-5" />}
              label={t("orgPos.payGuestlist")}
              onClick={() => checkout("free")}
              disabled={processing || pocetPoloziek === 0 || (!!appliedCoupon && !kuponAktualny)}
            />
          </div>
        </Card>
      </div>

      {/* Recent sales */}
      <Card className="p-5 bg-card/60 border-border/50">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">
            {t("orgPos.recentSales")}
          </div>
          <Badge variant="outline">{recent.length}</Badge>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("orgPos.noSales")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b border-border/50">
                <tr>
                  <th className="text-left py-2">{t("orgPos.thReceipt")}</th>
                  <th className="text-left">{t("orgPos.thEvent")}</th>
                  <th className="text-left">{t("orgPos.thPayment")}</th>
                  <th className="text-right">{t("orgPos.thAmount")}</th>
                  <th className="text-left">{t("orgPos.thStatus")}</th>
                  <th className="text-left">{t("orgPos.thCashier")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr key={s.id} className="border-b border-border/30">
                    <td className="py-2 font-mono text-xs">{s.receipt_number}</td>
                    <td className="truncate max-w-[200px]">{s.event_title}</td>
                    <td className="capitalize">{s.payment_method}</td>
                    <td className="text-right">€{s.total.toFixed(2)}</td>
                    <td>
                      <Badge
                        variant={s.status === "paid" ? "default" : "destructive"}
                        className="text-[10px]"
                      >
                        {s.status === "paid" ? t("orgPos.statusPaid") : t("orgPos.statusVoid")}
                      </Badge>
                    </td>
                    <td className="text-xs text-muted-foreground">{s.cashier_name}</td>
                    <td>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => setLastSale(s)}
                        >
                          <Receipt className="size-3.5" />
                        </Button>
                        {s.status === "paid" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7 text-destructive"
                            onClick={() => voidLast(s.id)}
                          >
                            <Ban className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Tickets dialog */}
      <Dialog open={!!lastSale} onOpenChange={(o) => !o && setLastSale(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t("orgPos.ticketsDialogTitle", { number: lastSale?.receipt_number })}
            </DialogTitle>
          </DialogHeader>
          {lastSale &&
            (() => {
              // Cena podľa položky, z ktorej vstupenka vznikla (štítok vstupenky
              // je názov položky, pri viacerých kusoch s „ #n"). Predtým sa brala
              // podľa poradia, takže pri dvoch typoch mala vstupenka zlú cenu.
              const cenaVstupenky = (stitok: string) =>
                lastSale.items.find(
                  (it) => stitok === it.label || stitok.startsWith(`${it.label} #`),
                )?.unit_price ?? 0;
              const saleTickets = lastSale.tickets.map((tk) => ({
                id: tk.id,
                code: tk.qr_code,
                ticket_type_name: tk.seat_label,
                price: cenaVstupenky(tk.seat_label),
                status: lastSale.status === "paid" ? "valid" : "void",
              }));
              const ev = events.find((e) => e.id === lastSale.event_id);
              return (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {new Date(lastSale.created_at).toLocaleString("sk-SK")} ·{" "}
                      {lastSale.cashier_name}
                    </span>
                    <span>
                      {t("orgPos.totalLabel")}{" "}
                      <strong className="text-foreground">€{lastSale.total.toFixed(2)}</strong>
                    </span>
                  </div>
                  <div className="font-medium">{lastSale.event_title}</div>
                  <Separator />
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">
                    {t("orgPos.ticketsCreated", { count: saleTickets.length })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {saleTickets.map((tk, idx) => (
                      <div
                        key={tk.id}
                        className="rounded-xl border border-border/50 bg-background p-3 flex gap-3 items-center"
                      >
                        <div className="aspect-square w-20 bg-white rounded-md p-1 flex items-center justify-center shrink-0">
                          <QRCodeSVG
                            value={tk.code}
                            size={120}
                            className="w-full h-full"
                            aria-label={t("orgPos.qrAlt")}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            {t("orgPos.ticketNumber", { num: idx + 1 })}
                          </div>
                          <div className="font-semibold truncate">{tk.ticket_type_name}</div>
                          <div className="text-xs">€{tk.price.toFixed(2)}</div>
                          <div className="font-mono text-[10px] text-muted-foreground truncate mt-1">
                            {tk.code}
                          </div>
                          <Badge variant="outline" className="mt-1 text-[10px] uppercase">
                            {tk.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                  <DialogFooter className="gap-2 sm:gap-2 flex-wrap">
                    <Button
                      size="sm"
                      className="bg-gradient-flame text-primary-foreground shadow-glow"
                      onClick={() =>
                        printTickets(
                          saleTickets,
                          lastSale,
                          ev,
                          undefined,
                          nacitajDizajnTlace({ data: { event_id: lastSale.event_id } }).catch(
                            () => null,
                          ),
                        )
                      }
                    >
                      <Printer className="size-4 mr-1.5" />{" "}
                      {t("orgPos.printAllTickets", { count: saleTickets.length })}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={emailBusy || lastSale.status !== "paid"}
                      onClick={() => posliEmailom(lastSale.id)}
                    >
                      <Mail className="size-4 mr-1.5" /> {t("orgPos.email")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={receiptBusy}
                      onClick={() => stiahniDoklad(lastSale.id)}
                    >
                      <Receipt className="size-4 mr-1.5" /> {tr("ui.doklad_pdf")}
                    </Button>
                  </DialogFooter>
                </div>
              );
            })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <Card className="p-4 bg-card/60 border-border/50">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="font-display text-lg font-bold mt-0.5">{value}</div>
        </div>
        {icon}
      </div>
    </Card>
  );
}

function PayBtn({
  icon,
  label,
  onClick,
  disabled,
  primary,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`h-16 rounded-xl border flex flex-col items-center justify-center gap-1 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
        primary
          ? "bg-gradient-flame text-primary-foreground border-transparent shadow-glow hover:opacity-90"
          : "bg-background border-border/50 hover:border-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function OrpStatusCard() {
  const { t } = useI18n();
  // Nastavenie z databázy (predtým z localStorage, takže karta vždy
  // ukazovala „odpojené" bez ohľadu na skutočné nastavenie).
  const fetchSettings = useServerFn(getFiscalSettings);
  const { data: settings } = useQuery({
    queryKey: ["fiscal-settings", "me"],
    queryFn: () => fetchSettings({ data: {} }),
  });
  const enabled = !!settings?.enabled;
  const eticketo = !settings || settings.fiscal_type === "eTicketo";
  return (
    <Card className="p-5 bg-card/60 border-border/50">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <span
            className={`size-2.5 rounded-full ${enabled ? "bg-amber-500" : "bg-muted-foreground/40"}`}
          />
          <div>
            <div className="font-display font-semibold">
              {eticketo ? t("ui.pokladna_eticketo") : t("ui.orp_ekasa")}
            </div>
            <div className="text-xs text-muted-foreground">
              {eticketo ? (
                t("ui.doklady_s_vlastnym_ciselnym_radom_bez_napoje")
              ) : (
                <>
                  {t("orgPos.orpStatusLabel")}{" "}
                  <span className={enabled ? "text-foreground font-medium" : ""}>
                    {enabled ? t("orgPos.orpSimulation") : t("orgPos.orpDisconnected")}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/organizer/pos/fiscal">{t("orgPos.configure")}</Link>
        </Button>
      </div>
    </Card>
  );
}
