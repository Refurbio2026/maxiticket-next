// Google Analytics 4 — návštevnosť, kampane, výdavky Google Ads a nákupný proces
// (len čítanie cez prepojený firemný Google účet) vedľa reálnych predajov z eTicketa.
import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { errorMessage } from "@/lib/error-message";
import { analyticsPodrobne, analyticsPrehlad } from "@/lib/socialne/socialne.functions";
import { popisKanala } from "@/lib/zdroj/zdroj";

export const Route = createFileRoute("/admin/google-analytics")({
  head: () => ({ meta: [{ title: "Google Analytics · eticketo.eu Admin" }] }),
  component: Page,
});

const OBDOBIA = [
  { dni: 7, nazov: "7 dní" },
  { dni: 30, nazov: "30 dní" },
  { dni: 90, nazov: "90 dní" },
] as const;

const pocet = (n: number) => n.toLocaleString("sk-SK", { maximumFractionDigits: 0 });
const peniaze = (n: number) =>
  n.toLocaleString("sk-SK", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const percento = (a: number, b: number) =>
  b > 0 ? `${((a / b) * 100).toLocaleString("sk-SK", { maximumFractionDigits: 1 })} %` : "—";

function Page() {
  const [dni, setDni] = useState<number>(30);
  const prehladFn = useServerFn(analyticsPrehlad);
  const podrobneFn = useServerFn(analyticsPodrobne);
  const prehlad = useQuery({
    queryKey: ["ga4-prehlad", dni],
    queryFn: () => prehladFn({ data: { dni } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const podrobne = useQuery({
    queryKey: ["ga4-podrobne", dni],
    queryFn: () => podrobneFn({ data: { dni } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const p = prehlad.data;
  const d = podrobne.data;
  const nastavene = p?.nastavene ?? d?.nastavene;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Google Analytics</h1>
          <p className="text-muted-foreground mt-1 max-w-3xl">
            Návštevnosť, kampane a nákupný proces z Google Analytics 4 — len čítanie. Vedľa toho
            reálne predaje z eTicketa podľa zdroja nákupu, aby sa dali porovnať výdavky na reklamu
            so skutočne predanými vstupenkami.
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

      {prehlad.isLoading || podrobne.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : prehlad.isError || podrobne.isError ? (
        <Card className="p-4 bg-card/60 text-destructive">
          {errorMessage(prehlad.error ?? podrobne.error)}
        </Card>
      ) : !nastavene ? (
        <Card className="p-5 bg-card/60 space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="outline">Nepripojené</Badge>
            <span className="font-medium">Google Analytics ešte nie je prepojené.</span>
          </div>
          <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-1">
            <li>
              V{" "}
              <Link to="/admin/system/payments" className="underline">
                Systém → Integrácie
              </Link>{" "}
              v karte <strong>Google — marketing (Firemný profil, YouTube, Analytics)</strong> zadaj
              OAuth klienta z Google Cloud a ID vlastníctva GA4 (číslo, nie G-…).
            </li>
            <li>
              V{" "}
              <Link to="/admin/socialne-prispevky" className="underline">
                Marketing → Príspevky a Google
              </Link>{" "}
              klikni na <strong>Pripojiť Google</strong> a prihlás sa firemným účtom, ktorý má v GA4
              aspoň rolu Čitateľ.
            </li>
            <li>
              Výdavky Google Ads sa ukážu, keď je Google Ads v GA4 prepojené (Správca → Prepojenia
              produktov → Google Ads).
            </li>
          </ol>
        </Card>
      ) : (
        <>
          {p?.chyba && <Card className="p-4 bg-card/60 text-destructive text-sm">{p.chyba}</Card>}
          {d?.chyby.map((c) => (
            <Card key={c} className="p-3 bg-card/60 text-sm text-amber-500">
              {c}
            </Card>
          ))}

          {p && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Dlazdica nazov="Používatelia" hodnota={pocet(p.sucet.pouzivatelia)} />
              <Dlazdica nazov="Návštevy" hodnota={pocet(p.sucet.navstevy)} />
              <Dlazdica nazov="Zobrazenia stránok" hodnota={pocet(p.sucet.zobrazenia)} />
              <Dlazdica nazov="Kľúčové udalosti" hodnota={pocet(p.sucet.udalosti)} />
            </div>
          )}

          {p && (
            <Card className="p-4 bg-card/60">
              <h2 className="font-display text-lg font-semibold mb-3">Návštevy po dňoch</h2>
              {p.dni.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={p.dni} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="oklch(1 0 0 / 0.06)" />
                      <XAxis
                        dataKey="den"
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
                        formatter={(v: number) => [pocet(v), "Návštevy"]}
                        labelFormatter={(l: string) => {
                          const r = p.dni.find((x) => x.den === l);
                          return r ? `${l} · ${pocet(r.pouzivatelia)} používateľov` : l;
                        }}
                      />
                      <Bar dataKey="navstevy" fill="oklch(0.62 0.17 255)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">V tomto období nie sú žiadne údaje.</p>
              )}
            </Card>
          )}

          {d && (
            <Card className="p-4 bg-card/60">
              <h2 className="font-display text-lg font-semibold mb-1">Nákupný proces</h2>
              <p className="text-xs text-muted-foreground mb-3">
                Udalosti GA4 e-commerce. Kým ich web neposiela všetky, niektoré kroky ostanú na
                nule.
              </p>
              <div className="grid gap-2 sm:grid-cols-5">
                {d.lievik.map((k) => (
                  <div key={k.udalost} className="rounded-lg border border-border/50 p-3">
                    <div className="text-xs text-muted-foreground">{k.nazov}</div>
                    <div className="mt-1 font-display text-2xl font-bold">{pocet(k.pocet)}</div>
                    <div className="text-xs text-muted-foreground">
                      {percento(k.pocet, d.lievik[0]?.pocet ?? 0)} z prvého kroku
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {p && p.zdroje.length > 0 && (
            <Tabulka
              nazov="Kanály návštevnosti"
              hlavicka={["Kanál", "Návštevy", "Používatelia"]}
              riadky={p.zdroje.map((z) => [z.kanal, pocet(z.navstevy), pocet(z.pouzivatelia)])}
            />
          )}

          {d && (
            <Tabulka
              nazov="Kampane a zdroje (GA4)"
              hlavicka={["Zdroj / médium", "Kampaň", "Návštevy", "Nákupy", "Tržba podľa GA4"]}
              prazdne="V tomto období nie sú žiadne návštevy."
              riadky={d.kampane.map((k) => [
                `${k.zdroj} / ${k.medium}`,
                k.kampan,
                pocet(k.navstevy),
                pocet(k.nakupy),
                peniaze(k.trzba),
              ])}
            />
          )}

          {d && (
            <Tabulka
              nazov="Google Ads"
              hlavicka={["Kampaň", "Náklady", "Kliky", "Zobrazenia", "Cena za klik"]}
              prazdne="Žiadne údaje — Google Ads nie je v GA4 prepojené, alebo v tomto období nebežala kampaň."
              riadky={d.reklamy.map((r) => [
                r.kampan,
                peniaze(r.naklady),
                pocet(r.kliky),
                pocet(r.zobrazenia),
                r.kliky > 0 ? peniaze(r.naklady / r.kliky) : "—",
              ])}
            />
          )}
        </>
      )}

      {d && (
        <Tabulka
          nazov="Predaje z eTicketa podľa zdroja nákupu"
          popis="Z objednávok (bez pokladne), po odpočítaní refundácií. Zdroj ukladá web pri nákupe — nezávisí od Google Analytics ani od súhlasu s cookies pri kanáli."
          hlavicka={["Kanál", "Zdroj", "Kampaň", "Objednávky", "Vstupenky", "Tržba"]}
          prazdne="V tomto období nie sú žiadne zaplatené objednávky."
          riadky={d.predaje.map((r) => [
            r.kanal ? popisKanala(r.kanal, r.platena) : "Nezistené",
            r.zdroj ?? "—",
            r.kampan ?? "—",
            pocet(r.objednavky),
            pocet(r.vstupenky),
            peniaze(r.trzba),
          ])}
        />
      )}
    </div>
  );
}

function Dlazdica({ nazov, hodnota }: { nazov: string; hodnota: string }) {
  return (
    <Card className="p-4 bg-card/60">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{nazov}</div>
      <div className="mt-1 font-display text-2xl font-bold">{hodnota}</div>
    </Card>
  );
}

function Tabulka({
  nazov,
  popis,
  hlavicka,
  riadky,
  prazdne = "Žiadne údaje.",
}: {
  nazov: string;
  popis?: string;
  hlavicka: string[];
  riadky: ReactNode[][];
  prazdne?: string;
}) {
  return (
    <Card className="p-0 bg-card/60 overflow-x-auto">
      <div className="px-4 pt-4 pb-2">
        <h2 className="font-display text-lg font-semibold">{nazov}</h2>
        {popis && <p className="text-xs text-muted-foreground mt-0.5">{popis}</p>}
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase tracking-wider text-muted-foreground">
          <tr className="border-b border-border/50">
            {hlavicka.map((h, i) => (
              <th
                key={h}
                className={`px-4 py-2 font-medium ${i === 0 ? "text-left" : "text-right"}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {riadky.length === 0 ? (
            <tr>
              <td colSpan={hlavicka.length} className="px-4 py-6 text-center text-muted-foreground">
                {prazdne}
              </td>
            </tr>
          ) : (
            riadky.map((r, i) => (
              <tr key={i} className="border-b border-border/30 last:border-0">
                {r.map((c, j) => (
                  <td
                    key={j}
                    className={`px-4 py-2 ${j === 0 ? "text-left" : "text-right tabular-nums"}`}
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Card>
  );
}
