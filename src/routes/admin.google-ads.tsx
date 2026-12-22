// Výsledky kampaní Google Ads — len čítanie cez Google Ads API.
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { errorMessage } from "@/lib/error-message";
import { nacitajGoogleAds } from "@/lib/google-ads-api/google-ads.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/google-ads")({
  head: () => ({ meta: [{ title: "Google Ads · eticketo.eu Admin" }] }),
  component: Page,
});

const OBDOBIA = [
  { dni: 7, nazov: "7 dní" },
  { dni: 30, nazov: "30 dní" },
  { dni: 90, nazov: "90 dní" },
] as const;

const eur = (n: number) =>
  n.toLocaleString("sk-SK", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const pocet = (n: number) => n.toLocaleString("sk-SK", { maximumFractionDigits: 2 });

function den(d: Date) {
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

const STAVY: Record<string, string> = {
  ENABLED: "Beží",
  PAUSED: "Pozastavená",
  ELIGIBLE: "Spôsobilá",
  LIMITED: "Obmedzená",
  NOT_ELIGIBLE: "Nespôsobilá",
  PENDING: "Čaká",
  ENDED: "Skončená",
};

function Page() {
  const { t } = useI18n();
  const [dni, setDni] = useState<number>(30);
  const obdobie = useMemo(() => {
    const doDna = new Date();
    const od = new Date(doDna.getTime() - (dni - 1) * 86_400_000);
    return { od: den(od), do: den(doDna) };
  }, [dni]);
  const nacitaj = useServerFn(nacitajGoogleAds);
  const q = useQuery({
    queryKey: ["google-ads", obdobie],
    queryFn: () => nacitaj({ data: obdobie }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const d = q.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.google_ads")}</h1>
          <p className="text-muted-foreground mt-1 max-w-3xl">
            {t("ui.vysledky_kampani_priamo_z_google_ads_api_len")}
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label={t("ui.obdobie")}>
          {OBDOBIA.map((o) => (
            <Button
              key={o.dni}
              size="sm"
              variant={dni === o.dni ? "default" : "outline"}
              onClick={() => setDni(o.dni)}
            >
              {o.nazov}
            </Button>
          ))}
        </div>
      </div>

      {q.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : q.isError ? (
        <Card className="p-4 bg-card/60 text-destructive">{errorMessage(q.error)}</Card>
      ) : d && !d.nastavene ? (
        <Card className="p-5 bg-card/60 space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="outline">{t("ui.nenastavene")}</Badge>
            <span className="font-medium">
              {t("ui.pristup_ku_google_ads_api_este_nie_je_nastav")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("ui.na_serveri_chybaju_premenne_x_doplnaju_sa_do", { join: d.chyba.join(", ") })}{" "}
            <code>/opt/maxiticket/.env</code> {t("ui.nie_do_gitu_a_po_nich_restart_aplikacie")}
          </p>
        </Card>
      ) : d ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t("ui.ucet_x_x_x_od_zaciatku_spolu_x", {
              id: d.ucet.nazov || d.ucet.id,
              od: d.obdobie.od,
              do: d.obdobie.do,
              cenaCelkom: eur(d.cenaCelkom),
            })}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Dlazdica nazov="Cena" hodnota={eur(d.sucty.cena)} />
            <Dlazdica
              nazov="Kliky"
              hodnota={pocet(d.sucty.kliky)}
              pod={d.sucty.cpc != null ? `${eur(d.sucty.cpc)} za klik` : undefined}
            />
            <Dlazdica
              nazov="Zobrazenia"
              hodnota={pocet(d.sucty.zobrazenia)}
              pod={d.sucty.ctr != null ? `CTR ${pocet(d.sucty.ctr)} %` : undefined}
            />
            <Dlazdica
              nazov="Konverzie"
              hodnota={pocet(d.sucty.konverzie)}
              pod={
                d.sucty.cenaKonverzie != null
                  ? `${eur(d.sucty.cenaKonverzie)} za konverziu`
                  : undefined
              }
            />
          </div>

          <Card className="p-4 bg-card/60">
            <h2 className="font-display text-lg font-semibold mb-3">{t("ui.cena_po_dnoch")}</h2>
            {d.dni.length ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.dni} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="oklch(1 0 0 / 0.06)" />
                    <XAxis
                      dataKey="datum"
                      stroke="oklch(0.68 0.02 270)"
                      fontSize={11}
                      tickFormatter={(v: string) => v.slice(8, 10) + "." + v.slice(5, 7) + "."}
                    />
                    <YAxis
                      stroke="oklch(0.68 0.02 270)"
                      fontSize={11}
                      tickFormatter={(v: number) => `${v} €`}
                    />
                    <Tooltip
                      cursor={{ fill: "oklch(1 0 0 / 0.04)" }}
                      contentStyle={{
                        background: "oklch(0.18 0.02 270)",
                        border: "1px solid oklch(1 0 0 / 0.1)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [eur(v), "Cena"]}
                      labelFormatter={(l: string) => {
                        const r = d.dni.find((x) => x.datum === l);
                        return r
                          ? `${l} · ${pocet(r.kliky)} klikov · ${pocet(r.konverzie)} konverzií`
                          : l;
                      }}
                    />
                    <Bar dataKey="cena" fill="oklch(0.69 0.21 38)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("ui.v_tomto_obdobi_nie_su_ziadne_udaje")}
              </p>
            )}
          </Card>

          <Card className="p-0 bg-card/60 overflow-x-auto">
            <h2 className="font-display text-lg font-semibold px-4 pt-4 pb-2">{t("ui.kampane")}</h2>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr className="border-b border-border/50">
                  <th className="text-left px-4 py-2 font-medium">{t("ui.kampan")}</th>
                  <th className="text-left px-3 py-2 font-medium">{t("ui.stav")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.denny_rozpocet")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.zobrazenia")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.kliky")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.cena")}</th>
                  <th className="text-right px-4 py-2 font-medium">{t("ui.konverzie")}</th>
                </tr>
              </thead>
              <tbody>
                {d.kampane.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                      {t("ui.ucet_nema_ziadne_kampane")}
                    </td>
                  </tr>
                ) : (
                  d.kampane.map((k) => (
                    <tr key={k.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-2">
                        <div className="font-medium">{k.nazov}</div>
                        {k.strategia && (
                          <div className="text-xs text-muted-foreground">{k.strategia}</div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={k.stav === "ENABLED" ? "default" : "outline"}>
                          {STAVY[k.stav] ?? k.stav}
                        </Badge>
                        {k.primarnyStav && k.primarnyStav !== k.stav && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {STAVY[k.primarnyStav] ?? k.primarnyStav}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {k.rozpocetDenny != null ? eur(k.rozpocetDenny) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(k.zobrazenia)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(k.kliky)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{eur(k.cena)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{pocet(k.konverzie)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>

          <Card className="p-0 bg-card/60 overflow-x-auto">
            <h2 className="font-display text-lg font-semibold px-4 pt-4 pb-2">
              {t("ui.hladane_vyrazy_top_25_podla_klikov")}
            </h2>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr className="border-b border-border/50">
                  <th className="text-left px-4 py-2 font-medium">{t("ui.vyraz")}</th>
                  <th className="text-left px-3 py-2 font-medium">{t("ui.kampan")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.zobrazenia")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.kliky")}</th>
                  <th className="text-right px-3 py-2 font-medium">{t("ui.cena")}</th>
                  <th className="text-right px-4 py-2 font-medium">{t("ui.konverzie")}</th>
                </tr>
              </thead>
              <tbody>
                {d.hladaneVyrazy.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                      {t("ui.ziadne_hladane_vyrazy_v_tomto_obdobi")}
                    </td>
                  </tr>
                ) : (
                  d.hladaneVyrazy.map((v, i) => (
                    <tr key={`${v.vyraz}-${i}`} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-2 font-medium">{v.vyraz}</td>
                      <td className="px-3 py-2 text-muted-foreground">{v.kampan}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(v.zobrazenia)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(v.kliky)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{eur(v.cena)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{pocet(v.konverzie)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Dlazdica({ nazov, hodnota, pod }: { nazov: string; hodnota: string; pod?: string }) {
  return (
    <Card className="p-4 bg-card/60">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{nazov}</div>
      <div className="mt-1 font-display text-2xl font-bold tabular-nums">{hodnota}</div>
      {pod && <div className="text-xs text-muted-foreground mt-0.5">{pod}</div>}
    </Card>
  );
}
