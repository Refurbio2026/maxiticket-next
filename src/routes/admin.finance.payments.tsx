import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { settleGoPayOrder, reissueInvoice } from "@/lib/payments.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, RefreshCw, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/error-message";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";

export const Route = createFileRoute("/admin/finance/payments")({
  head: () => ({ meta: [{ title: "Platby (GoPay) · eticketo.eu Admin" }] }),
  component: Page,
});

const NAZVY_BRAN: Record<string, string> = {
  gopay: "GoPay",
  gpwebpay: "GP webpay (ČSOB)",
  tatrapayplus: "tatrapay+",
};

type Row = {
  id: string;
  customer_name: string | null;
  customer_email: string | null;
  total_amount: number;
  currency: string;
  status: string;
  payment_provider: string | null;
  payment_ref: string | null;
  payment_vs: number | null;
  superfaktura_invoice_number: string | null;
  superfaktura_invoice_pdf_url: string | null;
  paid_at: string | null;
  created_at: string;
};

function Page() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const settle = useServerFn(settleGoPayOrder);
  const reissue = useServerFn(reissueInvoice);
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState(VSETKO);
  const [brana, setBrana] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");

  const vyfiltrovane = useMemo(
    () =>
      rows.filter(
        (r) =>
          sedi(hladaj, [
            r.id.slice(0, 8),
            r.customer_name,
            r.customer_email,
            r.payment_vs,
            r.payment_ref,
            r.superfaktura_invoice_number,
          ]) &&
          (stav === VSETKO || r.status === stav) &&
          (brana === VSETKO || r.payment_provider === brana) &&
          vRozsahuDatumov(r.paid_at ?? r.created_at, od, po),
      ),
    [rows, hladaj, stav, brana, od, po],
  );

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, customer_name, customer_email, total_amount, currency, status, payment_provider, payment_ref, payment_vs, superfaktura_invoice_number, superfaktura_invoice_pdf_url, paid_at, created_at",
      )
      .not("payment_ref", "is", null)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) toast.error(error.message);
    setRows((data as Row[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const verify = async (id: string) => {
    setBusy(id);
    try {
      const r = await settle({ data: { order_id: id } });
      toast.success(`Stav: ${r.status}`);
      await load();
    } catch (e) {
      toast.error(errorMessage(e) || "Overenie zlyhalo");
    } finally {
      setBusy(null);
    }
  };

  const issue = async (id: string) => {
    setBusy(id);
    try {
      let r;
      try {
        r = await reissue({ data: { order_id: id } });
      } catch (e) {
        const msg = errorMessage(e);
        if (!msg.includes("FAKTURA_EXISTUJE")) throw e;
        // Druhá faktúra je duplicitný doklad — len po stornovaní pôvodnej.
        if (
          !confirm(
            `${msg.replace("FAKTURA_EXISTUJE: ", "")}\n\nPôvodnú faktúru si už stornoval? Vystaviť novú?`,
          )
        ) {
          return;
        }
        r = await reissue({ data: { order_id: id, povodna_stornovana: true } });
      }
      toast.success(`Faktúra ${r.invoice_number} vystavená`);
      await load();
    } catch (e) {
      toast.error(errorMessage(e) || "Vystavenie faktúry zlyhalo");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
            Online platby
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Platby zo všetkých brán a vystavené doklady v SuperFaktúre.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} className="gap-1.5">
          <RefreshCw className="size-4" /> Obnoviť
        </Button>
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder="Objednávka, e-mail, meno, VS…"
        filtre={[
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: moznostiZ(
              rows,
              (r) => r.status,
              (v) => STAVY[v]?.label ?? v,
            ),
          },
          {
            kluc: "brana",
            nazov: "Brána",
            hodnota: brana,
            zmen: setBrana,
            moznosti: moznostiZ(
              rows,
              (r) => r.payment_provider,
              (v) => NAZVY_BRAN[v] ?? v,
            ),
          },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo }}
        pocet={vyfiltrovane.length}
        spolu={rows.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-xs uppercase tracking-wider text-muted-foreground">
                <th className="text-left p-3 font-medium">Objednávka</th>
                <th className="text-left p-3 font-medium">Zákazník</th>
                <th className="text-right p-3 font-medium">Suma</th>
                <th className="text-left p-3 font-medium">Brána</th>
                <th className="text-left p-3 font-medium">Stav</th>
                <th className="text-left p-3 font-medium">Faktúra</th>
                <th className="text-left p-3 font-medium">Dátum</th>
                <th className="text-right p-3 font-medium">Akcie</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-muted-foreground">
                    <Loader2 className="size-5 inline animate-spin mr-2" /> Načítavam…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-muted-foreground">
                    Zatiaľ žiadne online platby.
                  </td>
                </tr>
              ) : vyfiltrovane.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-muted-foreground">
                    Nič sa nenašlo.
                  </td>
                </tr>
              ) : (
                vyfiltrovane.map((r) => (
                  <tr key={r.id} className="border-b border-border/20 hover:bg-muted/30">
                    <td className="p-3 font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</td>
                    <td className="p-3">
                      <div className="font-medium">{r.customer_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.customer_email}</div>
                    </td>
                    <td className="p-3 text-right font-semibold">
                      €{Number(r.total_amount).toFixed(2)}
                    </td>
                    <td className="p-3">
                      <div>{NAZVY_BRAN[r.payment_provider ?? ""] ?? r.payment_provider ?? "—"}</div>
                      {r.payment_vs ? (
                        <div className="text-xs text-muted-foreground">VS {r.payment_vs}</div>
                      ) : null}
                    </td>
                    <td className="p-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="p-3">
                      {r.superfaktura_invoice_number ? (
                        r.superfaktura_invoice_pdf_url ? (
                          <a
                            href={r.superfaktura_invoice_pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {r.superfaktura_invoice_number} <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span>{r.superfaktura_invoice_number}</span>
                        )
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                      {r.paid_at
                        ? new Date(r.paid_at).toLocaleString("sk")
                        : new Date(r.created_at).toLocaleString("sk")}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy === r.id}
                        onClick={() => verify(r.id)}
                        className="gap-1"
                      >
                        <RefreshCw className="size-3.5" /> Overiť
                      </Button>
                      {r.status === "paid" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy === r.id}
                          onClick={() => issue(r.id)}
                          className="gap-1"
                        >
                          <FileText className="size-3.5" /> Faktúra
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

const STAVY: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-muted text-muted-foreground" },
  awaiting_payment: { label: "Čaká na platbu", cls: "bg-amber-500/15 text-amber-600" },
  paid: { label: "Zaplatené", cls: "bg-emerald-500/15 text-emerald-600" },
  failed: { label: "Zlyhala", cls: "bg-destructive/15 text-destructive" },
  cancelled: { label: "Zrušené", cls: "bg-muted text-muted-foreground" },
  refunded: { label: "Vrátené", cls: "bg-blue-500/15 text-blue-600" },
  expired: { label: "Expirované", cls: "bg-muted text-muted-foreground" },
};

function StatusBadge({ status }: { status: string }) {
  const m = STAVY[status] || { label: status, cls: "bg-muted text-muted-foreground" };
  return <Badge className={`${m.cls} border-0`}>{m.label}</Badge>;
}
