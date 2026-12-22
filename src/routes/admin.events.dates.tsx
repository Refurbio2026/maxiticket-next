import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
  type Vyber,
} from "@/components/admin/HromadneAkcie";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { STAVY_TERMINU, STAV_TERMINU_TEXT, type StavTerminu } from "@/lib/stav-terminu";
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
  CalendarClock,
  Pencil,
  Plus,
  Trash2,
  Ban,
  RotateCcw,
  Copy,
  Lock,
} from "lucide-react";
import { BlokovanieMiestDialog } from "@/components/admin/BlokovanieMiestDialog";
import {
  listAllEventDates,
  upsertEventDate,
  deleteEventDate,
  type EventDateWithEvent,
} from "@/lib/event-dates.functions";
import { useEvents } from "@/hooks/use-events";
import { vRozsahuDatumov } from "@/lib/hladanie";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/events/dates")({
  head: () => ({ meta: [{ title: "Termíny · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  event_id: string;
  event_date: string;
  event_time: string;
  status: StavTerminu;
  total_tickets: string;
  note: string;
};

const emptyForm: Form = {
  event_id: "",
  event_date: "",
  event_time: "19:00",
  status: "on_sale",
  total_tickets: "",
  note: "",
};

const dayNames = ["ne", "po", "ut", "st", "št", "pi", "so"];

const FARBA_STAVU: Record<StavTerminu, string> = {
  on_sale: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  box_office: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  coming_soon: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  sold_out: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
  cancelled: "bg-destructive text-destructive-foreground",
};

function StavTerminuStitok({ stav }: { stav: StavTerminu }) {
  return (
    <Badge className={`${FARBA_STAVU[stav]} border-0 text-[10px] whitespace-nowrap`}>
      {STAV_TERMINU_TEXT[stav]}
    </Badge>
  );
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${dayNames[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

function toForm(d: EventDateWithEvent): Form {
  return {
    id: d.id,
    event_id: d.event_id,
    event_date: d.event_date,
    event_time: d.event_time,
    status: d.status,
    total_tickets: d.total_tickets ? String(d.total_tickets) : "",
    note: d.note ?? "",
  };
}

const idRiadku = (d: EventDateWithEvent) => d.id;

/** Zaškrtávacie pole v hlavičke tabuľky jedného podujatia — označí len jeho termíny. */
function VyberSkupiny({ vyber, ids }: { vyber: Vyber<EventDateWithEvent>; ids: string[] }) {
  const { t } = useI18n();
  const oznacenych = ids.filter((id) => vyber.jeOznaceny(id)).length;
  const vsetky = ids.length > 0 && oznacenych === ids.length;
  return (
    <Checkbox
      checked={vsetky ? true : oznacenych > 0 ? "indeterminate" : false}
      aria-label={t("ui.oznacit_terminy_podujatia")}
      onCheckedChange={() => {
        for (const id of ids) if (vsetky || !vyber.jeOznaceny(id)) vyber.prepni(id);
      }}
    />
  );
}

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchDates = useServerFn(listAllEventDates);
  const saveDate = useServerFn(upsertEventDate);
  const removeDate = useServerFn(deleteEventDate);
  const { data: events = [] } = useEvents({ scope: "mine" });

  const [when, setWhen] = useState<"upcoming" | "past" | "all">("upcoming");
  const [search, setSearch] = useState("");
  // Miesto, mesto, stav a dátum filtrujú načítané termíny; text hľadá server.
  const [miesto, setMiesto] = useState(VSETKO);
  const [mesto, setMesto] = useState(VSETKO);
  const [stav, setStav] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const [editing, setEditing] = useState<Form | null>(null);
  const [blokovanie, setBlokovanie] = useState<{ id: string; nazov: string } | null>(null);

  const dates = useQuery({
    queryKey: ["event-dates", when, search],
    queryFn: () => fetchDates({ data: { when, search: search || undefined } }),
  });

  // Formulár → vstup servera; používa úprava, tlačidlo v riadku aj hromadná zmena.
  const ulozFormular = (form: Form) =>
    saveDate({
      data: {
        id: form.id,
        event_id: form.event_id,
        event_date: form.event_date,
        event_time: form.event_time,
        status: form.status,
        total_tickets: form.total_tickets ? Number(form.total_tickets) : null,
        note: form.note || null,
      },
    });

  const saveMutation = useMutation({
    mutationFn: ulozFormular,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["event-dates"] });
      qc.invalidateQueries({ queryKey: ["events"] });
      toast.success(t("ui.termin_ulozeny"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeDate({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["event-dates"] });
      qc.invalidateQueries({ queryKey: ["events"] });
      toast.success(t("ui.termin_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetkyTerminy = useMemo(() => dates.data ?? [], [dates.data]);
  const rows = useMemo(
    () =>
      vsetkyTerminy.filter(
        (d) =>
          (miesto === VSETKO || d.venue === miesto) &&
          (mesto === VSETKO || d.city === mesto) &&
          (stav === VSETKO || d.status === stav) &&
          vRozsahuDatumov(d.event_date, od, po),
      ),
    [vsetkyTerminy, miesto, mesto, stav, od, po],
  );
  const vyber = useVyber(rows, idRiadku);

  // Termíny zoskupené po podujatiach — organizátor rozmýšľa v predstaveniach,
  // nie v samostatných dátumoch.
  const grouped = useMemo(() => {
    const map = new Map<string, EventDateWithEvent[]>();
    for (const r of rows) {
      const list = map.get(r.event_id) || [];
      list.push(r);
      map.set(r.event_id, list);
    }
    return [...map.entries()];
  }, [rows]);

  const openNew = (eventId?: string) =>
    setEditing({ ...emptyForm, event_id: eventId ?? events[0]?.id ?? "" });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.terminy")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.jedno_podujatie_moze_mat_viac_datumov_kupuju")}
          </p>
        </div>
        <Button
          onClick={() => openNew()}
          disabled={events.length === 0}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.novy_termin")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={when} onValueChange={(v) => setWhen(v as typeof when)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="upcoming">{t("ui.nadchadzajuce")}</SelectItem>
            <SelectItem value="past">{t("ui.odohrane")}</SelectItem>
            <SelectItem value="all">{t("ui.vsetky")}</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">
          {rows.length !== vsetkyTerminy.length && `${rows.length} z `}
          {vsetkyTerminy.length}{" "}
          {vsetkyTerminy.length === 1
            ? t("ui.termin")
            : vsetkyTerminy.length < 5
              ? t("ui.terminy_8627")
              : t("ui.terminov")}
        </span>
      </div>
      <PanelHladania
        hladaj={search}
        zmenHladaj={setSearch}
        placeholder={t("ui.hladat_podujatie_miesto_alebo_mesto")}
        filtre={[
          {
            kluc: "miesto",
            nazov: "Miesto",
            hodnota: miesto,
            zmen: setMiesto,
            moznosti: moznostiZ(vsetkyTerminy, (d) => d.venue),
          },
          {
            kluc: "mesto",
            nazov: "Mesto",
            hodnota: mesto,
            zmen: setMesto,
            moznosti: moznostiZ(vsetkyTerminy, (d) => d.city),
          },
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: moznostiZ(
              vsetkyTerminy,
              (d) => d.status,
              (v) => STAV_TERMINU_TEXT[v as StavTerminu] ?? v,
            ),
          },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Termín" }}
      />

      {dates.isLoading && (
        <Card className="bg-card/60 border-border/50 p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto size-5 animate-spin" />
        </Card>
      )}

      {!dates.isLoading && grouped.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {vsetkyTerminy.length > 0
            ? t("ui.nic_sa_nenaslo")
            : t("ui.ziadne_terminy_v_tomto_vybere")}
        </Card>
      )}

      {rows.length > 0 && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <VyberVsetky vyber={vyber} /> {t("ui.oznacit_vsetky_terminy_vo_vybere")}
        </label>
      )}

      {grouped.map(([eventId, list]) => (
        <Card key={eventId} className="bg-card/60 border-border/50 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 px-4 py-3">
            <div>
              <div className="font-semibold">
                {list[0].event_title}
                {list[0].event_status === "draft" && (
                  <Badge variant="outline" className="ml-2 text-[10px]">
                    {t("ui.koncept_e18c")}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                {list[0].venue}
                {list[0].city ? `, ${list[0].city}` : ""}
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => openNew(eventId)}>
              <Plus className="size-3.5 mr-1.5" /> {t("ui.pridat_termin")}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="w-8 px-4 py-3">
                    <VyberSkupiny vyber={vyber} ids={list.map((d) => d.id)} />
                  </th>
                  <th className="px-4 py-3 font-medium">{t("ui.termin_0e01")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.stav")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.kapacita")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.predane")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.drzane")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.trzba")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id} className="border-b border-border/30 last:border-0">
                    <td className="px-4 py-3">
                      <VyberRiadok vyber={vyber} id={d.id} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium">
                        <CalendarClock className="size-3.5 text-muted-foreground" />
                        {formatDate(d.event_date)}
                        <span className="text-muted-foreground">{d.event_time}</span>
                      </div>
                      {d.note && (
                        <div className="text-xs text-muted-foreground mt-0.5">{d.note}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StavTerminuStitok stav={d.status} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {d.total_tickets ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{d.sold}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {d.reserved || "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {d.revenue ? `€${d.revenue.toFixed(2)}` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditing(toForm(d))}>
                          <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                        </Button>
                        {d.sale_type === "seating_map" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            title={t("ui.blokovat_miesta_na_tento_termin")}
                            onClick={() =>
                              setBlokovanie({
                                id: d.id,
                                nazov: `${d.event_title} · ${formatDate(d.event_date)} ${d.event_time}`,
                              })
                            }
                          >
                            <Lock className="size-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          title={t("ui.duplikovat_o_tyzden_neskor")}
                          onClick={() => {
                            const next = new Date(`${d.event_date}T00:00:00`);
                            next.setDate(next.getDate() + 7);
                            const { id: _omit, ...rest } = toForm(d);
                            setEditing({
                              ...rest,
                              status: "on_sale",
                              event_date: next.toISOString().slice(0, 10),
                            });
                          }}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title={
                            d.status === "cancelled"
                              ? t("ui.vratit_do_predaja")
                              : t("ui.zrusit_termin")
                          }
                          onClick={() =>
                            saveMutation.mutate({
                              ...toForm(d),
                              status: d.status === "cancelled" ? "on_sale" : "cancelled",
                            })
                          }
                        >
                          {d.status === "cancelled" ? (
                            <RotateCcw className="size-3.5" />
                          ) : (
                            <Ban className="size-3.5" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (
                              confirm(
                                t("ui.zmazat_termin_x", { event_date: formatDate(d.event_date) }),
                              )
                            ) {
                              deleteMutation.mutate(d.id);
                            }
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
      ))}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(d) => `${d.event_title} — ${formatDate(d.event_date)} ${d.event_time}`}
        onHotovo={() => {
          qc.invalidateQueries({ queryKey: ["event-dates"] });
          qc.invalidateQueries({ queryKey: ["events"] });
        }}
        export={{
          subor: "terminy-podujati",
          stlpce: [
            { nazov: "Podujatie", hodnota: (d) => d.event_title },
            { nazov: "Miesto", hodnota: (d) => [d.venue, d.city].filter(Boolean).join(", ") },
            { nazov: "Dátum", hodnota: (d) => d.event_date },
            { nazov: "Čas", hodnota: (d) => d.event_time },
            { nazov: "Stav", hodnota: (d) => STAV_TERMINU_TEXT[d.status] },
            { nazov: "Kapacita", hodnota: (d) => d.total_tickets },
            { nazov: "Predané", hodnota: (d) => d.sold },
            { nazov: "Držané", hodnota: (d) => d.reserved },
            { nazov: "Tržba", hodnota: (d) => d.revenue },
            { nazov: "Poznámka", hodnota: (d) => d.note },
          ],
        }}
        akcie={[
          {
            id: "obnovit",
            nazov: "Vrátiť do predaja",
            ikona: <RotateCcw className="size-3.5" />,
            spusti: async (d) => {
              await ulozFormular({ ...toForm(d), status: "on_sale" });
            },
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} termínov? Termín s objednávkami ani posledný termín podujatia server nezmaže.`,
            spusti: async (d) => {
              await removeDate({ data: { id: d.id } });
            },
          },
        ]}
      />

      <BlokovanieMiestDialog
        eventDateId={blokovanie?.id ?? null}
        nazov={blokovanie?.nazov ?? ""}
        onClose={() => setBlokovanie(null)}
      />
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_termin") : t("ui.novy_termin")}</DialogTitle>
            <DialogDescription>
              {t("ui.obsadenost_sedadiel_aj_kapacita_sa_pocitaju_")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.podujatie")}</Label>
                <Select
                  value={editing.event_id}
                  onValueChange={(v) => setEditing({ ...editing, event_id: v })}
                  disabled={!!editing.id}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("ui.vyber_podujatie")} />
                  </SelectTrigger>
                  <SelectContent>
                    {events.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.datum_1d71")}</Label>
                <Input
                  type="date"
                  value={editing.event_date}
                  onChange={(e) => setEditing({ ...editing, event_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.cas_bd4e")}</Label>
                <Input
                  type="time"
                  value={editing.event_time}
                  onChange={(e) => setEditing({ ...editing, event_time: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.kapacita_terminu")}</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder={t("ui.ako_podujatie")}
                  value={editing.total_tickets}
                  onChange={(e) => setEditing({ ...editing, total_tickets: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("ui.prazdne_pouzije_sa_kapacita_podujatia")}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.stav")}</Label>
                <Select
                  value={editing.status}
                  onValueChange={(v) => setEditing({ ...editing, status: v as Form["status"] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAVY_TERMINU.map((st) => (
                      <SelectItem key={st} value={st}>
                        {STAV_TERMINU_TEXT[st]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.poznamka")}</Label>
                <Textarea
                  rows={2}
                  placeholder={t("ui.napr_matine_alebo_predstavenie_s_tlmocenim_d")}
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
              onClick={() => editing && saveMutation.mutate(editing)}
              disabled={
                saveMutation.isPending ||
                !editing?.event_id ||
                !editing?.event_date ||
                !editing?.event_time
              }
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
