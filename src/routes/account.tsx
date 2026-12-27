import { BurzaVstupenky } from "@/components/account/BurzaVstupenky";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  User,
  Ticket,
  LogOut,
  Calendar,
  MapPin,
  Download,
  Mail,
  Store,
  LayoutDashboard,
  Building2,
} from "lucide-react";
import { getMyTickets } from "@/lib/account.functions";
import { renderOrderTicketsPdf } from "@/lib/ticket-pdf.functions";
import { znovaPoslatVstupenky } from "@/lib/ticket-resend.functions";
import { downloadBase64 } from "@/lib/download";
import { getMyOnboarding } from "@/lib/organizer-onboarding.functions";
import { ORGANIZER_STATUS_LABEL } from "@/lib/organizer-profile";
import { useQuery } from "@tanstack/react-query";
import type { IssuedTicket } from "@/lib/ticketing-db";
import {
  AppleWalletButton,
  GoogleWalletButton,
  type WalletEventInfo,
} from "@/components/wallet/WalletButtons";
import { toast } from "sonner";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "Môj účet · eticketo.eu" }] }),
  component: AccountPage,
});

type Row = {
  ticket: IssuedTicket;
  event: (WalletEventInfo & { title?: string }) | null;
  customer_email: string | null;
  order_token?: string;
};

