// Výsledky kampaní Meta (Facebook, Instagram) — len čítanie cez Marketing API.
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { errorMessage } from "@/lib/error-message";
import { nacitajMetaAds } from "@/lib/meta-ads-api/meta-ads.functions";

export const Route = createFileRoute("/admin/meta-ads")({
  head: () => ({ meta: [{ title: "Meta Ads · eticketo.eu Admin" }] }),
  component: Page,
});

const OBDOBIA = [
  { dni: 7, nazov: "7 dní" },
  { dni: 30, nazov: "30 dní" },
  { dni: 90, nazov: "90 dní" },
] as const;

const pocet = (n: number) => n.toLocaleString("sk-SK", { maximumFractionDigits: 2 });
const den = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });

const STAVY: Record<string, string> = {
  ACTIVE: "Beží",
  PAUSED: "Pozastavená",
  CAMPAIGN_PAUSED: "Pozastavená",
  IN_PROCESS: "Spracúva sa",
  WITH_ISSUES: "S problémom",
  PENDING_REVIEW: "Čaká na schválenie",
  DISAPPROVED: "Zamietnutá",
  DELETED: "Zmazaná",
  ARCHIVED: "Archivovaná",
};

const CIELE: Record<string, string> = {
  OUTCOME_SALES: "Predaj",
  OUTCOME_TRAFFIC: "Návštevnosť",
  OUTCOME_AWARENESS: "Povedomie",
  OUTCOME_ENGAGEMENT: "Interakcie",
  OUTCOME_LEADS: "Potenciálni zákazníci",
  OUTCOME_APP_PROMOTION: "Propagácia appky",
};

function Page() {
  const [dni, setDni] = useState<number>(30);
  const obdobie = useMemo(() => {
    const doDna = new Date();
    const od = new Date(doDna.getTime() - (dni - 1) * 86_400_000);
    return { od: den(od), do: den(doDna) };
  }, [dni]);
  const nacitaj = useServerFn(nacitajMetaAds);
  const q = useQuery({
    queryKey: ["meta-ads", obdobie],
    queryFn: () => nacitaj({ data: obdobie }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const d = q.data;
  const mena = d && d.nastavene ? d.ucet.mena : "EUR";
  const peniaze = (n: number) =>
    n.toLocaleString("sk-SK", { style: "currency", currency: mena, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Meta Ads</h1>
          <p className="text-muted-foreground mt-1 max-w-3xl">
            Výsledky kampaní na Facebooku a Instagrame priamo z Meta Marketing API — len čítanie,
            kampane sa odtiaľto nemenia. Nákupy sú tie, ktoré Meta pripísala reklame (pixel a
            Conversions API); presný predaj podľa zdroja návštevy je v Reportoch predajov.
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Obdobie">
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
            <Badge variant="outline">Nenastavené</Badge>
            <span className="font-medium">Prístup k Meta Marketing API ešte nie je nastavený.</span>
          </div>
          <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-1">
            <li>
              V Business Manageri otvor Nastavenia firmy → Používatelia → Systémoví používatelia,
              pridaj mu reklamný účet a vygeneruj token s oprávnením <code>ads_read</code>.
            </li>
            <li>
              Token a ID reklamného účtu zadaj v{" "}
              <Link to="/admin/system/payments" className="underline">
                Systém → Platobné brány
              </Link>{" "}
              v karte <strong>Meta Ads — výsledky kampaní</strong>. Uložia sa zašifrované.
            </li>
          </ol>
        </Card>
      ) : d ? (
        <>
          <p className="text-sm text-muted-foreground">
            Účet {d.ucet.nazov || d.ucet.id} · {d.obdobie.od} – {d.obdobie.do} · od začiatku spolu{" "}
            {peniaze(d.ucet.utrataCelkom)}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Dlazdica nazov="Útrata" hodnota={peniaze(d.sucty.cena)} />
            <Dlazdica
              nazov="Kliky na odkaz"
              hodnota={pocet(d.sucty.kliky)}
              pod={d.sucty.cpc != null ? `${peniaze(d.sucty.cpc)} za klik` : undefined}
            />
            <Dlazdica
              nazov="Zobrazenia"
              hodnota={pocet(d.sucty.zobrazenia)}
              pod={d.sucty.ctr != null ? `CTR ${pocet(d.sucty.ctr)} %` : undefined}
            />
            <Dlazdica
              nazov="Nákupy"
              hodnota={pocet(d.sucty.nakupy)}
              pod={
                d.sucty.roas != null
                  ? `hodnota ${peniaze(d.sucty.hodnotaNakupov)} · ROAS ${pocet(d.sucty.roas)}`
                  : undefined
              }
            />
          </div>

          <Card className="p-4 bg-card/60">
            <h2 className="font-display text-lg font-semibold mb-3">Útrata po dňoch</h2>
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
                    <YAxis stroke="oklch(0.68 0.02 270)" fontSize={11} />
                    <Tooltip
                      cursor={{ fill: "oklch(1 0 0 / 0.04)" }}
                      contentStyle={{
                        background: "oklch(0.18 0.02 270)",
                        border: "1px solid oklch(1 0 0 / 0.1)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [peniaze(v), "Útrata"]}
                      labelFormatter={(l: string) => {
                        const r = d.dni.find((x) => x.datum === l);
                        return r
                          ? `${l} · ${pocet(r.kliky)} klikov · ${pocet(r.nakupy)} nákupov`
                          : l;
                      }}
                    />
                    <Bar dataKey="cena" fill="oklch(0.62 0.17 255)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">V tomto období nie sú žiadne údaje.</p>
            )}
          </Card>

          <Card className="p-0 bg-card/60 overflow-x-auto">
            <h2 className="font-display text-lg font-semibold px-4 pt-4 pb-2">Kampane</h2>
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr className="border-b border-border/50">
                  <th className="text-left px-4 py-2 font-medium">Kampaň</th>
                  <th className="text-left px-3 py-2 font-medium">Stav</th>
                  <th className="text-right px-3 py-2 font-medium">Rozpočet</th>
                  <th className="text-right px-3 py-2 font-medium">Zobrazenia</th>
                  <th className="text-right px-3 py-2 font-medium">Dosah</th>
                  <th className="text-right px-3 py-2 font-medium">Kliky</th>
                  <th className="text-right px-3 py-2 font-medium">Útrata</th>
                  <th className="text-right px-4 py-2 font-medium">Nákupy</th>
                </tr>
              </thead>
              <tbody>
                {d.kampane.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">
                      Účet nemá žiadne kampane.
                    </td>
                  </tr>
                ) : (
                  d.kampane.map((k) => (
                    <tr key={k.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-2">
                        <div className="font-medium">{k.nazov}</div>
                        {k.ciel && (
                          <div className="text-xs text-muted-foreground">
                            {CIELE[k.ciel] ?? k.ciel}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={k.stav === "ACTIVE" ? "default" : "outline"}>
                          {STAVY[k.stav] ?? k.stav}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {k.rozpocetDenny != null
                          ? `${peniaze(k.rozpocetDenny)} / deň`
                          : k.rozpocetCelkovy != null
                            ? `${peniaze(k.rozpocetCelkovy)} celkom`
                            : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(k.zobrazenia)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(k.dosah)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pocet(k.kliky)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{peniaze(k.cena)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {pocet(k.nakupy)}
                        {k.hodnotaNakupov > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {peniaze(k.hodnotaNakupov)}
                          </div>
                        )}
                      </td>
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
