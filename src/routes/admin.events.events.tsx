import { createFileRoute, Link } from "@tanstack/react-router";
import { viditelnyTermin } from "@/lib/stav-terminu";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import {
  useEvents,
  useUpsertEvent,
  useDeleteEvent,
  toEventInput,
  type EventRecord,
} from "@/hooks/use-events";
import { EventFormDialog } from "@/components/events/EventFormDialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Plus, ExternalLink, QrCode, Loader2, Pencil, Ban, Eye, EyeOff } from "lucide-react";
import { CancelEventDialog } from "@/components/events/CancelEventDialog";
import { useServerFn } from "@tanstack/react-start";
import { renderEventTicketsPdf } from "@/lib/ticket-pdf.functions";
import { downloadBase64 } from "@/lib/download";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";

export const Route = createFileRoute("/admin/events/events")({
  head: () => ({ meta: [{ title: "Podujatia · eticketo.eu Admin" }] }),
  component: Page,
});

/**
 * Filter zoznamu podľa stavu (pripomienka Lenky, 17. 11.: „hneď mi ukáž
 * aktívne podujatia"). Aktívne = zverejnené s budúcim termínom v predaji;
 * odohrané = zverejnené, ale bez budúceho termínu. Deň je slovenský.
 */
type FilterStavu = "aktivne" | "koncepty" | "odohrane" | "zrusene" | "vsetky";
const FILTRE: { id: FilterStavu; nazov: string }[] = [
  { id: "aktivne", nazov: "Aktívne" },
  { id: "koncepty", nazov: "Koncepty" },
  { id: "odohrane", nazov: "Odohrané" },
  { id: "zrusene", nazov: "Zrušené" },
  { id: "vsetky", nazov: "Všetky" },
];
const dnesBa = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
function stavPodujatia(e: EventRecord, dnes: string): Exclude<FilterStavu, "vsetky"> {
  if (e.status === "cancelled") return "zrusene";
  if (e.status !== "published") return "koncepty";
  const buduci = (e.dates ?? []).some((d) => viditelnyTermin(d.status) && d.event_date >= dnes);
  return buduci ? "aktivne" : "odohrane";
}

const idRiadku = (e: EventRecord) => e.id;

const STAV: Record<string, string> = {
  published: "Publikované",
  cancelled: "Zrušené",
  draft: "Koncept",
};

