import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { settleGoPayOrder, getOrderSummary } from "@/lib/payments.functions";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/checkout/return")({
  head: () => ({ meta: [{ title: "Overujeme platbu · eticketo.eu" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    orderId: typeof s.orderId === "string" ? s.orderId : "",
    t: typeof s.t === "string" ? s.t : "",
  }),
  component: ReturnPage,
});

function ReturnPage() {
  const { t: tr } = useI18n();
  const { orderId, t } = Route.useSearch();
  const navigate = useNavigate();
  const settle = useServerFn(settleGoPayOrder);
  const summary = useServerFn(getOrderSummary);
  const [state, setState] = useState<"checking" | "pending" | "failed" | "missing">("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!orderId) {
      setState("missing");
      return;
    }
    let cancelled = false;
    const run = async () => {
      try {
        const result = await settle({ data: { order_id: orderId } });
        if (cancelled) return;
        if (result.status === "paid") {
          navigate({ to: "/checkout/success/$orderId", params: { orderId }, search: { t } });
          return;
        }
        if (result.status === "cancelled" || result.status === "failed") {
          setState("failed");
          return;
        }
      } catch {
        try {
          const s = await summary({ data: { order_id: orderId, access_token: t } });
          if (s.order?.status === "paid") {
            navigate({ to: "/checkout/success/$orderId", params: { orderId }, search: { t } });
            return;
          }
        } catch {
          /* ignore */
        }
      }
      if (attempt < 6) {
        setTimeout(() => setAttempt((a) => a + 1), 2000);
        setState("checking");
      } else {
        setState("pending");
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [orderId, t, attempt, navigate, settle, summary]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 pt-32 pb-20">
        <Card className="p-10 text-center bg-card/60 border-border/50">
          {state === "checking" && (
            <>
              <Loader2 className="size-10 mx-auto animate-spin text-primary" />
              <h1 className="font-display text-2xl font-bold mt-4">{tr("ui.overujeme_platbu")}</h1>
              <p className="text-muted-foreground mt-2 text-sm">
                {tr("ui.komunikujeme_s_gopay_toto_zaberie_par_sekund")}
              </p>
            </>
          )}
          {state === "pending" && (
            <>
              <RefreshCw className="size-10 mx-auto text-amber-500" />
              <h1 className="font-display text-2xl font-bold mt-4">
                {tr("ui.platbu_este_spracovavame")}
              </h1>
              <p className="text-muted-foreground mt-2 text-sm">
                {tr("ui.banka_moze_potrvat_par_minut_vstupenky_a_dok")}
              </p>
              <Button
                onClick={() => {
                  setAttempt(0);
                  setState("checking");
                }}
                className="mt-6"
              >
                {tr("ui.skontrolovat_znova")}
              </Button>
            </>
          )}
          {state === "failed" && (
            <>
              <AlertTriangle className="size-10 mx-auto text-destructive" />
              <h1 className="font-display text-2xl font-bold mt-4">{tr("ui.platba_nepresla")}</h1>
              <p className="text-muted-foreground mt-2 text-sm">
                {tr("ui.gopay_platbu_zamietol_alebo_si_ju_zrusil_sku")}
              </p>
              <Button
                onClick={() => navigate({ to: "/checkout/$orderId", params: { orderId } })}
                className="mt-6"
              >
                {tr("ui.skusit_platbu_znova")}
              </Button>
            </>
          )}
          {state === "missing" && (
            <>
              <AlertTriangle className="size-10 mx-auto text-destructive" />
              <h1 className="font-display text-2xl font-bold mt-4">
                {tr("ui.chyba_cislo_objednavky")}
              </h1>
              <p className="text-muted-foreground mt-2 text-sm">
                {tr("ui.skontroluj_odkaz_a_skus_to_znova")}
              </p>
            </>
          )}
        </Card>
      </main>
      <Footer />
    </div>
  );
}
