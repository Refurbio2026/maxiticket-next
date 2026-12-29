import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getOrder,
  getCartSessionId,
  releaseExpired,
  releaseOrder,
  upsertOrder,
  type Order,
} from "@/lib/ticketing-db";
import { submitOrder, startPaymentForOrder, listPaymentGateways } from "@/lib/payments.functions";
import { previewCoupon } from "@/lib/coupons.functions";
import { moznostiDorucenia } from "@/lib/dorucenie.functions";
import { prvaChyba, skontrolujDorucenie } from "@/lib/posta/postovne";
import { useEvent } from "@/hooks/use-events";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Calendar,
  MapPin,
  Clock,
  CreditCard,
  ArrowLeft,
  ShieldCheck,
  Lock,
  Mail,
  QrCode,
  Check,
  Truck,
} from "lucide-react";
import { VyhladajFirmu } from "@/components/checkout/VyhladajFirmu";
import { toast } from "sonner";
import { errorMessage } from "@/lib/error-message";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import { konverziaPreObjednavku, zdrojPreObjednavku } from "@/lib/zdroj/prehliadac";
import { metaPixelUdalost } from "@/lib/merania/prehliadac";

/** Hodnota v prepínači platby, ktorá neznamená bránu, ale prevod na účet. */
const PREVOD = "prevod";

