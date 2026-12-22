// Pokladníci naprieč organizátormi.
//
// Stránka bola dlho len prehľadom — zakladať pokladníka sa dalo výhradne
// v organizátorskej sekcii, takže admin nemal ako. Teraz si vyberie
// organizátora a zakladá pod ním; server si `organizer_id` overí sám.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  usePosCashiers,
  useUpsertCashier,
  useDeleteCashier,
  type PosCashierRecord,
} from "@/hooks/use-pos";
import type { CashierPermission } from "@/lib/pos.functions";
import { listOrganizers } from "@/lib/events.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KeyRound, Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/pos/cashiers")({
  head: () => ({ meta: [{ title: "Pokladne · Admin" }] }),
  component: AdminPosCashiersPage,
});

const ALL_PERMISSIONS: { key: CashierPermission; label: string }[] = [
  { key: "sale", label: "Predaj vstupeniek" },
  { key: "void", label: "Storno predaja" },
  { key: "open_register", label: "Otvorenie pokladne" },
  { key: "close_register", label: "Uzávierka pokladne" },
  { key: "view_sales", label: "Zobrazenie tržieb" },
];

type FormState = {
  first_name: string;
  last_name: string;
  display_name: string;
  pin: string;
  status: "active" | "inactive";
  permissions: CashierPermission[];
};

const EMPTY_FORM: FormState = {
  first_name: "",
  last_name: "",
  display_name: "",
  pin: "",
  status: "active",
  permissions: ["sale", "open_register", "close_register", "view_sales"],
};

const idRiadku = (c: PosCashierRecord) => c.id;

const NAZVY_OPRAVNENI = (p: string[]) => p.join(", ");