function Page() {
  // Admin vidí všetky podujatia vrátane konceptov (vynucuje to server podľa roly).
  const { data: vsetky = [] } = useEvents({ scope: "all" });
  const [filter, setFilter] = useState<FilterStavu>("aktivne");
  const [hladaj, setHladaj] = useState("");
  const [organizator, setOrganizator] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const dnes = dnesBa();
  const pocty = useMemo(() => {
    const p: Record<FilterStavu, number> = {
      aktivne: 0,
      koncepty: 0,
      odohrane: 0,
      zrusene: 0,
      vsetky: vsetky.length,
    };
    for (const e of vsetky) p[stavPodujatia(e, dnes)]++;
    return p;
  }, [vsetky, dnes]);
  const organizatori = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of vsetky) {
      if (e.organizer_id && !m.has(e.organizer_id))
        m.set(e.organizer_id, e.organizer_name || e.organizer_id.slice(0, 8));
    }
    return [...m]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "sk"));
  }, [vsetky]);
  const events = useMemo(
    () =>
      vsetky.filter(
        (e) =>
          (filter === "vsetky" || stavPodujatia(e, dnes) === filter) &&
          (organizator === VSETKO || e.organizer_id === organizator) &&
          // Dátum sedí, keď do rozsahu padne hlavný dátum alebo ktorýkoľvek termín.
          (vRozsahuDatumov(e.event_date, od, po) ||
            (e.dates ?? []).some((d) => vRozsahuDatumov(d.event_date, od, po))) &&
          sedi(hladaj, [e.title, e.venue, e.city, e.category, e.organizer_name]),
      ),
    [vsetky, filter, hladaj, dnes, organizator, od, po],
  );
  const upsert = useUpsertEvent();
  const del = useDeleteEvent();
  // `event: null` = zakladá sa nové podujatie.
  const [dialog, setDialog] = useState<{ open: boolean; event: EventRecord | null }>({
    open: false,
    event: null,
  });
  const [qrLoading, setQrLoading] = useState<string | null>(null);
  const [zrusit, setZrusit] = useState<EventRecord | null>(null);
  const renderPdf = useServerFn(renderEventTicketsPdf);
  const vyber = useVyber(events, idRiadku);

  const downloadQrs = async (e: EventRecord) => {
    setQrLoading(e.id);
    try {
      // Server overí vlastníctvo podujatia a vráti hotové PDF — QR kódy
      // ani údaje kupujúcich sa tak nedostanú k nepovolanému.
      const res = await renderPdf({ data: { event_id: e.id } });
      downloadBase64(res.filename, res.base64);
      toast.success("PDF s vstupenkami stiahnuté.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Nepodarilo sa vygenerovať PDF.");
    } finally {
      setQrLoading(null);
    }
  };

  const setStatus = async (e: EventRecord, status: "draft" | "published") => {
    try {
      await upsert.mutateAsync(toEventInput(e, { status }));
      toast.success(status === "published" ? "Publikované" : "Stiahnuté ako koncept");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Zmena stavu zlyhala");
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Naozaj zmazať podujatie?")) return;
    try {
      await del.mutateAsync(id);
      toast.success("Zmazané");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Zmazanie zlyhalo");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Podujatia</h1>
          <p className="text-muted-foreground mt-1">Všetky podujatia v systéme.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => setDialog({ open: true, event: null })}
            className="gap-1.5 bg-gradient-flame text-primary-foreground"
          >
            <Plus className="size-4" /> Pridať podujatie
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-full border border-border/50 bg-card/60 p-1">
          {FILTRE.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3 py-1 text-sm transition ${
                filter === f.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.nazov} <span className="tabular-nums opacity-70">{pocty[f.id]}</span>
            </button>
          ))}
        </div>
        <PanelHladania
          hladaj={hladaj}
          zmenHladaj={setHladaj}
          placeholder="Hľadať názov, miesto, mesto, organizátora…"
          filtre={[
            {
              kluc: "organizator",
              nazov: "Organizátor",
              hodnota: organizator,
              zmen: setOrganizator,
              moznosti: organizatori,
            },
          ]}
          datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Termín" }}
          pocet={events.length}
          spolu={vsetky.length}
        />
      </div>

      {events.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <div className="font-semibold">
            {vsetky.length === 0 ? "Žiadne podujatia" : "Filtru nevyhovuje žiadne podujatie"}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {vsetky.length === 0
              ? "Použi tlačidlo „Pridať podujatie“."
              : "Skús iný stav alebo vymaž hľadaný text."}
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
                <th className="text-left p-3">Názov</th>
                <th className="text-left p-3">Kategória</th>
                <th className="text-left p-3">Dátum</th>
                <th className="text-left p-3">Typ</th>
                <th className="text-left p-3">Stav</th>
                <th className="text-right p-3">Akcie</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-border/20 hover:bg-muted/10">
                  <td className="p-3">
                    <VyberRiadok vyber={vyber} id={e.id} />
                  </td>
                  <td className="p-3 font-medium">{e.title}</td>
                  <td className="p-3 text-muted-foreground">{e.category}</td>
                  <td className="p-3 text-muted-foreground">
                    {e.event_date} · {e.event_time}
                    {e.dates && e.dates.length > 1 && (
                      <Link
                        to="/admin/events/dates"
                        className="ml-2 text-primary hover:underline whitespace-nowrap"
                      >
                        +{e.dates.length - 1} ďalších
                      </Link>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {e.sale_type === "seating_map"
                      ? "Mapa sedenia"
                      : e.sale_type === "seating"
                        ? "Sedenie"
                        : e.sale_type === "standing"
                          ? "Státie"
                          : "—"}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        e.status === "published"
                          ? "bg-primary/15 text-primary border-primary/30"
                          : e.status === "cancelled"
                            ? "bg-destructive/15 text-destructive border-destructive/30"
                            : "bg-muted text-muted-foreground border-border/50"
                      }`}
                    >
                      {e.status === "published"
                        ? "Publikované"
                        : e.status === "cancelled"
                          ? "Zrušené"
                          : "Koncept"}
                    </span>
                  </td>
                  <td className="p-3 text-right space-x-1">
                    <Link to="/events/$id" params={{ id: e.id }} target="_blank">
                      <Button size="sm" variant="ghost" className="gap-1">
                        <ExternalLink className="size-3.5" />
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => downloadQrs(e)}
                      disabled={qrLoading === e.id}
                      title="Stiahnuť QR kódy predaných lístkov (PDF)"
                    >
                      {qrLoading === e.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <QrCode className="size-3.5" />
                      )}
                      QR lístky
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => setDialog({ open: true, event: e })}
                    >
                      <Pencil className="size-3.5" /> Upraviť
                    </Button>
                    {e.status === "draft" ? (
                      <Button size="sm" variant="outline" onClick={() => setStatus(e, "published")}>
                        Publikovať
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setStatus(e, "draft")}>
                        Stiahnuť
                      </Button>
                    )}
                    {e.status !== "cancelled" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-amber-500 hover:text-amber-500"
                        onClick={() => setZrusit(e)}
                      >
                        <Ban className="size-3.5 mr-1" /> Zrušiť
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => remove(e.id)}
                    >
                      Zmazať
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Hromadné akcie. Zrušenie podujatia s vracaním peňazí sa hromadne
          zámerne nerobí — každé treba posúdiť zvlášť (CancelEventDialog). */}
      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(e) => e.title}
        export={{
          subor: "podujatia",
          stlpce: [
            { nazov: "Názov", hodnota: (e) => e.title },
            { nazov: "Kategória", hodnota: (e) => e.category },
            { nazov: "Dátum", hodnota: (e) => e.event_date },
            { nazov: "Čas", hodnota: (e) => e.event_time },
            { nazov: "Termínov", hodnota: (e) => e.dates?.length ?? 1 },
            { nazov: "Miesto", hodnota: (e) => e.venue },
            { nazov: "Mesto", hodnota: (e) => e.city },
            { nazov: "Stav", hodnota: (e) => STAV[e.status] ?? e.status },
            { nazov: "Typ predaja", hodnota: (e) => e.sale_type },
            { nazov: "ID", hodnota: (e) => e.id },
          ],
        }}
        akcie={[
          {
            id: "zverejnit",
            nazov: "Publikovať",
            ikona: <Eye className="size-3.5" />,
            potvrdenie: (n) =>
              `Publikovať ${n} podujatí? Zrušené podujatia sa preskočia — zrušenie sa takto nevracia.`,
            spusti: async (e) => {
              if (e.status === "cancelled") return "Preskočené (zrušené podujatie)";
              if (e.status === "published") return "Už bolo publikované";
              await upsert.mutateAsync(toEventInput(e, { status: "published" }));
            },
          },
          {
            id: "koncept",
            nazov: "Stiahnuť do konceptu",
            ikona: <EyeOff className="size-3.5" />,
            potvrdenie: (n) =>
              `Stiahnuť ${n} podujatí z predaja do konceptu? Zmiznú z katalógu, vydané vstupenky ostávajú platné.`,
            spusti: async (e) => {
              if (e.status === "cancelled") return "Preskočené (zrušené podujatie)";
              if (e.status === "draft") return "Už bolo v koncepte";
              await upsert.mutateAsync(toEventInput(e, { status: "draft" }));
            },
          },
        ]}
      />

      <CancelEventDialog event={zrusit} onOpenChange={(o) => !o && setZrusit(null)} />

      <EventFormDialog
        mode="admin"
        open={dialog.open}
        event={dialog.event}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
    </div>
  );
}