export const Route = createFileRoute("/checkout/$orderId")({
  head: () => ({ meta: [{ title: "Checkout · eticketo.eu" }] }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const { t: tr } = useI18n();
  const { orderId } = Route.useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | undefined>();
  const { data: eventData } = useEvent(order?.event_id);
  const event = eventData ?? undefined;
  // Objednávka je na jeden konkrétny termín — `event.event_date` je len najbližší.
  const orderDate = event?.dates?.find((d) => d.id === order?.event_date_id);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    consent: false,
  });

  // Doručenie. Predvolene e-mailom — tak to chce väčšina a je to zadarmo.
  // Poštu ponúkne až server, a to len keď je nastavená cena aj prístup k pošte.
  const [dorucenie, setDorucenie] = useState<"email" | "posta">("email");
  const [postaCena, setPostaCena] = useState<number | null>(null);
  const [adresa, setAdresa] = useState({ meno: "", ulica: "", mesto: "", psc: "" });

  // Firemné údaje na faktúru. Kto nekupuje na firmu, nič z toho nevidí.
  const [naFirmu, setNaFirmu] = useState(false);
  // Newsletter: predvolene NEzaškrtnuté — súhlas musí byť vedomý úkon.
  const [newsletter, setNewsletter] = useState(false);
  const { t, lang } = useI18n();
  const [firma, setFirma] = useState({
    name: "",
    ico: "",
    dic: "",
    ic_dph: "",
    street: "",
    city: "",
    zip: "",
  });

  useEffect(() => {
    releaseExpired();
    const o = getOrder(orderId);
    setOrder(o);
    setLoaded(true);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [orderId]);

  const expiresMs = order ? new Date(order.expires_at).getTime() - now : 0;
  const expired = !!order && expiresMs <= 0 && order.status === "pending";
  const mins = Math.max(0, Math.floor(expiresMs / 60000));
  const secs = Math.max(0, Math.floor((expiresMs % 60000) / 1000));

  // Meta Pixel: začatie objednávky, raz na objednávku.
  useEffect(() => {
    if (!order || order.status !== "pending") return;
    metaPixelUdalost(
      "InitiateCheckout",
      {
        content_ids: [order.event_id],
        content_type: "product",
        num_items: order.items?.length,
        value: order.total_amount,
        currency: (event?.currency || "EUR").toUpperCase(),
      },
      { kluc: `InitiateCheckout:${order.id}` },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, event?.currency]);

  const [paying, setPaying] = useState(false);
  // Menné vstupenky: meno držiteľa pre každú položku košíka (index = položka).
  const [menaDrzitelov, setMenaDrzitelov] = useState<string[]>([]);
  const menne = !!event?.menne_vstupenky;
  const submit = useServerFn(submitOrder);
  const createPayment = useServerFn(startPaymentForOrder);

  // Zoznam brán chodí zo servera — klient nesmie vedieť, ktoré prístupy sú
  // vyplnené, len to, čo si môže vybrať.
  const nacitajBrany = useServerFn(listPaymentGateways);
  const [brany, setBrany] = useState<Array<{ id: string; label: string; hint: string }>>([]);
  const [brana, setBrana] = useState<string | null>(null);
  // Prevod nie je brána — je to iná splatnosť tej istej objednávky, preto
  // vlastný stav. Hodnota `PREVOD` v `brana` znamená „platí sa z účtu".
  const [prevod, setPrevod] = useState<{
    label: string;
    hint: string;
    seatedAllowed: boolean;
  } | null>(null);

  useEffect(() => {
    let zrusene = false;
    nacitajBrany({ data: undefined })
      .then((r) => {
        if (zrusene) return;
        setBrany(r.gateways);
        setPrevod(r.transfer ?? null);
        setBrana(r.default ?? r.gateways[0]?.id ?? null);
      })
      .catch(() => {
        // Zoznam sa nenačítal — necháme server rozhodnúť pri samotnej platbe.
      });
    return () => {
      zrusene = true;
    };
  }, [nacitajBrany]);

  const nacitajDorucenie = useServerFn(moznostiDorucenia);
  useEffect(() => {
    let zrusene = false;
    nacitajDorucenie({ data: undefined })
      .then((r) => {
        if (!zrusene) setPostaCena(r.posta?.cena ?? null);
      })
      .catch(() => {
        // Keď sa možnosti nenačítajú, zostane e-mail. Vstupenka sa doručí vždy.
      });
    return () => {
      zrusene = true;
    };
  }, [nacitajDorucenie]);

  // Zľavový kupón. Toto je len náhľad — záväzne ho uplatní až server pri
  // zakladaní objednávky, takže s hodnotami v prehliadači sa nedá hýbať.
  const checkCoupon = useServerFn(previewCoupon);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const applyCoupon = async () => {
    if (!order || !couponInput.trim()) return;
    setCheckingCoupon(true);
    try {
      const result = await checkCoupon({
        data: {
          code: couponInput.trim(),
          event_id: order.event_id,
          amount: order.total_amount,
          email: form.email || undefined,
          unit_prices: order.items.map((it) => it.price),
        },
      });
      if (!result.ok) {
        setCoupon(null);
        toast.error(result.message || tr("ui.kupon_sa_nepodarilo_uplatnit"));
        return;
      }
      setCoupon({ code: result.code, discount: result.discount });
      toast.success(
        tr("ui.kupon_x_uplatneny_x", { code: result.code, p1: result.discount.toFixed(2) }),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("ui.kupon_sa_nepodarilo_overit"));
    } finally {
      setCheckingCoupon(false);
    }
  };

  const postaMozna = postaCena !== null;
  // Poštovné sa nezľavňuje kupónom — presne tak to počíta aj server.
  const poplatokDorucenia = dorucenie === "posta" && postaCena ? postaCena : 0;
  const payable = order
    ? Math.max(0, order.total_amount - (coupon?.discount ?? 0)) + poplatokDorucenia
    : 0;
  // Keď je doručenie poštou v hre, platba je tretí krok, nie druhý.
  const krokPlatby = postaMozna ? 3 : 2;
  const vybrana = brany.find((b) => b.id === brana) ?? null;
  // Sedadlá by objednávka na prevod držala niekoľko dní, preto sa voľba pri
  // sedadlových podujatiach ponúka len keď to prevádzkovateľ povolil.
  const maSedadla = (order?.items ?? []).some((it) => !!it.seat_id);
  const prevodDostupny = !!prevod && (prevod.seatedAllowed || !maSedadla);

  const pay = async () => {
    if (!order) return;
    if (!form.first_name || !form.last_name || !form.email) {
      toast.error(tr("ui.vypln_meno_priezvisko_a_email"));
      return;
    }
    if (!form.consent) {
      toast.error(tr("ui.musis_suhlasit_s_obchodnymi_podmienkami"));
      return;
    }
    if (menne && order.items.some((_, i) => (menaDrzitelov[i] ?? "").trim().length < 2)) {
      toast.error("Vyplňte meno a priezvisko pri každej vstupenke.");
      return;
    }
    if (dorucenie === "posta") {
      // Tá istá kontrola beží aj na serveri — tu je len preto, aby zákazník
      // nemusel čakať na odpoveď, kým zistí, že mu chýba PSČ.
      const chyba = prvaChyba(
        skontrolujDorucenie("posta", {
          meno: adresa.meno,
          ulica: adresa.ulica,
          mesto: adresa.mesto,
          psc: adresa.psc,
          krajina: "SK",
        }),
      );
      if (chyba) {
        toast.error(chyba);
        return;
      }
    }
    upsertOrder({
      ...order,
      customer_name: `${form.first_name} ${form.last_name}`.trim(),
      customer_email: form.email,
      customer_phone: form.phone,
    });
    setPaying(true);
    try {
      const { order_id: supabaseOrderId } = await submit({
        data: {
          event_id: order.event_id,
          event_date_id: order.event_date_id,
          customer: {
            first_name: form.first_name,
            last_name: form.last_name,
            email: form.email,
            phone: form.phone || undefined,
          },
          company:
            naFirmu && firma.name.trim()
              ? {
                  name: firma.name.trim(),
                  ico: firma.ico.trim() || undefined,
                  dic: firma.dic.trim() || undefined,
                  ic_dph: firma.ic_dph.trim() || undefined,
                  street: firma.street.trim() || undefined,
                  city: firma.city.trim() || undefined,
                  zip: firma.zip.trim() || undefined,
                  country: "SK",
                }
              : undefined,
          // Ceny sa neposielajú — server si ich odvodí z databázy.
          items: order.items.map((it, i) => ({
            ticket_type_id: it.ticket_type_id || undefined,
            seat_id: it.seat_id || undefined,
            seat_label: it.seat_id ? it.label : undefined,
            is_vip: it.is_vip ?? false,
            quantity: 1,
            holder_names: menne ? [(menaDrzitelov[i] ?? "").trim()] : undefined,
          })),
          coupon_code: coupon?.code || undefined,
          // Sedadlá si tento košík podržal pri výbere; bez relácie by ich
          // objednávka videla ako cudzie a odmietla by sa.
          cart_session: getCartSessionId(),
          payment_method: brana === PREVOD ? "transfer" : "gateway",
          // Cena poštovného sa neposiela — server si ju prečíta z nastavenia.
          delivery:
            dorucenie === "posta"
              ? {
                  method: "posta" as const,
                  name: adresa.meno.trim(),
                  street: adresa.ulica.trim(),
                  city: adresa.mesto.trim(),
                  zip: adresa.psc.trim(),
                }
              : { method: "email" as const },
          // Odkiaľ zákazník prišiel (UTM, Facebook, newsletter…).
          zdroj: zdrojPreObjednavku(),
          // Súhlas s marketingom → server nahlási nákup aj Meta a TikToku.
          ...konverziaPreObjednavku(),
          newsletter,
          jazyk: lang,
        },
      });

      // Pri prevode sa nikam nepresmerúva — zákazník potrebuje vidieť IBAN
      // a variabilný symbol, nie bránu.
      if (brana === PREVOD) {
        navigate({
          to: "/checkout/transfer/$orderId",
          params: { orderId: supabaseOrderId },
        });
        return;
      }

      const { payment_url } = await createPayment({
        data: { order_id: supabaseOrderId, provider: brana ?? undefined },
      });
      window.location.href = payment_url;
    } catch (e) {
      console.error(e);
      toast.error(errorMessage(e) || tr("ui.vytvorenie_platby_zlyhalo"));
      setPaying(false);
    }
  };

  const cancel = () => {
    if (!order) return;
    releaseOrder(order.id);
    upsertOrder({ ...order, status: "cancelled" });
    // Pred kliknutím na „Zaplatiť" existuje výber len v tomto prehliadači —
    // server nič nerezervoval, takže tu sa ruší len košík.
    toast.info(tr("ui.vyber_zruseny"));
    navigate({ to: "/events/$id", params: { id: order.event_id } });
  };

  if (!loaded)
    return (
      <Shell>
        <p className="text-muted-foreground">{tr("ui.nacitavam")}</p>
      </Shell>
    );
  if (!order)
    return (
      <Shell>
        <Card className="p-12 text-center bg-card/60 border-dashed">
          {tr("ui.objednavka_sa_nenasla")}
        </Card>
      </Shell>
    );

  if (order.status === "paid") {
    // already paid → redirect to success
    if (typeof window !== "undefined") {
      window.location.replace(`/checkout/success/${order.id}`);
    }
    return null;
  }

  return (
    <Shell>
      <Link
        to="/events/$id"
        params={{ id: order.event_id }}
        className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-6"
      >
        <ArrowLeft className="size-4" /> {tr("ui.spat_na_podujatie")}
      </Link>

      <Stepper current={2} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 mt-6">
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
              {tr("ui.pokladna_c21e")}
            </h1>
            <p className="text-muted-foreground mt-1">
              {tr("ui.dokonci_svoju_objednavku_v_3_jednoduchych_kr")}
            </p>
          </div>

          <Card className="p-6 bg-card/60 border-border/50">
            <h2 className="font-display font-semibold text-lg mb-4">
              <span className="inline-flex items-center justify-center size-6 rounded-full bg-primary/10 text-primary text-xs font-bold mr-2">
                1
              </span>
              {tr("ui.kontaktne_udaje")}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label={tr("ui.meno")}>
                <Input
                  autoFocus
                  value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                />
              </Field>
              <Field label={tr("ui.priezvisko")}>
                <Input
                  value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                />
              </Field>
              <Field label={tr("ui.email_sem_posleme_vstupenky")} className="sm:col-span-2">
                <Input
                  type="email"
                  placeholder="meno@email.sk"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field label={tr("ui.telefon_volitelne")} className="sm:col-span-2">
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
            </div>
            <label className="flex items-start gap-3 mt-5 text-sm cursor-pointer">
              <Checkbox checked={naFirmu} onCheckedChange={(v) => setNaFirmu(!!v)} />
              <span className="text-muted-foreground">
                {tr("ui.kupujem_na_firmu_chcem_fakturu_s_ico")}
              </span>
            </label>

            {naFirmu && (
              <VyhladajFirmu
                onVybrana={(u) =>
                  // Doplní sa len to, čo register vie; čo zákazník už napísal,
                  // sa neprepíše prázdnym.
                  setFirma((f) => ({
                    name: u.name || f.name,
                    ico: u.ico || f.ico,
                    dic: u.dic || f.dic,
                    ic_dph: u.ic_dph || f.ic_dph,
                    street: u.street || f.street,
                    city: u.city || f.city,
                    zip: u.zip || f.zip,
                  }))
                }
              />
            )}

            {naFirmu && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <Field label={tr("ui.nazov_firmy")} className="sm:col-span-2">
                  <Input
                    value={firma.name}
                    onChange={(e) => setFirma({ ...firma, name: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.ico")}>
                  <Input
                    value={firma.ico}
                    onChange={(e) => setFirma({ ...firma, ico: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.ic_dph_volitelne")}>
                  <Input
                    value={firma.ic_dph}
                    onChange={(e) => setFirma({ ...firma, ic_dph: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.dic_volitelne")}>
                  <Input
                    value={firma.dic}
                    onChange={(e) => setFirma({ ...firma, dic: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.ulica_a_cislo")}>
                  <Input
                    value={firma.street}
                    onChange={(e) => setFirma({ ...firma, street: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.mesto_3eab")}>
                  <Input
                    value={firma.city}
                    onChange={(e) => setFirma({ ...firma, city: e.target.value })}
                  />
                </Field>
                <Field label={tr("ui.psc")}>
                  <Input
                    value={firma.zip}
                    onChange={(e) => setFirma({ ...firma, zip: e.target.value })}
                  />
                </Field>
              </div>
            )}

            <label className="flex items-start gap-3 mt-5 text-sm cursor-pointer">
              <Checkbox
                checked={form.consent}
                onCheckedChange={(v) => setForm({ ...form, consent: !!v })}
              />
              <span className="text-muted-foreground">
                {tr("ui.suhlasim_s_obchodnymi_podmienkami_a_so_sprac")}
              </span>
            </label>
            <label className="flex items-start gap-3 mt-3 text-sm cursor-pointer">
              <Checkbox checked={newsletter} onCheckedChange={(v) => setNewsletter(!!v)} />
              <span className="text-muted-foreground">{t("checkout.newsletterSuhlas")}</span>
            </label>
          </Card>

          {menne && order && (
            <Card className="p-6 bg-card/60 border-border/50">
              <h2 className="font-display font-semibold text-lg mb-1">Mená na vstupenkách</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Vstupenky na toto podujatie sú menné. Pri vstupe môže usporiadateľ meno skontrolovať
                s dokladom totožnosti.
              </p>
              <div className="grid grid-cols-1 gap-3">
                {order.items.map((it, i) => (
                  <Field key={i} label={`${i + 1}. ${it.label}`}>
                    <Input
                      placeholder="Meno a priezvisko"
                      value={menaDrzitelov[i] ?? ""}
                      onChange={(e) =>
                        setMenaDrzitelov((m) => {
                          const n = [...m];
                          n[i] = e.target.value;
                          return n;
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
              {order.items.length > 0 && (
                <button
                  type="button"
                  className="mt-3 text-xs text-primary underline"
                  onClick={() =>
                    setMenaDrzitelov((m) => {
                      const n = [...m];
                      if (!(n[0] ?? "").trim())
                        n[0] = `${form.first_name} ${form.last_name}`.trim();
                      return n;
                    })
                  }
                >
                  Doplniť moje meno pri prvej vstupenke
                </button>
              )}
            </Card>
          )}

          {postaMozna && (
            <Card className="p-6 bg-card/60 border-border/50">
              <h2 className="font-display font-semibold text-lg mb-3">
                <span className="inline-flex items-center justify-center size-6 rounded-full bg-primary/10 text-primary text-xs font-bold mr-2">
                  2
                </span>
                {tr("ui.dorucenie")}
              </h2>

              <div className="space-y-2">
                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
                    dorucenie === "email"
                      ? "border-primary bg-primary/5"
                      : "border-border/40 hover:border-border",
                  )}
                >
                  <input
                    type="radio"
                    name="dorucenie"
                    value="email"
                    checked={dorucenie === "email"}
                    onChange={() => setDorucenie("email")}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-medium">{tr("ui.e_mailom_zadarmo")}</span>
                    <span className="block text-xs text-muted-foreground">
                      {tr("ui.vstupenka_s_qr_kodom_pride_hned_po_zaplateni")}
                    </span>
                  </span>
                </label>

                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
                    dorucenie === "posta"
                      ? "border-primary bg-primary/5"
                      : "border-border/40 hover:border-border",
                  )}
                >
                  <input
                    type="radio"
                    name="dorucenie"
                    value="posta"
                    checked={dorucenie === "posta"}
                    onChange={() => setDorucenie("posta")}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      {tr("ui.postou_na_adresu_x", { p1: postaCena!.toFixed(2) })}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {tr("ui.vytlacene_vstupenky_doporucene_dorucenie_2_4")}
                    </span>
                  </span>
                </label>
              </div>

              {dorucenie === "posta" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                  <Field label={tr("ui.meno_a_priezvisko_adresata")} className="sm:col-span-2">
                    <Input
                      value={adresa.meno}
                      onChange={(e) => setAdresa({ ...adresa, meno: e.target.value })}
                      placeholder={tr("ui.komu_obalku_dorucit")}
                    />
                  </Field>
                  <Field label={tr("ui.ulica_a_cislo")} className="sm:col-span-2">
                    <Input
                      value={adresa.ulica}
                      onChange={(e) => setAdresa({ ...adresa, ulica: e.target.value })}
                    />
                  </Field>
                  <Field label={tr("ui.obec")}>
                    <Input
                      value={adresa.mesto}
                      onChange={(e) => setAdresa({ ...adresa, mesto: e.target.value })}
                    />
                  </Field>
                  <Field label={tr("ui.psc")}>
                    <Input
                      value={adresa.psc}
                      onChange={(e) => setAdresa({ ...adresa, psc: e.target.value })}
                      placeholder="821 09"
                    />
                  </Field>
                  <p className="sm:col-span-2 text-xs text-muted-foreground inline-flex items-start gap-2">
                    <Truck className="size-3.5 mt-0.5 shrink-0" />
                    {tr("ui.posielame_len_na_slovenske_adresy_ak_je_podu")}
                  </p>
                </div>
              )}
            </Card>
          )}

          <Card className="p-6 bg-card/60 border-border/50">
            <h2 className="font-display font-semibold text-lg mb-3">
              <span className="inline-flex items-center justify-center size-6 rounded-full bg-primary/10 text-primary text-xs font-bold mr-2">
                {krokPlatby}
              </span>
              {tr("ui.platba")}
            </h2>
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
              <Lock className="size-3.5" />
              {tr("ui.sifrovane_ssl_pripojenie")}
              {vybrana ? tr("ui.platbu_spracuje_x", { label: vybrana.label }) : ""}
            </div>

            {(brany.length > 1 || prevodDostupny) && (
              <div className="mb-4 space-y-2">
                {brany.map((b) => (
                  <label
                    key={b.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
                      brana === b.id
                        ? "border-primary bg-primary/5"
                        : "border-border/40 hover:border-border",
                    )}
                  >
                    <input
                      type="radio"
                      name="platobna-brana"
                      value={b.id}
                      checked={brana === b.id}
                      onChange={() => setBrana(b.id)}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-medium">{b.label}</span>
                      <span className="block text-xs text-muted-foreground">{b.hint}</span>
                    </span>
                  </label>
                ))}
                {prevodDostupny && prevod && (
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
                      brana === PREVOD
                        ? "border-primary bg-primary/5"
                        : "border-border/40 hover:border-border",
                    )}
                  >
                    <input
                      type="radio"
                      name="platobna-brana"
                      value={PREVOD}
                      checked={brana === PREVOD}
                      onChange={() => setBrana(PREVOD)}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-medium">{prevod.label}</span>
                      <span className="block text-xs text-muted-foreground">{prevod.hint}</span>
                    </span>
                  </label>
                )}
              </div>
            )}

            <Button
              onClick={pay}
              disabled={expired || paying}
              className="w-full bg-gradient-flame text-primary-foreground shadow-glow"
              size="lg"
            >
              <CreditCard className="size-4 mr-2" />
              {paying
                ? tr("ui.pripravujem_platbu")
                : expired
                  ? tr("ui.rezervacia_vyprsala")
                  : tr("ui.zaplatit_x", { p0: payable.toFixed(2) })}
            </Button>

            <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
              <div className="flex flex-col items-center text-center gap-1 p-2 rounded-md border border-border/40">
                <ShieldCheck className="size-4 text-emerald-500" />
                {tr("ui.bezpecna_platba")}
              </div>
              <div className="flex flex-col items-center text-center gap-1 p-2 rounded-md border border-border/40">
                <QrCode className="size-4 text-primary" />
                {tr("ui.qr_vstupenka")}
              </div>
              <div className="flex flex-col items-center text-center gap-1 p-2 rounded-md border border-border/40">
                <Mail className="size-4 text-primary" />
                {tr("ui.email_potvrdenie")}
              </div>
            </div>

            {!expired && (
              <button
                onClick={cancel}
                className="block w-full text-center text-xs text-muted-foreground hover:text-foreground mt-4"
              >
                {tr("ui.zrusit_vyber_a_vratit_sa_k_podujatiu")}
              </button>
            )}
          </Card>
        </div>

        <Card className="p-6 bg-card/60 border-border/50 h-fit lg:sticky lg:top-28">
          <h2 className="font-display font-semibold text-lg mb-4">{tr("ui.zhrnutie")}</h2>
          {event && (
            <div className="mb-4 pb-4 border-b border-border/40">
              <div className="font-semibold">{event.title}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                <Calendar className="size-3.5" /> {orderDate?.event_date ?? event.event_date} ·{" "}
                {orderDate?.event_time ?? event.event_time}
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <MapPin className="size-3.5" /> {event.venue}, {event.city}
              </div>
            </div>
          )}

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {order.items.map((it, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="truncate pr-2">{it.label}</span>
                <span className="font-semibold whitespace-nowrap">€{it.price.toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-border/40 space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              {tr("ui.zlavovy_kod")}
            </Label>
            {coupon ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {coupon.code}
                </span>
                <button
                  onClick={() => {
                    setCoupon(null);
                    setCouponInput("");
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  {tr("ui.odobrat")}
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && applyCoupon()}
                  placeholder={tr("ui.napr_leto25")}
                  className="font-mono"
                />
                <Button
                  variant="outline"
                  onClick={applyCoupon}
                  disabled={checkingCoupon || !couponInput.trim()}
                >
                  {checkingCoupon ? "…" : tr("ui.uplatnit")}
                </Button>
              </div>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-border/40 space-y-1">
            {coupon && (
              <>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>{tr("ui.medzisucet")}</span>
                  <span>€{order.total_amount.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-emerald-600 dark:text-emerald-400">
                  <span>{tr("ui.zlava_x", { code: coupon.code })}</span>
                  <span>−€{coupon.discount.toFixed(2)}</span>
                </div>
              </>
            )}
            {poplatokDorucenia > 0 && (
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{tr("ui.postovne")}</span>
                <span>€{poplatokDorucenia.toFixed(2)}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{tr("ui.spolu_5d0c")}</span>
              <span className="font-display text-2xl font-bold">€{payable.toFixed(2)}</span>
            </div>
          </div>

          <div
            className={`mt-4 p-3 rounded-md border text-xs inline-flex items-center gap-2 w-full ${
              expired
                ? "bg-destructive/10 border-destructive/30 text-destructive"
                : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
            }`}
          >
            <Clock className="size-3.5" />
            {expired ? (
              tr("ui.rezervacia_vyprsala_sedadla_boli_uvolnene")
            ) : (
              <>
                {tr("ui.sedadla_rezervovane_este")}{" "}
                <strong>
                  {mins}:{String(secs).padStart(2, "0")}
                </strong>
              </>
            )}
          </div>
        </Card>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 pt-28 pb-20">{children}</main>
      <Footer />
    </div>
  );
}

function Stepper({ current }: { current: number }) {
  const steps = ["Výber", "Kontakt", "Platba", "Hotovo"];
  return (
    <ol className="flex items-center gap-2 text-xs">
      {steps.map((label, i) => {
        const step = i + 1;
        const done = step < current;
        const active = step === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`inline-flex items-center justify-center size-6 rounded-full font-bold ${
                done
                  ? "bg-emerald-500 text-white"
                  : active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {done ? <Check className="size-3.5" /> : step}
            </span>
            <span
              className={
                active ? "font-semibold text-foreground" : "text-muted-foreground hidden sm:inline"
              }
            >
              {label}
            </span>
            {step < steps.length && (
              <span
                className={`w-6 sm:w-10 h-px ${done ? "bg-emerald-500" : "bg-border"}`}
                aria-hidden
              />
            )}
          </li>
        );
      })}
    </ol>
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
