import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useEvents } from "@/hooks/use-events";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { useServerFn } from "@tanstack/react-start";
import { usePosClosings } from "@/hooks/use-pos";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getClosingDocument } from "@/lib/pos-documents.functions";
import { downloadBase64 } from "@/lib/download";
import { PrehladPredaja } from "@/components/pos/PrehladPredaja";
import { useI18n } from "@/hooks/use-i18n";
import { UlozNaDisk } from "@/components/disk/UlozNaDisk";

export const Route = createFileRoute("/admin/pos/closings")({
  head: () => ({ meta: [{ title: "Uzávierky · Admin" }] }),
  component: AdminPosClosingsPage,
});

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("sk-SK", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminPosClosingsPage() {
  const { t } = useI18n();
  const { data: vsetky = [], isLoading } = usePosClosings();
  // Mená organizátorov z katalógu — uzávierka nesie len organizer_id.
  const { data: podujatia = [] } = useEvents({ scope: "all" });
  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const menaOrganizatorov = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of podujatia) if (e.organizer_name) m.set(e.organizer_id, e.organizer_name);
    return m;
  }, [podujatia]);
  const menoOrganizatora = (id: string | null) =>
    id ? (menaOrganizatorov.get(id) ?? id.slice(0, 8)) : "—";
  const organizatori = useMemo(() => {
    const ids = [...new Set(vsetky.map((c) => c.organizer_id).filter(Boolean))];
    return ids
      .map((id) => ({ value: id, label: menaOrganizatorov.get(id) ?? id.slice(0, 8) }))
      .sort((a, b) => a.label.localeCompare(b.label, "sk"));
  }, [vsetky, menaOrganizatorov]);
  const list = useMemo(
    () =>
      vsetky.filter(
        (c) =>
          (organizator === VSETKO || c.organizer_id === organizator) &&
          (vRozsahuDatumov(c.period_from, od, po) || vRozsahuDatumov(c.period_to, od, po)) &&
          sedi(hladaj, [c.cashier_name, menaOrganizatorov.get(c.organizer_id)]),
      ),
    [vsetky, organizator, od, po, hladaj, menaOrganizatorov],
  );
  const fetchDoc = useServerFn(getClosingDocument);
  const [busy, setBusy] = useState<string | null>(null);

  // Uzávierky spred zavedenia dokumentov PDF ešte nemajú — server ho v takom
  // prípade dogeneruje zo zmrazených čísel a odloží.
  const stiahni = async (closingId: string) => {
    setBusy(closingId);
    try {
      const doc = await fetchDoc({ data: { closing_id: closingId } });
      downloadBase64(doc.filename, doc.base64);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.stiahnutie_zlyhalo"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">{t("ui.uzavierky_pokladni")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.zmrazeny_doklad_o_trzbe_za_smenu_alebo_den_n")}
        </p>
      </div>
      <PrehladPredaja vsetci />
      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_pokladnika_organizatora")}
        filtre={[
          {
            kluc: "organizator",
            nazov: "Organizátor",
            hodnota: organizator,
            zmen: setOrganizator,
            moznosti: organizatori,
          },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Obdobie" }}
        pocet={list.length}
        spolu={vsetky.length}
      />
      <Card className="p-5 bg-card/60 border-border/50 overflow-x-auto">
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : vsetky.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("ui.ziadne_uzavierky")}</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("ui.nic_sa_nenaslo")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b border-border/50">
              <tr>
                <th className="text-left py-2">{t("ui.obdobie")}</th>
                <th className="text-left">{t("ui.organizator_c9f9")}</th>
                <th className="text-left">{t("ui.pokladnik")}</th>
                <th className="text-right">{t("ui.hotovost")}</th>
                <th className="text-right">{t("ui.karta")}</th>
                <th className="text-right">{t("ui.prevod")}</th>
                <th className="text-right">{t("ui.spolu_5d0c")}</th>
                <th className="text-right">{t("ui.dokladov")}</th>
                <th className="text-right">{t("ui.vstupeniek")}</th>
                <th className="text-right">{t("ui.rozdiel_v_zasuvke")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} className="border-b border-border/30">
                  <td className="py-2 text-xs">
                    {fmtDate(c.period_from)}
                    <span className="text-muted-foreground"> → {fmtDate(c.period_to)}</span>
                  </td>
                  <td className="text-xs">{menoOrganizatora(c.organizer_id)}</td>
                  <td className="text-xs">{c.cashier_name}</td>
                  <td className="text-right">€{c.cash_total.toFixed(2)}</td>
                  <td className="text-right">€{c.card_total.toFixed(2)}</td>
                  <td className="text-right">€{c.transfer_total.toFixed(2)}</td>
                  <td className="text-right font-medium">€{c.gross_total.toFixed(2)}</td>
                  <td className="text-right">{c.orders_count}</td>
                  <td className="text-right">{c.tickets_count}</td>
                  <td
                    className={`text-right ${
                      c.cash_difference === null
                        ? "text-muted-foreground"
                        : c.cash_difference === 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-destructive"
                    }`}
                  >
                    {c.cash_difference === null
                      ? "—"
                      : `${c.cash_difference > 0 ? "+" : ""}€${c.cash_difference.toFixed(2)}`}
                  </td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === c.id}
                      onClick={() => stiahni(c.id)}
                    >
                      {busy === c.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Download className="size-3.5" />
                      )}
                      <span className="ml-1.5 hidden lg:inline">{t("ui.pdf")}</span>
                    </Button>
                    <UlozNaDisk
                      variant="ghost"
                      className="ml-1"
                      ziskaj={() => fetchDoc({ data: { closing_id: c.id } })}
                    />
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
