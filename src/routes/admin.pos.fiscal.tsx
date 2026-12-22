import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PanelHladania } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Loader2, Receipt, ShieldCheck } from "lucide-react";
import { listFiscalReceipts } from "@/lib/fiscal.functions";
import { listOrganizers } from "@/lib/events.functions";
import { FiscalSettingsCard } from "@/components/pos/FiscalSettingsCard";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/pos/fiscal")({
  head: () => ({ meta: [{ title: "ORP / eKasa · Admin" }] }),
  component: AdminFiscalPage,
});

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function AdminFiscalPage() {
  const { t } = useI18n();
  // Admin vidí doklady všetkých organizátorov a po výbere jedného z nich mu
  // vie zadať aj kódy pre finančnú správu.
  const fetchReceipts = useServerFn(listFiscalReceipts);
  const fetchOrganizers = useServerFn(listOrganizers);
  // Nastavenie ORP patrí konkrétnemu organizátorovi — admin si vyberie, komu ho zadáva.
  const [organizerId, setOrganizerId] = useState<string>("");

  const organizers = useQuery({
    queryKey: ["organizers", "options"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });
  const receipts = useQuery({
    queryKey: ["fiscal-receipts", organizerId || "all"],
    queryFn: () => fetchReceipts({ data: { limit: 200, organizer_id: organizerId || undefined } }),
  });

  const vsetky = useMemo(() => receipts.data ?? [], [receipts.data]);
  const [hladaj, setHladaj] = useState("");
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  // Súčty nižšie sa počítajú z vyfiltrovaných dokladov.
  const rows = useMemo(
    () =>
      vsetky.filter(
        (r) =>
          vRozsahuDatumov(r.issued_at, od, po) &&
          sedi(hladaj, [r.receipt_number, r.order_short, r.fiscal_code]),
      ),
    [vsetky, hladaj, od, po],
  );
  const issued = rows.filter((r) => r.status === "issued");
  const total = issued.reduce((s, r) => s + r.total_amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">{t("ui.orp_ekasa")}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("ui.evidencia_fiskalnych_dokladov_z_pokladni_odo")}
        </p>
      </div>

      <Card className="p-5 bg-card/60 border-amber-500/30 bg-amber-500/5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="size-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-medium">{t("ui.ekasa_nie_je_napojena")}</div>
            <p className="text-muted-foreground mt-1">
              {t("ui.doklady_sa_eviduju_v_databaze_ale_neodosiela")}
            </p>
          </div>
        </div>
      </Card>

      <Card className="p-5 bg-card/60 border-border/50">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">
          {t("ui.organizator_c9f9")}
        </Label>
        <select
          value={organizerId}
          onChange={(e) => setOrganizerId(e.target.value)}
          className="w-full md:w-96 h-10 rounded-md bg-background border border-border/50 px-3 text-sm"
        >
          <option value="">{t("ui.vyber_organizatora_17a1")}</option>
          {(organizers.data ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.full_name}
              {o.email ? ` (${o.email})` : ""}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-muted-foreground mt-1.5">
          {t("ui.bez_vyberu_vidis_doklady_vsetkych_kody_pre_f")}
        </p>
      </Card>

      {organizerId && <FiscalSettingsCard organizerId={organizerId} />}

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_cislo_dokladu_objednavku")}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Vystavený" }}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Stat label={t("ui.vystavenych_dokladov")} value={String(issued.length)} />
        <Stat label={t("ui.stornovanych")} value={String(rows.length - issued.length)} />
        <Stat label={t("ui.suma_dokladov")} value={eur(total)} />
      </div>

      <Card className="p-5 bg-card/60 border-border/50 overflow-x-auto">
        {receipts.isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : vsetky.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            {t("ui.zatial_ziadne_fiskalne_doklady")}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{t("ui.nic_sa_nenaslo")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b border-border/50">
              <tr>
                <th className="text-left py-2">{t("ui.doklad")}</th>
                <th className="text-left">{t("ui.objednavka")}</th>
                <th className="text-left">{t("ui.platba")}</th>
                <th className="text-right">{t("ui.suma")}</th>
                <th className="text-left">{t("ui.kod_z_ekasy")}</th>
                <th className="text-left">{t("ui.vystaveny")}</th>
                <th className="text-left">{t("ui.stav")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border/30">
                  <td className="py-2 font-mono text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <Receipt className="size-3.5 text-muted-foreground" />
                      {r.receipt_number}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-muted-foreground">
                    {r.order_short ?? "—"}
                  </td>
                  <td className="capitalize text-xs">{r.payment_method ?? "—"}</td>
                  <td className="text-right tabular-nums">{eur(r.total_amount)}</td>
                  <td className="font-mono text-[11px] text-muted-foreground">
                    {r.fiscal_code ?? "—"}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {new Date(r.issued_at).toLocaleString("sk-SK")}
                  </td>
                  <td>
                    {r.status === "issued" ? (
                      <Badge>{t("ui.vystaveny_76a4")}</Badge>
                    ) : r.status === "cancelled" ? (
                      <Badge variant="destructive">{t("ui.stornovany")}</Badge>
                    ) : (
                      <Badge variant="outline">{t("ui.chyba_d863")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4 bg-card/60 border-border/50">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-xl font-bold mt-0.5">{value}</div>
    </Card>
  );
}