function AccountPage() {
  const { t } = useI18n();
  const { user, roles, loading, signOut, isAdmin, isOrganizer } = useAuth();
  const navigate = useNavigate();
  const fetchMine = useServerFn(getMyTickets);
  const [rows, setRows] = useState<Row[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const fetchOnboarding = useServerFn(getMyOnboarding);

  // Stav organizátorského účtu — kvôli tomu, aby sa rozpracovaná registrácia
  // dala dokončiť odtiaľ. Kto o účet nežiadal, uvidí len pozvánku.
  const organizator = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => fetchOnboarding({ data: undefined as never }),
    enabled: !!user,
  });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setTicketsLoading(true);
    fetchMine()
      .then((res: { rows: Row[] }) => {
        if (!cancelled) setRows(res.rows ?? []);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      })
      .finally(() => {
        if (!cancelled) setTicketsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, fetchMine]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 pt-32 pb-20">
        <div className="flex items-start justify-between mb-10">
          <div>
            <h1 className="font-display text-4xl font-bold tracking-tight">{t("account.title")}</h1>
            <p className="text-muted-foreground mt-1">{user.email}</p>
            <div className="flex gap-2 mt-3">
              {roles.map((r) => (
                <span
                  key={r}
                  className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/15 text-primary border border-primary/30"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {/* Späť do administrácie / portálu organizátora. */}
            {isAdmin && (
              <Button asChild>
                <Link to="/admin">
                  <LayoutDashboard className="size-4 mr-2" /> {t("nav2.admin")}
                </Link>
              </Button>
            )}
            {(isOrganizer || isAdmin) && (
              <Button asChild variant={isAdmin ? "outline" : "default"}>
                <Link to="/organizer">
                  <Building2 className="size-4 mr-2" /> {t("nav2.organizer")}
                </Link>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                navigate({ to: "/login", replace: true });
              }}
            >
              <LogOut className="size-4 mr-2" /> {t("account.signOut")}
            </Button>
          </div>
        </div>

        {/* Organizátorský účet */}
        {(() => {
          const stav = organizator.data?.profile.organizer_status;
          if (!stav || stav === "approved") return null;
          const pozvanie = stav === "none";
          return (
            <Card className="mb-10 flex flex-wrap items-center justify-between gap-4 border-primary/30 bg-primary/5 p-6">
              <div className="flex items-start gap-3">
                <Store className="mt-0.5 size-6 text-primary" />
                <div>
                  <div className="font-semibold">
                    {pozvanie ? t("ui.organizujes_podujatia") : t("ui.organizatorsky_ucet")}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {pozvanie
                      ? t("ui.predavaj_vstupenky_pod_vlastnou_adresou_nast")
                      : `Stav: ${ORGANIZER_STATUS_LABEL[stav]}.` +
                        (stav === "onboarding"
                          ? " Registrácia je rozpracovaná — môžeš ju dokončiť."
                          : stav === "rejected"
                            ? " Údaje sa dajú opraviť a požiadať znova."
                            : " Ozveme sa e-mailom.")}
                  </p>
                </div>
              </div>
              <Button asChild className="bg-gradient-flame text-primary-foreground shadow-glow">
                <Link to="/onboarding">
                  {pozvanie ? t("ui.zalozit_ucet_organizatora") : t("ui.otvorit_sprievodcu")}
                </Link>
              </Button>
            </Card>
          );
        })()}

        {/* Stats tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
          <Card className="p-6 bg-card/60 border-border/50">
            <Ticket className="size-6 text-primary mb-3" />
            <div className="font-semibold">{t("account.myTickets")}</div>
            <p className="text-sm text-muted-foreground mt-1">
              {rows.length > 0
                ? t("account.activeTicketsCount", { count: rows.length })
                : t("account.ticketsAfterFirstPurchase")}
            </p>
          </Card>
          <Card className="p-6 bg-card/60 border-border/50">
            <Calendar className="size-6 text-primary mb-3" />
            <div className="font-semibold">{t("account.discoverEvents")}</div>
            <Link to="/events" className="text-sm text-primary hover:underline mt-2 inline-block">
              {t("account.goToEvents")} →
            </Link>
          </Card>
          <Card className="p-6 bg-card/60 border-border/50">
            <User className="size-6 text-primary mb-3" />
            <div className="font-semibold">{t("account.profile")}</div>
            <p className="text-sm text-muted-foreground mt-1">{t("account.profileSecure")}</p>
          </Card>
        </div>

        {/* Tickets */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {t("account.myTickets")}
            </h2>
            <span className="text-xs text-muted-foreground">
              {t("account.byEmail", { email: user.email })}
            </span>
          </div>

          {ticketsLoading ? (
            <Card className="p-10 text-center bg-card/60 border-dashed border-border/50">
              <p className="text-sm text-muted-foreground">{t("account.loadingTickets")}</p>
            </Card>
          ) : rows.length === 0 ? (
            <Card className="p-10 text-center bg-card/60 border-dashed border-border/50">
              <Ticket className="size-10 text-muted-foreground mx-auto mb-3" />
              <div className="font-semibold">{t("account.noTicketsYet")}</div>
              <p className="text-sm text-muted-foreground mt-1">
                {t("account.noTicketsHintBefore")} <span className="font-mono">{user.email}</span>
                {t("account.noTicketsHintAfter")}
              </p>
              <Link
                to="/events"
                className="mt-5 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
              >
                {t("account.browseEvents")} →
              </Link>
            </Card>
          ) : (
            <div className="space-y-4">
              {rows.map((row) => (
                <TicketCard key={row.ticket.id} row={row} />
              ))}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}

function TicketCard({ row }: { row: Row }) {
  const { t } = useI18n();
  const { ticket, event, customer_email, order_token } = row;
  const pdfFn = useServerFn(renderOrderTicketsPdf);
  const resendFn = useServerFn(znovaPoslatVstupenky);
  const [busy, setBusy] = useState<"pdf" | "mail" | null>(null);
  // Skutočné PDF zo servera (predtým `window.print()` vytlačilo celú stránku).
  const pdf = async () => {
    if (!order_token) return;
    setBusy("pdf");
    try {
      const r = await pdfFn({ data: { order_id: ticket.order_id, access_token: order_token } });
      downloadBase64(r.filename, r.base64);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  // Skutočné odoslanie (predtým len hlásenie „odoslané" bez e-mailu).
  const email = async () => {
    if (!order_token) return;
    setBusy("mail");
    try {
      const r = await resendFn({ data: { order_id: ticket.order_id, access_token: order_token } });
      if (r.ok) toast.success(t("account.ticketSent", { email: customer_email }));
      else toast.error(r.sprava);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-5 bg-card/60 border-border/50">
      <div className="flex flex-col sm:flex-row gap-5">
        <div className="bg-white p-2 rounded-md self-center sm:self-start shrink-0">
          <QRCodeSVG value={ticket.qr_code} size={120} level="M" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {t("account.ticketLabel")}
          </div>
          <div className="font-display text-lg font-semibold mt-0.5">
            {event?.title ?? t("account.eventFallback")}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {event && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5" /> {event.event_date} · {event.event_time}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5" /> {event.venue}, {event.city}
                </span>
              </>
            )}
          </div>
          <div className="mt-2 text-sm font-medium">
            {ticket.seat_label}
            {ticket.refunded_at && (
              <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
                Neplatná
              </span>
            )}
          </div>
          <div className="text-[11px] font-mono text-muted-foreground mt-1 break-all">
            {ticket.qr_code}
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <AppleWalletButton ticket={ticket} size="sm" compact />
            <GoogleWalletButton ticket={ticket} event={event ?? undefined} size="sm" compact />
            <Button
              size="sm"
              variant="outline"
              onClick={pdf}
              disabled={!order_token || busy !== null}
              className="gap-1.5"
            >
              <Download className="size-3.5" /> {t("ui.pdf")}
            </Button>
            <BurzaVstupenky
              ticketId={ticket.id}
              pouzita={!!ticket.used_at}
              vratena={!!ticket.refunded_at}
            />
            {customer_email && (
              <Button
                size="sm"
                variant="ghost"
                onClick={email}
                disabled={!order_token || busy !== null}
                className="gap-1.5"
              >
                <Mail className="size-3.5" /> {t("ui.email")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
