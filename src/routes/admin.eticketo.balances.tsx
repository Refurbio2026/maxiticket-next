import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listOrganizerBalances } from "@/lib/organizer-finance.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Scale } from "lucide-react";
import { useMemo, useState } from "react";
import { PanelHladania } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/balances")({
  head: () => ({ meta: [{ title: "Bilancie · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function Page() {
  const { t } = useI18n();
  const fetchBalances = useServerFn(listOrganizerBalances);
  const q = useQuery({
    queryKey: ["organizer-balances"],
    queryFn: () => fetchBalances({ data: undefined as never }),
  });

  const rows = useMemo(() => q.data ?? [], [q.data]);
  const [hladaj, setHladaj] = useState("");
  const filtrovane = useMemo(
    () => rows.filter((r) => sedi(hladaj, [r.organizer_name, r.payout_iban])),
    [rows, hladaj],
  );
  const totals = rows.reduce(
    (acc, r) => ({
      gross: acc.gross + r.gross_all_time,
      unsettled: acc.unsettled + r.unsettled_gross,
      costs: acc.costs + r.open_costs,
      due: acc.due + r.due_amount,
      paid: acc.paid + r.paid_amount,
    }),
    { gross: 0, unsettled: 0, costs: 0, due: 0, paid: 0 },
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.bilancie")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.kde_stoji_kazdy_organizator_kolko_sa_zanho_p")}{" "}
          <Link to="/admin/eticketo/protocols" className="text-primary hover:underline">
            {t("ui.vyuctovacom_protokole")}
          </Link>
          {t("ui.co_nanho_este_caka_a_kolko_mu_dlhujeme_vsetk")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("ui.trzba_spolu")} value={fmtEur(totals.gross)} />
        <Tile label={t("ui.zatial_mimo_protokolov")} value={fmtEur(totals.unsettled)} />
        <Tile label={t("ui.na_uhradu")} value={fmtEur(totals.due)} accent />
        <Tile label={t("ui.uz_vyplatene")} value={fmtEur(totals.paid)} />
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_organizatora_alebo_iban")}
        pocet={filtrovane.length}
        spolu={rows.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {q.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <Scale className="mx-auto size-6 text-muted-foreground mb-2" />
            <div className="font-semibold">{t("ui.ziadni_organizatori")}</div>
            <p className="text-sm text-muted-foreground mt-1">
              {t("ui.bilancia_vznikne_ked_bude_mat_niekto_podujat")}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border/40">
                <th className="text-left p-3">{t("ui.organizator_c9f9")}</th>
                <th className="text-right p-3">{t("ui.provizia")}</th>
                <th className="text-right p-3">{t("ui.trzba_spolu")}</th>
                <th className="text-right p-3">{t("ui.vo_vyuctovani")}</th>
                <th className="text-right p-3">{t("ui.mimo_protokolov")}</th>
                <th className="text-right p-3">{t("ui.nevyuct_naklady")}</th>
                <th className="text-right p-3">{t("ui.na_uhradu")}</th>
                <th className="text-right p-3">{t("ui.vyplatene")}</th>
              </tr>
            </thead>
            <tbody>
              {filtrovane.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    {t("ui.nic_sa_nenaslo")}
                  </td>
                </tr>
              )}
              {filtrovane.map((r) => (
                <tr
                  key={r.organizer_id}
                  className="border-b border-border/20 hover:bg-muted/10 align-top"
                >
                  <td className="p-3">
                    <div className="font-medium">{r.organizer_name}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {r.payout_iban ?? (
                        <Badge variant="outline" className="text-[10px] text-amber-500">
                          {t("ui.bez_iban_u")}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.commission_rate} %
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmtEur(r.gross_all_time)}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtEur(r.settled_gross)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {r.unsettled_gross > 0 ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        {fmtEur(r.unsettled_gross)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{fmtEur(r.unsettled_gross)}</span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.open_costs > 0 ? `− ${fmtEur(r.open_costs)}` : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums font-semibold">
                    {r.due_amount > 0 ? fmtEur(r.due_amount) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtEur(r.paid_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        {t("ui.mimo_protokolov_je_trzba_na_ktoru_este_nikto")}
      </p>
    </div>
  );
}

function Tile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={`p-5 bg-card/60 ${accent ? "border-primary/40" : "border-border/50"}`}>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-2xl font-bold mt-1 tabular-nums">{value}</div>
    </Card>
  );
}
