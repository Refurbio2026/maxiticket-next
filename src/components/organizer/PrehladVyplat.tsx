// Prehľad výplat organizátora: koľko už dostal, čo je schválené na úhradu,
// čo sa pripravuje a koľko tržby ešte čaká na vyúčtovací protokol.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { mojePrehladVyplat, type MojaVyplata } from "@/lib/organizer-vyplaty.functions";

const eur = (n: number) =>
  new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR" }).format(n);
const den = (d: string | null) => (d ? new Date(d).toLocaleDateString("sk-SK") : "—");

const STAV: Record<MojaVyplata["stav"], { text: string; trieda: string }> = {
  draft: { text: "V príprave", trieda: "bg-muted text-foreground" },
  approved: { text: "Schválené na úhradu", trieda: "bg-amber-500/15 text-amber-700" },
  paid: { text: "Vyplatené", trieda: "bg-emerald-600/15 text-emerald-700" },
};

export function PrehladVyplat() {
  const fetch = useServerFn(mojePrehladVyplat);
  const q = useQuery({ queryKey: ["moje-vyplaty"], queryFn: () => fetch() });
  const d = q.data;
  if (q.isLoading)
    return <Card className="p-5 text-sm text-muted-foreground">Načítavam výplaty…</Card>;
  if (q.isError || !d)
    return (
      <Card className="p-5 text-sm text-destructive">Prehľad výplat sa nepodarilo načítať.</Card>
    );

  const dlazdice = [
    { nazov: "Vyplatené", suma: d.vyplatene, pozn: "Spolu za všetky protokoly" },
    { nazov: "Na úhradu", suma: d.na_uhradu, pozn: "Schválené, čaká na prevod" },
    { nazov: "V príprave", suma: d.v_priprave, pozn: "Protokol ešte nie je schválený" },
    { nazov: "Mimo protokolov", suma: d.mimo_protokolov, pozn: "Tržba, ktorá čaká na vyúčtovanie" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {dlazdice.map((x) => (
          <Card key={x.nazov} className="p-4">
            <div className="text-xs text-muted-foreground">{x.nazov}</div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums">{eur(x.suma)}</div>
            <div className="mt-1 text-xs text-muted-foreground">{x.pozn}</div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <span>
          Účet na výplatu:{" "}
          <span className="font-medium text-foreground">{d.iban || "nezadaný"}</span>
        </span>
        {d.nevyuctovane_naklady > 0 && (
          <span>
            Náklady na odpočítanie v najbližšom protokole:{" "}
            <span className="font-medium text-foreground">{eur(d.nevyuctovane_naklady)}</span>
          </span>
        )}
      </div>
      {!d.iban && (
        <Card className="border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          Bez čísla účtu vám výplatu nevieme poslať. Doplňte IBAN v Profile.
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Obdobie</th>
              <th className="p-3 font-medium">Podujatie</th>
              <th className="p-3 text-right font-medium">Vstupenky</th>
              <th className="p-3 text-right font-medium">Tržba</th>
              <th className="p-3 text-right font-medium">Provízia</th>
              <th className="p-3 text-right font-medium">Náklady</th>
              <th className="p-3 text-right font-medium">Hotovosť u vás</th>
              <th className="p-3 text-right font-medium">K výplate</th>
              <th className="p-3 font-medium">Stav</th>
            </tr>
          </thead>
          <tbody>
            {d.protokoly.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">
                  Zatiaľ nemáte žiadny vyúčtovací protokol.
                </td>
              </tr>
            )}
            {d.protokoly.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="p-3 whitespace-nowrap">
                  {den(p.obdobie_od)} – {den(p.obdobie_do)}
                </td>
                <td className="p-3">{p.podujatie || "Všetky podujatia"}</td>
                <td className="p-3 text-right tabular-nums">{p.vstupenky}</td>
                <td className="p-3 text-right tabular-nums">{eur(p.trzba)}</td>
                <td className="p-3 text-right tabular-nums">−{eur(p.provizia)}</td>
                <td className="p-3 text-right tabular-nums">
                  {p.naklady ? `−${eur(p.naklady)}` : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {p.hotovost ? `−${eur(p.hotovost)}` : "—"}
                </td>
                <td className="p-3 text-right font-semibold tabular-nums">{eur(p.suma)}</td>
                <td className="p-3">
                  <Badge variant="outline" className={`border-0 ${STAV[p.stav].trieda}`}>
                    {STAV[p.stav].text}
                  </Badge>
                  {p.stav === "paid" && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {den(p.vyplatene)}
                      {p.referencia ? ` · ${p.referencia}` : ""}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
