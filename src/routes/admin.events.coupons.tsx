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
import { Loader2, Pencil, Plus, Trash2, Ban, RotateCcw, Tag, Users } from "lucide-react";
import {
  listCoupons,
  upsertCoupon,
  deleteCoupon,
  listCouponRedemptions,
  type CouponRecord,
} from "@/lib/coupons.functions";
import { useEvents } from "@/hooks/use-events";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/events/coupons")({
  head: () => ({ meta: [{ title: "Zľavové kupóny · eticketo.eu Admin" }] }),
  component: Page,
});

const ALL_EVENTS = "__all__";

type Form = {
  id?: string;
  code: string;
  event_id: string;
  discount_type: "percent" | "amount" | "bundle";
  discount_value: string;
  /** Kupón „N + M zdarma“. */
  bundle_size: string;
  bundle_free: string;
  max_uses: string;
  max_uses_per_email: string;
  min_order_amount: string;
  valid_from: string;
  valid_until: string;
  status: "active" | "paused";
  note: string;
};

const emptyForm: Form = {
  code: "",
  event_id: ALL_EVENTS,
  discount_type: "percent",
  discount_value: "10",
  bundle_size: "3",
  bundle_free: "1",
  max_uses: "",
  max_uses_per_email: "1",
  min_order_amount: "",
  valid_from: "",
  valid_until: "",
  status: "active",
  note: "",
};

function toForm(c: CouponRecord): Form {
  return {
    id: c.id,
    code: c.code,
    event_id: c.event_id ?? ALL_EVENTS,
    discount_type: c.discount_type,
    discount_value: String(c.discount_value),
    bundle_size: String(c.bundle_size ?? 3),
    bundle_free: String(c.bundle_free ?? 1),
    max_uses: c.max_uses ? String(c.max_uses) : "",
    max_uses_per_email: c.max_uses_per_email ? String(c.max_uses_per_email) : "",
    min_order_amount: c.min_order_amount ? String(c.min_order_amount) : "",
    valid_from: c.valid_from ?? "",
    valid_until: c.valid_until ?? "",
    status: c.status,
    note: c.note ?? "",
  };
}

function formatValue(c: CouponRecord) {
  if (c.discount_type === "percent") return `−${c.discount_value} %`;
  if (c.discount_type === "bundle") return `${c.bundle_size} ks → ${c.bundle_free} zdarma`;
  // Darčekový poukaz sa míňa po častiach — rozhoduje zostatok, nie nominál.
  if (c.remaining_amount !== null) {
    return `€${c.remaining_amount.toFixed(2)} z €${c.discount_value.toFixed(2)}`;
  }
  return `−€${c.discount_value.toFixed(2)}`;
}

/** Kupón môže byť platný, no už neupotrebiteľný — to treba vidieť na prvý pohľad. */
function usability(c: CouponRecord): { label: string; tone: "ok" | "warn" | "off" } {
  if (c.status === "paused") return { label: "pozastavený", tone: "off" };
  const today = new Date().toISOString().slice(0, 10);
  if (c.valid_until && c.valid_until < today) return { label: "po platnosti", tone: "off" };
  if (c.valid_from && c.valid_from > today) return { label: "ešte neplatí", tone: "warn" };
  if (c.remaining_amount !== null) {
    if (c.remaining_amount <= 0) return { label: "vyčerpaný", tone: "off" };
  } else if (c.max_uses && c.used_count >= c.max_uses) {
    return { label: "vyčerpaný", tone: "off" };
  }
  return { label: "aktívny", tone: "ok" };
}

const idRiadku = (c: CouponRecord) => c.id;

