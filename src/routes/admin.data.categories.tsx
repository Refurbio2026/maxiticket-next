import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import {
  listEventCategories,
  upsertEventCategory,
  deleteEventCategory,
  type EventCategoryRecord,
} from "@/lib/event-categories.functions";
import { useEvents } from "@/hooks/use-events";
import { pocetPodujati } from "@/lib/plural";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Eye, EyeOff, CalendarPlus, Loader2 } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/data/categories")({
  head: () => ({ meta: [{ title: "Kategórie podujatí · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  name: string;
  description: string;
  sort_order: string;
  active: boolean;
};

const emptyForm: Form = { name: "", description: "", sort_order: "100", active: true };

const idRiadku = (c: EventCategoryRecord) => c.id;

function Page() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchCategories = useServerFn(listEventCategories);
  const saveCategory = useServerFn(upsertEventCategory);
  const removeCategory = useServerFn(deleteEventCategory);

  const [editing, setEditing] = useState<Form | null>(null);
  const [detail, setDetail] = useState<EventCategoryRecord | null>(null);

  const categories = useQuery({
    queryKey: ["event-categories"],
    queryFn: () => fetchCategories({ data: {} }),
  });
  // Detail kategórie vypisuje podujatia, ktoré do nej patria.
  const { data: events = [] } = useEvents({ scope: "all" });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["event-categories"] });
    // Ponuka vo formulári podujatia aj katalóg čítajú tie isté názvy.
    qc.invalidateQueries({ queryKey: ["events"] });
  };

  const saveMutation = useMutation({
    mutationFn: (form: Form) =>
      saveCategory({
        data: {
          id: form.id,
          name: form.name,
          description: form.description || null,
          sort_order: Number(form.sort_order) || 100,
          active: form.active,
        },
      }),
    onSuccess: (_r, form) => {
      invalidate();
      toast.success(form.id ? t("ui.kategoria_upravena") : t("ui.kategoria_pridana"));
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
          ? t("ui.kategoriu_pouziva_x_namiesto_zmazania_je_dea", {
              events_count: pocetPodujati(res.events_count),
            })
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
  // Pri hromadnej úprave obsahu (napr. skrytie) sa ostatné polia prepíšu
  // tým istým, čo kategória má — mení sa len `active`.
  const nastavAktivnu = async (c: EventCategoryRecord, active: boolean) => {
    await saveCategory({
      data: {
        id: c.id,
        name: c.name,
        description: c.description ?? null,
        sort_order: c.sort_order,
        active,
      },
    });
  };

  const toForm = (c: EventCategoryRecord): Form => ({
    id: c.id,
    name: c.name,
    description: c.description ?? "",
    sort_order: String(c.sort_order),
    active: c.active,
  });

  const addEventTo = (c: EventCategoryRecord) =>
    navigate({
      to: "/admin/data/categories/$categoryId/events/new",
      params: { categoryId: c.id },
    });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.kategorie_podujati")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.ponuka_z_ktorej_sa_vybera_pri_zakladani_podu")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditing({ ...emptyForm })}>
            <Plus className="size-4 mr-1.5" /> {t("ui.pridat_kategoriu")}
          </Button>
          <Button
            className="bg-gradient-flame text-primary-foreground shadow-glow"
            onClick={() => {
              if (vsetky.length === 0) return toast.error(t("ui.najprv_vytvor_kategoriu"));
              addEventTo(vsetky[0]);
            }}
          >
            <CalendarPlus className="size-4 mr-1.5" /> {t("ui.pridat_podujatie_do_kategorie")}
          </Button>
        </div>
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

      {categories.isLoading ? (
        <Card className="p-10 text-center bg-card/60 border-border/50">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : rows.length === 0 && vsetky.length > 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed text-muted-foreground">
          {t("ui.nic_sa_nenaslo")}
        </Card>
      ) : rows.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <div className="font-semibold">{t("ui.ziadne_kategorie")}</div>
          <p className="text-sm text-muted-foreground mt-1">
            {t("ui.zacni_pridanim_prvej_kategorie")}
          </p>
        </Card>
      ) : (
        <Card className="bg-card/60 border-border/50 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border/40">
                <th className="w-8 p-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="text-left p-3">{t("ui.nazov")}</th>
                <th className="text-left p-3">{t("ui.slug")}</th>
                <th className="text-left p-3">{t("ui.popis")}</th>
                <th className="text-right p-3">{t("ui.poradie")}</th>
                <th className="text-right p-3">{t("ui.podujati")}</th>
                <th className="text-right p-3">{t("ui.akcie")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-border/20 hover:bg-muted/10">
                  <td className="p-3">
                    <VyberRiadok vyber={vyber} id={c.id} />
                  </td>
                  <td className="p-3 font-medium">
                    {c.name}
                    {!c.active && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        {t("ui.skryta")}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground font-mono text-xs">{c.slug}</td>
                  <td className="p-3 text-muted-foreground truncate max-w-[280px]">
                    {c.description ?? "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {c.sort_order}
                  </td>
                  <td className="p-3 text-right tabular-nums">{c.events_count}</td>
                  <td className="p-3 text-right space-x-1 whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => setDetail(c)}>
                      <Eye className="size-3.5 mr-1" /> {t("ui.detail")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(toForm(c))}>
                      <Pencil className="size-3.5 mr-1" /> {t("ui.upravit")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => addEventTo(c)}>
                      <CalendarPlus className="size-3.5 mr-1" /> {t("ui.pridat_podujatie")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm(t("ui.zmazat_kategoriu_x", { name: c.name })))
                          deleteMutation.mutate(c.id);
                      }}
                    >
                      <Trash2 className="size-3.5 mr-1" /> {t("ui.zmazat")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(c) => c.name}
        onHotovo={invalidate}
        export={{
          subor: "kategorie-podujati",
          stlpce: [
            { nazov: "Názov", hodnota: (c) => c.name },
            { nazov: "Slug", hodnota: (c) => c.slug },
            { nazov: "Popis", hodnota: (c) => c.description },
            { nazov: "Poradie", hodnota: (c) => c.sort_order },
            { nazov: "Podujatí", hodnota: (c) => c.events_count },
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
              `Zmazať ${n} kategórií? Kategóriu, ktorú používa podujatie, server nezmaže, len skryje.`,
            spusti: async (c) => {
              const r = await removeCategory({ data: { id: c.id } });
              return r.deactivated ? "Skryté namiesto zmazania (používa ich podujatie)" : undefined;
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? t("ui.upravit_kategoriu") : t("ui.nova_kategoria")}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("ui.nazov")}</Label>
                <Input
                  autoFocus
                  maxLength={80}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("ui.premenovanie_sa_prepise_aj_do_podujati_ktore")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("ui.poradie_v_ponuke")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.sort_order}
                    onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("ui.zobrazovat_v_ponuke")}</Label>
                  <div className="flex h-10 items-center">
                    <Switch
                      checked={editing.active}
                      onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.popis")}</Label>
                <Textarea
                  rows={3}
                  maxLength={500}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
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
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {editing?.id ? t("ui.ulozit") : t("ui.vytvorit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {t("ui.slug")}
                </div>
                <div className="font-mono">{detail.slug}</div>
              </div>
              {detail.description && (
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">
                    {t("ui.popis")}
                  </div>
                  <div>{detail.description}</div>
                </div>
              )}
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  {t("ui.podujatia_v_kategorii_x", { events_count: detail.events_count })}
                </div>
                <ul className="space-y-1">
                  {events
                    .filter((e) => e.category === detail.name)
                    .map((e) => (
                      <li
                        key={e.id}
                        className="flex items-center justify-between border-b border-border/30 py-1"
                      >
                        <span>{e.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {e.event_date} · {e.city}
                        </span>
                      </li>
                    ))}
                  {detail.events_count === 0 && (
                    <li className="text-muted-foreground text-xs">
                      {t("ui.zatial_ziadne_podujatia")}
                    </li>
                  )}
                </ul>
              </div>
              <DialogFooter>
                <Button asChild variant="outline">
                  <Link
                    to="/admin/data/categories/$categoryId/events/new"
                    params={{ categoryId: detail.id }}
                  >
                    <CalendarPlus className="size-4 mr-1.5" /> {t("ui.pridat_podujatie")}
                  </Link>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
