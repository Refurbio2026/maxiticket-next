import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileSignature, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import {
  listZmluvy,
  odkazNaZmluvu,
  pripravNahratieZmluvy,
  STAVY_ZMLUV,
  TYPY_ZMLUV,
  ulozZmluvu,
  zmazZmluvu,
  type Zmluva,
} from "@/lib/zmluvy.functions";

export const Route = createFileRoute("/admin/zmluvy")({
  head: () => ({ meta: [{ title: "Zmluvy · Admin" }] }),
  component: ZmluvyPage,
});

const BEZ = "__bez__";
const MAX_BYTES = 25 * 1024 * 1024;
const POVOLENE = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

type Formular = {
  id?: string;
  nazov: string;
  typ: Zmluva["typ"];
  stav: Zmluva["stav"];
  organizer_id: string;
  protistrana: string;
  cislo: string;
  podpisana_dna: string;
  platna_od: string;
  platna_do: string;
  poznamka: string;
  subor_nazov: string | null;
};

const PRAZDNY: Formular = {
  nazov: "",
  typ: "zmluva",
  stav: "platna",
  organizer_id: "",
  protistrana: "",
  cislo: "",
  podpisana_dna: "",
  platna_od: "",
  platna_do: "",
  poznamka: "",
  subor_nazov: null,
};

function datum(d: string | null) {
  if (!d) return "—";
  const [y, m, dd] = d.split("-");
  return `${Number(dd)}. ${Number(m)}. ${y}`;
}

