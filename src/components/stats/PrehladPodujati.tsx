// Prehľad podujatí na dashboarde — plagát, termín, predané/kapacita,
// obsadenosť, tržba a denný vývoj predaja. Rovnaký pre admina aj
// organizátora; čo kto vidí, rozhoduje server (`prehladPodujati`).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  FileText,
  Loader2,
  ImageOff,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/hooks/use-i18n";
import { downloadBase64 } from "@/lib/download";
import { errorMessage } from "@/lib/error-message";
import { slabyPredaj } from "@/lib/slaby-predaj";
import { StatistikyPodujatiaDialog } from "@/components/stats/StatistikyPodujatia";
import {
  exportPrehladuPodujati,
  prehladPodujati,
  type DenPredaja,
  type PodujatieVPrehlade,
  type Rozsah,
} from "@/lib/prehlad-podujati.functions";
import { UlozNaDisk } from "@/components/disk/UlozNaDisk";

type Obdobie = "7" | "30" | "90" | "vlastne";

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const cislo = (n: number) => n.toLocaleString("sk-SK");
const percento = (x: number) =>
  `${(x * 100).toLocaleString("sk-SK", { maximumFractionDigits: 1 })} %`;

function dnes(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}
function minus(den: string, dni: number): string {
  const d = new Date(`${den}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dni);
  return d.toISOString().slice(0, 10);
}
function datum(d: string | null): string {
  if (!d) return "—";
  const [y, m, den] = d.split("-");
  return `${Number(den)}. ${Number(m)}. ${y}`;
}

/** Malý stĺpcový graf predaja po dňoch, bez knižnice. */
function Sparkline({ dni, od, doDna }: { dni: DenPredaja[]; od: string; doDna: string }) {
  const body = useMemo(() => {
    const mapa = new Map(dni.map((d) => [d.d, d.v]));
    const out: number[] = [];
    for (let d = od, i = 0; d <= doDna && i < 400; i++) {
      out.push(mapa.get(d) ?? 0);
      const x = new Date(`${d}T12:00:00Z`);
      x.setUTCDate(x.getUTCDate() + 1);
      d = x.toISOString().slice(0, 10);
    }
    return out;
  }, [dni, od, doDna]);
  const max = Math.max(1, ...body);
  const w = 120;
  const h = 28;
  const sirka = w / Math.max(1, body.length);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="text-primary" aria-hidden>
      {body.map((v, i) => {
        const vyska = v === 0 ? 1 : Math.max(2, (v / max) * h);
        return (
          <rect
            key={i}
            x={i * sirka}
            y={h - vyska}
            width={Math.max(1, sirka - 1)}
            height={vyska}
            className={v === 0 ? "fill-muted-foreground/20" : "fill-current"}
          />
        );
      })}
    </svg>
  );
}

function Riadok({
  e,
  od,
  doDna,
  sOrganizatorom,
  onStatistiky,
}: {
  e: PodujatieVPrehlade;
  od: string;
  doDna: string;
  sOrganizatorom: boolean;
  onStatistiky: () => void;
}) {
  const { t } = useI18n();
  const pct = e.obsadenost === null ? null : Math.round(e.obsadenost * 100);
  const slaby = slabyPredaj(e, dnes());
  const termin =
    e.pocet_terminov > 1
      ? `${datum(e.prvy_termin)} – ${datum(e.posledny_termin)} · ${t("prehlad.terminov", { n: e.pocet_terminov })}`
      : datum(e.termin);
  return (
    <div className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="h-14 w-10 shrink-0 overflow-hidden rounded bg-muted">
          {e.image_url ? (
            <img src={e.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageOff className="h-4 w-4" />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium">{e.title}</span>
            {slaby && (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                title={t("prehlad.slabyPredajTip", { dni: slaby.dni })}
              >
                <AlertTriangle className="h-3 w-3" />
                {t("prehlad.slabyPredaj")}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">{termin}</div>
          <div className="truncate text-xs text-muted-foreground">
            {[e.venue, e.city].filter(Boolean).join(", ")}
            {sOrganizatorom && e.organizer_name ? ` · ${e.organizer_name}` : ""}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 items-center gap-3 sm:flex sm:gap-5">
        <div className="sm:w-36">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium">
              {cislo(e.predane)}
              <span className="text-muted-foreground">
                {" / "}
                {e.kapacita === null ? "∞" : cislo(e.kapacita)}
              </span>
            </span>
            <span className="text-muted-foreground">{pct === null ? "" : `${pct} %`}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${pct !== null && pct >= 90 ? "bg-emerald-500" : "bg-primary"}`}
              style={{ width: `${pct ?? 0}%` }}
            />
          </div>
        </div>
        <div className="text-right sm:w-28">
          <div className="font-display text-sm font-bold">{eur(e.trzba)}</div>
          <div className="text-[11px] text-muted-foreground">
            {t("prehlad.vObdobi")}: +{cislo(e.obdobie.predane)}
          </div>
          <div className="text-[11px] text-muted-foreground" title={t("prehlad.zobrazeniaTip")}>
            {cislo(e.obdobie.zobrazenia)} {t("prehlad.zobrazeniaKratko")}
            {e.obdobie.konverzia !== null && ` · ${percento(e.obdobie.konverzia)}`}
          </div>
        </div>
        <div className="flex items-center gap-2 justify-self-end">
          <Sparkline dni={e.dni} od={od} doDna={doDna} />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-primary"
            onClick={onStatistiky}
            title={t("prehlad.statistiky")}
            aria-label={`${t("prehlad.statistiky")}: ${e.title}`}
          >
            <BarChart3 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PrehladPodujati({ organizerId }: { organizerId?: string | null }) {
  const { t } = useI18n();
  const nacitaj = useServerFn(prehladPodujati);
  const exportuj = useServerFn(exportPrehladuPodujati);

  const [rozsah, setRozsah] = useState<Rozsah>("nadchadzajuce");
  const [obdobie, setObdobie] = useState<Obdobie>("30");
  const [vlastneOd, setVlastneOd] = useState(() => minus(dnes(), 29));
  const [vlastneDo, setVlastneDo] = useState(() => dnes());
  const [exportuje, setExportuje] = useState<"xlsx" | "pdf" | null>(null);
  const [vsetky, setVsetky] = useState(false);
  const [statistiky, setStatistiky] = useState<{ id: string; title: string } | null>(null);

  const doDna = obdobie === "vlastne" ? vlastneDo : dnes();
  const od = obdobie === "vlastne" ? vlastneOd : minus(doDna, Number(obdobie) - 1);
  const platneObdobie = Boolean(od && doDna && od <= doDna);

  const vstup = { rozsah, od, do: doDna, organizer_id: organizerId ?? null };
  const q = useQuery({
    queryKey: ["prehlad-podujati", vstup],
    queryFn: () => nacitaj({ data: vstup }),
    enabled: platneObdobie,
    refetchInterval: 120_000,
  });

  const stiahni = async (format: "xlsx" | "pdf") => {
    setExportuje(format);
    try {
      const r = await exportuj({ data: { format, vstup } });
      downloadBase64(r.filename, r.base64, r.mime);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExportuje(null);
    }
  };

  const data = q.data;
  const zoznam = data?.podujatia ?? [];
  const zobrazene = vsetky ? zoznam : zoznam.slice(0, 12);
  const sOrganizatorom = zoznam.some((e) => e.organizer_name);

  const tlacidloRozsahu = (r: Rozsah, label: string) => (
    <Button
      key={r}
      size="sm"
      variant={rozsah === r ? "default" : "ghost"}
      onClick={() => setRozsah(r)}
      className="h-8"
    >
      {label}
    </Button>
  );

  return (
    <Card className="border-border/50 bg-card">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="font-display text-lg">{t("prehlad.nadpis")}</CardTitle>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!platneObdobie || exportuje !== null}
              onClick={() => stiahni("xlsx")}
            >
              {exportuje === "xlsx" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("ui.excel")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!platneObdobie || exportuje !== null}
              onClick={() => stiahni("pdf")}
            >
              {exportuje === "pdf" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("ui.pdf")}
            </Button>
            <UlozNaDisk
              ziskaj={() => exportuj({ data: { format: "pdf", vstup } })}
              className="h-9"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-border/50 p-0.5">
            {tlacidloRozsahu("nadchadzajuce", t("prehlad.nadchadzajuce"))}
            {tlacidloRozsahu("odohrane", t("prehlad.odohrane"))}
            {tlacidloRozsahu("vsetky", t("prehlad.vsetky"))}
          </div>
          <select
            value={obdobie}
            onChange={(e) => setObdobie(e.target.value as Obdobie)}
            className="h-9 rounded-md border border-border/50 bg-background px-2 text-sm"
            aria-label={t("prehlad.obdobie")}
          >
            <option value="7">{t("prehlad.posledne7")}</option>
            <option value="30">{t("prehlad.posledne30")}</option>
            <option value="90">{t("prehlad.posledne90")}</option>
            <option value="vlastne">{t("prehlad.vlastne")}</option>
          </select>
          {obdobie === "vlastne" && (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={vlastneOd}
                onChange={(e) => setVlastneOd(e.target.value)}
                className="h-9 w-auto"
              />
              <span className="text-muted-foreground">–</span>
              <Input
                type="date"
                value={vlastneDo}
                onChange={(e) => setVlastneDo(e.target.value)}
                className="h-9 w-auto"
              />
            </div>
          )}
        </div>
        {data && (
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <Suhrn label={t("prehlad.podujatia")} hodnota={cislo(data.spolu.podujatia)} />
            <Suhrn
              label={t("prehlad.predaneObdobie")}
              hodnota={cislo(data.spolu.obdobie.predane)}
            />
            <Suhrn
              label={t("prehlad.nakupyObdobie")}
              hodnota={cislo(data.spolu.obdobie.objednavky)}
            />
            <Suhrn label={t("prehlad.trzbaObdobie")} hodnota={eur(data.spolu.obdobie.trzba)} />
            <Suhrn label={t("prehlad.zobrazenia")} hodnota={cislo(data.spolu.obdobie.zobrazenia)} />
            <Suhrn
              label={t("prehlad.konverzia")}
              hodnota={
                data.spolu.obdobie.konverzia === null ? "—" : percento(data.spolu.obdobie.konverzia)
              }
            />
          </div>
        )}
      </CardHeader>
      <CardContent>
        {!platneObdobie ? (
          <div className="py-6 text-center text-sm text-destructive">{t("prehlad.zleObdobie")}</div>
        ) : q.isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : q.isError ? (
          <div className="py-6 text-center text-sm text-destructive">{errorMessage(q.error)}</div>
        ) : zoznam.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            {t("prehlad.ziadne")}
          </div>
        ) : (
          <>
            {(() => {
              const n = zoznam.filter((e) => slabyPredaj(e, dnes())).length;
              return n > 0 ? (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {t("prehlad.slabyPredajSuhrn", { n })}
                </div>
              ) : null;
            })()}
            <div className="divide-y divide-border/30">
              {zobrazene.map((e) => (
                <Riadok
                  key={e.id}
                  e={e}
                  od={data!.od}
                  doDna={data!.do}
                  sOrganizatorom={sOrganizatorom}
                  onStatistiky={() => setStatistiky({ id: e.id, title: e.title })}
                />
              ))}
            </div>
            {zoznam.length > 12 && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 w-full"
                onClick={() => setVsetky((v) => !v)}
              >
                {vsetky ? t("prehlad.menej") : t("prehlad.dalsie", { n: zoznam.length - 12 })}
              </Button>
            )}
          </>
        )}
      </CardContent>
      <StatistikyPodujatiaDialog
        eventId={statistiky?.id ?? null}
        nazov={statistiky?.title}
        onClose={() => setStatistiky(null)}
      />
    </Card>
  );
}

function Suhrn({ label, hodnota }: { label: string; hodnota: string }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-display font-semibold">{hodnota}</div>
    </div>
  );
}
