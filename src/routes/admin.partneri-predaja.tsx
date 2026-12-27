import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Handshake, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ulozPartnera,
  zmazPartnera,
  zoznamPartnerov,
  type PartnerPredaja,
} from "@/lib/partneri-predaja.functions";
import { normalizujKod, odkazPartnera } from "@/lib/partneri-predaja";

export const Route = createFileRoute("/admin/partneri-predaja")({
  head: () => ({ meta: [{ title: "Partneri predaja · Admin" }] }),
  component: PartneriPage,
});

const eur = (n: number) =>
  n.toLocaleString("sk-SK", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

type Formular = {
  id?: string;
  kod: string;
  nazov: string;
  email: string;
  kontakt: string;
  provizia_pct: string;
  aktivny: boolean;
  poznamka: string;
};

const PRAZDNY: Formular = {
  kod: "",
  nazov: "",
  email: "",
  kontakt: "",
  provizia_pct: "5",
  aktivny: true,
  poznamka: "",
};

function PartneriPage() {
  const qc = useQueryClient();
  const nacitaj = useServerFn(zoznamPartnerov);
  const uloz = useServerFn(ulozPartnera);
  const zmaz = useServerFn(zmazPartnera);
  const [od, setOd] = useState("");
  const [doD, setDoD] = useState("");
  const [form, setForm] = useState<Formular | null>(null);
  const [cesta, setCesta] = useState<Record<string, string>>({});

  const q = useQuery({
    queryKey: ["partneri-predaja", od, doD],
    queryFn: () => nacitaj({ data: { od: od || undefined, do: doD || undefined } }),
  });
  const partneri = useMemo(() => q.data ?? [], [q.data]);
  const spolu = useMemo(
    () =>
      partneri.reduce(
        (s, p) => ({
          objednavky: s.objednavky + p.objednavky,
          vstupenky: s.vstupenky + p.vstupenky,
          trzba: s.trzba + p.trzba,
          provizia: s.provizia + p.provizia,
        }),
        { objednavky: 0, vstupenky: 0, trzba: 0, provizia: 0 },
      ),
    [partneri],
  );
  const origin = typeof window === "undefined" ? "https://eticketo.eu" : window.location.origin;

  const ulozM = useMutation({
    mutationFn: (f: Formular) =>
      uloz({
        data: {
          id: f.id,
          kod: f.kod,
          nazov: f.nazov,
          email: f.email || null,
          kontakt: f.kontakt || null,
          provizia_pct: Number(f.provizia_pct.replace(",", ".")) || 0,
          aktivny: f.aktivny,
          poznamka: f.poznamka || null,
        },
      }),
    onSuccess: () => {
      toast.success("Partner uložený.");
      setForm(null);
      qc.invalidateQueries({ queryKey: ["partneri-predaja"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Uloženie zlyhalo."),
  });

  const zmazM = useMutation({
    mutationFn: (id: string) => zmaz({ data: { id } }),
    onSuccess: (r) => {
      toast.success(r.deaktivovany ? "Partner má predaje — bol len vypnutý." : "Partner zmazaný.");
      qc.invalidateQueries({ queryKey: ["partneri-predaja"] });
    },
  });

  const kopiruj = async (p: PartnerPredaja) => {
    const odkaz = odkazPartnera(origin, p.kod, cesta[p.id] || "/");
    await navigator.clipboard.writeText(odkaz);
    toast.success("Odkaz skopírovaný.");
  };

  const upravit = (p: PartnerPredaja) =>
    setForm({
      id: p.id,
      kod: p.kod,
      nazov: p.nazov,
      email: p.email ?? "",
      kontakt: p.kontakt ?? "",
      provizia_pct: String(p.provizia_pct),
      aktivny: p.aktivny,
      poznamka: p.poznamka ?? "",
    });

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Handshake className="size-6" /> Partneri predaja
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Vlastný affiliate program: partner (médium, blog, kino, influencer) dostane odkaz so
            svojím kódom a predaj cez neho sa mu pripíše automaticky. Provízia sa počíta z tržby po
            refundáciách.
          </p>
        </div>
        <Button onClick={() => setForm({ ...PRAZDNY })}>
          <Plus className="mr-1 size-4" /> Nový partner
        </Button>
      </div>

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="space-y-1">
          <Label htmlFor="pp-od">Zaplatené od</Label>
          <Input id="pp-od" type="date" value={od} onChange={(e) => setOd(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="pp-do">do</Label>
          <Input id="pp-do" type="date" value={doD} onChange={(e) => setDoD(e.target.value)} />
        </div>
        {(od || doD) && (
          <Button
            variant="ghost"
            onClick={() => {
              setOd("");
              setDoD("");
            }}
          >
            Celé obdobie
          </Button>
        )}
        <div className="ml-auto grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <div>
            <div className="text-muted-foreground">Objednávky</div>
            <div className="font-semibold tabular-nums">{spolu.objednavky}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Vstupenky</div>
            <div className="font-semibold tabular-nums">{spolu.vstupenky}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Tržba</div>
            <div className="font-semibold tabular-nums">{eur(spolu.trzba)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Provízie</div>
            <div className="font-semibold tabular-nums">{eur(spolu.provizia)}</div>
          </div>
        </div>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-3">Partner</th>
              <th className="p-3">Kód</th>
              <th className="p-3 text-right">Provízia</th>
              <th className="p-3 text-right">Objednávky</th>
              <th className="p-3 text-right">Vstupenky</th>
              <th className="p-3 text-right">Tržba</th>
              <th className="p-3 text-right">Na výplatu</th>
              <th className="p-3">Odkaz</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {q.isLoading && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">
                  Načítavam…
                </td>
              </tr>
            )}
            {!q.isLoading && partneri.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">
                  Zatiaľ žiadny partner. Pridajte prvého tlačidlom Nový partner.
                </td>
              </tr>
            )}
            {partneri.map((p) => (
              <tr key={p.id} className="border-b last:border-0 align-top">
                <td className="p-3">
                  <div className="font-medium">{p.nazov}</div>
                  <div className="text-xs text-muted-foreground">
                    {[p.email, p.kontakt].filter(Boolean).join(" · ")}
                  </div>
                  {!p.aktivny && (
                    <Badge variant="secondary" className="mt-1">
                      Vypnutý
                    </Badge>
                  )}
                </td>
                <td className="p-3 font-mono text-xs">{p.kod}</td>
                <td className="p-3 text-right tabular-nums">{p.provizia_pct} %</td>
                <td className="p-3 text-right tabular-nums">{p.objednavky}</td>
                <td className="p-3 text-right tabular-nums">{p.vstupenky}</td>
                <td className="p-3 text-right tabular-nums">{eur(p.trzba)}</td>
                <td className="p-3 text-right font-semibold tabular-nums">{eur(p.provizia)}</td>
                <td className="p-3">
                  <div className="flex items-center gap-1">
                    <Input
                      className="h-8 w-40 text-xs"
                      placeholder="/ alebo /podujatia/…"
                      value={cesta[p.id] ?? ""}
                      onChange={(e) => setCesta((c) => ({ ...c, [p.id]: e.target.value }))}
                      aria-label={`Cesta odkazu pre ${p.nazov}`}
                    />
                    <Button
                      size="icon"
                      variant="outline"
                      className="size-8"
                      onClick={() => kopiruj(p)}
                      title="Kopírovať odkaz"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={() => upravit(p)}
                      title="Upraviť"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 text-destructive hover:text-destructive"
                      title="Zmazať"
                      onClick={() => {
                        if (confirm(`Zmazať partnera ${p.nazov}? Partner s predajmi sa len vypne.`))
                          zmazM.mutate(p.id);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <p className="text-xs text-muted-foreground">
        Predaj sa pripíše partnerovi, ak bol jeho odkaz posledným nepriamym zdrojom pred nákupom
        (rovnaké pravidlo ako pri zdrojoch nákupu). Provízia je len evidencia — vypláca sa mimo
        systému.
      </p>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? "Upraviť partnera" : "Nový partner"}</DialogTitle>
            <DialogDescription>
              Kód sa objaví v odkaze partnera. Po prvom predaji sa už nedá zmeniť.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pp-nazov">Názov partnera</Label>
                <Input
                  id="pp-nazov"
                  value={form.nazov}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      nazov: e.target.value,
                      kod: form.id || form.kod ? form.kod : normalizujKod(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pp-kod">Kód</Label>
                <Input
                  id="pp-kod"
                  value={form.kod}
                  onChange={(e) => setForm({ ...form, kod: normalizujKod(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pp-pct">Provízia (%)</Label>
                <Input
                  id="pp-pct"
                  inputMode="decimal"
                  value={form.provizia_pct}
                  onChange={(e) => setForm({ ...form, provizia_pct: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pp-email">E-mail</Label>
                <Input
                  id="pp-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pp-kontakt">Kontakt / telefón</Label>
                <Input
                  id="pp-kontakt"
                  value={form.kontakt}
                  onChange={(e) => setForm({ ...form, kontakt: e.target.value })}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pp-pozn">Poznámka (interná)</Label>
                <Textarea
                  id="pp-pozn"
                  rows={2}
                  value={form.poznamka}
                  onChange={(e) => setForm({ ...form, poznamka: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox
                  checked={form.aktivny}
                  onCheckedChange={(v) => setForm({ ...form, aktivny: v === true })}
                />
                Aktívny
              </label>
            </div>
          )}
          <DialogFooter>
            <Button
              disabled={
                !form || ulozM.isPending || form.nazov.trim().length < 2 || form.kod.length < 3
              }
              onClick={() => form && ulozM.mutate(form)}
            >
              Uložiť
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
