import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { usePosSales } from "@/hooks/use-pos";
import { useEvents } from "@/hooks/use-events";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { ReceiptDownloadButton } from "@/components/pos/ReceiptDownloadButton";

export const Route = createFileRoute("/admin/pos/sales")({
  head: () => ({ meta: [{ title: "POS Predaje · Admin" }] }),
  component: AdminPosSalesPage,
});

const SPOSOBY_PLATBY: Record<string, string> = {
  cash: "Hotovosť",
  card: "Karta",
  transfer: "Prevod",
  free: "Zdarma",
};

function AdminPosSalesPage() {
  // Admin bez zadaného organizátora vidí pokladne všetkých.
  const { data: vsetky = [], isLoading } = usePosSales({ limit: 500 });
  // Doklad o organizátorovi nevie — vlastníkom je podujatie.
  const { data: podujatia = [] } = useEvents({ scope: "all" });
  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [platba, setPlatba] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");

  const organizatorPodujatia = useMemo(() => {
    const m = new Map<string, { id: string; meno: string }>();
    for (const e of podujatia)
      m.set(e.id, { id: e.organizer_id, meno: e.organizer_name || e.organizer_id.slice(0, 8) });
    return m;
  }, [podujatia]);
  const organizatori = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of vsetky) {
      const o = organizatorPodujatia.get(s.event_id);
      if (o) m.set(o.id, o.meno);
    }
    return [...m]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "sk"));
  }, [vsetky, organizatorPodujatia]);
  const platby = useMemo(
    () =>
      [...new Set(vsetky.map((s) => s.payment_method).filter(Boolean))].map((x) => ({
        value: x,
        label: SPOSOBY_PLATBY[x] ?? x,
      })),
    [vsetky],
  );
  const sales = useMemo(
    () =>
      vsetky.filter(
        (s) =>
          (organizator === VSETKO || organizatorPodujatia.get(s.event_id)?.id === organizator) &&
          (platba === VSETKO || s.payment_method === platba) &&
          vRozsahuDatumov(s.created_at, od, po) &&
          sedi(hladaj, [s.receipt_number, s.cashier_name, s.event_title]),
      ),
    [vsetky, organizator, organizatorPodujatia, platba, od, po, hladaj],
  );

  const total = sales
    .filter((s) => s.status === "paid")
    .reduce((sum, s) => sum + s.total, 0)
    .toFixed(2);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">POS Predaje (všetci organizátori)</h1>
        <p className="text-muted-foreground mt-1">
          {sales.length} dokladov · zaplatené spolu €{total}
        </p>
      </div>
      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder="Hľadať doklad, pokladníka, podujatie…"
        filtre={[
          {
            kluc: "organizator",
            nazov: "Organizátor",
            hodnota: organizator,
            zmen: setOrganizator,
            moznosti: organizatori,
          },
          { kluc: "platba", nazov: "Platba", hodnota: platba, zmen: setPlatba, moznosti: platby },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Predané" }}
        pocet={sales.length}
        spolu={vsetky.length}
      />
      <Card className="p-5 bg-card/60 border-border/50 overflow-x-auto">
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : vsetky.length === 0 ? (
          <p className="text-sm text-muted-foreground">Žiadne predaje z pokladne.</p>
        ) : sales.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nič sa nenašlo.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b border-border/50">
              <tr>
                <th className="text-left py-2">Doklad</th>
                <th className="text-left">Dátum</th>
                <th className="text-left">Podujatie</th>
                <th className="text-left">Termín</th>
                <th className="text-left">Pokladník</th>
                <th className="text-left">Platba</th>
                <th className="text-right">Suma</th>
                <th className="text-left">Stav</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="border-b border-border/30">
                  <td className="py-2 font-mono text-xs">{s.receipt_number}</td>
                  <td className="text-xs">{new Date(s.created_at).toLocaleString("sk-SK")}</td>
                  <td className="truncate max-w-[200px]">{s.event_title}</td>
                  <td className="text-xs text-muted-foreground">{s.event_date}</td>
                  <td className="text-xs text-muted-foreground">{s.cashier_name || "—"}</td>
                  <td>{SPOSOBY_PLATBY[s.payment_method] ?? s.payment_method}</td>
                  <td className="text-right">€{s.total.toFixed(2)}</td>
                  <td>
                    <Badge
                      variant={s.status === "paid" ? "default" : "destructive"}
                      className="text-[10px]"
                    >
                      {s.status === "paid" ? "Zaplatené" : "Storno"}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <ReceiptDownloadButton orderId={s.id} status={s.status} />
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
