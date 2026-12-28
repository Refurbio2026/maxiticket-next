// Admin → Predaj → Burza: poplatok burzy vstupeniek a prehľad ponúk (ET-170).
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { burzaAdmin, ulozNastavenieBurzy } from "@/lib/burza-admin.functions";
import { vyplataZBurzy } from "@/lib/burza-poplatok";
import { formatCena } from "@/lib/meny";

export const Route = createFileRoute("/admin/sales/burza")({
  head: () => ({ meta: [{ title: "Burza vstupeniek · eticketo.eu Admin" }] }),
  component: Page,
});

const STAV: Record<string, string> = {
  offered: "ponúknutá",
  reserved: "práve sa kupuje",
  sold: "predaná",
  withdrawn: "stiahnutá",
};

const datum = (d: string | null) => (d ? new Date(d).toLocaleDateString("sk-SK") : "—");

function Page() {
  const qc = useQueryClient();
  const fetch = useServerFn(burzaAdmin);
  const uloz = useServerFn(ulozNastavenieBurzy);
  const q = useQuery({ queryKey: ["burza-admin"], queryFn: () => fetch() });
  const [pct, setPct] = useState("");
  const [min, setMin] = useState("");
  useEffect(() => {
    if (q.data) {
      setPct(String(q.data.nastavenie.pct));
      setMin(String(q.data.nastavenie.min));
    }
  }, [q.data]);
  const m = useMutation({
    mutationFn: () =>
      uloz({ data: { pct: Number(pct.replace(",", ".")), min: Number(min.replace(",", ".")) } }),
    onSuccess: () => {
      toast.success("Poplatok burzy je uložený. Platí pre nové ponuky.");
      qc.invalidateQueries({ queryKey: ["burza-admin"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa uložiť."),
  });

  const ponuky = useMemo(() => q.data?.ponuky ?? [], [q.data]);
  const sucty = useMemo(() => {
    const predane = ponuky.filter((p) => p.stav === "sold");
    return {
      aktivne: ponuky.filter((p) => p.stav === "offered" || p.stav === "reserved").length,
      predane: predane.length,
      poplatky: predane.reduce((s, p) => s + (p.poplatok ?? 0), 0),
      chyby: ponuky.filter((p) => p.refund_chyba).length,
    };
  }, [ponuky]);
  const priklad = (cena: number) =>
    vyplataZBurzy(cena, {
      pct: Number(pct.replace(",", ".")) || 0,
      min: Number(min.replace(",", ".")) || 0,
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Burza vstupeniek</h1>
        <p className="text-sm text-muted-foreground">
          Zákazníci si predávajú vstupenky za pôvodnú cenu. Kupujúci platí pôvodnú cenu,
          predávajúcemu vrátime cenu mínus poplatok. Poplatok sa zapíše ako náklad organizátora
          (kategória „burza“) a odpočíta sa z jeho výplaty, takže ostane platforme.
        </p>
      </div>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Poplatok burzy</h2>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="pct">Percento z ceny</Label>
            <Input
              id="pct"
              inputMode="decimal"
              className="w-28"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="min">Minimum (€)</Label>
            <Input
              id="min"
              inputMode="decimal"
              className="w-28"
              value={min}
              onChange={(e) => setMin(e.target.value)}
            />
          </div>
          <Button onClick={() => m.mutate()} disabled={m.isPending || !q.data}>
            {m.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}Uložiť
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Príklad: vstupenka za 10 € → poplatok {formatCena(priklad(10).poplatok, "EUR")}, vrátime{" "}
          {formatCena(priklad(10).vyplata, "EUR")}; za 40 € → poplatok{" "}
          {formatCena(priklad(40).poplatok, "EUR")}, vrátime{" "}
          {formatCena(priklad(40).vyplata, "EUR")}. Nula v oboch poliach poplatok vypne. Zmena platí
          len pre nové ponuky.
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Aktívne ponuky</div>
          <div className="text-2xl font-semibold">{sucty.aktivne}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Predané</div>
          <div className="text-2xl font-semibold">{sucty.predane}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Poplatky spolu</div>
          <div className="text-2xl font-semibold">{formatCena(sucty.poplatky, "EUR")}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Nevrátené (chyba)</div>
          <div className="text-2xl font-semibold">{sucty.chyby}</div>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        {q.isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">Načítavam…</div>
        ) : ponuky.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            Na burze zatiaľ nebola žiadna ponuka.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="p-3">Podujatie</th>
                <th className="p-3">Termín</th>
                <th className="p-3">Vstupenka</th>
                <th className="p-3">Stav</th>
                <th className="p-3 text-right">Cena</th>
                <th className="p-3 text-right">Poplatok</th>
                <th className="p-3 text-right">Vrátiť predávajúcemu</th>
                <th className="p-3">Ponúknutá</th>
              </tr>
            </thead>
            <tbody>
              {ponuky.map((p) => (
                <tr key={p.id} className="border-b last:border-0 align-top">
                  <td className="p-3">{p.podujatie}</td>
                  <td className="p-3">{datum(p.datum)}</td>
                  <td className="p-3">{p.label ?? "—"}</td>
                  <td className="p-3">
                    <Badge variant={p.stav === "sold" ? "default" : "secondary"}>
                      {STAV[p.stav] ?? p.stav}
                    </Badge>
                    {p.refund_chyba && (
                      <div className="mt-1 max-w-xs text-xs text-destructive">
                        Vrátenie zlyhalo: {p.refund_chyba}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right">{formatCena(p.cena, p.mena)}</td>
                  <td className="p-3 text-right">
                    {p.poplatok == null ? "—" : formatCena(p.poplatok, p.mena)}
                  </td>
                  <td className="p-3 text-right">
                    {p.vyplata == null ? "—" : formatCena(p.vyplata, p.mena)}
                  </td>
                  <td className="p-3">{datum(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
