import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExternalLink, Globe, Loader2, Pencil, Percent, Landmark } from "lucide-react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import { checkSubdomain, setOrganizerSubdomain } from "@/lib/organizers.functions";
import { chybaSubdomeny, navrhSubdomeny } from "@/lib/subdomena";
import {
  listOrganizerAccounts,
  updateOrganizerAccount,
  getPlatformSettings,
  updatePlatformSettings,
  type OrganizerAccount,
} from "@/lib/settlements.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/organizers")({
  head: () => ({ meta: [{ title: "Organizátori · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `€ ${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type EditForm = {
  company_name: string;
  ico: string;
  dic: string;
  ic_dph: string;
  billing_address: string;
  phone: string;
  payout_iban: string;
  commission_rate: string;
  commission_rate_pos: string;
  ticket_info: string;
  ticket_show_organizer: boolean;
  seo_title: string;
  seo_description: string;
  google_site_verification: string;
  subdomain: string;
};

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchOrganizers = useServerFn(listOrganizerAccounts);
  const saveOrganizer = useServerFn(updateOrganizerAccount);
  const fetchSettings = useServerFn(getPlatformSettings);
  const saveSettings = useServerFn(updatePlatformSettings);
  const saveSubdomain = useServerFn(setOrganizerSubdomain);
  const overSubdomenu = useServerFn(checkSubdomain);
  const [hladaj, setHladaj] = useState("");
  const [fIban, setFIban] = useState(VSETKO);
  const [fSadzba, setFSadzba] = useState(VSETKO);
  const [fAdresa, setFAdresa] = useState(VSETKO);
  const [stavSubdomeny, setStavSubdomeny] = useState<string | null>(null);

  const [editing, setEditing] = useState<OrganizerAccount | null>(null);
  const [form, setForm] = useState<EditForm | null>(null);
  const [defaultRate, setDefaultRate] = useState("");

  const organizers = useQuery({
    queryKey: ["admin-organizers"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });

  const settings = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => fetchSettings({ data: undefined as never }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editing || !form) throw new Error("Nie je čo uložiť");
      const rate = form.commission_rate.trim();
      const ratePos = form.commission_rate_pos.trim();
      // Subdoména ide vlastnou funkciou (kontrola obsadenosti + audit), a to
      // PRED ostatnými údajmi: keď je obsadená, nič sa neuloží napoly.
      const nova = form.subdomain.trim().toLowerCase();
      if (nova !== (editing.subdomain ?? "")) {
        const chyba = nova ? chybaSubdomeny(nova) : null;
        if (chyba) throw new Error(chyba);
        await saveSubdomain({ data: { id: editing.id, subdomain: nova || null } });
      }
      return saveOrganizer({
        data: {
          id: editing.id,
          company_name: form.company_name || null,
          ico: form.ico || null,
          dic: form.dic || null,
          ic_dph: form.ic_dph || null,
          billing_address: form.billing_address || null,
          phone: form.phone || null,
          payout_iban: form.payout_iban || null,
          // Prázdne pole = nechať predvolenú sadzbu platformy.
          commission_rate: rate === "" ? null : Number(rate.replace(",", ".")),
          // Prázdne = pokladňa má rovnakú sadzbu ako online predaj.
          commission_rate_pos: ratePos === "" ? null : Number(ratePos.replace(",", ".")),
          ticket_info: form.ticket_info.trim() || null,
          ticket_show_organizer: form.ticket_show_organizer,
          seo_title: form.seo_title.trim() || null,
          seo_description: form.seo_description.trim() || null,
          google_site_verification: form.google_site_verification.trim() || null,
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-organizers"] });
      toast.success(t("ui.udaje_organizatora_ulozene"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const settingsMutation = useMutation({
    mutationFn: () =>
      saveSettings({ data: { default_commission_rate: Number(defaultRate.replace(",", ".")) } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      qc.invalidateQueries({ queryKey: ["admin-organizers"] });
      toast.success(t("ui.predvolena_sadzba_ulozena"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const openEdit = (o: OrganizerAccount) => {
    setEditing(o);
    setForm({
      company_name: o.company_name ?? "",
      ico: o.ico ?? "",
      dic: o.dic ?? "",
      ic_dph: o.ic_dph ?? "",
      billing_address: o.billing_address ?? "",
      phone: o.phone ?? "",
      payout_iban: o.payout_iban ?? "",
      commission_rate: o.commission_rate === null ? "" : String(o.commission_rate),
      commission_rate_pos: o.commission_rate_pos === null ? "" : String(o.commission_rate_pos),
      ticket_info: o.ticket_info ?? "",
      ticket_show_organizer: o.ticket_show_organizer,
      seo_title: o.seo_title ?? "",
      seo_description: o.seo_description ?? "",
      google_site_verification: o.google_site_verification ?? "",
      subdomain: o.subdomain ?? "",
    });
    setStavSubdomeny(null);
  };

  const overit = async () => {
    if (!editing || !form) return;
    const sub = form.subdomain.trim().toLowerCase();
    if (!sub)
      return setStavSubdomeny("Bez subdomény — obchod organizátora nebude mať vlastnú adresu.");
    try {
      const st = await overSubdomenu({ data: { subdomain: sub, okrem_id: editing.id } });
      setStavSubdomeny(
        st.chyba ?? (st.volna ? `Voľná: /o/${sub}` : `Subdoménu „${sub}" už má iný organizátor.`),
      );
    } catch (e) {
      setStavSubdomeny(e instanceof Error ? e.message : "Kontrola zlyhala");
    }
  };

  const vsetky = useMemo(() => organizers.data ?? [], [organizers.data]);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (o) =>
          sedi(hladaj, [
            o.company_name,
            o.full_name,
            o.email,
            o.ico,
            o.dic,
            o.phone,
            o.payout_iban,
            o.subdomain,
            o.billing_address,
          ]) &&
          (fIban === VSETKO || (fIban === "ma" ? !!o.payout_iban : !o.payout_iban)) &&
          (fSadzba === VSETKO ||
            (fSadzba === "vlastna" ? o.commission_rate !== null : o.commission_rate === null)) &&
          (fAdresa === VSETKO || (fAdresa === "ma" ? !!o.subdomain : !o.subdomain)),
      ),
    [vsetky, hladaj, fIban, fSadzba, fAdresa],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.organizatori")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.fakturacne_udaje_vyplatny_ucet_a_provizia_z_")}
        </p>
      </div>

      <Card className="p-5 bg-card/60 border-border/50">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Percent className="size-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">{t("ui.predvolena_provizia_platformy")}</div>
              <div className="text-xs text-muted-foreground">
                {t("ui.pouzije_sa_u_organizatora_ktory_nema_vlastnu")}
              </div>
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">{t("ui.sadzba")}</Label>
              <Input
                className="w-28"
                inputMode="decimal"
                value={
                  defaultRate !== ""
                    ? defaultRate
                    : settings.data
                      ? String(settings.data.default_commission_rate)
                      : ""
                }
                onChange={(e) => setDefaultRate(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              disabled={settingsMutation.isPending || defaultRate === ""}
              onClick={() => settingsMutation.mutate()}
            >
              {t("ui.ulozit")}
            </Button>
          </div>
        </div>
      </Card>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.meno_firma_e_mail_ico_iban_subdomena")}
        filtre={[
          {
            kluc: "iban",
            nazov: "IBAN",
            hodnota: fIban,
            zmen: setFIban,
            moznosti: [
              { value: "ma", label: t("ui.s_iban_om") },
              { value: "chyba", label: t("ui.bez_iban_u") },
            ],
          },
          {
            kluc: "sadzba",
            nazov: "Provízia",
            hodnota: fSadzba,
            zmen: setFSadzba,
            moznosti: [
              { value: "vlastna", label: t("ui.vlastna_sadzba") },
              { value: "predvolena", label: t("ui.predvolena") },
            ],
          },
          {
            kluc: "adresa",
            nazov: "Subdoména",
            hodnota: fAdresa,
            zmen: setFAdresa,
            moznosti: [
              { value: "ma", label: t("ui.ma_subdomenu") },
              { value: "chyba", label: t("ui.bez_subdomeny") },
            ],
          },
        ]}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">{t("ui.organizator_c9f9")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.kontakt")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.ico_dic")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.vyplatny_ucet")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.provizia")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.podujatia")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.hruba_trzba")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.vyplatene")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {organizers.isLoading && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              )}
              {!organizers.isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                    {vsetky.length === 0
                      ? t("ui.zatial_ziadny_organizator_rolu_pridelujes_v_")
                      : t("ui.nic_sa_nenaslo")}
                  </td>
                </tr>
              )}
              {rows.map((o) => (
                <tr key={o.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium">{o.company_name || o.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{o.email}</div>
                    {o.subdomain ? (
                      <a
                        href={`/o/${o.subdomain}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <Globe className="size-3" /> {o.subdomain}
                      </a>
                    ) : (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {t("ui.bez_subdomeny")}
                      </div>
                    )}
                  </td>
                  {/* Telefón a adresa sa dali vyplniť, ale v zozname chýbali
                      (pripomienka Lenky, 17. 11.). */}
                  <td className="px-4 py-3 text-xs">
                    {o.phone ? (
                      <a href={`tel:${o.phone.replace(/\s+/g, "")}`} className="hover:underline">
                        {o.phone}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">{t("ui.bez_telefonu")}</span>
                    )}
                    <div
                      className="max-w-[16rem] truncate text-muted-foreground"
                      title={o.billing_address ?? ""}
                    >
                      {o.billing_address || t("ui.bez_adresy")}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {o.ico || "—"}
                    {o.dic ? ` / ${o.dic}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    {o.payout_iban ? (
                      <span className="font-mono text-xs">{o.payout_iban}</span>
                    ) : (
                      <Badge className="border-0 bg-destructive/15 text-destructive">
                        {t("ui.chyba_d188")}
                      </Badge>
                    )}
                    {/* Želanie organizátora z registrácie — predtým ho nikto nevidel. */}
                    {o.payout_frequency && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {t("ui.vyplata")}{" "}
                        {o.payout_frequency === "monthly" ? t("ui.mesacne") : t("ui.po_podujati")}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {o.effective_rate.toLocaleString("sk-SK", { minimumFractionDigits: 1 })} %
                    {o.commission_rate === null && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {t("ui.predvolena")}
                      </div>
                    )}
                    {o.commission_rate_pos !== null && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {t("ui.pokladna_x", {
                          p3: o.commission_rate_pos.toLocaleString("sk-SK", {
                            minimumFractionDigits: 1,
                          }),
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{o.events_count || "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtEur(o.gross_all_time)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {fmtEur(o.settled_all_time)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => openEdit(o)}>
                      <Pencil className="size-3.5 mr-1.5" /> {t("ui.upravit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.full_name || editing?.email}</DialogTitle>
            <DialogDescription>
              {t("ui.udaje_sa_pouziju_na_vyuctovacom_protokole_a_")}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label className="flex items-center gap-1.5">
                  <Globe className="size-3.5" /> {t("ui.subdomena_obchodu")}
                </Label>
                <div className="flex gap-2">
                  <Input
                    className="font-mono"
                    placeholder={
                      navrhSubdomeny(editing?.company_name || editing?.full_name || "") ||
                      t("ui.napr_bbd")
                    }
                    value={form.subdomain}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        subdomain: e.target.value.toLowerCase().replace(/\s+/g, "-"),
                      });
                      setStavSubdomeny(null);
                    }}
                  />
                  <Button type="button" variant="outline" onClick={overit}>
                    {t("ui.overit")}
                  </Button>
                  {editing?.subdomain && (
                    <Button type="button" variant="ghost" size="icon" asChild>
                      <a
                        href={`/o/${editing.subdomain}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("ui.otvorit_obchod")}
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {stavSubdomeny ?? t("ui.3_32_znakov_male_pismena_cislice_a_pomlcka_o")}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.obchodne_meno")}</Label>
                <Input
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.ico")}</Label>
                <Input
                  value={form.ico}
                  onChange={(e) => setForm({ ...form, ico: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.dic")}</Label>
                <Input
                  value={form.dic}
                  onChange={(e) => setForm({ ...form, dic: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.ic_dph")}</Label>
                <Input
                  value={form.ic_dph}
                  onChange={(e) => setForm({ ...form, ic_dph: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.telefon")}</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("ui.fakturacna_adresa")}</Label>
                <Input
                  value={form.billing_address}
                  onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Landmark className="size-3.5" /> {t("ui.iban_na_vyplatu")}
                </Label>
                <Input
                  className="font-mono"
                  placeholder={t("ui.sk00_0000_0000_0000_0000_0000")}
                  value={form.payout_iban}
                  onChange={(e) => setForm({ ...form, payout_iban: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("ui.provizia_online_predaj")}</Label>
                <Input
                  inputMode="decimal"
                  placeholder={t("ui.predvolena_x", {
                    default_commission_rate: settings.data?.default_commission_rate ?? "",
                  })}
                  value={form.commission_rate}
                  onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("ui.nechaj_prazdne_ak_ma_platit_predvolena_sadzb")}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t("ui.provizia_predaj_v_pokladni")}</Label>
                <Input
                  inputMode="decimal"
                  placeholder={t("ui.rovnaka_ako_online")}
                  value={form.commission_rate_pos}
                  onChange={(e) => setForm({ ...form, commission_rate_pos: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("ui.hotovost_terminal_prevod_aj_zdarma_z_pokladn")}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2 border-t border-border pt-4">
                <Label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={form.ticket_show_organizer}
                    onChange={(e) => setForm({ ...form, ticket_show_organizer: e.target.checked })}
                  />
                  {t("ui.tlacit_usporiadatela_na_vstupenke")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("ui.na_vstupenku_pojde_obchodne_meno_ico_a_faktu")}
                </p>
                <Label>{t("ui.text_na_vstupenke")}</Label>
                <Textarea
                  rows={2}
                  maxLength={300}
                  placeholder={t("ui.napr_informacie_0900_123_456_pokladna_otvore")}
                  value={form.ticket_info}
                  onChange={(e) => setForm({ ...form, ticket_info: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("ui.x_300_tlaci_sa_na_pdf_vstupenke_pod_usporiad", {
                    length: form.ticket_info.length,
                  })}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2 border-t border-border pt-4">
                <div className="text-sm font-medium">{t("ui.vyhladavace_subdomena")}</div>
                <p className="text-xs text-muted-foreground">
                  {t("ui.plati_pre")}{" "}
                  {form.subdomain ? (
                    <b>{t("ui.x_eticketo_eu", { subdomain: form.subdomain })}</b>
                  ) : (
                    t("ui.subdomenu")
                  )}{" "}
                  {t("ui.a_stranku_organizatora_prazdne_posklada_sa_z")}
                </p>
                <Label>{t("ui.titulok_vo_vyhladavaci")}</Label>
                <Input
                  maxLength={70}
                  placeholder={t("ui.napr_bratislavske_babkove_divadlo_program_a_")}
                  value={form.seo_title}
                  onChange={(e) => setForm({ ...form, seo_title: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{form.seo_title.length}/70</p>
                <Label>{t("ui.popis_vo_vyhladavaci")}</Label>
                <Textarea
                  rows={2}
                  maxLength={160}
                  placeholder={t("ui.kratka_veta_ktora_sa_zobrazi_pod_titulkom_v_")}
                  value={form.seo_description}
                  onChange={(e) => setForm({ ...form, seo_description: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{form.seo_description.length}/160</p>
                <Label>{t("ui.overenie_google_search_console")}</Label>
                <Input
                  className="font-mono text-xs"
                  placeholder={t("ui.meta_name_google_site_verification_content")}
                  value={form.google_site_verification}
                  onChange={(e) => setForm({ ...form, google_site_verification: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {t("ui.v_search_console_pridaj_vlastnictvo_typu_pre")}
                  {form.subdomain || t("ui.subdomena_a8c6")}
                  {t("ui.eticketo_eu_zvol_overenie_html_znackou_a_vlo")}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
