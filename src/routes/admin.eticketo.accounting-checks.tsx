import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { runAccountingChecks } from "@/lib/accounting-checks.functions";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/accounting-checks")({
  head: () => ({ meta: [{ title: "Účtovanie · kontroly · eticketo.eu Admin" }] }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const fetchChecks = useServerFn(runAccountingChecks);
  const checks = useQuery({
    queryKey: ["accounting-checks"],
    queryFn: () => fetchChecks({ data: undefined as never }),
  });

  const rows = useMemo(() => checks.data ?? [], [checks.data]);
  const [hladaj, setHladaj] = useState("");
  const [vysledok, setVysledok] = useState(VSETKO);
  const [zavaznost, setZavaznost] = useState(VSETKO);
  const filtrovane = useMemo(
    () =>
      rows.filter(
        (c) =>
          sedi(hladaj, [c.title, c.explanation, ...c.samples]) &&
          (vysledok === VSETKO || (vysledok === "nalez" ? c.count > 0 : c.count === 0)) &&
          (zavaznost === VSETKO || c.severity === zavaznost),
      ),
    [rows, hladaj, vysledok, zavaznost],
  );
  const failed = rows.filter((c) => c.count > 0);
  const errors = failed.filter((c) => c.severity === "error");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.uctovanie_kontroly")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.nezhody_vnutri_predajnych_dat_porovnanie_pro")}{" "}
            <Link to="/admin/eticketo/control" className="text-primary hover:underline">
              {t("ui.kontrole_zostavy")}
            </Link>
            .
          </p>
        </div>
        <Button variant="outline" onClick={() => checks.refetch()} disabled={checks.isFetching}>
          {checks.isFetching ? (
            <Loader2 className="size-4 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="size-4 mr-2" />
          )}
          {t("ui.spustit_znovu")}
        </Button>
      </div>

      {checks.isLoading ? (
        <Card className="bg-card/60 border-border/50 p-10 text-center">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : (
        <>
          <Card
            className={`p-5 border ${
              errors.length > 0
                ? "bg-destructive/10 border-destructive/30"
                : failed.length > 0
                  ? "bg-amber-500/10 border-amber-500/30"
                  : "bg-emerald-500/10 border-emerald-500/30"
            }`}
          >
            <div className="flex items-center gap-3">
              {errors.length > 0 ? (
                <XCircle className="size-6 text-destructive shrink-0" />
              ) : failed.length > 0 ? (
                <AlertTriangle className="size-6 text-amber-500 shrink-0" />
              ) : (
                <CheckCircle2 className="size-6 text-emerald-500 shrink-0" />
              )}
              <div>
                <div className="font-display font-semibold">
                  {failed.length === 0
                    ? t("ui.vsetko_sedi")
                    : [
                        errors.length > 0 ? `${errors.length}× chyba` : null,
                        failed.length - errors.length > 0
                          ? `${failed.length - errors.length}× upozornenie`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </div>
                <div className="text-sm text-muted-foreground">
                  {t("ui.prebehlo_x_kontrol_ziadna_z_nich_data_nemeni", { length: rows.length })}
                </div>
              </div>
            </div>
          </Card>

          <PanelHladania
            hladaj={hladaj}
            zmenHladaj={setHladaj}
            placeholder={t("ui.hladat_v_kontrolach_a_nalezoch")}
            filtre={[
              {
                kluc: "vysledok",
                nazov: "Výsledok",
                hodnota: vysledok,
                zmen: setVysledok,
                moznosti: [
                  { value: "nalez", label: t("ui.s_nalezmi") },
                  { value: "ok", label: t("ui.v_poriadku") },
                ],
              },
              {
                kluc: "zavaznost",
                nazov: "Závažnosť",
                hodnota: zavaznost,
                zmen: setZavaznost,
                moznosti: [
                  { value: "error", label: t("ui.chyba") },
                  { value: "warning", label: t("ui.upozornenie") },
                ],
              },
            ]}
            pocet={filtrovane.length}
            spolu={rows.length}
          />

          <div className="grid gap-3">
            {filtrovane.length === 0 && rows.length > 0 && (
              <Card className="p-8 text-center text-sm text-muted-foreground bg-card/60">
                {t("ui.nic_sa_nenaslo")}
              </Card>
            )}
            {filtrovane.map((c) => {
              const ok = c.count === 0;
              return (
                <Card
                  key={c.key}
                  className={`p-4 bg-card/60 ${
                    ok
                      ? "border-border/40"
                      : c.severity === "error"
                        ? "border-destructive/40"
                        : "border-amber-500/40"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {ok ? (
                      <CheckCircle2 className="size-4 mt-0.5 text-emerald-500 shrink-0" />
                    ) : c.severity === "error" ? (
                      <XCircle className="size-4 mt-0.5 text-destructive shrink-0" />
                    ) : (
                      <AlertTriangle className="size-4 mt-0.5 text-amber-500 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">{c.title}</span>
                        {ok ? (
                          <Badge variant="outline" className="text-[10px]">
                            {t("ui.v_poriadku_c8ba")}
                          </Badge>
                        ) : (
                          <Badge
                            variant={c.severity === "error" ? "destructive" : "secondary"}
                            className="text-[10px]"
                          >
                            {c.count}
                            {c.count >= 10 ? "+" : ""} {t("ui.nalezov")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{c.explanation}</p>
                      {!ok && (
                        <ul className="mt-2 space-y-0.5">
                          {c.samples.map((s) => (
                            <li key={s} className="font-mono text-xs text-muted-foreground">
                              {s}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