function AdminPosCashiersPage() {
  const { t } = useI18n();
  const fetchOrganizers = useServerFn(listOrganizers);
  // Prázdny výber = prehľad naprieč všetkými; zakladať sa dá až po výbere.
  const [organizerId, setOrganizerId] = useState<string>("");

  const organizers = useQuery({
    queryKey: ["organizers", "options"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });
  const { data: vsetci = [], isLoading } = usePosCashiers(organizerId || undefined);
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState(VSETKO);
  const list = useMemo(
    () =>
      vsetci.filter(
        (c) =>
          (stav === VSETKO || c.status === stav) &&
          sedi(hladaj, [c.display_name, c.first_name, c.last_name, c.organizer_name]),
      ),
    [vsetci, hladaj, stav],
  );
  const saveCashier = useUpsertCashier();
  const removeCashier = useDeleteCashier();

  const vyber = useVyber(list, idRiadku);
  // Celý záznam ako je, mení sa len stav — rovnako ako tlačidlo v riadku.
  const nastavStav = async (c: PosCashierRecord, status: "active" | "inactive") => {
    await saveCashier.mutateAsync({
      id: c.id,
      organizer_id: c.organizer_id,
      first_name: c.first_name,
      last_name: c.last_name,
      display_name: c.display_name,
      status,
      permissions: c.permissions,
    });
  };

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PosCashierRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [resetFor, setResetFor] = useState<PosCashierRecord | null>(null);
  const [newPin, setNewPin] = useState("");

  const startCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  };

  const startEdit = (c: PosCashierRecord) => {
    setEditing(c);
    setForm({
      first_name: c.first_name,
      last_name: c.last_name,
      display_name: c.display_name,
      pin: "",
      status: c.status,
      permissions: c.permissions,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.first_name || !form.last_name) return toast.error(t("ui.vypln_meno_aj_priezvisko"));
    if (!form.display_name) return toast.error(t("ui.vypln_zobrazovane_meno"));
    if (!editing && form.pin.length < 4) return toast.error(t("ui.pin_musi_mat_aspon_4_cislice"));
    if (editing && form.pin && form.pin.length < 4)
      return toast.error(t("ui.novy_pin_musi_mat_aspon_4_cislice"));
    if (form.permissions.length === 0) return toast.error(t("ui.vyber_aspon_jedno_opravnenie"));

    try {
      await saveCashier.mutateAsync({
        id: editing?.id,
        // Pri úprave sa držíme vlastníka pokladníka, nie práve vybraného filtra.
        organizer_id: editing ? editing.organizer_id : organizerId,
        first_name: form.first_name,
        last_name: form.last_name,
        display_name: form.display_name,
        pin: form.pin || undefined,
        status: form.status,
        permissions: form.permissions,
      });
      toast.success(editing ? t("ui.pokladnik_upraveny") : t("ui.pokladnik_zalozeny"));
      setOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo"));
    }
  };

  const submitReset = async () => {
    if (!resetFor) return;
    if (newPin.length < 4) return toast.error(t("ui.pin_musi_mat_aspon_4_cislice"));
    try {
      await saveCashier.mutateAsync({
        id: resetFor.id,
        organizer_id: resetFor.organizer_id,
        first_name: resetFor.first_name,
        last_name: resetFor.last_name,
        display_name: resetFor.display_name,
        pin: newPin,
        status: resetFor.status,
        permissions: resetFor.permissions,
      });
      toast.success(t("ui.pin_zmeneny"));
      setResetFor(null);
      setNewPin("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.zmena_pin_u_zlyhala"));
    }
  };

  const toggleStatus = async (c: PosCashierRecord) => {
    const next: "active" | "inactive" = c.status === "active" ? "inactive" : "active";
    try {
      await saveCashier.mutateAsync({
        id: c.id,
        organizer_id: c.organizer_id,
        first_name: c.first_name,
        last_name: c.last_name,
        display_name: c.display_name,
        status: next,
        permissions: c.permissions,
      });
      toast.success(
        next === "active" ? t("ui.pokladnik_aktivovany") : t("ui.pokladnik_deaktivovany"),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.zmena_stavu_zlyhala"));
    }
  };

  const remove = async (c: PosCashierRecord) => {
    if (!confirm(t("ui.naozaj_zmazat_pokladnika_x", { display_name: c.display_name }))) return;
    try {
      const res = await removeCashier.mutateAsync(c.id);
      // Pokladníka s históriou nemažeme — doklad musí vedieť, kto ho vystavil.
      toast.success(res.deactivated ? t("ui.pokladnik_deaktivovany") : t("ui.pokladnik_zmazany"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo"));
    }
  };

  const togglePerm = (k: CashierPermission) =>
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(k)
        ? f.permissions.filter((p) => p !== k)
        : [...f.permissions, k],
    }));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold">{t("ui.pokladne")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("ui.pokladnici_napriec_organizatormi_zakladat_sa")}
          </p>
        </div>
        <Button
          onClick={startCreate}
          disabled={!organizerId}
          title={organizerId ? undefined : t("ui.najprv_vyber_organizatora")}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <Plus className="size-4 mr-2" /> {t("ui.novy_pokladnik")}
        </Button>
      </div>

      <Card className="p-5 bg-card/60 border-border/50">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">
          {t("ui.organizator_c9f9")}
        </Label>
        <select
          value={organizerId}
          onChange={(e) => setOrganizerId(e.target.value)}
          className="w-full md:w-96 h-10 rounded-md bg-background border border-border/50 px-3 text-sm"
        >
          <option value="">{t("ui.vsetci_organizatori_5912")}</option>
          {(organizers.data ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.full_name}
              {o.email ? ` (${o.email})` : ""}
            </option>
          ))}
        </select>
      </Card>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_meno_pokladnika")}
        filtre={[
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: [
              { value: "active", label: t("ui.aktivny_df70") },
              { value: "inactive", label: t("ui.neaktivny_a8d2") },
            ],
          },
        ]}
        pocet={list.length}
        spolu={vsetci.length}
      />

      <Card className="p-5 bg-card/60 border-border/50">
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : vsetci.length > 0 && list.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{t("ui.nic_sa_nenaslo")}</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            {organizerId
              ? t("ui.tento_organizator_zatial_nema_pokladnikov")
              : t("ui.ziadni_pokladnici")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b border-border/50">
                <tr>
                  <th className="w-8 py-2 pr-2">
                    <VyberVsetky vyber={vyber} />
                  </th>
                  <th className="text-left py-2">{t("ui.meno")}</th>
                  <th className="text-left">{t("ui.organizator_c9f9")}</th>
                  <th className="text-left">{t("ui.stav")}</th>
                  <th className="text-left">{t("ui.smena")}</th>
                  <th className="text-left">{t("ui.opravnenia")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="border-b border-border/30">
                    <td className="py-2 pr-2">
                      <VyberRiadok vyber={vyber} id={c.id} />
                    </td>
                    <td className="py-2 font-medium">
                      {c.display_name}
                      <div className="text-xs text-muted-foreground font-normal">
                        {c.first_name} {c.last_name}
                      </div>
                    </td>
                    <td className="text-xs text-muted-foreground">
                      {c.organizer_name || c.organizer_id}
                    </td>
                    <td>
                      {c.status === "active" ? (
                        <Badge>{t("ui.aktivny_df70")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("ui.neaktivny_a8d2")}</Badge>
                      )}
                    </td>
                    <td className="text-xs">
                      {c.open_session_id ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {t("ui.otvorena")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{t("ui.zavreta")}</span>
                      )}
                    </td>
                    <td className="text-xs text-muted-foreground">
                      {t("ui.x_opravneni", { length: c.permissions.length })}
                    </td>
                    <td>
                      <div className="flex gap-1 justify-end">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title={t("ui.zmenit_pin")}
                          onClick={() => {
                            setResetFor(c);
                            setNewPin("");
                          }}
                        >
                          <KeyRound className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title={c.status === "active" ? t("ui.deaktivovat") : t("ui.aktivovat")}
                          onClick={() => toggleStatus(c)}
                        >
                          <Power
                            className={`size-3.5 ${c.status === "active" ? "text-primary" : "text-muted-foreground"}`}
                          />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title={t("ui.upravit")}
                          onClick={() => startEdit(c)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 text-destructive"
                          title={t("ui.zmazat")}
                          onClick={() => remove(c)}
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
        )}
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(c) => c.display_name}
        export={{
          subor: "pokladnici",
          stlpce: [
            { nazov: "Zobrazované meno", hodnota: (c) => c.display_name },
            { nazov: "Meno", hodnota: (c) => c.first_name },
            { nazov: "Priezvisko", hodnota: (c) => c.last_name },
            { nazov: "Organizátor", hodnota: (c) => c.organizer_name || c.organizer_id },
            { nazov: "Stav", hodnota: (c) => (c.status === "active" ? "aktívny" : "neaktívny") },
            { nazov: "Otvorená smena", hodnota: (c) => (c.open_session_id ? "áno" : "nie") },
            { nazov: "Oprávnenia", hodnota: (c) => NAZVY_OPRAVNENI(c.permissions) },
          ],
        }}
        akcie={[
          {
            id: "deaktivovat",
            nazov: "Deaktivovať",
            ikona: <Power className="size-3.5" />,
            spusti: (c) => nastavStav(c, "inactive"),
          },
          {
            id: "aktivovat",
            nazov: "Aktivovať",
            ikona: <Power className="size-3.5" />,
            spusti: (c) => nastavStav(c, "active"),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} pokladníkov? Pokladníka, ktorý už predával, server nezmaže, len deaktivuje — doklad musí vedieť, kto ho vystavil.`,
            spusti: async (c) => {
              const r = await removeCashier.mutateAsync(c.id);
              return r.deactivated ? "Deaktivovaní namiesto zmazania (majú predaje)" : undefined;
            },
          },
        ]}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? t("ui.uprava_pokladnika") : t("ui.novy_pokladnik")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("ui.meno")}</Label>
                <Input
                  value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ui.priezvisko")}</Label>
                <Input
                  value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>{t("ui.zobrazovane_meno")}</Label>
              <Input
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                placeholder={t("ui.zuzka_p")}
              />
            </div>
            <div>
              <Label>{editing ? t("ui.novy_pin_nepovinne") : t("ui.pin_kod")}</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={form.pin}
                onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                {t("ui.4_az_8_cislic_pin_hashuje_server_do_prehliad")}
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
              <div>
                <Label className="cursor-pointer">{t("ui.aktivny_df70")}</Label>
                <p className="text-[11px] text-muted-foreground">
                  {t("ui.neaktivny_pokladnik_sa_na_pokladni_neprihlas")}
                </p>
              </div>
              <Switch
                checked={form.status === "active"}
                onCheckedChange={(v) => setForm({ ...form, status: v ? "active" : "inactive" })}
              />
            </div>
            <div>
              <Label>{t("ui.opravnenia")}</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {ALL_PERMISSIONS.map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-md border border-border/50 px-3 py-2 cursor-pointer hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={form.permissions.includes(key)}
                      onCheckedChange={() => togglePerm(key)}
                    />
                    <span className="text-sm">{t(label)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={save}
              disabled={saveCashier.isPending}
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {editing ? t("ui.ulozit_zmeny") : t("ui.zalozit_pokladnika")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetFor} onOpenChange={(o) => !o && setResetFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t("ui.novy_pin_pre_x", { display_name: resetFor?.display_name })}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>{t("ui.pin_kod")}</Label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetFor(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={submitReset}
              disabled={saveCashier.isPending}
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {t("ui.ulozit_pin")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
