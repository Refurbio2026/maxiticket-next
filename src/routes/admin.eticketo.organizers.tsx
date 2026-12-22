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
      toast.success("Údaje organizátora uložené");
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Uloženie zlyhalo"),
  });

  const settingsMutation = useMutation({
    mutationFn: () =>
      saveSettings({ data: { default_commission_rate: Number(defaultRate.replace(",", ".")) } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      qc.invalidateQueries({ queryKey: ["admin-organizers"] });
      toast.success("Predvolená sadzba uložená");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Uloženie zlyhalo"),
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
        <h1 className="font-display text-3xl font-bold tracking-tight">Organizátori</h1>
        <p className="text-muted-foreground mt-1">
          Fakturačné údaje, výplatný účet a provízia. Z tejto sadzby počíta vyúčtovanie.
        </p>
      </div>

      <Card className="p-5 bg-card/60 border-border/50">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Percent className="size-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Predvolená provízia platformy</div>
              <div className="text-xs text-muted-foreground">
                Použije sa u organizátora, ktorý nemá vlastnú sadzbu.
              </div>
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Sadzba (%)</Label>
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
              Uložiť
            </Button>
          </div>
        </div>
      </Card>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder="Meno, firma, e-mail, IČO, IBAN, subdoména…"
        filtre={[
          {
            kluc: "iban",
            nazov: "IBAN",
            hodnota: fIban,
            zmen: setFIban,
            moznosti: [
              { value: "ma", label: "s IBAN-om" },
              { value: "chyba", label: "bez IBAN-u" },
            ],
          },
          {
            kluc: "sadzba",
            nazov: "Provízia",
            hodnota: fSadzba,
            zmen: setFSadzba,
            moznosti: [
              { value: "vlastna", label: "vlastná sadzba" },
              { value: "predvolena", label: "predvolená" },
            ],
          },
          {
            kluc: "adresa",
            nazov: "Subdoména",
            hodnota: fAdresa,
            zmen: setFAdresa,
            moznosti: [
              { value: "ma", label: "má subdoménu" },
              { value: "chyba", label: "bez subdomény" },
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
                <th className="px-4 py-3 font-medium">Organizátor</th>
                <th className="px-4 py-3 font-medium">Kontakt</th>
                <th className="px-4 py-3 font-medium">IČO / DIČ</th>
                <th className="px-4 py-3 font-medium">Výplatný účet</th>
                <th className="px-4 py-3 font-medium text-right">Provízia</th>
                <th className="px-4 py-3 font-medium text-right">Podujatia</th>
                <th className="px-4 py-3 font-medium text-right">Hrubá tržba</th>
                <th className="px-4 py-3 font-medium text-right">Vyplatené</th>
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
                      ? "Zatiaľ žiadny organizátor. Rolu prideľuješ v sekcii Používatelia."
                      : "Nič sa nenašlo."}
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
                        bez subdomény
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
                      <span className="text-muted-foreground">bez telefónu</span>
                    )}
                    <div
                      className="max-w-[16rem] truncate text-muted-foreground"
                      title={o.billing_address ?? ""}
                    >
                      {o.billing_address || "bez adresy"}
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
                      <Badge className="border-0 bg-destructive/15 text-destructive">chýba</Badge>
                    )}
                    {/* Želanie organizátora z registrácie — predtým ho nikto nevidel. */}
                    {o.payout_frequency && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        výplata {o.payout_frequency === "monthly" ? "mesačne" : "po podujatí"}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {o.effective_rate.toLocaleString("sk-SK", { minimumFractionDigits: 1 })} %
                    {o.commission_rate === null && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        predvolená
                      </div>
                    )}
                    {o.commission_rate_pos !== null && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        pokladňa{" "}
                        {o.commission_rate_pos.toLocaleString("sk-SK", {
                          minimumFractionDigits: 1,
                        })}{" "}
                        %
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
                      <Pencil className="size-3.5 mr-1.5" /> Upraviť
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
              Údaje sa použijú na vyúčtovacom protokole a pri výplate tržby.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label className="flex items-center gap-1.5">
                  <Globe className="size-3.5" /> Subdoména obchodu
                </Label>
                <div className="flex gap-2">
                  <Input
                    className="font-mono"
                    placeholder={
                      navrhSubdomeny(editing?.company_name || editing?.full_name || "") ||
                      "napr. bbd"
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
                    Overiť
                  </Button>
                  {editing?.subdomain && (
                    <Button type="button" variant="ghost" size="icon" asChild>
                      <a
                        href={`/o/${editing.subdomain}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Otvoriť obchod"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {stavSubdomeny ??
                    "3–32 znakov: malé písmená, číslice a pomlčka. Obchod je na /o/<subdoména>; zmena starú adresu zruší. Prázdne = bez subdomény."}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Obchodné meno</Label>
                <Input
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>IČO</Label>
                <Input
                  value={form.ico}
                  onChange={(e) => setForm({ ...form, ico: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>DIČ</Label>
                <Input
                  value={form.dic}
                  onChange={(e) => setForm({ ...form, dic: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>IČ DPH</Label>
                <Input
                  value={form.ic_dph}
                  onChange={(e) => setForm({ ...form, ic_dph: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Telefón</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Fakturačná adresa</Label>
                <Input
                  value={form.billing_address}
                  onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Landmark className="size-3.5" /> IBAN na výplatu
                </Label>
                <Input
                  className="font-mono"
                  placeholder="SK00 0000 0000 0000 0000 0000"
                  value={form.payout_iban}
                  onChange={(e) => setForm({ ...form, payout_iban: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Provízia – online predaj (%)</Label>
                <Input
                  inputMode="decimal"
                  placeholder={`predvolená ${settings.data?.default_commission_rate ?? ""}`}
                  value={form.commission_rate}
                  onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Nechaj prázdne, ak má platiť predvolená sadzba platformy.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Provízia – predaj v pokladni (%)</Label>
                <Input
                  inputMode="decimal"
                  placeholder="rovnaká ako online"
                  value={form.commission_rate_pos}
                  onChange={(e) => setForm({ ...form, commission_rate_pos: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Hotovosť, terminál, prevod aj zdarma z pokladne. Prázdne = rovnaká sadzba ako
                  online.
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
                  Tlačiť usporiadateľa na vstupenke
                </Label>
                <p className="text-xs text-muted-foreground">
                  Na vstupenku pôjde obchodné meno, IČO a fakturačná adresa z polí vyššie.
                </p>
                <Label>Text na vstupenke</Label>
                <Textarea
                  rows={2}
                  maxLength={300}
                  placeholder="napr. Informácie: 0900 123 456, pokladňa otvorená hodinu pred začiatkom"
                  value={form.ticket_info}
                  onChange={(e) => setForm({ ...form, ticket_info: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  {form.ticket_info.length}/300 · tlačí sa na PDF vstupenke pod usporiadateľom.
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2 border-t border-border pt-4">
                <div className="text-sm font-medium">Vyhľadávače (subdoména)</div>
                <p className="text-xs text-muted-foreground">
                  Platí pre {form.subdomain ? <b>{form.subdomain}.eticketo.eu</b> : "subdoménu"} a
                  stránku organizátora. Prázdne = poskladá sa z profilu.
                </p>
                <Label>Titulok vo vyhľadávači</Label>
                <Input
                  maxLength={70}
                  placeholder="napr. Bratislavské bábkové divadlo – program a vstupenky"
                  value={form.seo_title}
                  onChange={(e) => setForm({ ...form, seo_title: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{form.seo_title.length}/70</p>
                <Label>Popis vo vyhľadávači</Label>
                <Textarea
                  rows={2}
                  maxLength={160}
                  placeholder="Krátka veta, ktorá sa zobrazí pod titulkom v Google."
                  value={form.seo_description}
                  onChange={(e) => setForm({ ...form, seo_description: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{form.seo_description.length}/160</p>
                <Label>Overenie Google Search Console</Label>
                <Input
                  className="font-mono text-xs"
                  placeholder='<meta name="google-site-verification" content="…" />'
                  value={form.google_site_verification}
                  onChange={(e) => setForm({ ...form, google_site_verification: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  V Search Console pridaj vlastníctvo typu „Predpona webovej adresy“ s adresou
                  https://{form.subdomain || "<subdoména>"}.eticketo.eu/, zvoľ overenie HTML značkou
                  a vlož ju sem celú. Uloží sa len kód.
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Zrušiť
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              Uložiť
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
