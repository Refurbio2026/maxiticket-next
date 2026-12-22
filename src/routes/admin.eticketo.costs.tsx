import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import {
  listOrganizerCosts,
  upsertOrganizerCost,
  deleteOrganizerCost,
  type OrganizerCost,
} from "@/lib/organizer-costs.functions";
import { listOrganizerAccounts } from "@/lib/settlements.functions";
import { useEvents } from "@/hooks/use-events";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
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
import { Loader2, Plus, Pencil, Trash2, Wallet, Lock } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import {
  KATEGORIE_NAKLADOV,
  nazovKategorie,
  type KategoriaNakladu,
} from "@/lib/kategorie-nakladov";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/costs")({
  head: () => ({ meta: [{ title: "Náklady organizátorov · eticketo.eu Admin" }] }),
  component: Page,
});

const STATES = [
  { value: "all", label: "Všetky" },
  { value: "open", label: "Nevyúčtované" },
  { value: "settled", label: "Vo vyúčtovaní" },
];

const fmtEur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

type Form = {
  id?: string;
  organizer_id: string;
  event_id: string;
  title: string;
  /** Kľúč kategórie; prázdne = nezaradené. */
  category: string;
  amount: string;
  cost_date: string;
  note: string;
};

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (): Form => ({
  organizer_id: "",
  event_id: "",
  title: "",
  category: "",
  amount: "",
  cost_date: today(),
  note: "",
});

