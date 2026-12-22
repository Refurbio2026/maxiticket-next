import { createFileRoute } from "@tanstack/react-router";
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
import {
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Scan,
  CreditCard,
  Printer,
  Monitor,
  Power,
  PowerOff,
} from "lucide-react";
import {
  listDevices,
  upsertDevice,
  deleteDevice,
  DEVICE_TYPES,
  type DeviceRecord,
  type DeviceType,
} from "@/lib/devices.functions";
import { useEvents } from "@/hooks/use-events";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/devices")({
  head: () => ({ meta: [{ title: "Zariadenia / čítačky · eticketo.eu Admin" }] }),
  component: Page,
});

const ALL_EVENTS = "__all__";

const TYPE_LABEL: Record<DeviceType, string> = {
  scanner: "Čítačka vstupeniek",
  terminal: "Platobný terminál",
  printer: "Tlačiareň",
  kiosk: "Samoobslužný kiosk",
};

const TYPE_ICON: Record<DeviceType, React.ComponentType<{ className?: string }>> = {
  scanner: Scan,
  terminal: CreditCard,
  printer: Printer,
  kiosk: Monitor,
};

type Form = {
  id?: string;
  name: string;
  device_type: DeviceType;
  serial_number: string;
  location: string;
  event_id: string;
  status: "active" | "inactive";
  note: string;
};

const emptyForm: Form = {
  name: "",
  device_type: "scanner",
  serial_number: "",
  location: "",
  event_id: ALL_EVENTS,
  status: "active",
  note: "",
};

function toForm(d: DeviceRecord): Form {
  return {
    id: d.id,
    name: d.name,
    device_type: d.device_type,
    serial_number: d.serial_number ?? "",
    location: d.location ?? "",
    event_id: d.event_id ?? ALL_EVENTS,
    status: d.status,
    note: d.note ?? "",
  };
}

