// Denná a mesačná uzávierka predaja: pokladňa podľa spôsobu platby
// (hotovosť, terminál, prevod, zdarma) a online predaj vedľa seba.
// Čísla počíta server (`getPrehladPredaja`), tu je len zobrazenie a PDF.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPrehladPredaja, getPrehladPredajaPdf } from "@/lib/pos.functions";
import { downloadBase64 } from "@/lib/download";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import { UlozNaDisk } from "@/components/disk/UlozNaDisk";

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const dnes = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });

export function PrehladPredaja({
  vsetci = false,
  organizerId,
}: {
  /** Admin: všetci organizátori. */
  vsetci?: boolean;
  /** Admin: konkrétny organizátor. */
  organizerId?: string;
}) {
  const { t } = useI18n();
  const [druh, setDruh] = useState<"den" | "mesiac">("den");
  const [den, setDen] = useState(dnes);
  const [mesiac, setMesiac] = useState(() => dnes().slice(0, 7));
  const [pdfBezi, setPdfBezi] = useState(false);
  const nacitaj = useServerFn(getPrehladPredaja);
  const nacitajPdf = useServerFn(getPrehladPredajaPdf);

  const vstup = {
    ...(vsetci ? { vsetci: true } : {}),
    ...(organizerId ? { organizer_id: organizerId } : {}),
    ...(druh === "den" ? { den } : { mesiac }),
  };
  const q = useQuery({
    queryKey: ["prehlad-predaja", vstup],
    queryFn: () => nacitaj({ data: vstup }),
  });

  const stiahni = async () => {
    setPdfBezi(true);
    try {
      const d = await nacitajPdf({ data: vstup });
      downloadBase64(d.filename, d.base64);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.pdf_sa_nepodarilo_vytvorit"));
    } finally {
      setPdfBezi(false);
    }
  };

  const p = q.data;
  const hotovost = p?.riadky.find((r) => r.druh === "cash");

  return (
    <Card className="p-5 bg-card/60 border-border/50 space-y-4">
      <div className="flex flex-wrap items-end gap-3 justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold">
            {druh === "den" ? t("ui.denna_uzavierka_predaja") : t("ui.mesacna_uzavierka_predaja")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("ui.pokladna_podla_sposobu_platby_a_online_preda")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" className="inline-flex rounded-md border border-border p-0.5">
            {(["den", "mesiac"] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={druh === d}
                onClick={() => setDruh(d)}
                className={cn(
                  "rounded px-3 py-1 text-xs font-medium",
                  druh === d ? "bg-foreground text-background" : "text-muted-foreground",
                )}
              >
                {d === "den" ? t("ui.den") : t("ui.mesiac")}
              </button>
            ))}
          </div>
          {druh === "den" ? (
            <Input
              type="date"
              className="w-40 h-8"
              value={den}
              max={dnes()}
              onChange={(e) => e.target.value && setDen(e.target.value)}
            />
          ) : (
            <Input
              type="month"
              className="w-40 h-8"
              value={mesiac}
              max={dnes().slice(0, 7)}
              onChange={(e) => e.target.value && setMesiac(e.target.value)}
            />
          )}
          <Button size="sm" variant="outline" onClick={stiahni} disabled={pdfBezi || !p}>
            {pdfBezi ? (
              <Loader2 className="size-4 mr-1.5 animate-spin" />
            ) : (
              <Download className="size-4 mr-1.5" />
            )}
            {t("ui.pdf")}
          </Button>
          {p ? <UlozNaDisk ziskaj={() => nacitajPdf({ data: vstup })} /> : null}
        </div>
      </div>

      {q.isLoading && <div className="text-sm text-muted-foreground">{t("ui.nacitavam")}</div>}
      {q.error && (
        <div className="text-sm text-destructive">
          {q.error instanceof Error ? q.error.message : t("ui.prehlad_sa_nepodarilo_nacitat")}
        </div>
      )}

      {p && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b border-border">
                <tr>
                  <th className="text-left font-medium py-2">{t("ui.sposob_predaja")}</th>
                  <th className="text-right font-medium">{t("ui.objedn")}</th>
                  <th className="text-right font-medium">{t("ui.vstupenky")}</th>
                  <th className="text-right font-medium">{t("ui.platne")}</th>
                  <th className="text-right font-medium">{t("ui.brutto")}</th>
                  <th className="text-right font-medium">{t("ui.vratene")}</th>
                  <th className="text-right font-medium">{t("ui.netto")}</th>
                </tr>
              </thead>
              <tbody>
                {p.riadky.map((r) => (
                  <tr
                    key={r.druh}
                    className={cn(
                      "border-b border-border/40",
                      r.objednavky === 0 && "text-muted-foreground",
                    )}
                  >
                    <td className="py-2">{r.nazov}</td>
                    <td className="text-right tabular-nums">{r.objednavky}</td>
                    <td className="text-right tabular-nums">{r.vstupenky}</td>
                    <td className="text-right tabular-nums">{r.platne}</td>
                    <td className="text-right tabular-nums">{eur(r.brutto)}</td>
                    <td className="text-right tabular-nums">
                      {r.vratene ? `−${eur(r.vratene)}` : "—"}
                    </td>
                    <td className="text-right tabular-nums font-medium">{eur(r.netto)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="py-2">{t("ui.spolu_5d0c")}</td>
                  <td className="text-right tabular-nums">{p.spolu.objednavky}</td>
                  <td className="text-right tabular-nums">{p.spolu.vstupenky}</td>
                  <td className="text-right tabular-nums">{p.spolu.platne}</td>
                  <td className="text-right tabular-nums">{eur(p.spolu.brutto)}</td>
                  <td className="text-right tabular-nums">
                    {p.spolu.vratene ? `−${eur(p.spolu.vratene)}` : "—"}
                  </td>
                  <td className="text-right tabular-nums">{eur(p.spolu.netto)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3">
            <span className="text-sm font-medium">{t("ui.hotovost_z_pokladne_netto")}</span>
            <span className="font-display text-lg font-semibold tabular-nums">
              {eur(hotovost?.netto ?? 0)}
            </span>
          </div>

          {p.dni.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                {t("ui.rozpis_po_dnoch")}
              </summary>
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-xs">
                  <thead className="text-muted-foreground border-b border-border">
                    <tr>
                      <th className="text-left font-medium py-1.5">{t("ui.den")}</th>
                      <th className="text-right font-medium">{t("ui.vstup_a694")}</th>
                      <th className="text-right font-medium">{t("ui.hotovost")}</th>
                      <th className="text-right font-medium">{t("ui.terminal")}</th>
                      <th className="text-right font-medium">{t("ui.prevod")}</th>
                      <th className="text-right font-medium">{t("ui.online")}</th>
                      <th className="text-right font-medium">{t("ui.zdarma_aac0")}</th>
                      <th className="text-right font-medium">{t("ui.spolu_5d0c")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.dni.map((d) => (
                      <tr
                        key={d.den}
                        className={cn(
                          "border-b border-border/30",
                          d.vstupenky === 0 && d.spolu === 0 && "text-muted-foreground/60",
                        )}
                      >
                        <td className="py-1">
                          {Number(d.den.slice(8))}. {Number(d.den.slice(5, 7))}.
                        </td>
                        <td className="text-right tabular-nums">{d.vstupenky}</td>
                        <td className="text-right tabular-nums">{eur(d.sumy.cash)}</td>
                        <td className="text-right tabular-nums">{eur(d.sumy.card)}</td>
                        <td className="text-right tabular-nums">{eur(d.sumy.transfer)}</td>
                        <td className="text-right tabular-nums">{eur(d.sumy.online)}</td>
                        <td className="text-right tabular-nums">{eur(d.sumy.free)}</td>
                        <td className="text-right tabular-nums font-medium">{eur(d.spolu)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
    </Card>
  );
}
