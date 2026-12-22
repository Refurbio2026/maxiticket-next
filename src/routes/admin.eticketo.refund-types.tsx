import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2, RotateCcw } from "lucide-react";
import {
  listRefundReasons,
  upsertRefundReason,
  deleteRefundReason,
  type RefundReasonRecord,
} from "@/lib/refund-reasons.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/refund-types")({
  head: () => ({ meta: [{ title: "Typy refundácií · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  code: string;
  name: string;
  description: string;
  requires_note: boolean;
  organizer_fault: boolean;
  active: boolean;
  sort_order: string;
};

const emptyForm: Form = {
  code: "",
  name: "",
  description: "",
  requires_note: false,
  organizer_fault: false,
  active: true,
  sort_order: "100",
};

function toForm(r: RefundReasonRecord): Form {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description ?? "",
    requires_note: r.requires_note,
    organizer_fault: r.organizer_fault,
    active: r.active,
    sort_order: String(r.sort_order),
  };
}

/** Z názvu urobí kód — obsluha ho tak nemusí vymýšľať. */
function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

const idRiadku = (r: RefundReasonRecord) => r.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchReasons = useServerFn(listRefundReasons);
  const saveReason = useServerFn(upsertRefundReason);
  const removeReason = useServerFn(deleteRefundReason);

  const [editing, setEditing] = useState<Form | null>(null);

  const reasons = useQuery({
    queryKey: ["refund-reasons"],
    queryFn: () => fetchReasons({ data: {} }),
  });

  const saveMutation = useMutation({
    mutationFn: (form: Form) =>
      saveReason({
        data: {
          id: form.id,
          code: form.code || slugify(form.name),
          name: form.name,
          description: form.description || null,
          requires_note: form.requires_note,
          organizer_fault: form.organizer_fault,
          active: form.active,
          sort_order: Number(form.sort_order) || 100,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["refund-reasons"] });
      toast.success(t("ui.dovod_ulozeny"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeReason({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["refund-reasons"] });
      toast.success(t("ui.dovod_zmazany"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const rows = reasons.data ?? [];
  const vyber = useVyber(rows, idRiadku);
  // Pošle sa celý záznam, mení sa len `active`.
  const nastavAktivny = async (r: RefundReasonRecord, active: boolean) => {
    await saveReason({
      data: {
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        requires_note: r.requires_note,
        organizer_fault: r.organizer_fault,
        active,
        sort_order: r.sort_order,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.typy_refundacii")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.ciselnik_dovodov_z_ktoreho_sa_vybera_pri_vra")}
          </p>
        </div>
        <Button
          onClick={() => setEditing({ ...emptyForm })}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.novy_dovod")}
        </Button>
      </div>

      {reasons.isLoading && (
        <Card className="bg-card/60 border-border/50 p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto size-5 animate-spin" />
        </Card>
      )}

      {!reasons.isLoading && rows.length === 0 && (
        <Card className="bg-card/60 border-dashed p-10 text-center text-muted-foreground">
          {t("ui.ciselnik_je_prazdny")}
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
                  <th className="px-4 py-3 font-medium">{t("ui.dovod")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.kod")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("ui.pouzite")}</th>
                  <th className="px-4 py-3 font-medium">{t("ui.stav")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/30 last:border-0">
                    <td className="px-4 py-3">
                      <VyberRiadok vyber={vyber} id={r.id} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">
                        {r.name}
                        {r.requires_note && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            {t("ui.vyzaduje_poznamku")}
                          </Badge>
                        )}
                      </div>
                      {r.description && (
                        <div className="text-xs text-muted-foreground mt-0.5">{r.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{r.code}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.used_count || "—"}</td>
                    <td className="px-4 py-3">
                      {r.active ? (
                        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-0 text-[10px]">
                          {t("ui.v_ponuke")}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          {t("ui.skryty")}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditing(toForm(r))}>
                          <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title={r.active ? t("ui.skryt_z_ponuky") : t("ui.vratit_do_ponuky")}
                          onClick={() => saveMutation.mutate({ ...toForm(r), active: !r.active })}
                        >
                          <RotateCcw className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={r.used_count > 0}
                          title={
                            r.used_count > 0
                              ? t("ui.dovod_sa_uz_pouzil_radsej_ho_skry_nech_ostan")
                              : t("ui.zmazat")
                          }
                          onClick={() => {
                            if (confirm(t("ui.zmazat_dovod_x", { name: r.name })))
                              deleteMutation.mutate(r.id);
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
      )}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(r) => r.name}
        onHotovo={() => qc.invalidateQueries({ queryKey: ["refund-reasons"] })}
        export={{
          subor: "dovody-refundacie",
          stlpce: [
            { nazov: "Dôvod", hodnota: (r) => r.name },
            { nazov: "Kód", hodnota: (r) => r.code },
            { nazov: "Popis", hodnota: (r) => r.description },
            { nazov: "Vyžaduje poznámku", hodnota: (r) => (r.requires_note ? "áno" : "nie") },
            { nazov: "Použité", hodnota: (r) => r.used_count },
            { nazov: "V ponuke", hodnota: (r) => (r.active ? "áno" : "nie") },
          ],
        }}
        akcie={[
          {
            id: "skryt",
            nazov: "Skryť z ponuky",
            ikona: <EyeOff className="size-3.5" />,
            spusti: (r) => nastavAktivny(r, false),
          },
          {
            id: "zobrazit",
            nazov: "Vrátiť do ponuky",
            ikona: <Eye className="size-3.5" />,
            spusti: (r) => nastavAktivny(r, true),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} dôvodov? Dôvody, ktoré sa už použili, sa nezmažú — tie radšej skry, nech ostanú v histórii.`,
            spusti: async (r) => {
              // Rovnaké pravidlo ako tlačidlo v riadku: použitý dôvod sa nemaže.
              if (r.used_count > 0) {
                throw new Error("dôvod sa už použil — radšej ho skry, nech ostane v histórii");
              }
              await removeReason({ data: { id: r.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? t("ui.upravit_dovod") : t("ui.novy_dovod")}</DialogTitle>
            <DialogDescription>
              {t("ui.nazov_uvidi_obsluha_v_refundacnom_dialogu_a_")}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.nazov")}</Label>
                <Input
                  placeholder={t("ui.zrusene_podujatie")}
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      name: e.target.value,
                      // Kód dopĺňame len pri novom dôvode — meniť ho pri existujúcom
                      // by rozbilo väzbu na už zapísané refundácie.
                      code: editing.id ? editing.code : slugify(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.kod")}</Label>
                <Input
                  className="font-mono"
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.poradie_v_zozname")}</Label>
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
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Switch
                  checked={editing.requires_note}
                  onCheckedChange={(v) => setEditing({ ...editing, requires_note: v })}
                />
                {t("ui.vyzaduje_doplnujucu_poznamku")}
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Switch
                  checked={editing.active}
                  onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                />
                {t("ui.ponukat_pri_refundacii")}
              </label>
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
