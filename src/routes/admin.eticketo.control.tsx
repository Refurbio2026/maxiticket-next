import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { checkSettlements, type SettlementCheck } from "@/lib/settlements.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Loader2, ShieldCheck, AlertTriangle, RefreshCw } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/control")({
  head: () => ({ meta: [{ title: "Kontrola zostavy · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function Page() {
  const { t } = useI18n();
  const fetchChecks = useServerFn(checkSettlements);
  const [onlyBad, setOnlyBad] = useState(false);

  const q = useQuery({
    queryKey: ["settlement-checks", onlyBad],
    queryFn: () => fetchChecks({ data: { only_mismatched: onlyBad } }),
  });

  const rows = useMemo(() => q.data ?? [], [q.data]);
  const bad = rows.filter((r) => !r.ok);

  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [stav, setStav] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const filtrovane = useMemo(
    () =>
      rows.filter(
        (r) =>
          sedi(hladaj, [r.organizer_name, r.period_from, r.period_to]) &&
          (organizator === VSETKO || r.organizer_name === organizator) &&
          (stav === VSETKO || r.status === stav) &&
          vRozsahuDatumov(r.period_from, od, po),
      ),
    [rows, hladaj, organizator, stav, od, po],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.kontrola_zostavy")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.porovnava_cisla_zmrazene_vo")}{" "}
            <Link to="/admin/eticketo/protocols" className="text-primary hover:underline">
              {t("ui.vyuctovacich_protokoloch")}
            </Link>{" "}
            {t("ui.s_tym_co_by_vyslo_dnes_rozdiel_nie_je_chyba_")}
          </p>
        </div>
        <Button variant="outline" onClick={() => q.refetch()} disabled={q.isFetching}>
          {q.isFetching ? (
            <Loader2 className="size-4 mr-1.5 animate-spin" />
          ) : (
            <RefreshCw className="size-4 mr-1.5" />
          )}
          {t("ui.prepocitat")}
        </Button>
      </div>

      {bad.length > 0 && (
        <Card className="p-4 bg-amber-500/10 border-amber-500/40 flex items-start gap-3">
          <AlertTriangle className="size-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-semibold">
              {bad.length}{" "}
              {bad.length === 1 ? t("ui.protokol_sa_rozchadza") : t("ui.protokolov_sa_rozchadza")}{" "}
              {t("ui.so_sucasnymi_datami")}
            </div>
            <p className="text-muted-foreground">
              {t("ui.vyplateny_protokol_sa_uz_neopravuje_rozdiel_")}
            </p>
          </div>
        </Card>
      )}

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_organizatora")}
        filtre={[
          {
            kluc: "organizator",
            nazov: "Organizátor",
            hodnota: organizator,
            zmen: setOrganizator,
            moznosti: moznostiZ(rows, (r) => r.organizer_name),
          },
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: [
              { value: "draft", label: t("ui.navrh") },
              { value: "approved", label: t("ui.schvalene") },
              { value: "paid", label: t("ui.vyplatene") },
            ],
          },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Obdobie od" }}
        pocet={filtrovane.length}
        spolu={rows.length}
      />

      <div className="flex items-center gap-2">
        <Switch id="only-bad" checked={onlyBad} onCheckedChange={setOnlyBad} />
        <Label htmlFor="only-bad" className="text-sm cursor-pointer">
          {t("ui.ukazat_len_rozdiely")}
        </Label>
      </div>

      {q.isLoading ? (
        <Card className="p-10 text-center bg-card/60 border-border/50">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : rows.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <ShieldCheck className="mx-auto size-6 text-muted-foreground mb-2" />
          <div className="font-semibold">
            {onlyBad ? t("ui.vsetko_sedi") : t("ui.ziadne_protokoly_na_kontrolu")}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {onlyBad
              ? t("ui.ziadny_protokol_sa_nerozchadza_so_sucasnymi_")
              : t("ui.kontrola_porovnava_vystavene_vyuctovacie_pro")}
          </p>
        </Card>
      ) : filtrovane.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground bg-card/60">
          {t("ui.nic_sa_nenaslo")}
        </Card>
      ) : (
        <div className="space-y-4">
          {filtrovane.map((r) => (
            <CheckCard key={r.settlement_id} check={r} />
          ))}
        </div>
      )}
    </div>
  );
}

function CheckCard({ check: r }: { check: SettlementCheck }) {
  const { t } = useI18n();
  return (
    <Card className={`p-5 bg-card/60 ${r.ok ? "border-border/50" : "border-amber-500/50"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="font-semibold">{r.organizer_name}</div>
          <div className="text-xs text-muted-foreground">
            {r.period_from} – {r.period_to}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-[10px]">
            {r.status === "paid"
              ? t("ui.vyplatene_34cf")
              : r.status === "approved"
                ? t("ui.schvalene_ebf1")
                : t("ui.navrh_15f9")}
          </Badge>
          {r.ok ? (
            <Badge className="bg-emerald-500/15 text-emerald-500 text-[10px]">{t("ui.sedi")}</Badge>
          ) : (
            <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]">
              {t("ui.rozdiel_610f")} {r.net_diff > 0 ? "+" : ""}
              {fmtEur(r.net_diff)}
            </Badge>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border/40">
              <th className="text-left py-2" />
              <th className="text-right py-2">{t("ui.v_protokole")}</th>
              <th className="text-right py-2">{t("ui.dnes_ef35")}</th>
              <th className="text-right py-2">{t("ui.rozdiel")}</th>
            </tr>
          </thead>
          <tbody>
            <CompareRow
              label={t("ui.vstupenky")}
              frozen={r.frozen.tickets}
              current={r.current.tickets}
            />
            <CompareRow
              label={t("ui.hruba_trzba")}
              frozen={r.frozen.gross}
              current={r.current.gross}
              eur
            />
            <CompareRow
              label={t("ui.refundacie")}
              frozen={r.frozen.refunded}
              current={r.current.refunded}
              eur
            />
            <CompareRow
              label={t("ui.provizia")}
              frozen={r.frozen.commission}
              current={r.current.commission}
              eur
            />
            <CompareRow
              label={t("ui.na_vyplatu")}
              frozen={r.frozen.net}
              current={r.current.net}
              eur
              bold
            />
          </tbody>
        </table>
      </div>

      {r.attached_costs > 0 && (
        <p className="text-xs text-muted-foreground mt-3">
          {t("ui.protokol_ma_pripnute_naklady_x_do_porovnania", {
            attached_costs: fmtEur(r.attached_costs),
          })}
        </p>
      )}
    </Card>
  );
}

function CompareRow({
  label,
  frozen,
  current,
  eur,
  bold,
}: {
  label: string;
  frozen: number;
  current: number;
  eur?: boolean;
  bold?: boolean;
}) {
  const diff = Math.round((current - frozen) * 100) / 100;
  const same = Math.abs(diff) < 0.01;
  const fmt = (n: number) => (eur ? fmtEur(n) : String(n));
  return (
    <tr className="border-b border-border/20">
      <td className={`py-2 ${bold ? "font-semibold" : "text-muted-foreground"}`}>{label}</td>
      <td className={`py-2 text-right tabular-nums ${bold ? "font-semibold" : ""}`}>
        {fmt(frozen)}
      </td>
      <td className={`py-2 text-right tabular-nums ${bold ? "font-semibold" : ""}`}>
        {fmt(current)}
      </td>
      <td
        className={`py-2 text-right tabular-nums ${
          same ? "text-muted-foreground" : "text-amber-600 dark:text-amber-400 font-medium"
        }`}
      >
        {same ? "—" : `${diff > 0 ? "+" : ""}${fmt(diff)}`}
      </td>
    </tr>
  );
}