const idRiadku = (c: OrganizerCost) => c.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchCosts = useServerFn(listOrganizerCosts);
  const fetchOrganizers = useServerFn(listOrganizerAccounts);
  const saveCost = useServerFn(upsertOrganizerCost);
  const removeCost = useServerFn(deleteOrganizerCost);

  const [organizer, setOrganizer] = useState("all");
  const [state, setState] = useState("all");
  const [kategoria, setKategoria] = useState("all");
  const [editing, setEditing] = useState<Form | null>(null);

  const costs = useQuery({
    queryKey: ["organizer-costs", organizer, state, kategoria],
    queryFn: () =>
      fetchCosts({
        data: {
          organizer_id: organizer === "all" ? null : organizer,
          state: state as "all" | "open" | "settled",
          category: kategoria === "all" ? null : kategoria,
        },
      }),
  });
  const organizers = useQuery({
    queryKey: ["organizer-accounts"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });
  const { data: events = [] } = useEvents({ scope: "all" });

  // Ponuka podujatí sa zúži na vybraného organizátora — náklad cudzieho
  // podujatia by v jeho vyúčtovaní nedával zmysel.
  const formEvents = useMemo(
    () => events.filter((e) => !editing?.organizer_id || e.organizer_id === editing.organizer_id),
    [events, editing?.organizer_id],
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["organizer-costs"] });
    // Vyúčtovanie odpočítava nevyúčtované náklady, takže sa mení aj náhľad.
    qc.invalidateQueries({ queryKey: ["settlement-preview"] });
  };

  const save = useMutation({
    mutationFn: (f: Form) =>
      saveCost({
        data: {
          id: f.id,
          organizer_id: f.organizer_id,
          event_id: f.event_id || null,
          title: f.title,
          category: (f.category || null) as KategoriaNakladu | null,
          amount: Number(f.amount.replace(",", ".")),
          cost_date: f.cost_date,
          note: f.note || null,
        },
      }),
    onSuccess: (_r, f) => {
      invalidate();
      toast.success(f.id ? t("ui.naklad_upraveny") : t("ui.naklad_pridany"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeCost({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success(t("ui.naklad_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => costs.data?.rows ?? [], [costs.data]);
  const [hladaj, setHladaj] = useState("");
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const rows = useMemo(
    () =>
      vsetky.filter(
        (c) =>
          sedi(hladaj, [
            c.title,
            c.note,
            c.organizer_name,
            c.event_title,
            nazovKategorie(c.category),
            c.amount.toFixed(2),
          ]) && vRozsahuDatumov(c.cost_date, od, po),
      ),
    [vsetky, hladaj, od, po],
  );
  const vyber = useVyber(rows, idRiadku);

  const toForm = (c: OrganizerCost): Form => ({
    id: c.id,
    organizer_id: c.organizer_id,
    event_id: c.event_id ?? "",
    title: c.title,
    category: c.category ?? "",
    amount: c.amount.toFixed(2),
    cost_date: c.cost_date,
    note: c.note ?? "",
  });

  const valid =
    !!editing?.organizer_id &&
    !!editing?.title.trim() &&
    Number(editing?.amount.replace(",", ".")) > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.naklady_organizatorov")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.polozky_ktore_sa_organizatorovi_stahuju_z_vy")}{" "}
            <Link to="/admin/eticketo/protocols" className="text-primary hover:underline">
              {t("ui.vyuctovacom_protokole")}
            </Link>
            .
          </p>
        </div>
        <Button
          className="bg-gradient-flame text-primary-foreground shadow-glow"
          onClick={() => setEditing(emptyForm())}
        >
          <Plus className="size-4 mr-1.5" /> {t("ui.pridat_naklad")}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile label={t("ui.nevyuctovane")} value={fmtEur(costs.data?.open_amount ?? 0)} accent />
        <Tile label={t("ui.uz_vo_vyuctovani")} value={fmtEur(costs.data?.settled_amount ?? 0)} />
        <Tile label={t("ui.poloziek")} value={String(rows.length)} />
      </div>

      <Card className="p-4 bg-card/60 border-border/50">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 max-w-3xl">
          <div className="space-y-1.5">
            <Label className="text-xs">{t("ui.organizator_c9f9")}</Label>
            <Select value={organizer} onValueChange={setOrganizer}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("ui.vsetci_organizatori")}</SelectItem>
                {(organizers.data ?? []).map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.company_name || o.full_name || o.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{t("ui.stav")}</Label>
            <Select value={state} onValueChange={setState}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {t(s.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{t("ui.kategoria_b7e8")}</Label>
            <Select value={kategoria} onValueChange={setKategoria}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("ui.vsetky_kategorie")}</SelectItem>
                {Object.entries(KATEGORIE_NAKLADOV).map(([k, n]) => (
                  <SelectItem key={k} value={k}>
                    {n}
                  </SelectItem>
                ))}
                <SelectItem value="none">{t("ui.nezaradene")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-3">
          <PanelHladania
            hladaj={hladaj}
            zmenHladaj={setHladaj}
            placeholder={t("ui.hladat_polozku_poznamku_organizatora_podujat")}
            datumy={{ od, po, zmenOd: setOd, zmenPo: setPo }}
            pocet={rows.length}
            spolu={vsetky.length}
          />
        </div>
        {/* Súčet podľa kategórií za to, čo je práve vo filtri. */}
        {rows.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {Object.entries(
              rows.reduce<Record<string, number>>((a, c) => {
                const k = c.category ?? "";
                a[k] = (a[k] ?? 0) + c.amount;
                return a;
              }, {}),
            )
              .sort((a, b) => b[1] - a[1])
              .map(([k, suma]) => (
                <span key={k} className="rounded-full border border-border/50 px-2.5 py-1">
                  {nazovKategorie(k || null)}:{" "}
                  <span className="font-semibold tabular-nums">{fmtEur(suma)}</span>
                </span>
              ))}
          </div>
        )}
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {costs.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : vsetky.length === 0 ? (
          <div className="p-12 text-center">
            <Wallet className="mx-auto size-6 text-muted-foreground mb-2" />
            <div className="font-semibold">{t("ui.ziadne_naklady")}</div>
            <p className="text-sm text-muted-foreground mt-1">
              {t("ui.pridaj_polozku_ktora_sa_ma_organizatorovi_st")}
            </p>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("ui.nic_sa_nenaslo")}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border/40">
                <th className="w-8 p-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="text-left p-3">{t("ui.datum_1d71")}</th>
                <th className="text-left p-3">{t("ui.organizator_c9f9")}</th>
                <th className="text-left p-3">{t("ui.polozka")}</th>
                <th className="text-left p-3">{t("ui.kategoria_b7e8")}</th>
                <th className="text-left p-3">{t("ui.podujatie")}</th>
                <th className="text-right p-3">{t("ui.suma")}</th>
                <th className="text-left p-3">{t("ui.stav")}</th>
                <th className="text-right p-3">{t("ui.akcie")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-border/20 hover:bg-muted/10 align-top">
                  <td className="p-3">
                    <VyberRiadok vyber={vyber} id={c.id} />
                  </td>
                  <td className="p-3 whitespace-nowrap text-xs">{c.cost_date}</td>
                  <td className="p-3">{c.organizer_name}</td>
                  <td className="p-3 max-w-[260px]">
                    <div>{c.title}</div>
                    {c.note && (
                      <div className="text-xs text-muted-foreground line-clamp-2">{c.note}</div>
                    )}
                  </td>
                  <td className="p-3 whitespace-nowrap text-xs">
                    {c.category ? (
                      nazovKategorie(c.category)
                    ) : (
                      <span className="text-muted-foreground">{t("ui.nezaradene_dd82")}</span>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground max-w-[200px] truncate">
                    {c.event_title ?? t("ui.vsetky_84b8")}
                  </td>
                  <td className="p-3 text-right font-semibold tabular-nums whitespace-nowrap">
                    {fmtEur(c.amount)}
                  </td>
                  <td className="p-3">
                    {c.settled ? (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <Lock className="size-2.5" /> {t("ui.vo_vyuctovani_7529")}
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]">
                        {t("ui.nevyuctovane_2580")}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap space-x-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={c.settled}
                      onClick={() => setEditing(toForm(c))}
                    >
                      <Pencil className="size-3.5 mr-1" /> {t("ui.upravit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={c.settled}
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm(t("ui.zmazat_naklad_x", { title: c.title })))
                          remove.mutate(c.id);
                      }}
                    >
                      <Trash2 className="size-3.5 mr-1" /> {t("ui.zmazat")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(c) => `${c.title} (${c.organizer_name})`}
        onHotovo={invalidate}
        export={{
          subor: "naklady-organizatorov",
          stlpce: [
            { nazov: "Dátum", hodnota: (c) => c.cost_date },
            { nazov: "Organizátor", hodnota: (c) => c.organizer_name },
            { nazov: "Položka", hodnota: (c) => c.title },
            { nazov: "Kategória", hodnota: (c) => nazovKategorie(c.category) },
            { nazov: "Poznámka", hodnota: (c) => c.note },
            { nazov: "Podujatie", hodnota: (c) => c.event_title ?? "všetky" },
            { nazov: "Suma", hodnota: (c) => c.amount },
            { nazov: "Stav", hodnota: (c) => (c.settled ? "vo vyúčtovaní" : "nevyúčtované") },
          ],
        }}
        akcie={[
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} nákladov? Náklad zahrnutý vo vyúčtovaní server nezmaže — organizátor ho už odsúhlasil.`,
            spusti: async (c) => {
              await removeCost({ data: { id: c.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_naklad") : t("ui.novy_naklad")}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("ui.organizator_c9f9")}</Label>
                <Select
                  value={editing.organizer_id}
                  onValueChange={(v) => setEditing({ ...editing, organizer_id: v, event_id: "" })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("ui.vyber_organizatora")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(organizers.data ?? []).map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.company_name || o.full_name || o.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.polozka")}</Label>
                <Input
                  maxLength={200}
                  placeholder={t("ui.napr_tlac_vstupeniek_500_ks")}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>{t("ui.kategoria_b7e8")}</Label>
                <Select
                  value={editing.category || "none"}
                  onValueChange={(v) => setEditing({ ...editing, category: v === "none" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("ui.nezaradene_aae5")}</SelectItem>
                    {Object.entries(KATEGORIE_NAKLADOV).map(([k, n]) => (
                      <SelectItem key={k} value={k}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("ui.suma_f3a3")}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={editing.amount}
                    onChange={(e) => setEditing({ ...editing, amount: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("ui.datum_1d71")}</Label>
                  <Input
                    type="date"
                    value={editing.cost_date}
                    onChange={(e) => setEditing({ ...editing, cost_date: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("ui.podla_neho_sa_naklad_zaradi_do_obdobia_proto")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.podujatie_nepovinne")}</Label>
                <Select
                  value={editing.event_id || "none"}
                  onValueChange={(v) => setEditing({ ...editing, event_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("ui.nezaradene_k_podujatiu")}</SelectItem>
                    {formEvents.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title} · {e.event_date}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.poznamka")}</Label>
                <Textarea
                  rows={2}
                  maxLength={2000}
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
              onClick={() => editing && save.mutate(editing)}
              disabled={save.isPending || !valid}
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {save.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {editing?.id ? t("ui.ulozit") : t("ui.pridat")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Tile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={`p-5 bg-card/60 ${accent ? "border-primary/40" : "border-border/50"}`}>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-2xl font-bold mt-1 tabular-nums">{value}</div>
    </Card>
  );
}
