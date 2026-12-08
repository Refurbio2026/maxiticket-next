import { stiahniCsv, zostavCsvZRiadkov } from "@/lib/csv";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { usePosCashiers, usePosSales, type PosCashierRecord } from "@/hooks/use-pos";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listPosSessions } from "@/lib/pos.functions";

type Cashier = PosCashierRecord;
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDown, Users, Eye } from "lucide-react";

/** Kalendárny deň v Bratislave (YYYY-MM-DD) — nie UTC. */
const denBA = (iso: string) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });

export const Route = createFileRoute("/organizer/pos/cashier-sales")({
  head: () => ({ meta: [{ title: "Predaje pokladníkov · eticketo.eu" }] }),
  component: CashierSalesPage,
});

function CashierSalesPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [date, setDate] = useState<string>(() => denBA(new Date().toISOString()));
  const [detail, setDetail] = useState<Cashier | null>(null);

  const { data: cashiers = [] } = usePosCashiers();
  const { data: sales = [] } = usePosSales({ limit: 500 });
  const fetchSessions = useServerFn(listPosSessions);
  const { data: sessions = [] } = useQuery({
    queryKey: ["pos", "sessions", "all"],
    queryFn: () => fetchSessions({ data: { status: "all", limit: 200 } }),
  });

  const rows = useMemo(() => {
    return cashiers
      .map((c) => {
        const own = sales.filter((s) => s.cashier_id === c.id && denBA(s.created_at) === date);
        const paid = own.filter((s) => s.status === "paid");
        const cash = paid
          .filter((s) => s.payment_method === "cash")
          .reduce((a, b) => a + b.total, 0);
        const card = paid
          .filter((s) => s.payment_method === "card")
          .reduce((a, b) => a + b.total, 0);
        const total = paid.reduce((a, b) => a + b.total, 0);
        const voids = own.filter((s) => s.status !== "paid").length;
        return { cashier: c, count: paid.length, cash, card, total, voids };
      })
      .filter((r) => r.count > 0 || r.voids > 0);
  }, [cashiers, sales, date]);

  const exportCsv = () => {
    const head = [
      t("orgPosCashierSales.csvDate"),
      t("orgPosCashierSales.csvCashier"),
      t("orgPosCashierSales.csvSales"),
      t("orgPosCashierSales.csvCash"),
      t("orgPosCashierSales.csvCard"),
      t("orgPosCashierSales.csvTotal"),
      t("orgPosCashierSales.csvVoid"),
    ];
    stiahniCsv(
      `predaje-pokladnikov-${date}.csv`,
      zostavCsvZRiadkov(
        head,
        rows.map((r) => [
          date,
          r.cashier.display_name,
          r.count,
          r.cash.toFixed(2),
          r.card.toFixed(2),
          r.total.toFixed(2),
          r.voids,
        ]),
      ),
    );
  };

  const detailSales = useMemo(
    () =>
      detail ? sales.filter((s) => s.cashier_id === detail.id && denBA(s.created_at) === date) : [],
    [detail, sales, date],
  );
  const detailSessions = useMemo(
    () =>
      detail
        ? sessions.filter((s) => s.cashier_id === detail.id && denBA(s.opened_at) === date)
        : [],
    [detail, sessions, date],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">
            {t("orgPosCashierSales.title")}
          </h1>
          <p className="text-muted-foreground mt-1">{t("orgPosCashierSales.subtitle")}</p>
        </div>
        <div className="flex gap-2 items-end">
          <div>
            <div className="text-xs text-muted-foreground mb-1">
              {t("orgPosCashierSales.dateLabel")}
            </div>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 w-44"
            />
          </div>
          <Button variant="outline" onClick={exportCsv}>
            <FileDown className="size-4 mr-2" /> {t("orgPosCashierSales.csvButton")}
          </Button>
        </div>
      </div>

      <Card className="p-5 bg-card/60 border-border/50">
        {rows.length === 0 ? (
          <div className="text-center py-12">
            <Users className="size-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">{t("orgPosCashierSales.emptyDay")}</p>
            <Button asChild className="mt-4 bg-gradient-flame text-primary-foreground shadow-glow">
              <Link to="/organizer/pos">{t("orgPosCashierSales.openPos")}</Link>
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b border-border/50">
                <tr>
                  <th className="text-left py-2">{t("orgPosCashierSales.colCashier")}</th>
                  <th className="text-right">{t("orgPosCashierSales.colSales")}</th>
                  <th className="text-right">{t("orgPosCashierSales.colCash")}</th>
                  <th className="text-right">{t("orgPosCashierSales.colCard")}</th>
                  <th className="text-right">{t("orgPosCashierSales.colTotal")}</th>
                  <th className="text-right">{t("orgPosCashierSales.colVoid")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.cashier.id} className="border-b border-border/30">
                    <td className="py-2">
                      <div className="font-medium">{r.cashier.display_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.cashier.first_name} {r.cashier.last_name}
                      </div>
                    </td>
                    <td className="text-right">{r.count}</td>
                    <td className="text-right">€{r.cash.toFixed(2)}</td>
                    <td className="text-right">€{r.card.toFixed(2)}</td>
                    <td className="text-right font-semibold">€{r.total.toFixed(2)}</td>
                    <td className="text-right">
                      {r.voids > 0 ? <Badge variant="destructive">{r.voids}</Badge> : "0"}
                    </td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setDetail(r.cashier)}>
                        <Eye className="size-3.5 mr-1.5" /> {t("orgPosCashierSales.detail")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detail?.display_name} · {date}
            </DialogTitle>
          </DialogHeader>
          {detailSessions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("orgPosCashierSales.sessions")}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detailSessions.map((s) => (
                  <Card key={s.id} className="p-3 bg-muted/30">
                    <div className="text-xs text-muted-foreground">
                      {new Date(s.opened_at).toLocaleTimeString("sk-SK")}
                      {s.closed_at && ` – ${new Date(s.closed_at).toLocaleTimeString("sk-SK")}`}
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <Badge
                        variant={s.status === "open" ? "default" : "outline"}
                        className="text-[10px]"
                      >
                        {s.status === "open"
                          ? t("orgPosCashierSales.sessionOpen")
                          : t("orgPosCashierSales.sessionClosed")}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {t("orgPosCashierSales.openingCash", {
                          amount: s.opening_cash.toFixed(2),
                        })}
                      </span>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
          <div className="text-xs uppercase tracking-wider text-muted-foreground mt-4">
            {t("orgPosCashierSales.sales")}
          </div>
          {detailSales.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              {t("orgPosCashierSales.noSales")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground border-b border-border/50">
                  <tr>
                    <th className="text-left py-2">{t("orgPosCashierSales.colReceipt")}</th>
                    <th className="text-left">{t("orgPosCashierSales.colTime")}</th>
                    <th className="text-left">{t("orgPosCashierSales.colEvent")}</th>
                    <th className="text-left">{t("orgPosCashierSales.colPayment")}</th>
                    <th className="text-right">{t("orgPosCashierSales.colAmount")}</th>
                    <th className="text-left">{t("orgPosCashierSales.colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detailSales.map((s) => (
                    <tr key={s.id} className="border-b border-border/30">
                      <td className="py-2 font-mono text-xs">{s.receipt_number}</td>
                      <td className="text-xs">
                        {new Date(s.created_at).toLocaleTimeString("sk-SK")}
                      </td>
                      <td className="truncate max-w-[200px]">{s.event_title}</td>
                      <td className="capitalize">{s.payment_method}</td>
                      <td className="text-right">€{s.total.toFixed(2)}</td>
                      <td>
                        <Badge
                          variant={s.status === "paid" ? "default" : "destructive"}
                          className="text-[10px]"
                        >
                          {s.status === "paid"
                            ? t("orgPosCashierSales.paid")
                            : t("orgPosCashierSales.void")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
