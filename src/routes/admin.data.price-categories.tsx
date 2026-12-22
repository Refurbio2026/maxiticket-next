import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  listPriceCategories,
  upsertPriceCategory,
  deletePriceCategory,
  type PriceCategoryRecord,
} from "@/lib/price-categories.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/data/price-categories")({
  head: () => ({ meta: [{ title: "Cenové kategórie · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  name: string;
  color: string;
  description: string;
  sort_order: string;
  active: boolean;
};

const emptyForm: Form = {
  name: "",
  color: "#22c55e",
  description: "",
  sort_order: "100",
  active: true,
};

const idRiadku = (c: PriceCategoryRecord) => c.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchCategories = useServerFn(listPriceCategories);
  const saveCategory = useServerFn(upsertPriceCategory);
  const removeCategory = useServerFn(deletePriceCategory);
  const [editing, setEditing] = useState<Form | null>(null);

  const categories = useQuery({
    queryKey: ["price-categories"],
    queryFn: () => fetchCategories({ data: {} }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["price-categories"] });
    qc.invalidateQueries({ queryKey: ["event-zone-prices"] });
  };

  const saveMutation = useMutation({
    mutationFn: (form: Form) =>
      saveCategory({
        data: {
          id: form.id,
          name: form.name,
          color: form.color || null,
          description: form.description || null,
          sort_order: Number(form.sort_order) || 100,
          active: form.active,
        },
      }),
    onSuccess: (_r, form) => {
      invalidate();
      toast.success(form.id ? t("ui.zona_upravena") : t("ui.zona_pridana"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeCategory({ data: { id } }),
    onSuccess: (res) => {
      invalidate();
      toast.success(
        res.deactivated
          ? t("ui.zonu_pouziva_x_podujati_namiesto_zmazania_je", { events_count: res.events_count })
          : t("ui.zmazane"),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => categories.data ?? [], [categories.data]);
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState(VSETKO);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (c) =>
          (stav === VSETKO || (stav === "aktivne") === c.active) &&
          sedi(hladaj, [c.name, c.slug, c.description]),
      ),
    [vsetky, stav, hladaj],
  );
  const vyber = useVyber(rows, idRiadku);
  // Skrytie / zobrazenie: ostatné polia sa pošlú tak, ako zóna má — mení sa len `active`.
  const nastavAktivnu = async (c: PriceCategoryRecord, active: boolean) => {
    await saveCategory({
      data: {
        id: c.id,
        name: c.name,
        color: c.color ?? null,
        description: c.description ?? null,
        sort_order: c.sort_order,
        active,
      },
    });
  };

  const toForm = (c: PriceCategoryRecord): Form => ({
    id: c.id,
    name: c.name,
    color: c.color ?? "#22c55e",
    description: c.description ?? "",
    sort_order: String(c.sort_order),
    active: c.active,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.cenove_kategorie")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.zony_saly_regular_vip_premium_sedadlam_ich_p")}{" "}
            <Link to="/admin/events/venue-layouts" className="text-primary hover:underline">
              {t("ui.editor_hal")}
            </Link>
            {t("ui.konkretnu_cenu_dostavaju_az_v_podujati")}
          </p>
        </div>
        <Button
          onClick={() => setEditing({ ...emptyForm })}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.nova_zona")}
        </Button>
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_nazov_slug_popis")}
        filtre={[
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: [
              { value: "aktivne", label: t("ui.aktivne") },
              { value: "skryte", label: t("ui.skryte") },
            ],
          },
        ]}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {categories.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 && vsetky.length > 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("ui.nic_sa_nenaslo")}</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("ui.ziadne_zony")}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-3 font-medium">{t("ui.zona")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.popis")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.farba_v_mape")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.poradie")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <VyberRiadok vyber={vyber} id={c.id} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-medium">
                      <span
                        className="size-3 rounded-full border border-border/50"
                        style={{ background: c.color ?? "transparent" }}
                      />
                      {c.name}
                      {!c.active && (
                        <Badge variant="outline" className="text-[10px]">
                          {t("ui.skryta")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">{c.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-w-[320px]">
                    {c.description ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {c.color ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {c.sort_order}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEditing(toForm(c))}>
                        <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (confirm(t("ui.zmazat_zonu_x", { name: c.name })))
                            deleteMutation.mutate(c.id);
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
        )}
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(c) => c.name}
        onHotovo={invalidate}
        export={{
          subor: "cenove-zony",
          stlpce: [
            { nazov: "Zóna", hodnota: (c) => c.name },
            { nazov: "Slug", hodnota: (c) => c.slug },
            { nazov: "Popis", hodnota: (c) => c.description },
            { nazov: "Farba", hodnota: (c) => c.color },
            { nazov: "Poradie", hodnota: (c) => c.sort_order },
            { nazov: "Aktívna", hodnota: (c) => (c.active ? "áno" : "nie") },
          ],
        }}
        akcie={[
          {
            id: "skryt",
            nazov: "Skryť",
            ikona: <EyeOff className="size-3.5" />,
            spusti: (c) => nastavAktivnu(c, false),
          },
          {
            id: "zobrazit",
            nazov: "Zobraziť",
            ikona: <Eye className="size-3.5" />,
            spusti: (c) => nastavAktivnu(c, true),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} cenových zón? Zónu, ktorú používa podujatie, server nezmaže, len deaktivuje.`,
            spusti: async (c) => {
              const r = await removeCategory({ data: { id: c.id } });
              return r.deactivated
                ? "Deaktivované namiesto zmazania (používa ich podujatie)"
                : undefined;
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_zonu") : t("ui.nova_zona")}</DialogTitle>
            <DialogDescription>
              {t("ui.premenovanie_zony_neprepise_uz_ulozene_rozlo")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.nazov")}</Label>
                <Input
                  autoFocus
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.farba_v_mape")}</Label>
                <div className="flex gap-2">
                  <Input
                    type="color"
                    className="w-14 p-1"
                    value={editing.color}
                    onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                  />
                  <Input
                    value={editing.color}
                    onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.poradie")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={editing.sort_order}
                  onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.popis")}</Label>
                <Textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.ponukat_v_editore_hal")}</Label>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={editing.active}
                    onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                  />
                  <span className="text-xs text-muted-foreground">
                    {t("ui.skryta_zona_sa_neda_priradit_novym_sedadlam_")}
                  </span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => editing && saveMutation.mutate(editing)}
              disabled={saveMutation.isPending || !editing?.name.trim()}
            >
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