/** „Naposledy videné" má zmysel čítať relatívne — zaujíma nás, či zariadenie žije. */
function lastSeen(iso: string | null): string {
  if (!iso) return "nikdy";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "práve teraz";
  if (mins < 60) return `pred ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `pred ${hours} h`;
  return new Date(iso).toLocaleDateString("sk-SK");
}

const idRiadku = (d: DeviceRecord) => d.id;

function Page() {
  const { t: tr } = useI18n();
  const qc = useQueryClient();
  const fetchDevices = useServerFn(listDevices);
  const saveDevice = useServerFn(upsertDevice);
  const removeDevice = useServerFn(deleteDevice);
  const { data: events = [] } = useEvents({ scope: "mine" });

  const [search, setSearch] = useState("");
  const [filterTyp, setFilterTyp] = useState(VSETKO);
  const [filterStav, setFilterStav] = useState(VSETKO);
  const [editing, setEditing] = useState<Form | null>(null);

  const devices = useQuery({
    queryKey: ["devices"],
    queryFn: () => fetchDevices({ data: undefined as never }),
  });

  const saveMutation = useMutation({
    mutationFn: (form: Form) =>
      saveDevice({
        data: {
          id: form.id,
          name: form.name,
          device_type: form.device_type,
          serial_number: form.serial_number || null,
          location: form.location || null,
          event_id: form.event_id === ALL_EVENTS ? null : form.event_id,
          status: form.status,
          note: form.note || null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["devices"] });
      toast.success(tr("ui.zariadenie_ulozene"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeDevice({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["devices"] });
      toast.success(tr("ui.zariadenie_zmazane"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : tr("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => devices.data ?? [], [devices.data]);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (d) =>
          sedi(search, [
            d.name,
            d.serial_number,
            d.location,
            d.organizer_name,
            d.event_title,
            d.note,
          ]) &&
          (filterTyp === VSETKO || d.device_type === filterTyp) &&
          (filterStav === VSETKO || d.status === filterStav),
      ),
    [vsetky, search, filterTyp, filterStav],
  );
  const vyber = useVyber(rows, idRiadku);
  const obnov = () => qc.invalidateQueries({ queryKey: ["devices"] });
  // Celý záznam ako je, mení sa len stav — upsert inak nastaví predvolené hodnoty.
  const nastavStav = (d: DeviceRecord, status: "active" | "inactive") =>
    saveDevice({
      data: {
        id: d.id,
        name: d.name,
        device_type: d.device_type,
        serial_number: d.serial_number,
        location: d.location,
        event_id: d.event_id,
        status,
        note: d.note,
        organizer_id: d.organizer_id,
      },
    }).then(() => undefined);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {tr("ui.zariadenia_citacky")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {tr("ui.citacky_pri_dverach_platobne_terminaly_a_tla")}
          </p>
        </div>
        <Button
          onClick={() => setEditing({ ...emptyForm })}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {tr("ui.nove_zariadenie")}
        </Button>
      </div>

      <PanelHladania
        hladaj={search}
        zmenHladaj={setSearch}
        placeholder={tr("ui.hladat_nazov_seriove_cislo_umiestnenie_poduj")}
        filtre={[
          {
            kluc: "typ",
            nazov: "Typ",
            hodnota: filterTyp,
            zmen: setFilterTyp,
            moznosti: DEVICE_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] })),
          },
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: filterStav,
            zmen: setFilterStav,
            moznosti: [
              { value: "active", label: tr("ui.v_prevadzke") },
              { value: "inactive", label: tr("ui.odstavene") },
            ],
          },
        ]}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      {devices.isLoading && (
        <Card className="bg-card/60 border-border/50 p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto size-5 animate-spin" />
        </Card>
      )}

      {!devices.isLoading && vsetky.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {tr("ui.zatial_ziadne_zariadenia_zaloz_prvu_citacku_")}
        </Card>
      )}

      {!devices.isLoading && vsetky.length > 0 && rows.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {tr("ui.nic_sa_nenaslo")}
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="bg-card/60 border-border/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="w-8 px-4 py-3">
                    <VyberVsetky vyber={vyber} />
                  </th>
                  <th className="px-4 py-3 font-medium">{tr("ui.zariadenie")}</th>
                  <th className="px-4 py-3 font-medium">{tr("ui.typ")}</th>
                  <th className="px-4 py-3 font-medium">{tr("ui.podujatie")}</th>
                  <th className="px-4 py-3 font-medium text-right">{tr("ui.skeny")}</th>
                  <th className="px-4 py-3 font-medium">{tr("ui.naposledy")}</th>
                  <th className="px-4 py-3 font-medium">{tr("ui.stav")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const Icon = TYPE_ICON[d.device_type];
                  return (
                    <tr key={d.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-3">
                        <VyberRiadok vyber={vyber} id={d.id} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-medium">
                          <Icon className="size-3.5 text-muted-foreground" />
                          {d.name}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {[d.location, d.serial_number].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {TYPE_LABEL[d.device_type]}
                      </td>
                      <td className="px-4 py-3">
                        {d.event_title ?? (
                          <span className="text-muted-foreground">{tr("ui.vsetky_e01b")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{d.scans_count || "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {lastSeen(d.last_seen_at)}
                      </td>
                      <td className="px-4 py-3">
                        {d.status === "active" ? (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-0 text-[10px]">
                            {tr("ui.v_prevadzke_6bc1")}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            {tr("ui.odstavene_efa5")}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setEditing(toForm(d))}>
                            <Pencil className="size-3.5 mr-1.5" /> {tr("ui.upravit")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => {
                              if (confirm(tr("ui.zmazat_zariadenie_x", { name: d.name })))
                                deleteMutation.mutate(d.id);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(d) => d.name}
        onHotovo={obnov}
        export={{
          subor: "zariadenia",
          stlpce: [
            { nazov: "Názov", hodnota: (d) => d.name },
            { nazov: "Typ", hodnota: (d) => d.device_type },
            { nazov: "Sériové číslo", hodnota: (d) => d.serial_number },
            { nazov: "Umiestnenie", hodnota: (d) => d.location },
            { nazov: "Organizátor", hodnota: (d) => d.organizer_name },
            { nazov: "Podujatie", hodnota: (d) => d.event_title },
            { nazov: "Skeny", hodnota: (d) => d.scans_count },
            { nazov: "Naposledy", hodnota: (d) => d.last_seen_at },
            {
              nazov: "Stav",
              hodnota: (d) => (d.status === "active" ? "v prevádzke" : "odstavené"),
            },
          ],
        }}
        akcie={[
          {
            id: "odstavit",
            nazov: "Odstaviť",
            ikona: <PowerOff className="size-3.5" />,
            spusti: (d) => nastavStav(d, "inactive"),
          },
          {
            id: "zapnut",
            nazov: "Do prevádzky",
            ikona: <Power className="size-3.5" />,
            spusti: (d) => nastavStav(d, "active"),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} zariadení? Skeny, ktoré nimi prešli, ostanú — meno čítačky je zapísané pri skene.`,
            spusti: async (d) => {
              await removeDevice({ data: { id: d.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? tr("ui.upravit_zariadenie") : tr("ui.nove_zariadenie")}
            </DialogTitle>
            <DialogDescription>
              {tr("ui.nazov_uvidi_obsluha_pri_vybere_citacky_a_zap")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>{tr("ui.nazov")}</Label>
                <Input
                  placeholder={tr("ui.hlavny_vchod")}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.typ")}</Label>
                <Select
                  value={editing.device_type}
                  onValueChange={(v) => setEditing({ ...editing, device_type: v as DeviceType })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEVICE_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TYPE_LABEL[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.stav")}</Label>
                <Select
                  value={editing.status}
                  onValueChange={(v) => setEditing({ ...editing, status: v as Form["status"] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{tr("ui.v_prevadzke")}</SelectItem>
                    <SelectItem value="inactive">{tr("ui.odstavene")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.umiestnenie")}</Label>
                <Input
                  placeholder={tr("ui.foyer_vpravo_od_pokladne")}
                  value={editing.location}
                  onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("ui.seriove_cislo")}</Label>
                <Input
                  className="font-mono"
                  value={editing.serial_number}
                  onChange={(e) => setEditing({ ...editing, serial_number: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{tr("ui.pouziva_sa_na")}</Label>
                <Select
                  value={editing.event_id}
                  onValueChange={(v) => setEditing({ ...editing, event_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_EVENTS}>{tr("ui.vsetky_podujatia")}</SelectItem>
                    {events.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{tr("ui.poznamka")}</Label>
                <Textarea
                  rows={2}
                  placeholder={tr("ui.napr_pozicane_od_dodavatela_vratit_do_konca_")}
                  value={editing.note}
                  onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {tr("ui.zrusit")}
            </Button>
            <Button
              onClick={() => editing && saveMutation.mutate(editing)}
              disabled={saveMutation.isPending || !editing?.name.trim()}
            >
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {tr("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
