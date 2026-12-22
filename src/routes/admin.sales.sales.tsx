import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, RefreshCw, ExternalLink, Undo2, StickyNote, Mail } from "lucide-react";
import { listAdminOrders, type AdminOrderRow } from "@/lib/admin-stats.functions";
import { refundOrder } from "@/lib/refunds.functions";
import { listRefundReasons } from "@/lib/refund-reasons.functions";
import { countOrderNotes } from "@/lib/order-notes.functions";
import { OrderNotesDialog, type OrderNotesTarget } from "@/components/admin/OrderNotesDialog";
import { errorMessage } from "@/lib/error-message";
import { resendTicketsEmail } from "@/lib/payments.functions";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { vRozsahuDatumov } from "@/lib/hladanie";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/sales/sales")({
  head: () => ({ meta: [{ title: "Predaj · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number, c = "EUR") =>
  `${c === "EUR" ? "€ " : ""}${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUSES: { value: string; label: string; cls?: string }[] = [
  { value: "all", label: "Všetky stavy" },
  { value: "paid", label: "Zaplatené", cls: "bg-emerald-500/15 text-emerald-500" },
  { value: "pending", label: "Čaká", cls: "bg-accent/15 text-accent" },
  { value: "awaiting_payment", label: "Čaká na platbu", cls: "bg-amber-500/15 text-amber-500" },
  { value: "refunded", label: "Refundované", cls: "bg-destructive/15 text-destructive" },
  { value: "cancelled", label: "Zrušené" },
  { value: "failed", label: "Zlyhala", cls: "bg-destructive/15 text-destructive" },
  { value: "expired", label: "Expirované" },
];

const idRiadku = (r: AdminOrderRow) => r.id;

function Page() {
  const { t } = useI18n();
  const fetchOrders = useServerFn(listAdminOrders);
  const posliZnova = useServerFn(resendTicketsEmail);
  const doRefund = useServerFn(refundOrder);
  const fetchReasons = useServerFn(listRefundReasons);
  const reasons = useQuery({
    queryKey: ["refund-reasons", "active"],
    queryFn: () => fetchReasons({ data: { only_active: true } }),
  });
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  // Filtre nad načítanými riadkami (server vracia najviac 200 objednávok).
  const [podujatie, setPodujatie] = useState(VSETKO);
  const [kanal, setKanal] = useState(VSETKO);
  const [platba, setPlatba] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const [notesFor, setNotesFor] = useState<OrderNotesTarget | null>(null);
  const [refundFor, setRefundFor] = useState<AdminOrderRow | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  /** Kód vybraného dôvodu z číselníka; prázdny = obsluha píše vlastný text. */
  const [reasonCode, setReasonCode] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [refunding, setRefunding] = useState(false);
  // Až za deklaráciou `reasonCode` — inak sa číta pred inicializáciou a celá
  // stránka pri renderovaní spadne.
  const selectedReason = (reasons.data ?? []).find((r) => r.code === reasonCode);

  const q = useQuery({
    queryKey: ["admin-orders", status, activeSearch],
    queryFn: () => fetchOrders({ data: { status, search: activeSearch, limit: 200 } }),
  });

  const nacitane = q.data;
  const vsetky = useMemo(() => nacitane ?? [], [nacitane]);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (r) =>
          (podujatie === VSETKO || r.event_title === podujatie) &&
          (kanal === VSETKO || (r.channel || "web") === kanal) &&
          (platba === VSETKO || (r.payment_method || "") === platba) &&
          vRozsahuDatumov(r.paid_at || r.created_at, od, po),
      ),
    [vsetky, podujatie, kanal, platba, od, po],
  );
  // Objednávky sa nikdy nemažú — sú to účtovné záznamy. Hromadne len export
  // a opätovné odoslanie vstupeniek.
  const vyber = useVyber(rows, idRiadku);

  // Počty poznámok pre práve zobrazené objednávky — bez toho by nebolo vidieť,
  // kde už niekto niečo zapísal.
  const fetchNoteCounts = useServerFn(countOrderNotes);
  const noteCounts = useQuery({
    queryKey: ["order-note-counts", rows.map((r) => r.id).join(",")],
    enabled: rows.length > 0,
    queryFn: () => fetchNoteCounts({ data: { order_ids: rows.map((r) => r.id) } }),
  });

  const totalAmount = rows
    .filter((r) => r.status === "paid")
    .reduce((s, r) => s + r.total_amount, 0);

  // Čiastočný refund necháva objednávku zaplatenú, takže sa dá refundovať
  // opakovane — ponúkame vždy len zostatok, nie celú sumu.
  const refundRemaining = refundFor
    ? Math.max(0, refundFor.total_amount - refundFor.refunded_amount)
    : 0;

  function openRefund(r: AdminOrderRow) {
    setRefundFor(r);
    setRefundAmount(Math.max(0, r.total_amount - r.refunded_amount).toFixed(2));
    setRefundReason("");
    setReasonCode("");
    setNotifyCustomer(true);
  }

  async function submitRefund() {
    if (!refundFor) return;
    const amt = Number(refundAmount.replace(",", "."));
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error(t("ui.zadaj_platnu_sumu"));
      return;
    }
    setRefunding(true);
    try {
      const res = await doRefund({
        data: {
          order_id: refundFor.id,
          amount: amt,
          reason: [selectedReason?.name, refundReason.trim()].filter(Boolean).join(" — ") || null,
          notify_customer: notifyCustomer,
        },
      });
      toast.success(
        `${res.full ? "Plný" : "Čiastočný"} refund ${amt.toFixed(2)} ${refundFor.currency} spracovaný.` +
          (notifyCustomer
            ? res.email_queued
              ? " Email odoslaný."
              : ` Email preskočený: ${res.email_skipped_reason || "—"}`
            : ""),
      );
      if (res.manual_action_required) {
        // Peniaze zatiaľ neodišli — toto sa nesmie stratiť medzi hláškami.
        toast.warning(res.manual_action_required, { duration: 10000 });
      }
      setRefundFor(null);
      q.refetch();
    } catch (e) {
      toast.error(errorMessage(e) || t("ui.refund_zlyhal"));
    } finally {
      setRefunding(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
            {t("ui.predaj")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.vsetky_objednavky_v_systeme")}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">
            {t("ui.zaplatene_spolu")}
          </div>
          <div className="font-display text-2xl font-bold">{fmtEur(totalAmount)}</div>
        </div>
      </div>

      <Card className="bg-card/60 border-border/50 p-3 flex flex-wrap gap-2 items-center">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {t(s.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Text hľadá server (Enter / Hľadať), podujatie a dátum filtrujú načítané riadky. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveSearch(search.trim());
          }}
          className="flex items-end gap-2 flex-1 min-w-[260px]"
        >
          <div className="flex-1">
            <PanelHladania
              hladaj={search}
              zmenHladaj={(v) => {
                setSearch(v);
                if (!v) setActiveSearch("");
              }}
              placeholder={t("ui.email_meno_alebo_id_objednavky_enter")}
              filtre={[
                {
                  kluc: "podujatie",
                  nazov: "Podujatie",
                  hodnota: podujatie,
                  zmen: setPodujatie,
                  moznosti: moznostiZ(vsetky, (r) => r.event_title),
                },
                {
                  kluc: "kanal",
                  nazov: "Kanál",
                  hodnota: kanal,
                  zmen: setKanal,
                  moznosti: [
                    { value: "web", label: t("ui.web") },
                    { value: "pos", label: t("ui.pokladna_c21e") },
                  ],
                },
                {
                  kluc: "platba",
                  nazov: "Platba",
                  hodnota: platba,
                  zmen: setPlatba,
                  moznosti: moznostiZ(
                    vsetky,
                    (r) => r.payment_method,
                    (v) =>
                      ({
                        card: "Karta",
                        cash: "Hotovosť",
                        transfer: "Prevod",
                        free: "Zadarmo",
                      })[v] ?? v,
                  ),
                },
              ]}
              datumy={{ od, po, zmenOd: setOd, zmenPo: setPo }}
              pocet={rows.length}
              spolu={vsetky.length}
            />
          </div>
          <Button type="submit" variant="outline" size="sm">
            {t("ui.hladat")}
          </Button>
        </form>
        <Button variant="ghost" size="sm" onClick={() => q.refetch()} className="gap-1.5">
          <RefreshCw className="size-4" /> {t("ui.obnovit")}
        </Button>
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-xs uppercase tracking-wider text-muted-foreground">
                <th className="w-8 p-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="text-left p-3 font-medium">{t("ui.id")}</th>
                <th className="text-left p-3 font-medium">{t("ui.podujatie")}</th>
                <th className="text-left p-3 font-medium">{t("ui.zakaznik")}</th>
                <th className="text-right p-3 font-medium">{t("ui.suma")}</th>
                <th className="text-center p-3 font-medium">{t("ui.ks_f69f")}</th>
                <th className="text-left p-3 font-medium">{t("ui.stav")}</th>
                <th className="text-left p-3 font-medium">{t("ui.faktura")}</th>
                <th className="text-left p-3 font-medium">{t("ui.datum_1d71")}</th>
                <th className="text-right p-3 font-medium">{t("ui.akcie")}</th>
              </tr>
            </thead>
            <tbody>
              {q.isLoading ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-muted-foreground">
                    <Loader2 className="size-5 inline animate-spin mr-2" /> {t("ui.nacitavam")}
                  </td>
                </tr>
              ) : q.isError ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-destructive">
                    {q.error?.message || t("ui.chyba")}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-muted-foreground">
                    {vsetky.length > 0 ? t("ui.nic_sa_nenaslo") : t("ui.ziadne_objednavky")}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const st = STATUSES.find((s) => s.value === r.status);
                  return (
                    <tr key={r.id} className="border-b border-border/20 hover:bg-muted/30">
                      <td className="p-3">
                        <VyberRiadok vyber={vyber} id={r.id} />
                      </td>
                      <td className="p-3 font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</td>
                      <td className="p-3 max-w-[220px] truncate">{r.event_title || "—"}</td>
                      <td className="p-3">
                        <div className="font-medium">{r.customer_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{r.customer_email}</div>
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {fmtEur(r.total_amount, r.currency)}
                      </td>
                      <td className="p-3 text-center">{r.qty}</td>
                      <td className="p-3">
                        <Badge
                          className={`${st?.cls || "bg-muted text-muted-foreground"} border-0`}
                        >
                          {st?.label || r.status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {r.invoice_number ? (
                          r.invoice_pdf_url ? (
                            <a
                              href={r.invoice_pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
                            >
                              {r.invoice_number} <ExternalLink className="size-3" />
                            </a>
                          ) : (
                            <span className="text-xs">{r.invoice_number}</span>
                          )
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(r.paid_at || r.created_at).toLocaleString("sk")}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setNotesFor({
                              order_id: r.id,
                              subtitle: `#${r.id.slice(0, 8).toUpperCase()} · ${
                                r.customer_name || r.customer_email || "—"
                              } · ${r.event_title ?? "—"}`,
                            })
                          }
                          className="gap-1.5"
                        >
                          <StickyNote className="size-3.5" />
                          {t("ui.poznamky")}
                          {(noteCounts.data?.[r.id] ?? 0) > 0 && (
                            <Badge variant="outline" className="ml-1 text-[10px] px-1.5">
                              {noteCounts.data?.[r.id]}
                            </Badge>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={r.status !== "paid"}
                          onClick={() => openRefund(r)}
                          className="gap-1.5"
                        >
                          <Undo2 className="size-3.5" /> {t("ui.refund_76f0")}
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <OrderNotesDialog target={notesFor} onClose={() => setNotesFor(null)} />

      <Dialog open={!!refundFor} onOpenChange={(o) => !o && setRefundFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.refund_objednavky")}</DialogTitle>
            <DialogDescription>
              {refundFor && (
                <>
                  {t("ui.objednavka")}{" "}
                  <span className="font-mono">#{refundFor.id.slice(0, 8).toUpperCase()}</span>{" "}
                  {t("ui.x_spolu", { customer_email: refundFor.customer_email })}{" "}
                  <strong>{fmtEur(refundFor.total_amount, refundFor.currency)}</strong>
                  {refundFor.refunded_amount > 0 && (
                    <>
                      {" "}
                      {t("ui.uz_vratene")}{" "}
                      <strong>{fmtEur(refundFor.refunded_amount, refundFor.currency)}</strong>
                      {t("ui.zostava")}{" "}
                      <strong>{fmtEur(refundRemaining, refundFor.currency)}</strong>
                    </>
                  )}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="refund-amount">
                {t("ui.suma_refundu_x", { EUR: refundFor?.currency || "EUR" })}
              </Label>
              <Input
                id="refund-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={refundRemaining}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t("ui.pre_plny_refund_nechaj_celu_sumu_pre_ciastoc")}
              </p>
              <div className="flex gap-2 mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRefundAmount(refundRemaining.toFixed(2))}
                >
                  100 %
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRefundAmount((refundRemaining / 2).toFixed(2))}
                >
                  50 %
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-reason">{t("ui.dovod")}</Label>
              <Select value={reasonCode} onValueChange={setReasonCode}>
                <SelectTrigger id="refund-reason">
                  <SelectValue placeholder={t("ui.vyber_dovod_z_ciselnika")} />
                </SelectTrigger>
                <SelectContent>
                  {(reasons.data ?? []).map((r) => (
                    <SelectItem key={r.code} value={r.code}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedReason?.description && (
                <p className="text-xs text-muted-foreground">{selectedReason.description}</p>
              )}
              <Textarea
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder={
                  selectedReason?.requires_note
                    ? t("ui.dopln_prosim_vysvetlenie_pri_tomto_dovode_je")
                    : t("ui.doplnujuca_poznamka_volitelne")
                }
                rows={2}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="notify"
                checked={notifyCustomer}
                onCheckedChange={(v) => setNotifyCustomer(!!v)}
              />
              <Label htmlFor="notify" className="cursor-pointer">
                {t("ui.odoslat_potvrdenie_zakaznikovi_emailom")}
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setRefundFor(null)} disabled={refunding}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={submitRefund}
              disabled={
                refunding ||
                !reasonCode ||
                (!!selectedReason?.requires_note && !refundReason.trim())
              }
              className="gap-1.5"
            >
              {refunding && <Loader2 className="size-4 animate-spin" />}
              {t("ui.spracovat_refund")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(r) => `${r.id.slice(0, 8).toUpperCase()} ${r.customer_email ?? ""}`.trim()}
        onHotovo={() => q.refetch()}
        export={{
          subor: "objednavky",
          stlpce: [
            { nazov: "Číslo", hodnota: (r) => r.id.slice(0, 8).toUpperCase() },
            { nazov: "ID", hodnota: (r) => r.id },
            { nazov: "Podujatie", hodnota: (r) => r.event_title },
            { nazov: "Zákazník", hodnota: (r) => r.customer_name },
            { nazov: "E-mail", hodnota: (r) => r.customer_email },
            { nazov: "Suma", hodnota: (r) => r.total_amount },
            { nazov: "Vrátené", hodnota: (r) => r.refunded_amount },
            { nazov: "Mena", hodnota: (r) => r.currency },
            { nazov: "Ks", hodnota: (r) => r.qty },
            {
              nazov: "Stav",
              hodnota: (r) => STATUSES.find((x) => x.value === r.status)?.label ?? r.status,
            },
            { nazov: "Faktúra", hodnota: (r) => r.invoice_number },
            { nazov: "Vytvorená", hodnota: (r) => r.created_at },
            { nazov: "Zaplatená", hodnota: (r) => r.paid_at },
          ],
        }}
        akcie={[
          {
            id: "znova-poslat",
            nazov: "Znova poslať vstupenky",
            ikona: <Mail className="size-3.5" />,
            potvrdenie: (n) =>
              `Poslať ${n} zákazníkom vstupenky e-mailom znova? Nezaplatené objednávky sa preskočia.`,
            spusti: async (r) => {
              if (r.status !== "paid") return "Preskočené (nie je zaplatená)";
              await posliZnova({ data: { order_id: r.id } });
            },
          },
        ]}
      />
    </div>
  );
}
