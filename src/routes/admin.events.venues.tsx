import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { moznostiZ, PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, MapPin, Pencil, Plus, Trash2, LayoutGrid } from "lucide-react";
import { listVenues, upsertVenue, deleteVenue, type VenueRecord } from "@/lib/venues.functions";
import { useLayouts } from "@/hooks/use-layouts";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/events/venues")({
  head: () => ({ meta: [{ title: "Miesta konania · eticketo.eu Admin" }] }),
  component: Page,
});

const NO_LAYOUT = "__none__";

type Form = {
  id?: string;
  name: string;
  city: string;
  address: string;
  region: string;
  country: string;
  note: string;
  default_layout_id: string;
};

const emptyForm: Form = {
  name: "",
  city: "",
  address: "",
  region: "",
  country: "",
  note: "",
  default_layout_id: NO_LAYOUT,
};

const idRiadku = (v: VenueRecord) => v.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchVenues = useServerFn(listVenues);
  const saveVenue = useServerFn(upsertVenue);
  const removeVenue = useServerFn(deleteVenue);
  const { data: layouts = [] } = useLayouts();

  const [editing, setEditing] = useState<Form | null>(null);

  const venues = useQuery({
    queryKey: ["venues"],
    queryFn: () => fetchVenues({ data: undefined as never }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("Nie je čo uložiť");
      return saveVenue({
        data: {
          id: editing.id,
          name: editing.name,
          city: editing.city,
          address: editing.address || null,
          region: editing.region || null,
          country: editing.country || null,
          note: editing.note || null,
          default_layout_id:
            editing.default_layout_id === NO_LAYOUT ? null : editing.default_layout_id,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venues"] });
      qc.invalidateQueries({ queryKey: ["events"] });
      toast.success(t("ui.miesto_ulozene"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeVenue({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["venues"] });
      toast.success(t("ui.miesto_zmazane"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => venues.data ?? [], [venues.data]);
  const [hladaj, setHladaj] = useState("");
  const [mesto, setMesto] = useState(VSETKO);
  const mesta = useMemo(() => moznostiZ(vsetky, (v) => v.city), [vsetky]);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (v) => (mesto === VSETKO || v.city === mesto) && sedi(hladaj, [v.name, v.city, v.address]),
      ),
    [vsetky, mesto, hladaj],
  );
  const vyber = useVyber(rows, idRiadku);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.miesta_konania")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.haly_stadiony_a_kulturne_miesta_podujatie_si")}
          </p>
        </div>
        <Button
          onClick={() => setEditing({ ...emptyForm })}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.nove_miesto")}
        </Button>
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_nazov_mesto_adresu")}
        filtre={[
          { kluc: "mesto", nazov: "Mesto", hodnota: mesto, zmen: setMesto, moznosti: mesta },
        ]}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-3 font-medium">{t("ui.miesto")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.adresa")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.predvolena_sala")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.podujatia")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {venues.isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              )}
              {!venues.isLoading && vsetky.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {t("ui.zatial_ziadne_miesto_pridaj_prve_tlacidlom_h")}
                  </td>
                </tr>
              )}
              {!venues.isLoading && vsetky.length > 0 && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {t("ui.nic_sa_nenaslo")}
                  </td>
                </tr>
              )}
              {rows.map((v: VenueRecord) => (
                <tr key={v.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <VyberRiadok vyber={vyber} id={v.id} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-medium">
                      <MapPin className="size-3.5 text-muted-foreground" />
                      {v.name}
                    </div>
                    <div className="text-xs text-muted-foreground">{v.city}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{v.address || "—"}</td>
                  <td className="px-4 py-3">
                    {v.default_layout_name ? (
                      <Link
                        to="/admin/events/venue-layouts"
                        search={{ sala: v.default_layout_id ?? undefined }}
                        className="inline-flex items-center gap-1.5 text-primary hover:underline"
                      >
                        <LayoutGrid className="size-3.5" />
                        {v.default_layout_name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{v.events_count || "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEditing({
                            id: v.id,
                            name: v.name,
                            city: v.city,
                            address: v.address ?? "",
                            region: v.region ?? "",
                            country: v.country ?? "",
                            note: v.note ?? "",
                            default_layout_id: v.default_layout_id ?? NO_LAYOUT,
                          })
                        }
                      >
                        <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (confirm(t("ui.zmazat_miesto_x", { name: v.name })))
                            deleteMutation.mutate(v.id);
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
        </div>
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(v) => `${v.name} (${v.city})`}
        onHotovo={() => qc.invalidateQueries({ queryKey: ["venues"] })}
        export={{
          subor: "miesta-konania",
          stlpce: [
            { nazov: "Miesto", hodnota: (v) => v.name },
            { nazov: "Mesto", hodnota: (v) => v.city },
            { nazov: "Adresa", hodnota: (v) => v.address },
            { nazov: "Predvolená sála", hodnota: (v) => v.default_layout_name },
            { nazov: "Podujatí", hodnota: (v) => v.events_count },
            { nazov: "Poznámka", hodnota: (v) => v.note },
          ],
        }}
        akcie={[
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} miest konania? Miesto, na ktorom sú podujatia, server zmazať odmietne.`,
            spusti: async (v) => {
              await removeVenue({ data: { id: v.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_miesto") : t("ui.nove_miesto")}</DialogTitle>
            <DialogDescription>
              {t("ui.premenovanie_sa_prepise_aj_do_podujati_ktore_7719")}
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
                <Label>{t("ui.mesto_3eab")}</Label>
                <Input
                  value={editing.city}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.adresa")}</Label>
                <Input
                  value={editing.address}
                  onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.kraj_region")}</Label>
                <Input
                  value={editing.region}
                  placeholder={t("ui.napr_bratislavsky_kraj")}
                  onChange={(e) => setEditing({ ...editing, region: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.krajina")}</Label>
                <Input
                  value={editing.country}
                  placeholder={t("ui.napr_slovensko")}
                  onChange={(e) => setEditing({ ...editing, country: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.predvolena_sala")}</Label>
                <Select
                  value={editing.default_layout_id}
                  onValueChange={(v) => setEditing({ ...editing, default_layout_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_LAYOUT}>{t("ui.bez_saly_statie")}</SelectItem>
                    {layouts.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t("ui.nove_podujatie_na_tomto_mieste_ju_dostane_pr")}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.poznamka")}</Label>
                <Textarea
                  rows={2}
                  value={editing.note}
                  onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || !editing?.name || !editing?.city}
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
