import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import {
  listEventGroups,
  upsertEventGroup,
  deleteEventGroup,
  type EventGroupRecord,
} from "@/lib/event-groups.functions";
import { useEvents } from "@/hooks/use-events";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Loader2, FolderTree, Eye, EyeOff } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/data/groups")({
  head: () => ({ meta: [{ title: "Skupiny podujatí · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  name: string;
  description: string;
  image_url: string;
  sort_order: string;
  active: boolean;
  event_ids: string[];
};

const emptyForm: Form = {
  name: "",
  description: "",
  image_url: "",
  sort_order: "100",
  active: true,
  event_ids: [],
};

const idRiadku = (g: EventGroupRecord) => g.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchGroups = useServerFn(listEventGroups);
  const saveGroup = useServerFn(upsertEventGroup);
  const removeGroup = useServerFn(deleteEventGroup);

  const [editing, setEditing] = useState<Form | null>(null);

  const groups = useQuery({
    queryKey: ["event-groups"],
    queryFn: () => fetchGroups({ data: {} }),
  });
  const { data: events = [] } = useEvents({ scope: "all" });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["event-groups"] });
    // Katalóg aj formulár podujatia čítajú tú istú väzbu.
    qc.invalidateQueries({ queryKey: ["events"] });
  };

  const save = useMutation({
    mutationFn: (f: Form) =>
      saveGroup({
        data: {
          id: f.id,
          name: f.name,
          description: f.description || null,
          image_url: f.image_url || null,
          sort_order: Number(f.sort_order) || 100,
          active: f.active,
          event_ids: f.event_ids,
        },
      }),
    onSuccess: (_r, f) => {
      invalidate();
      toast.success(f.id ? t("ui.skupina_upravena") : t("ui.skupina_pridana"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeGroup({ data: { id } }),
    onSuccess: (res) => {
      invalidate();
      toast.success(
        res.deactivated
          ? t("ui.skupina_ma_x_podujati_namiesto_zmazania_je_s", { events_count: res.events_count })
          : t("ui.zmazane"),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => groups.data ?? [], [groups.data]);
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
  // Skrytie / zobrazenie: bez `event_ids`, takže zloženie skupiny ostane.
  const nastavAktivnu = async (g: EventGroupRecord, active: boolean) => {
    await saveGroup({
      data: {
        id: g.id,
        name: g.name,
        description: g.description,
        image_url: g.image_url,
        sort_order: g.sort_order,
        active,
      },
    });
  };

  const toForm = (g: EventGroupRecord): Form => ({
    id: g.id,
    name: g.name,
    description: g.description ?? "",
    image_url: g.image_url ?? "",
    sort_order: String(g.sort_order),
    active: g.active,
    event_ids: g.events.map((e) => e.id),
  });

  // Funkčný zápis stavu je tu nutnosť, nie štýl: dve zaškrtnutia v tom istom
  // tiku by pri kopírovaní z premennej `editing` navzájom prepísali výber.
  const toggleEvent = (id: string) => {
    setEditing((prev) => {
      if (!prev) return prev;
      const has = prev.event_ids.includes(id);
      return {
        ...prev,
        event_ids: has ? prev.event_ids.filter((x) => x !== id) : [...prev.event_ids, id],
      };
    });
  };

  // Podujatie patrí najviac do jednej skupiny — cudzie priradenie treba vidieť
  // skôr, než ho niekto nevedomky prevezme.
  const otherGroup = (eventId: string) =>
    vsetky.find((g) => g.id !== editing?.id && g.events.some((e) => e.id === eventId));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.skupiny_podujati")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.serie_festivalove_rocniky_a_predplatne_cykly")}
          </p>
        </div>
        <Button
          className="bg-gradient-flame text-primary-foreground shadow-glow"
          onClick={() => setEditing({ ...emptyForm })}
        >
          <Plus className="size-4 mr-1.5" /> {t("ui.pridat_skupinu")}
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

      {groups.isLoading ? (
        <Card className="p-10 text-center bg-card/60 border-border/50">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : rows.length === 0 && vsetky.length > 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed text-muted-foreground">
          {t("ui.nic_sa_nenaslo")}
        </Card>
      ) : rows.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <FolderTree className="mx-auto size-6 text-muted-foreground mb-2" />
          <div className="font-semibold">{t("ui.ziadne_skupiny")}</div>
          <p className="text-sm text-muted-foreground mt-1">
            {t("ui.vytvor_seriu_a_prirad_do_nej_podujatia_ktore")}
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
                <th className="text-left p-3">{t("ui.podujatia")}</th>
                <th className="text-right p-3">{t("ui.poradie")}</th>
                <th className="text-right p-3">{t("ui.akcie")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id} className="border-b border-border/20 hover:bg-muted/10 align-top">
                  <td className="p-3">
                    <VyberRiadok vyber={vyber} id={g.id} />
                  </td>
                  <td className="p-3 font-medium">
                    {g.name}
                    {!g.active && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        {t("ui.skryta")}
                      </Badge>
                    )}
                    {g.description && (
                      <div className="text-xs text-muted-foreground line-clamp-2 max-w-[280px]">
                        {g.description}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground font-mono text-xs">{g.slug}</td>
                  <td className="p-3 text-muted-foreground max-w-[300px]">
                    {g.events.length === 0 ? (
                      "—"
                    ) : (
                      <div className="space-y-0.5">
                        {g.events.slice(0, 3).map((e) => (
                          <div key={e.id} className="truncate text-xs">
                            {e.title}
                            <span className="text-muted-foreground/70"> · {e.event_date}</span>
                          </div>
                        ))}
                        {g.events.length > 3 && (
                          <div className="text-xs text-muted-foreground/70">
                            {t("ui.x_dalsich", { p1: g.events.length - 3 })}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {g.sort_order}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap space-x-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(toForm(g))}>
                      <Pencil className="size-3.5 mr-1" /> {t("ui.upravit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm(t("ui.zmazat_skupinu_x", { name: g.name })))
                          remove.mutate(g.id);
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
        nazovRiadku={(g) => g.name}
        onHotovo={invalidate}
        export={{
          subor: "skupiny-podujati",
          stlpce: [
            { nazov: "Názov", hodnota: (g) => g.name },
            { nazov: "Slug", hodnota: (g) => g.slug },
            { nazov: "Popis", hodnota: (g) => g.description },
            { nazov: "Podujatí", hodnota: (g) => g.events_count },
            { nazov: "Poradie", hodnota: (g) => g.sort_order },
            { nazov: "Aktívna", hodnota: (g) => (g.active ? "áno" : "nie") },
          ],
        }}
        akcie={[
          {
            id: "skryt",
            nazov: "Skryť",
            ikona: <EyeOff className="size-3.5" />,
            spusti: (g) => nastavAktivnu(g, false),
          },
          {
            id: "zobrazit",
            nazov: "Zobraziť",
            ikona: <Eye className="size-3.5" />,
            spusti: (g) => nastavAktivnu(g, true),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} skupín? Skupinu s podujatiami server nezmaže, len skryje.`,
            spusti: async (g) => {
              const r = await removeGroup({ data: { id: g.id } });
              return r.deactivated ? "Skryté namiesto zmazania (majú podujatia)" : undefined;
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? t("ui.upravit_skupinu") : t("ui.nova_skupina")}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("ui.nazov")}</Label>
                <Input
                  autoFocus
                  maxLength={200}
                  placeholder={t("ui.napr_letny_open_air_2026")}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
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
                  <Label>{t("ui.zobrazovat")}</Label>
                  <div className="flex h-10 items-center">
                    <Switch
                      checked={editing.active}
                      onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.obrazok_url")}</Label>
                <Input
                  maxLength={1000}
                  placeholder="https://…"
                  value={editing.image_url}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>{t("ui.popis")}</Label>
                <Textarea
                  rows={3}
                  maxLength={2000}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>{t("ui.podujatia_v_skupine_x", { length: editing.event_ids.length })}</Label>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-border/50 divide-y divide-border/30">
                  {events.length === 0 && (
                    <div className="p-3 text-sm text-muted-foreground">
                      {t("ui.zatial_ziadne_podujatia")}
                    </div>
                  )}
                  {events.map((e) => {
                    const other = otherGroup(e.id);
                    return (
                      <label
                        key={e.id}
                        className="flex items-center gap-3 p-2.5 hover:bg-muted/20 cursor-pointer"
                      >
                        <Checkbox
                          checked={editing.event_ids.includes(e.id)}
                          onCheckedChange={() => toggleEvent(e.id)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm truncate">{e.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {e.event_date} · {e.city}
                            {e.status !== "published" && t("ui.koncept_592b")}
                          </div>
                        </div>
                        {other && (
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            {t("ui.v_skupine_x", { name: other.name })}
                          </Badge>
                        )}
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {t("ui.zaskrtnutim_prevezmes_podujatie_aj_z_inej_sk")}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => editing && save.mutate(editing)}
              disabled={save.isPending || !editing?.name.trim()}
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {save.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {editing?.id ? t("ui.ulozit") : t("ui.vytvorit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
