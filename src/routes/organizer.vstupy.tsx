// Vstupy naživo — koľko ľudí je práve vnútri a kto prešiel dverami. Dáta píše
// mobilný skener (aj offline skeny po synchronizácii); stránka sa obnovuje
// každé tri sekundy.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  DoorOpen,
  Loader2,
  Radio,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { podujatiaPreVstupy, vstupyTerminu } from "@/lib/skener/skener.functions";
import { TEXT_VYSLEDKU, type VysledokSkenu } from "@/lib/skener/protokol";
import { VyberSHladanim } from "@/components/common/VyberSHladanim";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/organizer/vstupy")({
  head: () => ({ meta: [{ title: "Vstupy naživo · eticketo.eu" }] }),
  component: VstupyNazivo,
});

const FARBA: Record<VysledokSkenu, string> = {
  valid: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  reentry: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  exit: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  duplicate: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  not_inside: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  refunded: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  invalid: "bg-rose-500/15 text-rose-400 border-rose-500/30",
};

const datum = (iso: string, cas: string) => {
  const [r, m, d] = iso.split("-");
  return `${Number(d)}. ${Number(m)}. ${r} · ${cas.slice(0, 5)}`;
};

const casSkenu = (iso: string) =>
  new Date(iso).toLocaleTimeString("sk-SK", { timeZone: "Europe/Bratislava" });

function VstupyNazivo() {
  const { t: tr } = useI18n();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { data: podujatia = [], isLoading } = useQuery({
    queryKey: ["vstupy-podujatia"],
    queryFn: () => podujatiaPreVstupy(),
    enabled: mounted,
    refetchInterval: 60_000,
  });

  const terminy = useMemo(
    () =>
      podujatia.flatMap((p) =>
        p.terminy.map((t) => ({
          nazov: p.nazov,
          miesto: `${p.miesto}, ${p.mesto}`,
          ...t,
        })),
      ),
    [podujatia],
  );
  const [terminId, setTerminId] = useState<string>("");
  useEffect(() => {
    if (!terminId && terminy.length) setTerminId(terminy[0].id);
  }, [terminy, terminId]);
  const termin = terminy.find((t) => t.id === terminId);

  const {
    data: stav,
    isFetching,
    error,
  } = useQuery({
    queryKey: ["vstupy-termin", terminId],
    queryFn: () => vstupyTerminu({ data: { event_date_id: terminId } }),
    enabled: mounted && !!terminId,
    refetchInterval: 3_000,
  });

  const obsadenost = stav && stav.predane > 0 ? Math.round((stav.vnutri / stav.predane) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">{tr("ui.vstupy_nazivo")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr("ui.skeny_z_mobilneho_skenera_eticketo_obnovuje_")}
          </p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Radio className={`size-3.5 ${isFetching ? "text-emerald-400" : "text-emerald-600"}`} />
          {tr("ui.nazivo")}
        </span>
      </div>

      {isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : terminy.length === 0 ? (
        <div className="rounded-xl border border-border/60 bg-card p-6 text-sm text-muted-foreground">
          {tr("ui.nemate_ziadne_podujatie_s_terminom_od_vcera_")}
        </div>
      ) : (
        <>
          <div className="max-w-xl">
            <VyberSHladanim
              value={terminId}
              moznosti={terminy.map((t) => ({
                value: t.id,
                label: `${t.nazov} — ${datum(t.datum, t.cas)}`,
              }))}
              onChange={setTerminId}
              placeholder={tr("ui.vyberte_termin")}
            />
            {termin && <p className="mt-1.5 text-xs text-muted-foreground">{termin.miesto}</p>}
          </div>

          {error ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm">
              {error instanceof Error ? error.message : tr("ui.vstupy_sa_nepodarilo_nacitat")}
            </div>
          ) : !stav ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Dlazdica
                  nazov="Vnútri teraz"
                  hodnota={stav.vnutri}
                  pod={`${obsadenost} % z predaných`}
                  hlavna
                />
                <Dlazdica nazov="Predané" hodnota={stav.predane} />
                <Dlazdica nazov="Vstupy" hodnota={stav.vstupov} pod="vrátane opakovaných" />
                <Dlazdica nazov="Odchody" hodnota={stav.vystupov} />
                <Dlazdica nazov="Odmietnuté" hodnota={stav.odmietnute} />
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, obsadenost)}%` }}
                />
              </div>

              <div className="rounded-xl border border-border/60 bg-card">
                <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3">
                  <DoorOpen className="size-4 text-muted-foreground" />
                  <h2 className="font-semibold">{tr("ui.posledne_skeny")}</h2>
                </div>
                {stav.posledne.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">
                    {tr("ui.zatial_nikto_nepresiel_skenujte_mobilnou_apl")}
                  </p>
                ) : (
                  <ul className="divide-y divide-border/40">
                    {stav.posledne.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm"
                      >
                        <span className="w-20 tabular-nums text-muted-foreground">
                          {casSkenu(s.cas)}
                        </span>
                        {s.smer === "out" ? (
                          <ArrowUpRight
                            className="size-4 text-slate-400"
                            aria-label={tr("ui.odchod_efbd")}
                          />
                        ) : (
                          <ArrowDownLeft
                            className="size-4 text-emerald-400"
                            aria-label={tr("ui.vstup")}
                          />
                        )}
                        <Badge variant="outline" className={FARBA[s.vysledok]}>
                          {TEXT_VYSLEDKU[s.vysledok]}
                        </Badge>
                        <span className="min-w-0 flex-1 truncate">{s.miesto ?? "—"}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {s.offline ? (
                            <WifiOff className="size-3" aria-label={tr("ui.offline")} />
                          ) : (
                            <Smartphone className="size-3" />
                          )}
                          {s.zariadenie ?? tr("ui.skener")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Dlazdica(p: { nazov: string; hodnota: number; pod?: string; hlavna?: boolean }) {
  return (
    <div
      className={`rounded-xl border p-4 ${p.hlavna ? "border-emerald-500/40 bg-emerald-500/10" : "border-border/60 bg-card"}`}
    >
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{p.nazov}</div>
      <div className="mt-1 font-display text-3xl font-bold tabular-nums">{p.hodnota}</div>
      {p.pod && <div className="mt-0.5 text-xs text-muted-foreground">{p.pod}</div>}
    </div>
  );
}
