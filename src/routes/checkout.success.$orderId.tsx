import { createFileRoute, Link } from "@tanstack/react-router";
import { KonverziaNakupu } from "@/components/site/KonverziaNakupu";
import { MeraniaOrganizatora } from "@/components/site/MeraniaOrganizatora";
import { znovaPoslatVstupenky } from "@/lib/ticket-resend.functions";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import type { Order, IssuedTicket } from "@/lib/ticketing-db";
import { tokenObjednavky } from "@/lib/token-z-adresy";
import { useEvent } from "@/hooks/use-events";

/** Polia podujatia, ktoré táto stránka zobrazuje (bez `scanner_token`). */
type SummaryEvent = {
  id: string;
  title: string;
  event_date: string;
  event_time: string;
  venue: string;
  city: string;
};
import { getOrderSummary } from "@/lib/payments.functions";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  Calendar,
  MapPin,
  Download,
  ArrowLeft,
  Mail,
  ShieldCheck,
  QrCode,
  Smartphone,
  FileText,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { AppleWalletButton, GoogleWalletButton } from "@/components/wallet/WalletButtons";
import { renderOrderTicketsPdf } from "@/lib/ticket-pdf.functions";
import { downloadBase64 } from "@/lib/download";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/checkout/success/$orderId")({
  head: () => ({ meta: [{ title: "Ďakujeme za nákup · eticketo.eu" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    t: typeof s.t === "string" ? s.t : "",
  }),
  component: SuccessPage,
});