/** Hodnota filtra „Platí na“ pre kupón bez konkrétneho podujatia. */
const BEZ_PODUJATIA = "__bez_podujatia__";
const STAVY_KUPONU = ["aktívny", "ešte neplatí", "po platnosti", "vyčerpaný", "pozastavený"];

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchCoupons = useServerFn(listCoupons);
  const saveCoupon = useServerFn(upsertCoupon);
  const removeCoupon = useServerFn(deleteCoupon);
  const fetchRedemptions = useServerFn(listCouponRedemptions);
  const { data: events = [] } = useEvents({ scope: "mine" });

  const [search, setSearch] = useState("");
  const [podujatie, setPodujatie] = useState(VSETKO);
  const [stav, setStav] = useState(VSETKO);
  const [editing, setEditing] = useState<Form | null>(null);
  const [detail, setDetail] = useState<CouponRecord | null>(null);

  const coupons = useQuery({
    queryKey: ["coupons"],
    queryFn: () => fetchCoupons({ data: undefined as never }),
  });

  const redemptions = useQuery({
    queryKey: ["coupon-redemptions", detail?.id],
    queryFn: () => fetchRedemptions({ data: { coupon_id: detail!.id } }),
    enabled: !!detail,
  });

  // Jedno miesto, kde sa formulár mení na vstup servera — používa ho úprava,
  // tlačidlo pozastaviť v riadku aj hromadná zmena stavu.
  const ulozFormular = (form: Form) =>
    saveCoupon({
      data: {
        id: form.id,
        code: form.code,
        event_id: form.event_id === ALL_EVENTS ? null : form.event_id,
        discount_type: form.discount_type,
        discount_value:
          form.discount_type === "bundle" ? undefined : Number(form.discount_value) || 0,
        bundle_size: form.discount_type === "bundle" ? Number(form.bundle_size) || null : null,
        bundle_free: form.discount_type === "bundle" ? Number(form.bundle_free) || null : null,
        max_uses: form.max_uses ? Number(form.max_uses) : null,
        max_uses_per_email: form.max_uses_per_email ? Number(form.max_uses_per_email) : null,
        min_order_amount: form.min_order_amount ? Number(form.min_order_amount) : 0,
        valid_from: form.valid_from || null,
        valid_until: form.valid_until || null,
        status: form.status,
        note: form.note || null,
      },
    });

  const saveMutation = useMutation({
    mutationFn: ulozFormular,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coupons"] });
      toast.success(t("ui.kupon_ulozeny"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeCoupon({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coupons"] });
      toast.success(t("ui.kupon_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => coupons.data ?? [], [coupons.data]);
  const podujatiaKuponov = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of vsetky) if (c.event_id) m.set(c.event_id, c.event_title || c.event_id);
    const v = [...m]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "sk"));
    if (vsetky.some((c) => !c.event_id))
      v.unshift({ value: BEZ_PODUJATIA, label: t("ui.vsetky_podujatia_cely_katalog") });
    return v;
  }, [vsetky]);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (c) =>
          (podujatie === VSETKO ||
            (podujatie === BEZ_PODUJATIA ? !c.event_id : c.event_id === podujatie)) &&
          (stav === VSETKO || usability(c).label === stav) &&
          sedi(search, [c.code, c.event_title, c.note]),
      ),
    [vsetky, search, podujatie, stav],
  );
  const vyber = useVyber(rows, idRiadku);

  const totals = useMemo(
    () => ({
      used: rows.reduce((s, c) => s + c.used_count, 0),
      money: rows.reduce((s, c) => s + c.discount_total, 0),
    }),
    [rows],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.zlavove_kupony")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.kod_zada_kupujuci_v_pokladni_webu_alebo_pokl")}
          </p>
        </div>
        <Button
          onClick={() => setEditing({ ...emptyForm })}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.novy_kupon")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <PanelHladania
          hladaj={search}
          zmenHladaj={setSearch}
          placeholder={t("ui.hladat_kod_podujatie_alebo_poznamku")}
          filtre={[
            {
              kluc: "podujatie",
              nazov: "Platí na",
              hodnota: podujatie,
              zmen: setPodujatie,
              moznosti: podujatiaKuponov,
            },
            {
              kluc: "stav",
              nazov: "Stav",
              hodnota: stav,
              zmen: setStav,
              moznosti: STAVY_KUPONU.map((x) => ({ value: x, label: x })),
            },
          ]}
        />
        <span className="text-sm text-muted-foreground">
          {rows.length}{" "}
          {rows.length === 1 ? t("ui.kupon") : rows.length < 5 ? t("ui.kupony") : t("ui.kuponov")}{" "}
          {t("ui.uplatnene_x_rozdane_x", { used: totals.used, p3: totals.money.toFixed(2) })}
        </span>
      </div>

      {coupons.isLoading && (
        <Card className="bg-card/60 border-border/50 p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto size-5 animate-spin" />
        </Card>
      )}

      {!coupons.isLoading && vsetky.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {t("ui.zatial_ziadne_kupony_zaloz_prvy_napriklad_10")}
        </Card>
      )}

      {!coupons.isLoading && vsetky.length > 0 && rows.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {t("ui.nic_sa_nenaslo")}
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
                  <th className="px-4 py-3 font-medium">{t("ui.kod")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.plati_na")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.zlava")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.platnost")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.pouzite")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.rozdane")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.stav")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const state = usability(c);
                  return (
                    <tr key={c.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-3">
                        <VyberRiadok vyber={vyber} id={c.id} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-mono font-semibold">
                          <Tag className="size-3.5 text-muted-foreground" />
                          {c.code}
                        </div>
                        {c.note && (
                          <div className="text-xs text-muted-foreground mt-0.5">{c.note}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {c.event_title ?? (
                          <span className="text-muted-foreground">
                            {c.organizer_id ? t("ui.vsetky_svoje_podujatia") : t("ui.cely_katalog")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatValue(c)}
                        {c.min_order_amount > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            {t("ui.od_x", { p1: c.min_order_amount.toFixed(2) })}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {c.valid_from || c.valid_until
                          ? `${c.valid_from ?? "…"} → ${c.valid_until ?? "…"}`
                          : t("ui.bez_obmedzenia")}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {c.used_count}
                        {c.max_uses ? (
                          <span className="text-muted-foreground"> / {c.max_uses}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {c.discount_total ? `€${c.discount_total.toFixed(2)}` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={state.tone === "off" ? "outline" : "default"}
                          className={
                            state.tone === "ok"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-0 text-[10px]"
                              : state.tone === "warn"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-0 text-[10px]"
                                : "text-[10px]"
                          }
                        >
                          {t(state.label)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            title={t("ui.kto_kupon_pouzil")}
                            onClick={() => setDetail(c)}
                            disabled={c.used_count === 0}
                          >
                            <Users className="size-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditing(toForm(c))}>
                            <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title={
                              c.status === "paused" ? t("ui.znovu_spustit") : t("ui.pozastavit")
                            }
                            onClick={() =>
                              saveMutation.mutate({
                                ...toForm(c),
                                status: c.status === "paused" ? "active" : "paused",
                              })
                            }
                          >
                            {c.status === "paused" ? (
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
                              if (confirm(t("ui.zmazat_kupon_x", { code: c.code })))
                                deleteMutation.mutate(c.id);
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
        nazovRiadku={(c) => c.code}
        onHotovo={() => qc.invalidateQueries({ queryKey: ["coupons"] })}
        export={{
          subor: "kupony",
          stlpce: [
            { nazov: "Kód", hodnota: (c) => c.code },
            { nazov: "Organizátor", hodnota: (c) => c.organizer_name ?? "platforma" },
            { nazov: "Podujatie", hodnota: (c) => c.event_title ?? "všetky" },
            {
              nazov: "Druh",
              hodnota: (c) =>
                c.discount_type === "percent" ? "%" : c.discount_type === "bundle" ? "N + M" : "€",
            },
            { nazov: "Hodnota", hodnota: (c) => formatValue(c) },
            { nazov: "Zostatok", hodnota: (c) => c.remaining_amount },
            { nazov: "Platí od", hodnota: (c) => c.valid_from },
            { nazov: "Platí do", hodnota: (c) => c.valid_until },
            { nazov: "Použité", hodnota: (c) => c.used_count },
            { nazov: "Max. použití", hodnota: (c) => c.max_uses },
            { nazov: "Rozdané €", hodnota: (c) => c.discount_total },
            { nazov: "Stav", hodnota: (c) => usability(c).label },
            { nazov: "Poznámka", hodnota: (c) => c.note },
          ],
        }}
        akcie={[
          {
            id: "pozastavit",
            nazov: "Pozastaviť",
            ikona: <Ban className="size-3.5" />,
            spusti: async (c) => {
              await ulozFormular({ ...toForm(c), status: "paused" });
            },
          },
          {
            id: "spustit",
            nazov: "Znovu spustiť",
            ikona: <RotateCcw className="size-3.5" />,
            spusti: async (c) => {
              await ulozFormular({ ...toForm(c), status: "active" });
            },
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} kupónov? Kupón, ktorý už niekto použil, server nezmaže — taký pozastav.`,
            spusti: async (c) => {
              await removeCoupon({ data: { id: c.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_kupon") : t("ui.novy_kupon")}</DialogTitle>
            <DialogDescription>
              {t("ui.prazdny_limit_znamena_bez_obmedzenia_kod_je_")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("ui.kod")}</Label>
                <Input
                  className="font-mono"
                  placeholder={t("ui.leto25")}
                  value={editing.code}
                  onChange={(e) =>
                    setEditing({ ...editing, code: e.target.value.toUpperCase().trim() })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.plati_na")}</Label>
                <Select
                  value={editing.event_id}
                  onValueChange={(v) => setEditing({ ...editing, event_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_EVENTS}>{t("ui.vsetky_moje_podujatia")}</SelectItem>
                    {events.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.typ_zlavy")}</Label>
                <Select
                  value={editing.discount_type}
                  onValueChange={(v) =>
                    setEditing({ ...editing, discount_type: v as Form["discount_type"] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">{t("ui.percento_z_objednavky")}</SelectItem>
                    <SelectItem value="amount">{t("ui.pevna_suma_v_eurach")}</SelectItem>
                    <SelectItem value="bundle">
                      {t("ui.vstupenky_zdarma_napr_kup_3_zaplatis_2")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {editing.discount_type === "bundle" ? (
                <div className="space-y-2">
                  <Label>{t("ui.za_kazdych_vstupeniek_je_zdarma")}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={2}
                      max={50}
                      value={editing.bundle_size}
                      onChange={(e) => setEditing({ ...editing, bundle_size: e.target.value })}
                      aria-label={t("ui.pocet_vstupeniek_v_baliku")}
                    />
                    <span className="shrink-0 text-sm text-muted-foreground">{t("ui.ks")}</span>
                    <Input
                      type="number"
                      min={1}
                      max={49}
                      value={editing.bundle_free}
                      onChange={(e) => setEditing({ ...editing, bundle_free: e.target.value })}
                      aria-label={t("ui.pocet_vstupeniek_zdarma")}
                    />
                    <span className="shrink-0 text-sm text-muted-foreground">{t("ui.zdarma")}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t("ui.zdarma_su_vzdy_najlacnejsie_vstupenky_v_obje", {
                      N: editing.bundle_size || "N",
                      M: editing.bundle_free || "M",
                    })}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>
                    {editing.discount_type === "percent" ? t("ui.zlava_v") : t("ui.zlava_v_af71")}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editing.discount_value}
                    onChange={(e) => setEditing({ ...editing, discount_value: e.target.value })}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label>{t("ui.celkovy_pocet_pouziti")}</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder={t("ui.bez_limitu")}
                  value={editing.max_uses}
                  onChange={(e) => setEditing({ ...editing, max_uses: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.pouziti_na_jeden_e_mail")}</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder={t("ui.bez_limitu")}
                  value={editing.max_uses_per_email}
                  onChange={(e) => setEditing({ ...editing, max_uses_per_email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.minimalna_suma_objednavky")}</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder={t("ui.bez_minima")}
                  value={editing.min_order_amount}
                  onChange={(e) => setEditing({ ...editing, min_order_amount: e.target.value })}
                />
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
                    <SelectItem value="active">{t("ui.aktivny_df70")}</SelectItem>
                    <SelectItem value="paused">{t("ui.pozastaveny_e18f")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.plati_od")}</Label>
                <Input
                  type="date"
                  value={editing.valid_from}
                  onChange={(e) => setEditing({ ...editing, valid_from: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.plati_do")}</Label>
                <Input
                  type="date"
                  value={editing.valid_until}
                  onChange={(e) => setEditing({ ...editing, valid_until: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.poznamka")}</Label>
                <Textarea
                  rows={2}
                  placeholder={t("ui.napr_kampan_na_facebooku_jun_2026")}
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
                !editing?.code ||
                (editing?.discount_type === "bundle"
                  ? !(
                      Number(editing.bundle_free) > 0 &&
                      Number(editing.bundle_free) < Number(editing.bundle_size)
                    )
                  : !Number(editing?.discount_value ?? 0))
              }
            >
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detail} onOpenChange={(v) => !v && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("ui.pouzitie_kuponu_x", { code: detail?.code })}</DialogTitle>
            <DialogDescription>
              {t("ui.kazdy_riadok_je_jedna_objednavka_na_ktoru_sa")}
            </DialogDescription>
          </DialogHeader>
          {redemptions.isLoading ? (
            <Loader2 className="mx-auto size-5 animate-spin my-6" />
          ) : (redemptions.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {t("ui.kupon_zatial_nikto_nepouzil")}
            </p>
          ) : (
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2 font-medium">{t("ui.kedy")}</th>
                    <th className="py-2 font-medium">{t("ui.e_mail")}</th>
                    <th className="py-2 font-medium text-right">{t("ui.zlava")}</th>
                    <th className="py-2 font-medium text-right">{t("ui.objednavka")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(redemptions.data ?? []).map((r) => (
                    <tr key={r.id} className="border-t border-border/30">
                      <td className="py-2">{new Date(r.created_at).toLocaleString("sk-SK")}</td>
                      <td className="py-2">{r.email ?? "—"}</td>
                      <td className="py-2 text-right tabular-nums">
                        −€{r.discount_amount.toFixed(2)}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {r.order_total !== null ? `€${r.order_total.toFixed(2)}` : "—"}
                        {r.order_status === "refunded" && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            {t("ui.refund")}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
