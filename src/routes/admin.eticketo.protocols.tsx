import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
import { Loader2, Plus, Check, Banknote, Trash2, FileText } from "lucide-react";
import {
  listSettlements,
  previewSettlement,
  createSettlement,
  setSettlementStatus,
  deleteSettlement,
  listOrganizerAccounts,
  type SettlementRow,
} from "@/lib/settlements.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/protocols")({
  head: () => ({ meta: [{ title: "Vyúčtovacie protokoly · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `€ ${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString("sk-SK") : "—");

const STATUS: Record<SettlementRow["status"], { label: string; cls: string }> = {
  draft: { label: "Návrh", cls: "bg-muted text-muted-foreground" },
  approved: { label: "Schválené", cls: "bg-accent/15 text-accent" },
  paid: { label: "Vyplatené", cls: "bg-emerald-500/15 text-emerald-500" },
};

/** Predvolené obdobie = minulý mesiac, to sa vyúčtováva najčastejšie. */
function lastMonth() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: iso(from), to: iso(to) };
}

const idRiadku = (s: SettlementRow) => s.id;
const STAV: Record<SettlementRow["status"], string> = {
  draft: "koncept",
  approved: "na úhradu",
  paid: "vyplatený",
};

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchSettlements = useServerFn(listSettlements);
  const fetchOrganizers = useServerFn(listOrganizerAccounts);
  const doPreview = useServerFn(previewSettlement);
  const doCreate = useServerFn(createSettlement);
  const doStatus = useServerFn(setSettlementStatus);
  const doDelete = useServerFn(deleteSettlement);

  const [status, setStatus] = useState<"all" | SettlementRow["status"]>("all");
  const [creating, setCreating] = useState(false);
  const [payFor, setPayFor] = useState<SettlementRow | null>(null);
  const [payRef, setPayRef] = useState("");

  const period = useMemo(lastMonth, []);
  const [form, setForm] = useState({
    organizer_id: "",
    period_from: period.from,
    period_to: period.to,
    note: "",
  });

  const settlements = useQuery({
    queryKey: ["settlements", status],
    queryFn: () => fetchSettlements({ data: { status } }),
  });

  const organizers = useQuery({
    queryKey: ["admin-organizers"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });

  const preview = useQuery({
    queryKey: ["settlement-preview", form.organizer_id, form.period_from, form.period_to],
    enabled: creating && !!form.organizer_id,
    queryFn: () =>
      doPreview({
        data: {
          organizer_id: form.organizer_id,
          period_from: form.period_from,
          period_to: form.period_to,
        },
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      doCreate({
        data: {
          organizer_id: form.organizer_id,
          period_from: form.period_from,
          period_to: form.period_to,
          note: form.note || undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settlements"] });
      toast.success(t("ui.protokol_vytvoreny"));
      setCreating(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.vytvorenie_zlyhalo")),
  });

  const statusMutation = useMutation({
    mutationFn: (v: {
      id: string;
      status: SettlementRow["status"];
      payout_reference?: string | null;
    }) => doStatus({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settlements"] });
      qc.invalidateQueries({ queryKey: ["admin-organizers"] });
      setPayFor(null);
      setPayRef("");
      toast.success(t("ui.stav_protokolu_zmeneny"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmena_stavu_zlyhala")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => doDelete({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settlements"] });
      toast.success(t("ui.protokol_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => settlements.data ?? [], [settlements.data]);
  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const rows = useMemo(
    () =>
      vsetky.filter(
        (s) =>
          sedi(hladaj, [
            s.organizer_name,
            s.event_title,
            s.invoice_number,
            s.payout_reference,
            s.note,
          ]) &&
          (organizator === VSETKO || s.organizer_id === organizator) &&
          // Protokol sa zobrazí, keď jeho obdobie zasahuje do zvoleného rozsahu.
          (!od || s.period_to >= od) &&
          (!po || vRozsahuDatumov(s.period_from, undefined, po)),
      ),
    [vsetky, hladaj, organizator, od, po],
  );
  const moznostiOrganizatorov = useMemo(() => {
    const mena = new Map(vsetky.map((s) => [s.organizer_id, s.organizer_name]));
    return moznostiZ(
      vsetky,
      (s) => s.organizer_id,
      (id) => mena.get(id) ?? id,
    ).sort((a, b) => a.label.localeCompare(b.label, "sk"));
  }, [vsetky]);
  const vyber = useVyber(rows, idRiadku);
  const obnovProtokoly = () => {
    qc.invalidateQueries({ queryKey: ["settlements"] });
    qc.invalidateQueries({ queryKey: ["admin-organizers"] });
  };
  const p = preview.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.vyuctovacie_protokoly_18b2")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.kolko_organizatorovi_patri_z_predaja_za_obdo")}
          </p>
        </div>
        <Button
          onClick={() => setCreating(true)}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.novy_protokol")}
        </Button>
      </div>

      <Card className="p-4 bg-card/60 border-border/50">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("ui.vsetky_stavy")}</SelectItem>
              <SelectItem value="draft">{t("ui.navrhy")}</SelectItem>
              <SelectItem value="approved">{t("ui.schvalene")}</SelectItem>
              <SelectItem value="paid">{t("ui.vyplatene")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex-1">
            <PanelHladania
              hladaj={hladaj}
              zmenHladaj={setHladaj}
              placeholder={t("ui.hladat_organizatora_podujatie_fakturu")}
              filtre={[
                {
                  kluc: "organizator",
                  nazov: "Organizátor",
                  hodnota: organizator,
                  zmen: setOrganizator,
                  moznosti: moznostiOrganizatorov,
                },
              ]}
              datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Obdobie" }}
              pocet={rows.length}
              spolu={vsetky.length}
            />
          </div>
        </div>
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-3 font-medium">{t("ui.organizator_c9f9")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.obdobie")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.vstupenky")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.hruba_trzba")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.refundacie")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.provizia")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.naklady")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.na_vyplatu")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.stav")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {settlements.isLoading && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              )}
              {!settlements.isLoading && vsetky.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">
                    {t("ui.zatial_ziadny_protokol_vytvor_prvy_tlacidlom")}
                  </td>
                </tr>
              )}
              {!settlements.isLoading && vsetky.length > 0 && rows.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-muted-foreground">
                    {t("ui.nic_sa_nenaslo")}
                  </td>
                </tr>
              )}
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <VyberRiadok vyber={vyber} id={s.id} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{s.organizer_name}</div>
                    {s.event_title && (
                      <div className="text-xs text-muted-foreground">{s.event_title}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(s.period_from)} – {fmtDate(s.period_to)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.tickets_sold}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtEur(s.gross_amount)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {s.refunded_amount ? `− ${fmtEur(s.refunded_amount)}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    − {fmtEur(s.commission_amount)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {s.costs_amount ? `− ${fmtEur(s.costs_amount)}` : "—"}
                    {s.cash_amount > 0 && (
                      <div className="text-[10px]">
                        {t("ui.hotovost_x", { cash_amount: fmtEur(s.cash_amount) })}
                      </div>
                    )}
                    <div className="text-[10px] text-muted-foreground">{s.commission_rate} %</div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {fmtEur(s.net_amount)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={`border-0 ${STATUS[s.status].cls}`}>
                      {t(STATUS[s.status].label)}
                    </Badge>
                    {s.paid_at && (
                      <div className="mt-1 text-[10px] text-muted-foreground">
                        {fmtDate(s.paid_at)}
                        {s.payout_reference ? ` · ${s.payout_reference}` : ""}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {s.status === "draft" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => statusMutation.mutate({ id: s.id, status: "approved" })}
                        >
                          <Check className="size-3.5 mr-1.5" /> {t("ui.schvalit")}
                        </Button>
                      )}
                      {s.status === "approved" && (
                        <Button size="sm" onClick={() => setPayFor(s)}>
                          <Banknote className="size-3.5 mr-1.5" /> {t("ui.oznacit_vyplatene")}
                        </Button>
                      )}
                      {s.status !== "paid" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm(t("ui.zmazat_protokol"))) deleteMutation.mutate(s.id);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(s) =>
          `${s.organizer_name} ${fmtDate(s.period_from)} – ${fmtDate(s.period_to)}`
        }
        onHotovo={obnovProtokoly}
        export={{
          subor: "vyuctovacie-protokoly",
          stlpce: [
            { nazov: "Organizátor", hodnota: (s) => s.organizer_name },
            { nazov: "Podujatie", hodnota: (s) => s.event_title },
            { nazov: "Od", hodnota: (s) => s.period_from },
            { nazov: "Do", hodnota: (s) => s.period_to },
            { nazov: "Vstupenky", hodnota: (s) => s.tickets_sold },
            { nazov: "Hrubá tržba", hodnota: (s) => s.gross_amount },
            { nazov: "Refundácie", hodnota: (s) => s.refunded_amount },
            { nazov: "Provízia %", hodnota: (s) => s.commission_rate },
            { nazov: "Provízia", hodnota: (s) => s.commission_amount },
            { nazov: "Náklady", hodnota: (s) => s.costs_amount },
            { nazov: "Hotovosť u organizátora", hodnota: (s) => s.cash_amount },
            { nazov: "Na výplatu", hodnota: (s) => s.net_amount },
            { nazov: "Stav", hodnota: (s) => STAV[s.status] ?? s.status },
            { nazov: "Vyplatené", hodnota: (s) => s.paid_at },
            { nazov: "Referencia platby", hodnota: (s) => s.payout_reference },
            { nazov: "Faktúra", hodnota: (s) => s.invoice_number },
          ],
        }}
        akcie={[
          {
            id: "schvalit",
            nazov: "Schváliť",
            ikona: <Check className="size-3.5" />,
            potvrdenie: (n) =>
              `Schváliť ${n} protokolov na úhradu? Schváliť sa dá len koncept; ostatné sa preskočia.`,
            spusti: async (s) => {
              // Rovnako ako tlačidlo v riadku — to sa ukazuje len pri koncepte.
              if (s.status !== "draft") throw new Error("Schváliť sa dá len koncept");
              await doStatus({ data: { id: s.id, status: "approved" } });
            },
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} protokolov? Vyplatený protokol sa zmazať nedá; náklady zo zmazaných sa vrátia medzi nevyúčtované.`,
            spusti: async (s) => {
              await doDelete({ data: { id: s.id } });
            },
          },
        ]}
      />

      {/* --- nový protokol s náhľadom prepočtu --- */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("ui.novy_vyuctovaci_protokol")}</DialogTitle>
            <DialogDescription>
              {t("ui.cisla_sa_v_protokole_zmrazia_neskorsia_refun")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-3">
              <Label>{t("ui.organizator_c9f9")}</Label>
              <Select
                value={form.organizer_id}
                onValueChange={(v) => setForm({ ...form, organizer_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("ui.vyber_organizatora")} />
                </SelectTrigger>
                <SelectContent>
                  {(organizers.data ?? []).map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.company_name || o.full_name || o.email} · {o.effective_rate} %
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("ui.od")}</Label>
              <Input
                type="date"
                value={form.period_from}
                onChange={(e) => setForm({ ...form, period_from: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.do")}</Label>
              <Input
                type="date"
                value={form.period_to}
                onChange={(e) => setForm({ ...form, period_to: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.poznamka_volitelne")}</Label>
              <Textarea
                rows={1}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>
          </div>

          {form.organizer_id && (
            <Card className="p-4 bg-muted/30 border-border/50">
              {preview.isFetching ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {t("ui.pocitam")}
                </div>
              ) : p ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <FileText className="size-4" /> {p.organizer_name}
                  </div>
                  {p.lines.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("ui.v_tomto_obdobi_nema_organizator_ziadny_zapla")}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                          <tr>
                            <th className="py-1 font-medium">{t("ui.podujatie")}</th>
                            <th className="py-1 font-medium text-right">{t("ui.objednavky")}</th>
                            <th className="py-1 font-medium text-right">{t("ui.vstupenky")}</th>
                            <th className="py-1 font-medium text-right">{t("ui.trzba")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.lines.map((l) => (
                            <tr key={l.event_id} className="border-t border-border/30">
                              <td className="py-1.5">{l.title}</td>
                              <td className="py-1.5 text-right tabular-nums">{l.orders}</td>
                              <td className="py-1.5 text-right tabular-nums">{l.tickets}</td>
                              <td className="py-1.5 text-right tabular-nums">{fmtEur(l.gross)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {p.cost_lines.length > 0 && (
                    <div className="rounded-lg border border-border/40 p-3">
                      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                        {t("ui.naklady_ktore_protokol_stiahne")}
                      </div>
                      <ul className="space-y-1 text-sm">
                        {p.cost_lines.map((c) => (
                          <li key={c.id} className="flex justify-between gap-3">
                            <span className="truncate">
                              {c.title}
                              <span className="text-muted-foreground text-xs">
                                {" "}
                                · {c.cost_date}
                                {c.event_title ? ` · ${c.event_title}` : ""}
                              </span>
                            </span>
                            <span className="tabular-nums whitespace-nowrap">
                              − {fmtEur(c.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="grid gap-1 border-t border-border/40 pt-3 text-sm sm:w-72 sm:ml-auto">
                    <Row label={t("ui.hruba_trzba")} value={fmtEur(p.gross_amount)} />
                    {p.refunded_amount > 0 && (
                      <Row
                        label={t("ui.refundacie")}
                        value={`− ${fmtEur(p.refunded_amount)}`}
                        muted
                      />
                    )}
                    <Row
                      label={t("ui.provizia_x", { commission_rate: p.commission_rate })}
                      value={`− ${fmtEur(p.commission_amount)}`}
                      muted
                    />
                    {p.costs_amount > 0 && (
                      <Row label={t("ui.naklady")} value={`− ${fmtEur(p.costs_amount)}`} muted />
                    )}
                    {p.cash_amount > 0 && (
                      <Row
                        label={t("ui.hotovost_z_pokladne_uz_u_organizatora")}
                        value={`− ${fmtEur(p.cash_amount)}`}
                        muted
                      />
                    )}
                    <div className="flex justify-between border-t border-border/40 pt-2 font-semibold">
                      <span>
                        {p.net_amount < 0 ? t("ui.organizator_doplati") : t("ui.na_vyplatu")}
                      </span>
                      <span className="tabular-nums">{fmtEur(Math.abs(p.net_amount))}</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </Card>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || !form.organizer_id || !p}
            >
              {createMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.vytvorit_protokol")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- označenie výplaty --- */}
      <Dialog open={!!payFor} onOpenChange={(v) => !v && setPayFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.oznacit_ako_vyplatene")}</DialogTitle>
            <DialogDescription>
              {payFor && `${payFor.organizer_name} · ${fmtEur(payFor.net_amount)}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t("ui.referencia_platby_variabilny_symbol_cislo_pr")}</Label>
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() =>
                payFor &&
                statusMutation.mutate({
                  id: payFor.id,
                  status: "paid",
                  payout_reference: payRef || null,
                })
              }
              disabled={statusMutation.isPending}
            >
              {statusMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.potvrdit_vyplatu")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${muted ? "text-muted-foreground" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