function SuccessPage() {
  const { t: tr } = useI18n();
  const { orderId } = Route.useParams();
  const { t: tZAdresy } = Route.useSearch();
  const t = tokenObjednavky(orderId, tZAdresy);
  const [order, setOrder] = useState<Order | undefined>();
  const [summaryEvent, setSummaryEvent] = useState<SummaryEvent | undefined>();
  const [tickets, setTickets] = useState<IssuedTicket[]>([]);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [sending, setSending] = useState(false);
  const [generating, setGenerating] = useState(false);
  const fetchSummary = useServerFn(getOrderSummary);
  const renderPdf = useServerFn(renderOrderTicketsPdf);
  // Zhrnutie zo servera je hlavný zdroj; pri starej localStorage objednávke
  // (demo/POS cesta) doplní podujatie dotaz do databázy.
  const { data: dbEvent } = useEvent(order?.event_id);
  const event = summaryEvent ?? dbEvent ?? undefined;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1) Try Supabase order (real GoPay flow)
      try {
        const s = await fetchSummary({ data: { order_id: orderId, access_token: t } });
        if (cancelled) return;
        if (s.order) {
          const sb = s.order;
          setOrder({
            id: sb.id,
            event_id: sb.event_id,
            event_date_id: sb.event_date_id,
            customer_name: sb.customer_name || undefined,
            customer_email: sb.customer_email || undefined,
            customer_phone: sb.customer_phone || undefined,
            items: (s.items || []).map((it) => ({
              seat_id: it.seat_id || undefined,
              label: it.label,
              price: Number(it.unit_price),
            })),
            total_amount: Number(sb.total_amount),
            status: sb.status,
            expires_at: sb.expires_at || new Date().toISOString(),
            created_at: sb.created_at,
            paid_at: sb.paid_at || undefined,
          });
          setTickets(
            (s.tickets || []).map((t) => ({
              id: t.id,
              order_id: t.order_id,
              event_id: t.event_id,
              seat_label: t.seat_label,
              qr_code: t.qr_code,
              issued_at: t.issued_at,
            })),
          );
          setInvoiceUrl(sb.superfaktura_invoice_pdf_url || null);
          setInvoiceNumber(sb.superfaktura_invoice_number || null);
          if (s.event) {
            setSummaryEvent({
              id: s.event.id,
              title: s.event.title,
              event_date: s.event.event_date,
              event_time: s.event.event_time,
              venue: s.event.venue,
              city: s.event.city,
            });
          }
          setLoaded(true);
          return;
        }
      } catch {
        // Pri chybe servera sa NEukazuje „Ďakujeme" z úložiska prehliadača
        // a nehlási sa konverzia — nevieme, či je objednávka zaplatená.
        if (cancelled) return;
        setLoadError(true);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, t, fetchSummary]);

  const download = async () => {
    if (!order || tickets.length === 0) {
      toast.error(tr("ui.vstupenky_nie_su_pripravene"));
      return;
    }
    if (!t) {
      toast.error(tr("ui.na_stiahnutie_pdf_otvor_odkaz_z_potvrdzovaci"));
      return;
    }
    setGenerating(true);
    try {
      // PDF skladá server — jeden generátor pre e-mail aj stiahnutie, a s
      // vloženým fontom, takže diakritika v názvoch sedí.
      const res = await renderPdf({ data: { order_id: order.id, access_token: t } });
      downloadBase64(res.filename, res.base64);
      toast.success(tr("ui.pdf_vstupenka_stiahnuta"));
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? e.message : tr("ui.generovanie_pdf_zlyhalo"));
    } finally {
      setGenerating(false);
    }
  };

  const posliZnova = useServerFn(znovaPoslatVstupenky);
  const sendEmail = async () => {
    if (!order?.customer_email) {
      toast.error(tr("ui.pri_objednavke_nebol_uvedeny_email"));
      return;
    }
    if (!t) {
      toast.error(tr("ui.na_opatovne_odoslanie_otvor_odkaz_z_potvrden"));
      return;
    }
    setSending(true);
    try {
      const r = await posliZnova({ data: { order_id: orderId, access_token: t } });
      if (r.ok) {
        toast.success(
          tr("ui.x_adresa_x", { sprava: r.sprava, customer_email: order.customer_email }),
          {
            description: tr("ui.skontroluj_si_aj_priecinok_spam"),
          },
        );
      } else {
        toast.error(r.sprava);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("ui.e_mail_sa_nepodarilo_odoslat"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Konverzia pre Google a Meta. Hlási sa až po súhlase s marketingom
          a podľa čísla objednávky, takže obnovenie tejto stránky
          nevyrobí druhý nákup. */}
      <KonverziaNakupu
        objednavka={order?.status === "paid" ? order.id : undefined}
        suma={order?.status === "paid" ? Number(order.total_amount) : undefined}
        mena="EUR"
        zaplatene={order?.status === "paid" ? order.paid_at : undefined}
      />
      {/* Nákup aj pre meracie kódy organizátora — len zaplatená objednávka
          a len po súhlase s marketingom. */}
      <MeraniaOrganizatora
        eventId={order?.status === "paid" ? order.event_id : undefined}
        nakup={
          order?.status === "paid"
            ? { objednavka: order.id, suma: Number(order.total_amount), mena: "EUR" }
            : undefined
        }
      />
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 pt-28 pb-20">
        {!loaded ? (
          <p className="text-muted-foreground">{tr("ui.nacitavam")}</p>
        ) : loadError ? (
          <Card className="p-12 text-center bg-card/60 border-dashed space-y-2">
            <p className="font-medium">{tr("ui.stav_objednavky_sa_teraz_nepodarilo_nacitat")}</p>
            <p className="text-sm text-muted-foreground">
              {tr("ui.ak_si_platbu_dokoncil_vstupenky_ti_pridu_e_m")}
            </p>
          </Card>
        ) : !order ? (
          <Card className="p-12 text-center bg-card/60 border-dashed">
            {tr("ui.objednavka_sa_nenasla")}
          </Card>
        ) : order.status !== "paid" ? (
          <Card className="p-12 text-center bg-card/60 border-dashed space-y-2">
            <p className="font-medium">
              {order.status === "pending" || order.status === "awaiting_payment"
                ? tr("ui.platbu_este_nemame_potvrdenu")
                : tr("ui.objednavka_nie_je_zaplatena")}
            </p>
            <p className="text-sm text-muted-foreground">
              {order.status === "pending" || order.status === "awaiting_payment"
                ? tr("ui.ked_banka_platbu_potvrdi_vstupenky_ti_poslem")
                : tr("ui.ak_si_platil_a_peniaze_ti_odisli_napis_nam_v")}
            </p>
          </Card>
        ) : (
          <>
            <div className="text-center mb-10">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 mb-4">
                <CheckCircle2 className="size-8" />
              </div>
              <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
                {tr("ui.dakujeme_za_nakup")}
              </h1>
              <p className="text-muted-foreground mt-2">
                {tr("ui.tvoje_vstupenky_boli_vytvorene_cislo_objedna")}{" "}
                <span className="font-mono font-semibold text-foreground">
                  {order.id.slice(0, 8).toUpperCase()}
                </span>
              </p>
              {order.customer_email && (
                <p className="text-sm text-muted-foreground mt-3 inline-flex items-center gap-1.5">
                  <Mail className="size-4" /> {tr("ui.potvrdenie_sme_poslali_na")}{" "}
                  <span className="font-medium text-foreground">{order.customer_email}</span>
                </p>
              )}
            </div>

            {event && (
              <Card className="p-6 bg-card/60 border-border/50 mb-6">
                <div className="font-display text-xl font-semibold">{event.title}</div>
                <div className="flex flex-wrap gap-4 mt-2 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="size-4" /> {event.event_date} · {event.event_time}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-4" /> {event.venue}, {event.city}
                  </span>
                </div>
              </Card>
            )}

            {/* Mobile wallet CTA */}
            <Card className="p-5 mb-6 bg-gradient-to-br from-primary/10 via-card/60 to-card/60 border-primary/30">
              <div className="flex items-start gap-4">
                <div className="size-12 rounded-xl bg-primary/15 text-primary grid place-items-center shrink-0">
                  <Smartphone className="size-6" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-lg font-semibold">
                    {tr("ui.pridajte_si_vstupenku_do_mobilu")}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">
                    {tr("ui.netreba_tlacit_uloz_si_vstupenku_do_apple_wa")}
                  </p>
                </div>
              </div>
            </Card>

            <div className="space-y-4">
              {tickets.map((t, i) => (
                <Card
                  key={t.id}
                  className="p-5 bg-card/60 border-border/50 print:break-inside-avoid"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    <div className="bg-white p-2 rounded-md self-center sm:self-start">
                      <QRCodeSVG value={t.qr_code} size={108} level="M" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        {tr("ui.vstupenka_x", { p1: i + 1 })}
                      </div>
                      <div className="font-display text-lg font-semibold mt-0.5">
                        {t.seat_label}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground mt-1 break-all">
                        {t.qr_code}
                      </div>

                      <div className="flex flex-wrap gap-2 mt-4 print:hidden">
                        <AppleWalletButton ticket={t} size="sm" compact />
                        <GoogleWalletButton
                          ticket={t}
                          event={
                            event
                              ? {
                                  title: event.title,
                                  event_date: event.event_date,
                                  event_time: event.event_time,
                                  venue: event.venue,
                                  city: event.city,
                                }
                              : undefined
                          }
                          size="sm"
                          compact
                        />
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 mt-8 print:hidden">
              <Button
                onClick={download}
                disabled={generating}
                className="gap-1.5 bg-gradient-flame text-primary-foreground shadow-glow"
              >
                <Download className="size-4" />{" "}
                {generating ? tr("ui.generujem_pdf") : tr("ui.stiahnut_pdf_vstupenku")}
              </Button>
              <Button onClick={sendEmail} variant="outline" disabled={sending} className="gap-1.5">
                <Mail className="size-4" /> {sending ? tr("ui.posielam") : tr("ui.poslat_na_email")}
              </Button>
              {invoiceUrl && (
                <a href={invoiceUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" className="gap-1.5">
                    <FileText className="size-4" />
                    {invoiceNumber
                      ? tr("ui.doklad_x", { invoiceNumber: invoiceNumber })
                      : tr("ui.stiahnut_doklad")}
                    <ExternalLink className="size-3.5 opacity-60" />
                  </Button>
                </a>
              )}
              <Link to="/events">
                <Button variant="ghost" className="gap-1.5">
                  <ArrowLeft className="size-4" /> {tr("ui.spat_na_podujatia")}
                </Button>
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
              <TrustItem icon={<QrCode className="size-4" />} label={tr("ui.qr_vstupenka")}>
                {tr("ui.ukaz_qr_kod_pri_vstupe_netreba_tlacit")}
              </TrustItem>
              <TrustItem icon={<Mail className="size-4" />} label={tr("ui.email_potvrdenie")}>
                {tr("ui.vstupenky_mas_aj_v_dorucenej_poste")}
              </TrustItem>
              <TrustItem icon={<ShieldCheck className="size-4" />} label={tr("ui.bezpecna_platba")}>
                {tr("ui.tvoje_udaje_su_chranene_sifrovanim")}
              </TrustItem>
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

function TrustItem({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-card/40 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span className="text-primary">{icon}</span> {label}
      </div>
      <div className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{children}</div>
    </div>
  );
}
