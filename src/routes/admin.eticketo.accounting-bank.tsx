import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania } from "@/components/admin/PanelHladania";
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
import { Switch } from "@/components/ui/switch";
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
import {
  Download,
  Landmark,
  Link2,
  Link2Off,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Wand2,
} from "lucide-react";
import {
  listBankAccounts,
  upsertBankAccount,
  deleteBankAccount,
  listBankTransactions,
  runMatching,
  setTransactionMatch,
  type BankAccountRecord,
  type BankTransactionRecord,
} from "@/lib/bank.functions";
import {
  listStatementFormats,
  importStatementFile,
  fetchFromSources,
  listStatementSources,
  upsertStatementSource,
  deleteStatementSource,
  type ZdrojRecord,
} from "@/lib/bank-ingest.functions";
import { refundOrder } from "@/lib/refunds.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/accounting-bank")({
  head: () => ({ meta: [{ title: "Účtovanie · výpisy z banky · eticketo.eu Admin" }] }),
  component: Page,
});

const eur = (n: number, c = "EUR") =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`;

type AccountForm = {
  id?: string;
  bank_name: string;
  account_name: string;
  iban: string;
  currency: string;
  balance: string;
  connected: boolean;
};

const emptyAccount: AccountForm = {
  bank_name: "",
  account_name: "",
  iban: "",
  currency: "EUR",
  balance: "0",
  connected: false,
};

const idUctu = (a: BankAccountRecord) => a.id;
const idPohybu = (t: BankTransactionRecord) => t.id;
const idZdroja = (z: ZdrojRecord) => z.id;

function Page() {
  const { t: tr } = useI18n();
  const qc = useQueryClient();
  const fetchAccounts = useServerFn(listBankAccounts);
  const saveAccount = useServerFn(upsertBankAccount);
  const removeAccount = useServerFn(deleteBankAccount);
  const fetchTransactions = useServerFn(listBankTransactions);
  const autoMatch = useServerFn(runMatching);
  const setMatch = useServerFn(setTransactionMatch);

  const vrat = useServerFn(refundOrder);
  const [refundFor, setRefundFor] = useState<BankTransactionRecord | null>(null);
  const [refundSuma, setRefundSuma] = useState("");
  const [refundDovod, setRefundDovod] = useState("");
  const [editing, setEditing] = useState<AccountForm | null>(null);
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "matched" | "unmatched">("all");
  const [hladaj, setHladaj] = useState("");
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");

  const accounts = useQuery({
    queryKey: ["bank-accounts"],
    queryFn: () => fetchAccounts({ data: undefined as never }),
  });

  const transactions = useQuery({
    queryKey: ["bank-transactions", accountFilter, statusFilter],
    queryFn: () =>
      fetchTransactions({
        data: {
          account_id: accountFilter === "all" ? undefined : accountFilter,
          status: statusFilter,
        },
      }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["bank-accounts"] });
    qc.invalidateQueries({ queryKey: ["bank-transactions"] });
    qc.invalidateQueries({ queryKey: ["bank-report"] });
  };

  const saveMutation = useMutation({
    mutationFn: (f: AccountForm) =>
      saveAccount({
        data: {
          id: f.id,
          bank_name: f.bank_name,
          account_name: f.account_name,
          iban: f.iban,
          currency: f.currency,
          balance: Number(f.balance) || 0,
          connected: f.connected,
        },
      }),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      toast.success(tr("ui.ucet_ulozeny"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeAccount({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success(tr("ui.ucet_zmazany_aj_s_pohybmi"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.zmazanie_zlyhalo")),
  });

  const matchMutation = useMutation({
    mutationFn: () =>
      autoMatch({ data: { account_id: accountFilter === "all" ? undefined : accountFilter } }),
    onSuccess: (r) => {
      invalidate();
      if (r.spracovanych === 0) {
        toast.info(tr("ui.ziadne_pohyby_necakali_na_sparovanie"));
        return;
      }
      const casti = [`spárovaných ${r.sparovanych}`];
      if (r.dokoncenychObjednavok > 0)
        casti.push(`dokončených objednávok ${r.dokoncenychObjednavok}`);
      if (r.naKontrolu > 0) casti.push(`na kontrolu ${r.naKontrolu}`);
      if (r.zalozenychVrateni > 0) casti.push(`na vrátenie ${r.zalozenychVrateni}`);
      if (r.chyb > 0) casti.push(`chýb ${r.chyb}`);
      toast.success(
        tr("ui.z_x_pohybov_x", { spracovanych: r.spracovanych, join: casti.join(", ") }),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.parovanie_zlyhalo")),
  });

  const unmatchMutation = useMutation({
    mutationFn: (id: string) => setMatch({ data: { transaction_id: id, order_id: null } }),
    onSuccess: () => {
      invalidate();
      toast.success(tr("ui.sparovanie_zrusene"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.zmena_zlyhala")),
  });

  const accountRows = accounts.data ?? [];
  const vsetkyPohyby = useMemo(() => transactions.data ?? [], [transactions.data]);
  const txRows = useMemo(
    () =>
      vsetkyPohyby.filter(
        (t) =>
          sedi(hladaj, [
            t.variable_symbol,
            t.vs_normalized,
            t.counterparty_name,
            t.counterparty_iban,
            t.message,
            t.note,
            t.matched_order_short,
            t.amount.toFixed(2),
            t.amount.toFixed(2).replace(".", ","),
          ]) && vRozsahuDatumov(t.booked_at, od, po),
      ),
    [vsetkyPohyby, hladaj, od, po],
  );
  const vyberUctov = useVyber(accountRows, idUctu);
  // Pohyby sa len exportujú — sú to záznamy z banky, nemažú sa ani hromadne.
  const vyberPohybov = useVyber(txRows, idPohybu);
  const unmatchedTotal = accountRows.reduce((s, a) => s + a.unmatched_count, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {tr("ui.uctovanie_vypisy_z_banky")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {tr("ui.prijate_platby_a_ich_parovanie_s_objednavkam")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => matchMutation.mutate()}
            disabled={matchMutation.isPending || unmatchedTotal === 0}
          >
            {matchMutation.isPending ? (
              <Loader2 className="size-4 mr-2 animate-spin" />
            ) : (
              <Wand2 className="size-4 mr-2" />
            )}
            {tr("ui.sparovat_automaticky")}
          </Button>
          <Button
            onClick={() => setEditing({ ...emptyAccount })}
            className="bg-gradient-flame text-primary-foreground shadow-glow"
          >
            <Plus className="size-4 mr-2" /> {tr("ui.pridat_ucet")}
          </Button>
        </div>
      </div>

      <UploadCard accounts={accountRows} onHotovo={invalidate} />

      <ZdrojeCard accounts={accountRows} onHotovo={invalidate} />

      <Dialog open={!!refundFor} onOpenChange={(o) => !o && setRefundFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("ui.vratit_peniaze")}</DialogTitle>
            <DialogDescription>
              {refundFor &&
                tr("ui.x_x_objednavka_x", {
                  k: refundFor.counterparty_name ?? "Zákazník",
                  currency: eur(refundFor.amount, refundFor.currency),
                  matched_order_short: refundFor.matched_order_short ?? "",
                })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>{tr("ui.suma_prazdne_cela_objednavka")}</Label>
              <Input
                inputMode="decimal"
                placeholder={refundFor ? String(refundFor.amount) : ""}
                value={refundSuma}
                onChange={(e) => setRefundSuma(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{tr("ui.dovod")}</Label>
              <Input
                placeholder={tr("ui.napriklad_zrusene_podujatie")}
                value={refundDovod}
                onChange={(e) => setRefundDovod(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {tr("ui.pri_platbe_cez_branu_posle_peniaze_brana_a_z")}
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRefundFor(null)}>
              {tr("ui.zrusit")}
            </Button>
            <Button
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!refundFor?.matched_order_id) return;
                try {
                  const r = await vrat({
                    data: {
                      order_id: refundFor.matched_order_id,
                      amount: refundSuma.trim() ? Number(refundSuma.replace(",", ".")) : undefined,
                      reason: refundDovod.trim() || null,
                      notify_customer: true,
                    },
                  });
                  // Platba prevodom sa cez bránu vrátiť nedá — server založí
                  // úlohu a peniaze treba poslať z účtu. Neohlasovať úspech.
                  if (r?.manual_action_required) {
                    toast.warning(r.manual_action_required, { duration: 15000 });
                  } else {
                    toast.success(tr("ui.peniaze_vratene"));
                  }
                  setRefundFor(null);
                  invalidate();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : tr("ui.vratenie_zlyhalo"));
                }
              }}
            >
              {tr("ui.vratit_peniaze")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {accountRows.length > 1 && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <VyberVsetky vyber={vyberUctov} /> {tr("ui.oznacit_vsetky_ucty")}
        </label>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.isLoading ? (
          <Card className="p-6 bg-card/60 border-border/50 sm:col-span-2 lg:col-span-3 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </Card>
        ) : accountRows.length === 0 ? (
          <Card className="p-8 bg-card/60 border-dashed sm:col-span-2 lg:col-span-3 text-center text-muted-foreground">
            {tr("ui.zatial_ziadny_bankovy_ucet_pridaj_prvy_tlaci")}
          </Card>
        ) : (
          accountRows.map((a: BankAccountRecord) => (
            <Card key={a.id} className="p-4 bg-card/60 border-border/50">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    <VyberRiadok vyber={vyberUctov} id={a.id} />
                    <Landmark className="size-4 text-muted-foreground shrink-0" />
                    <span className="truncate">{a.bank_name}</span>
                  </div>
                  <div className="text-xs text-muted-foreground truncate">{a.account_name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground mt-1 break-all">
                    {a.iban}
                  </div>
                </div>
                <Badge
                  variant={a.connected ? "default" : "outline"}
                  className="shrink-0 text-[10px]"
                >
                  {a.connected ? tr("ui.pripojeny") : tr("ui.rucne")}
                </Badge>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <div className="font-display text-xl font-bold">{eur(a.balance, a.currency)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {tr("ui.x_pohybovx", {
                      transactions_count: a.transactions_count,
                      ch: a.unmatched_count > 0 ? ` · ${a.unmatched_count} nespárovaných` : "",
                    })}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setEditing({
                        id: a.id,
                        bank_name: a.bank_name,
                        account_name: a.account_name,
                        iban: a.iban ?? "",
                        currency: a.currency,
                        balance: String(a.balance),
                        connected: a.connected,
                      })
                    }
                  >
                    {tr("ui.upravit")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      if (
                        confirm(
                          tr("ui.zmazat_ucet_x_aj_so_vsetkymi_pohybmi", {
                            psp_key: a.iban ?? a.psp_key,
                          }),
                        )
                      ) {
                        deleteMutation.mutate(a.id);
                      }
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={accountFilter} onValueChange={setAccountFilter}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder={tr("ui.vsetky_ucty")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("ui.vsetky_ucty")}</SelectItem>
            {accountRows.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.bank_name} · {(a.iban ?? a.psp_key ?? "").slice(-6)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
        >
          <SelectTrigger className="w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("ui.vsetky_pohyby")}</SelectItem>
            <SelectItem value="unmatched">{tr("ui.nesparovane")}</SelectItem>
            <SelectItem value="matched">{tr("ui.sparovane")}</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex-1">
          <PanelHladania
            hladaj={hladaj}
            zmenHladaj={setHladaj}
            placeholder={tr("ui.hladat_vs_protistranu_iban_sumu_spravu")}
            datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Zaúčtované" }}
            pocet={txRows.length}
            spolu={vsetkyPohyby.length}
          />
        </div>
      </div>

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {transactions.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : vsetkyPohyby.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">
            {tr("ui.ziadne_pohyby_naimportuj_vypis_alebo_pripoj_")}
          </div>
        ) : txRows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{tr("ui.nic_sa_nenaslo")}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyberPohybov} />
                </th>
                <th className="px-4 py-3 font-medium">{tr("ui.datum_1d71")}</th>
                <th className="px-4 py-3 font-medium">{tr("ui.protistrana")}</th>
                <th className="px-4 py-3 font-medium">{tr("ui.vs")}</th>
                <th className="px-4 py-3 font-medium text-right">{tr("ui.suma")}</th>
                <th className="px-4 py-3 font-medium">{tr("ui.parovanie")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {txRows.map((t) => (
                <tr key={t.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <VyberRiadok vyber={vyberPohybov} id={t.id} />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{t.booked_at}</td>
                  <td className="px-4 py-3">
                    <div className="truncate max-w-[240px]">{t.counterparty_name || "—"}</div>
                    {t.message && (
                      <div className="text-xs text-muted-foreground truncate max-w-[240px]">
                        {t.message}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{t.variable_symbol || "—"}</td>
                  <td
                    className={`px-4 py-3 text-right tabular-nums font-medium ${
                      t.amount < 0 ? "text-destructive" : ""
                    }`}
                  >
                    {eur(t.amount, t.currency)}
                  </td>
                  <td className="px-4 py-3">
                    {t.status === "matched" ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <Link2 className="size-3.5" />
                        <span className="font-mono text-xs">{t.matched_order_short}</span>
                      </span>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        {tr("ui.nesparovane_f109")}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {/*
                        Vrátenie peňazí priamo z výpisu. Má zmysel pri knihe
                        platieb brány, kde je pohyb spárovaný s objednávkou;
                        tlačidlo sa neskrýva, len povie, prečo sa nedá.
                      */}
                      {/* Vrátenie je stav objednávky, nie pohybu — preto sa
                          píše sem, k riadku, ktorého sa týka. */}
                      {!!t.vratene && t.vratene > 0 && (
                        <Badge
                          variant="outline"
                          className="mr-1 border-violet-500/40 text-violet-600 dark:text-violet-400"
                        >
                          {t.vratene_cele
                            ? tr("ui.refundovane")
                            : tr("ui.vratene_x", { currency: eur(t.vratene, t.currency) })}
                        </Badge>
                      )}
                      {t.matched_order_id && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={!t.refundovatelna}
                          title={t.refund_dovod ?? tr("ui.vratit_peniaze")}
                          onClick={() => {
                            setRefundFor(t);
                            setRefundSuma("");
                            setRefundDovod("");
                          }}
                        >
                          <RotateCcw className="size-3.5" />
                        </Button>
                      )}
                      {t.status === "matched" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          title={tr("ui.zrusit_sparovanie")}
                          onClick={() => unmatchMutation.mutate(t.id)}
                        >
                          <Link2Off className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <HromadnaLista
        vyber={vyberUctov}
        nazovRiadku={(a) => `${a.bank_name} ${a.iban ?? a.psp_key ?? ""}`.trim()}
        onHotovo={invalidate}
        export={{
          subor: "bankove-ucty",
          stlpce: [
            { nazov: "Banka", hodnota: (a) => a.bank_name },
            { nazov: "Názov účtu", hodnota: (a) => a.account_name },
            { nazov: "IBAN", hodnota: (a) => a.iban },
            { nazov: "Mena", hodnota: (a) => a.currency },
            { nazov: "Zostatok", hodnota: (a) => a.balance },
            { nazov: "Pohybov", hodnota: (a) => a.transactions_count },
            { nazov: "Nespárovaných", hodnota: (a) => a.unmatched_count },
            { nazov: "Pripojený", hodnota: (a) => (a.connected ? "áno" : "nie") },
          ],
        }}
        akcie={[]}
      />

      <HromadnaLista
        vyber={vyberPohybov}
        nazovRiadku={(t) => `${t.booked_at} ${t.counterparty_name ?? ""} ${t.amount}`}
        export={{
          subor: "bankove-pohyby",
          stlpce: [
            { nazov: "Dátum", hodnota: (t) => t.booked_at },
            { nazov: "Suma", hodnota: (t) => t.amount },
            { nazov: "Mena", hodnota: (t) => t.currency },
            { nazov: "Protistrana", hodnota: (t) => t.counterparty_name },
            { nazov: "IBAN protistrany", hodnota: (t) => t.counterparty_iban },
            { nazov: "VS", hodnota: (t) => t.variable_symbol },
            { nazov: "Správa", hodnota: (t) => t.message },
            { nazov: "Stav", hodnota: (t) => t.status },
            { nazov: "Objednávka", hodnota: (t) => t.matched_order_short },
            { nazov: "Dôvod kontroly", hodnota: (t) => t.review_reason },
            { nazov: "Poznámka", hodnota: (t) => t.note },
          ],
        }}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? tr("ui.upravit_ucet") : tr("ui.novy_bankovy_ucet")}
            </DialogTitle>
            <DialogDescription>
              {tr("ui.pohyby_sa_daju_importovat_z_vypisu_automatic")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{tr("ui.banka")}</Label>
                <Input
                  autoFocus
                  value={editing.bank_name}
                  onChange={(e) => setEditing({ ...editing, bank_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.nazov_uctu")}</Label>
                <Input
                  value={editing.account_name}
                  onChange={(e) => setEditing({ ...editing, account_name: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{tr("ui.iban")}</Label>
                <Input
                  value={editing.iban}
                  onChange={(e) => setEditing({ ...editing, iban: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.mena")}</Label>
                <Input
                  maxLength={3}
                  value={editing.currency}
                  onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.zostatok")}</Label>
                <Input
                  type="number"
                  step={0.01}
                  value={editing.balance}
                  onChange={(e) => setEditing({ ...editing, balance: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{tr("ui.napojeny_na_banku")}</Label>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={editing.connected}
                    onCheckedChange={(v) => setEditing({ ...editing, connected: v })}
                  />
                  <span className="text-xs text-muted-foreground">
                    {tr("ui.len_priznak_pre_prehlad_stahovanie_pohybov_z")}
                  </span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {tr("ui.zrusit")}
            </Button>
            <Button
              onClick={() => editing && saveMutation.mutate(editing)}
              disabled={
                saveMutation.isPending ||
                !editing?.bank_name.trim() ||
                !editing?.account_name.trim() ||
                !editing?.iban.trim()
              }
            >
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {tr("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Nahratie mesačného výpisu.
 *
 * Formát vyberá účtovník ručne a kontroluje sa obsah, nie prípona názvu —
 * podstrčený súbor s inou príponou tak parser aj tak neprijme.
 */
function UploadCard({
  accounts,
  onHotovo,
}: {
  accounts: BankAccountRecord[];
  onHotovo: () => void;
}) {
  const { t } = useI18n();
  const nacitajFormaty = useServerFn(listStatementFormats);
  const nahraj = useServerFn(importStatementFile);
  const stiahni = useServerFn(fetchFromSources);

  const [ucet, setUcet] = useState<string>("");
  const [format, setFormat] = useState<string>("");
  const [subor, setSubor] = useState<File | null>(null);

  const formaty = useQuery({
    queryKey: ["statement-formats"],
    queryFn: () => nacitajFormaty({ data: undefined as never }),
  });

  const nahratie = useMutation({
    mutationFn: async () => {
      if (!ucet) throw new Error("Vyber účet, na ktorý výpis patrí.");
      if (!format) throw new Error("Vyber formát výpisu.");
      if (!subor) throw new Error("Vyber súbor s výpisom.");
      const buffer = await subor.arrayBuffer();
      // Prevod po blokoch — `String.fromCharCode(...pole)` by pri veľkom
      // súbore prepísal zásobník volaní.
      const bajty = new Uint8Array(buffer);
      let binarne = "";
      for (let i = 0; i < bajty.length; i += 8192) {
        binarne += String.fromCharCode(...bajty.subarray(i, i + 8192));
      }
      return nahraj({
        data: {
          account_id: ucet,
          format,
          file_name: subor.name,
          content_base64: btoa(binarne),
        },
      });
    },
    onSuccess: (r) => {
      onHotovo();
      setSubor(null);
      const casti = [`prečítaných ${r.transakcii}`, `nových ${r.novych}`];
      if (r.parovanie.dokoncenychObjednavok > 0) {
        casti.push(`dokončených objednávok ${r.parovanie.dokoncenychObjednavok}`);
      }
      if (r.parovanie.naKontrolu > 0) casti.push(`na kontrolu ${r.parovanie.naKontrolu}`);
      toast.success(t("ui.vypis_nahraty_x", { join: casti.join(", ") }));
      if (r.chyb > 0) {
        toast.warning(
          t("ui.x_riadkov_sa_nepodarilo_precitat_x", { chyb: r.chyb, p1: r.chyby[0] ?? "" }),
        );
      }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nahratie_zlyhalo")),
  });

  const stiahnutie = useMutation({
    mutationFn: () => stiahni({ data: undefined as never }),
    onSuccess: (r) => {
      onHotovo();
      if (r.stiahnute.zdrojov === 0) {
        toast.info(t("ui.nie_je_nastaveny_ziadny_zdroj_so_stahovanim_"));
        return;
      }
      toast.success(
        `Zo ${r.stiahnute.zdrojov} zdrojov pribudlo ${r.stiahnute.novych} pohybov` +
          (r.stiahnute.chyb > 0 ? `, ${r.stiahnute.chyb} zlyhalo.` : "."),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.stahovanie_zlyhalo")),
  });

  return (
    <Card className="bg-card/60 border-border/50 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold">{t("ui.nahrat_vypis")}</h2>
          <p className="text-muted-foreground text-xs mt-1">
            {t("ui.pohyby_sa_ulozia_a_rovno_sa_skusi_parovanie_")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => stiahnutie.mutate()}
          disabled={stiahnutie.isPending}
        >
          {stiahnutie.isPending ? (
            <Loader2 className="size-4 mr-2 animate-spin" />
          ) : (
            <Download className="size-4 mr-2" />
          )}
          {t("ui.stiahnut_cez_api")}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.ucet")}</Label>
          <Select value={ucet} onValueChange={setUcet}>
            <SelectTrigger>
              <SelectValue placeholder={t("ui.vyber_ucet")} />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.bank_name} · {(a.iban ?? a.psp_key ?? "").slice(-6)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.format")}</Label>
          <Select value={format} onValueChange={setFormat}>
            <SelectTrigger>
              <SelectValue placeholder={t("ui.vyber_format")} />
            </SelectTrigger>
            <SelectContent>
              {(formaty.data ?? []).map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.nazov}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.subor")}</Label>
          <Input
            type="file"
            accept=".xml,.csv,.txt"
            onChange={(e) => setSubor(e.target.files?.[0] ?? null)}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => nahratie.mutate()} disabled={nahratie.isPending}>
          {nahratie.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
          {t("ui.nahrat")}
        </Button>
      </div>
    </Card>
  );
}

/** Čo vie aplikácia sťahovať sama. Pribudne adaptér → pribudne riadok sem. */
const POSKYTOVATELIA: Array<{ id: string; nazov: string; popis: string; idUctu?: string }> = [
  {
    id: "faktero",
    nazov: "Faktero",
    popis:
      "Pohyby z účtu, ktorý je napojený vo Fakere. Použije sa API kľúč Faktera — ten istý, ktorý vystavuje faktúry.",
    idUctu: "bank_account_id z Faktera (voliteľné, ak tam máš viac účtov)",
  },
  {
    id: "fio",
    nazov: "Fio banka",
    popis: "Pohyby priamo z Fio API. Potrebný je token vygenerovaný v internetbankingu Fia.",
  },
];

type ZdrojForm = {
  id?: string;
  account_id: string;
  name: string;
  provider: string;
  enabled: boolean;
  window_days: number;
  bank_account_id: string;
  secret: string;
};

/**
 * Zdroje, z ktorých si aplikácia pohyby sťahuje sama.
 *
 * Bez tejto karty sa zdroj nedal pridať inak než zásahom do databázy —
 * serverová funkcia existovala, ale nikto ju nevolal.
 */
function ZdrojeCard({
  accounts,
  onHotovo,
}: {
  accounts: BankAccountRecord[];
  onHotovo: () => void;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(listStatementSources);
  const uloz = useServerFn(upsertStatementSource);
  const zmaz = useServerFn(deleteStatementSource);
  const [form, setForm] = useState<ZdrojForm | null>(null);

  const zdroje = useQuery({
    queryKey: ["bank-sources"],
    queryFn: () => nacitaj({ data: undefined as never }),
  });

  const obnov = () => {
    qc.invalidateQueries({ queryKey: ["bank-sources"] });
    onHotovo();
  };

  const ulozenie = useMutation({
    mutationFn: (f: ZdrojForm) =>
      uloz({
        data: {
          id: f.id,
          account_id: f.account_id,
          name: f.name.trim(),
          kind: "api",
          provider: f.provider,
          enabled: f.enabled,
          window_days: f.window_days,
          config: f.bank_account_id.trim() ? { bank_account_id: f.bank_account_id.trim() } : {},
          // Prázdne pole = nechať uložený kľúč tak, ako je.
          secret: f.secret.trim() ? f.secret.trim() : "",
        },
      }),
    onSuccess: () => {
      setForm(null);
      obnov();
      toast.success(t("ui.zdroj_ulozeny"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const mazanie = useMutation({
    mutationFn: (id: string) => zmaz({ data: { id } }),
    onSuccess: () => {
      obnov();
      toast.success(t("ui.zdroj_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.mazanie_zlyhalo")),
  });

  const riadky: ZdrojRecord[] = zdroje.data ?? [];
  const vyberZdrojov = useVyber(riadky, idZdroja);
  // Celý zdroj ako je, mení sa len zapnutie; prázdny kľúč = ponechať uložený.
  const nastavZapnutie = async (z: ZdrojRecord, enabled: boolean) => {
    await uloz({
      data: {
        id: z.id,
        account_id: z.account_id,
        name: z.name,
        kind: z.kind as "api" | "upload" | "manual",
        provider: z.provider,
        enabled,
        window_days: z.window_days,
        config: z.config ?? {},
        secret: "",
      },
    });
  };
  const vyber = POSKYTOVATELIA.find((p) => p.id === form?.provider);

  return (
    <Card className="bg-card/60 border-border/50 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">
            {t("ui.automaticke_stahovanie_pohybov")}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t("ui.pohyby_sa_stahuju_same_a_hned_sa_paruju_s_ob")}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            setForm({
              account_id: accounts[0]?.id ?? "",
              name: "Faktero",
              provider: "faktero",
              enabled: true,
              window_days: 7,
              bank_account_id: "",
              secret: "",
            })
          }
          disabled={accounts.length === 0}
        >
          <Plus className="size-4 mr-2" /> {t("ui.pridat_zdroj")}
        </Button>
      </div>

      {zdroje.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : riadky.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("ui.zatial_nie_je_nastaveny_ziadny_zdroj_pohyby_")}
        </p>
      ) : (
        <div className="space-y-2">
          {riadky.map((z) => {
            const ucet = accounts.find((a) => a.id === z.account_id);
            return (
              <div
                key={z.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/50 bg-background/40 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <VyberRiadok vyber={vyberZdrojov} id={z.id} />
                    {z.name}
                    <Badge variant="outline" className="text-[10px]">
                      {POSKYTOVATELIA.find((p) => p.id === z.provider)?.nazov ?? z.provider}
                    </Badge>
                    {!z.enabled && (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        {t("ui.vypnute")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {ucet ? `${ucet.bank_name} · ${ucet.iban}` : t("ui.ucet_sa_nenasiel")}{" "}
                    {t("ui.okno_x_dni_kluc_x", {
                      window_days: z.window_days,
                      je: z.secret_preview ?? "nie je",
                    })}
                  </div>
                  {z.last_error ? (
                    <div className="text-xs text-destructive mt-0.5">
                      {t("ui.naposledy_zlyhalo_x", { last_error: z.last_error })}
                    </div>
                  ) : z.last_success_at ? (
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {t("ui.naposledy_stiahnute_x", {
                        SK: new Date(z.last_success_at).toLocaleString("sk-SK"),
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {t("ui.este_nebezalo")}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setForm({
                        id: z.id,
                        account_id: z.account_id,
                        name: z.name,
                        provider: z.provider,
                        enabled: z.enabled,
                        window_days: z.window_days,
                        bank_account_id: String(z.config?.bank_account_id ?? ""),
                        secret: "",
                      })
                    }
                  >
                    {t("ui.upravit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => mazanie.mutate(z.id)}
                    disabled={mazanie.isPending}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {riadky.length > 1 && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <VyberVsetky vyber={vyberZdrojov} /> {t("ui.oznacit_vsetky_zdroje")}
        </label>
      )}
      <HromadnaLista
        vyber={vyberZdrojov}
        nazovRiadku={(z) => z.name}
        onHotovo={obnov}
        export={{
          subor: "zdroje-vypisov",
          stlpce: [
            { nazov: "Názov", hodnota: (z) => z.name },
            { nazov: "Poskytovateľ", hodnota: (z) => z.provider },
            {
              nazov: "Účet",
              hodnota: (z) => accounts.find((a) => a.id === z.account_id)?.iban ?? z.account_id,
            },
            { nazov: "Zapnutý", hodnota: (z) => (z.enabled ? "áno" : "nie") },
            { nazov: "Okno (dni)", hodnota: (z) => z.window_days },
            { nazov: "Naposledy stiahnuté", hodnota: (z) => z.last_success_at },
            { nazov: "Posledná chyba", hodnota: (z) => z.last_error },
          ],
        }}
        akcie={[
          {
            id: "vypnut",
            nazov: "Vypnúť",
            spusti: (z) => nastavZapnutie(z, false),
          },
          {
            id: "zapnut",
            nazov: "Zapnúť",
            spusti: (z) => nastavZapnutie(z, true),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} zdrojov výpisov? Už stiahnuté pohyby ostanú; nové sa prestanú sťahovať.`,
            spusti: async (z) => {
              await zmaz({ data: { id: z.id } });
            },
          },
        ]}
      />
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("ui.upravit_zdroj") : t("ui.novy_zdroj")}</DialogTitle>
            <DialogDescription>{vyber?.popis}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>{t("ui.poskytovatel")}</Label>
                <Select
                  value={form.provider}
                  onValueChange={(v) => setForm({ ...form, provider: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {POSKYTOVATELIA.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nazov}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>{t("ui.nas_ucet")}</Label>
                <Select
                  value={form.account_id}
                  onValueChange={(v) => setForm({ ...form, account_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("ui.vyber_ucet")} />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.bank_name} · {a.iban}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{t("ui.nazov")}</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("ui.okno_dni_dozadu")}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={form.window_days}
                    onChange={(e) => setForm({ ...form, window_days: Number(e.target.value) || 1 })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("ui.okno_sa_zamerne_prekryva_nech_pohyb_nevypadn")}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{form.id ? t("ui.novy_kluc_prazdne_nemenit") : t("ui.api_kluc")}</Label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={form.secret}
                  onChange={(e) => setForm({ ...form, secret: e.target.value })}
                  placeholder={form.id ? t("ui.nechaj_prazdne_ak_sa_nemeni") : ""}
                />
              </div>

              {vyber?.idUctu && (
                <div className="space-y-1.5">
                  <Label>{t("ui.ucet_u_poskytovatela")}</Label>
                  <Input
                    value={form.bank_account_id}
                    onChange={(e) => setForm({ ...form, bank_account_id: e.target.value })}
                    placeholder={vyber.idUctu}
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(v) => setForm({ ...form, enabled: v })}
                />
                <span className="text-sm">{t("ui.stahovat_automaticky")}</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => form && ulozenie.mutate(form)}
              disabled={
                ulozenie.isPending ||
                !form?.account_id ||
                !form?.name.trim() ||
                (!form?.id && !form?.secret.trim())
              }
            >
              {ulozenie.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