function velkost(b: number | null) {
  if (!b) return "";
  return b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} kB`;
}

/** Platnosť končí do 30 dní (a ešte neskončila). */
function koncíCoskoro(z: Zmluva) {
  if (!z.platna_do || z.stav !== "platna") return false;
  const dni = (Date.parse(z.platna_do) - Date.now()) / 86_400_000;
  return dni >= -1 && dni <= 30;
}

function ZmluvyPage() {
  const nacitaj = useServerFn(listZmluvy);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["zmluvy"], queryFn: () => nacitaj() });
  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [typ, setTyp] = useState(VSETKO);
  const [stav, setStav] = useState(VSETKO);
  const [form, setForm] = useState<Formular | null>(null);

  const vsetky = data?.zmluvy ?? [];
  const zoznam = useMemo(
    () =>
      vsetky.filter(
        (z) =>
          (organizator === VSETKO ||
            (organizator === BEZ ? !z.organizer_id : z.organizer_id === organizator)) &&
          (typ === VSETKO || z.typ === typ) &&
          (stav === VSETKO || z.stav === stav) &&
          sedi(hladaj, [z.nazov, z.cislo, z.protistrana, z.organizator, z.poznamka, z.subor_nazov]),
      ),
    [vsetky, hladaj, organizator, typ, stav],
  );

  const stiahni = useServerFn(odkazNaZmluvu);
  const zmaz = useServerFn(zmazZmluvu);
  const zmazanie = useMutation({
    mutationFn: (id: string) => zmaz({ data: { id } }),
    onSuccess: () => {
      toast.success("Zmluva zmazaná");
      qc.invalidateQueries({ queryKey: ["zmluvy"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa zmazať"),
  });

  const otvorSubor = async (id: string) => {
    try {
      const { url } = await stiahni({ data: { id } });
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Súbor sa nepodarilo otvoriť");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Zmluvy</h1>
          <p className="text-sm text-muted-foreground">
            Zmluvy s organizátormi aj ostatnými partnermi. Súbory sú v súkromnom úložisku, odkaz na
            stiahnutie platí 15 minút.
          </p>
        </div>
        <Button onClick={() => setForm({ ...PRAZDNY })}>
          <Plus className="mr-1 size-4" /> Nová zmluva
        </Button>
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder="Hľadať názov, číslo, protistranu…"
        pocet={zoznam.length}
        spolu={vsetky.length}
        filtre={[
          {
            kluc: "organizator",
            nazov: "Organizátor",
            hodnota: organizator,
            zmen: setOrganizator,
            moznosti: [
              { value: BEZ, label: "— bez organizátora —" },
              ...(data?.organizatori ?? []).map((o) => ({ value: o.id, label: o.nazov })),
            ],
          },
          {
            kluc: "typ",
            nazov: "Typ",
            hodnota: typ,
            zmen: setTyp,
            moznosti: Object.entries(TYPY_ZMLUV).map(([value, label]) => ({ value, label })),
          },
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: Object.entries(STAVY_ZMLUV).map(([value, label]) => ({ value, label })),
          },
        ]}
      />

      <Card className="p-0 overflow-x-auto">
        {isLoading ? (
          <div className="p-5">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : !zoznam.length ? (
          <p className="p-5 text-sm text-muted-foreground">
            {vsetky.length
              ? "Filtru nezodpovedá žiadna zmluva."
              : "Zatiaľ tu nie je žiadna zmluva."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-2 font-medium">Zmluva</th>
                <th className="px-4 py-2 font-medium">Organizátor / protistrana</th>
                <th className="px-4 py-2 font-medium">Platnosť</th>
                <th className="px-4 py-2 font-medium">Stav</th>
                <th className="px-4 py-2 font-medium">Súbor</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {zoznam.map((z) => (
                <tr key={z.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-2">
                    <div className="font-medium">{z.nazov}</div>
                    <div className="text-xs text-muted-foreground">
                      {TYPY_ZMLUV[z.typ]}
                      {z.cislo ? ` · č. ${z.cislo}` : ""}
                      {z.podpisana_dna ? ` · podpísaná ${datum(z.podpisana_dna)}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div>{z.organizator ?? "—"}</div>
                    {z.protistrana && (
                      <div className="text-xs text-muted-foreground">{z.protistrana}</div>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {z.platna_od || z.platna_do
                      ? `${datum(z.platna_od)} – ${z.platna_do ? datum(z.platna_do) : "neurčito"}`
                      : "—"}
                    {koncíCoskoro(z) && (
                      <div className="text-xs font-medium text-amber-600">končí do 30 dní</div>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant={z.stav === "platna" ? "default" : "secondary"}>
                      {STAVY_ZMLUV[z.stav]}
                    </Badge>
                  </td>
                  <td className="px-4 py-2">
                    {z.ma_subor ? (
                      <Button
                        variant="link"
                        className="h-auto p-0"
                        onClick={() => otvorSubor(z.id)}
                      >
                        <Download className="mr-1 size-4" />
                        <span className="max-w-48 truncate">{z.subor_nazov}</span>
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                    {z.subor_velkost ? (
                      <div className="text-xs text-muted-foreground">
                        {velkost(z.subor_velkost)}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Upraviť"
                      onClick={() =>
                        setForm({
                          id: z.id,
                          nazov: z.nazov,
                          typ: z.typ,
                          stav: z.stav,
                          organizer_id: z.organizer_id ?? "",
                          protistrana: z.protistrana ?? "",
                          cislo: z.cislo ?? "",
                          podpisana_dna: z.podpisana_dna ?? "",
                          platna_od: z.platna_od ?? "",
                          platna_do: z.platna_do ?? "",
                          poznamka: z.poznamka ?? "",
                          subor_nazov: z.subor_nazov,
                        })
                      }
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Zmazať"
                      disabled={zmazanie.isPending}
                      onClick={() => {
                        if (confirm(`Zmazať zmluvu „${z.nazov}“ aj s jej súborom?`))
                          zmazanie.mutate(z.id);
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {form && (
        <FormularZmluvy
          form={form}
          setForm={setForm}
          organizatori={data?.organizatori ?? []}
          poUlozeni={() => qc.invalidateQueries({ queryKey: ["zmluvy"] })}
        />
      )}
    </div>
  );
}

function FormularZmluvy({
  form,
  setForm,
  organizatori,
  poUlozeni,
}: {
  form: Formular;
  setForm: (f: Formular | null) => void;
  organizatori: { id: string; nazov: string }[];
  poUlozeni: () => void;
}) {
  const pripravNahratie = useServerFn(pripravNahratieZmluvy);
  const uloz = useServerFn(ulozZmluvu);
  const [subor, setSubor] = useState<File | null>(null);
  const [uklada, setUklada] = useState(false);
  const zmen = (p: Partial<Formular>) => setForm({ ...form, ...p });

  const odosli = async () => {
    if (!form.nazov.trim()) return toast.error("Zadaj názov zmluvy.");
    if (subor && !POVOLENE.includes(subor.type))
      return toast.error("Podporujeme PDF, Word (DOC, DOCX) a obrázky (JPG, PNG).");
    if (subor && subor.size > MAX_BYTES) return toast.error("Súbor má viac ako 25 MB.");
    setUklada(true);
    try {
      let nahrany: { cesta: string; nazov: string; typ: string; velkost: number } | undefined;
      if (subor) {
        // Súbor ide priamo do súkromného úložiska cez jednorazový odkaz od servera.
        const { cesta, token } = await pripravNahratie({
          data: { typ: subor.type, velkost: subor.size },
        });
        const { error } = await supabase.storage
          .from("zmluvy")
          .uploadToSignedUrl(cesta, token, subor, { contentType: subor.type });
        if (error) throw new Error(error.message);
        nahrany = { cesta, nazov: subor.name.slice(0, 255), typ: subor.type, velkost: subor.size };
      }
      await uloz({
        data: {
          id: form.id,
          nazov: form.nazov,
          typ: form.typ,
          stav: form.stav,
          organizer_id: form.organizer_id || null,
          protistrana: form.protistrana || null,
          cislo: form.cislo || null,
          podpisana_dna: form.podpisana_dna || null,
          platna_od: form.platna_od || null,
          platna_do: form.platna_do || null,
          poznamka: form.poznamka || null,
          subor: nahrany,
        },
      });
      toast.success("Zmluva uložená");
      poUlozeni();
      setForm(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nepodarilo sa uložiť");
    } finally {
      setUklada(false);
    }
  };

  const select = "h-9 w-full rounded-md border bg-background px-2 text-sm";
  return (
    <Dialog open onOpenChange={(o) => !o && !uklada && setForm(null)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSignature className="size-5" /> {form.id ? "Upraviť zmluvu" : "Nová zmluva"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Názov *</Label>
            <Input
              maxLength={200}
              placeholder="napr. Zmluva o predaji vstupeniek – Bábkové divadlo"
              value={form.nazov}
              onChange={(e) => zmen({ nazov: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Typ</Label>
            <select
              className={select}
              value={form.typ}
              onChange={(e) => zmen({ typ: e.target.value as Formular["typ"] })}
            >
              {Object.entries(TYPY_ZMLUV).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Stav</Label>
            <select
              className={select}
              value={form.stav}
              onChange={(e) => zmen({ stav: e.target.value as Formular["stav"] })}
            >
              {Object.entries(STAVY_ZMLUV).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Organizátor</Label>
            <select
              className={select}
              value={form.organizer_id}
              onChange={(e) => zmen({ organizer_id: e.target.value })}
            >
              <option value="">— nepriradená —</option>
              {organizatori.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nazov}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Iná protistrana</Label>
            <Input
              maxLength={200}
              placeholder="dodávateľ, prenajímateľ…"
              value={form.protistrana}
              onChange={(e) => zmen({ protistrana: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Číslo zmluvy</Label>
            <Input
              maxLength={60}
              value={form.cislo}
              onChange={(e) => zmen({ cislo: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Podpísaná dňa</Label>
            <Input
              type="date"
              value={form.podpisana_dna}
              onChange={(e) => zmen({ podpisana_dna: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Platná od</Label>
            <Input
              type="date"
              value={form.platna_od}
              onChange={(e) => zmen({ platna_od: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Platná do (prázdne = neurčito)</Label>
            <Input
              type="date"
              value={form.platna_do}
              onChange={(e) => zmen({ platna_do: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Súbor (PDF, Word, JPG, PNG — do 25 MB)</Label>
            {form.subor_nazov && !subor && (
              <p className="text-xs text-muted-foreground">
                Nahraný: {form.subor_nazov}. Nový súbor ho nahradí.
              </p>
            )}
            <Input
              type="file"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
              onChange={(e) => setSubor(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Poznámka</Label>
            <Textarea
              rows={3}
              maxLength={2000}
              value={form.poznamka}
              onChange={(e) => zmen({ poznamka: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setForm(null)} disabled={uklada}>
            Zrušiť
          </Button>
          <Button onClick={odosli} disabled={uklada}>
            {uklada && <Loader2 className="mr-1 size-4 animate-spin" />}
            Uložiť
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
