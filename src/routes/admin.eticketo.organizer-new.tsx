// Asistent založenia organizátora — jeden priechod namiesto dvoch obrazoviek.
//
// Kroky sú zámerne v jednom formulári pod sebou, nie v „ďalej/späť" dialógu:
// obsluha tak vidí, čo všetko konto potrebuje, a nedá sa prejsť do stavu,
// v akom dnes stojí deväť z desiatich organizátorov — bez firmy, bez IBAN-u
// a s platformovou províziou, o ktorej nikto nerozhodol.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, UserPlus, Globe, Mail, Check, AlertTriangle, Copy, Inbox } from "lucide-react";
import { createOrganizer, checkSubdomain, type StavSubdomeny } from "@/lib/organizers.functions";
import { getPlatformSettings } from "@/lib/settlements.functions";
import { chybaSubdomeny, navrhSubdomeny } from "@/lib/subdomena";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/organizer-new")({
  head: () => ({ meta: [{ title: "Nový organizátor · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  email: string;
  full_name: string;
  company_name: string;
  ico: string;
  dic: string;
  ic_dph: string;
  billing_address: string;
  phone: string;
  payout_iban: string;
  commission_rate: string;
  chce_subdomenu: boolean;
  subdomain: string;
  poslat_pozvanku: boolean;
};

const prazdny: Form = {
  email: "",
  full_name: "",
  company_name: "",
  ico: "",
  dic: "",
  ic_dph: "",
  billing_address: "",
  phone: "",
  payout_iban: "",
  commission_rate: "",
  chce_subdomenu: false,
  subdomain: "",
  poslat_pozvanku: true,
};

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(prazdny);
  const [hotovo, setHotovo] = useState<{ email: string; odkaz: string | null } | null>(null);

  const zaloz = useServerFn(createOrganizer);
  const over = useServerFn(checkSubdomain);
  const nacitajNastavenia = useServerFn(getPlatformSettings);

  const nastavenia = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => nacitajNastavenia({ data: undefined as never }),
  });

  // Subdoména sa navrhne z názvu, ale len kým do nej obsluha nezasiahla.
  const [subdomenaRucne, setSubdomenaRucne] = useState(false);
  useEffect(() => {
    if (!form.chce_subdomenu || subdomenaRucne) return;
    const navrh = navrhSubdomeny(form.company_name || form.full_name);
    setForm((f) => (f.subdomain === navrh ? f : { ...f, subdomain: navrh }));
  }, [form.company_name, form.full_name, form.chce_subdomenu, subdomenaRucne]);

  const chybaSlugu = useMemo(
    () => (form.chce_subdomenu && form.subdomain ? chybaSubdomeny(form.subdomain) : null),
    [form.chce_subdomenu, form.subdomain],
  );

  const [stavSubdomeny, setStavSubdomeny] = useState<StavSubdomeny | null>(null);
  const overSubdomenu = useMutation({
    mutationFn: () => over({ data: { subdomain: form.subdomain } }),
    onSuccess: (s) => setStavSubdomeny(s),
    onError: (e: Error) => toast.error(e.message),
  });

  const zalozenie = useMutation({
    mutationFn: () =>
      zaloz({
        data: {
          email: form.email,
          full_name: form.full_name,
          company_name: form.company_name || null,
          ico: form.ico || null,
          dic: form.dic || null,
          ic_dph: form.ic_dph || null,
          billing_address: form.billing_address || null,
          phone: form.phone || null,
          payout_iban: form.payout_iban || null,
          commission_rate: form.commission_rate ? Number(form.commission_rate) : null,
          subdomain: form.chce_subdomenu && form.subdomain ? form.subdomain : null,
          poslat_pozvanku: form.poslat_pozvanku,
        },
      }),
    onSuccess: (v) => {
      if (v.pozvanka === "odoslana") toast.success(t("ui.organizator_zalozeny_pozvanka_odoslana"));
      else if (v.pozvanka === "mail_nenastaveny")
        toast.warning(t("ui.organizator_zalozeny_ale_odosielanie_e_mailo"));
      else toast.warning(t("ui.organizator_zalozeny_pozvanka_neodisla_podaj"));
      setHotovo({ email: v.email, odkaz: v.odkaz_na_heslo });
      setForm(prazdny);
      setStavSubdomeny(null);
      setSubdomenaRucne(false);
      qc.invalidateQueries({ queryKey: ["organizer-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mozeUlozit =
    form.email.includes("@") &&
    form.full_name.trim().length > 0 &&
    (!form.chce_subdomenu || (!!form.subdomain && !chybaSlugu)) &&
    !zalozenie.isPending;

  const provizia = form.commission_rate
    ? `${form.commission_rate} %`
    : `${nastavenia.data?.default_commission_rate ?? 10} % (platformová)`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("ui.novy_organizator")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("ui.konto_fakturacne_udaje_provizia_a_adresa_pre")}
        </p>
      </div>

      {hotovo && (
        <Card className="p-4 border-primary/40 bg-primary/5">
          <div className="flex items-start gap-3">
            <Check className="h-5 w-5 text-primary mt-0.5" />
            <div className="space-y-2 text-sm flex-1">
              <div className="font-medium">
                {t("ui.konto_pre_x_je_zalozene", { email: hotovo.email })}
              </div>
              {hotovo.odkaz && (
                <div className="space-y-1">
                  <div className="text-muted-foreground">
                    {t("ui.jednorazovy_odkaz_na_nastavenie_hesla_keby_e")}
                  </div>
                  <div className="flex gap-2">
                    <Input readOnly value={hotovo.odkaz} className="font-mono text-xs" />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => {
                        navigator.clipboard.writeText(hotovo.odkaz ?? "");
                        toast.success(t("ui.odkaz_skopirovany"));
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={() => setHotovo(null)}>
                {t("ui.zavriet")}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-6 space-y-6">
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <UserPlus className="h-4 w-4" /> {t("ui.1_konto")}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("ui.e_mail_fd90")}</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="divadlo@priklad.sk"
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.nazov_organizatora")}</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder={t("ui.bratislavske_babkove_divadlo")}
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-border/50 pt-6">
          <div className="text-sm font-semibold">{t("ui.2_fakturacia_a_provizia")}</div>
          <p className="text-xs text-muted-foreground">
            {t("ui.bez_vyplatneho_iban_u_nema_vyuctovanie_kam_p")}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("ui.firma")}</Label>
              <Input
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.ico")}</Label>
              <Input value={form.ico} onChange={(e) => setForm({ ...form, ico: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.dic")}</Label>
              <Input value={form.dic} onChange={(e) => setForm({ ...form, dic: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.ic_dph")}</Label>
              <Input
                value={form.ic_dph}
                onChange={(e) => setForm({ ...form, ic_dph: e.target.value })}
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
              <Label>{t("ui.telefon")}</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.vyplatny_iban")}</Label>
              <Input
                value={form.payout_iban}
                onChange={(e) => setForm({ ...form, payout_iban: e.target.value })}
                placeholder={t("ui.sk00_0000_0000_0000_0000_0000")}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.provizia_96b0")}</Label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={form.commission_rate}
                onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                placeholder={String(nastavenia.data?.default_commission_rate ?? 10)}
              />
              <p className="text-xs text-muted-foreground">
                {t("ui.pouzije_sa_x", { provizia: provizia })}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-border/50 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Globe className="h-4 w-4" /> {t("ui.3_vlastna_adresa_predaja")}
          </div>
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox
              checked={form.chce_subdomenu}
              onCheckedChange={(v) => {
                const chce = v === true;
                setForm({ ...form, chce_subdomenu: chce, subdomain: chce ? form.subdomain : "" });
                setStavSubdomeny(null);
              }}
            />
            <span className="text-sm">
              {t("ui.dat_organizatorovi_vlastnu_subdomenu")}
              <span className="block text-xs text-muted-foreground">
                {t("ui.na_tej_adrese_sa_otvori_ten_isty_obchod_zuze")}
              </span>
            </span>
          </label>

          {form.chce_subdomenu && (
            <div className="space-y-3 pl-7">
              <div className="flex items-end gap-2">
                <div className="space-y-2 flex-1">
                  <Label>{t("ui.subdomena")}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={form.subdomain}
                      onChange={(e) => {
                        setSubdomenaRucne(true);
                        setStavSubdomeny(null);
                        setForm({ ...form, subdomain: e.target.value.toLowerCase().trim() });
                      }}
                      placeholder={t("ui.bbd")}
                      className="max-w-[220px]"
                    />
                    <span className="text-sm text-muted-foreground">{t("ui.eticketo_eu")}</span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => overSubdomenu.mutate()}
                  disabled={!form.subdomain || !!chybaSlugu || overSubdomenu.isPending}
                >
                  {overSubdomenu.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    t("ui.overit_adresu")
                  )}
                </Button>
              </div>

              {chybaSlugu && <p className="text-sm text-destructive">{chybaSlugu}</p>}

              {stavSubdomeny && (
                <div
                  className={`text-sm rounded-md border p-3 ${
                    stavSubdomeny.volna
                      ? stavSubdomeny.https_ok
                        ? "border-primary/40 bg-primary/5"
                        : "border-amber-500/40 bg-amber-500/5"
                      : "border-destructive/40 bg-destructive/5"
                  }`}
                >
                  <div className="font-mono text-xs mb-1">{stavSubdomeny.adresa}</div>
                  <div className="flex items-start gap-2">
                    {stavSubdomeny.volna && stavSubdomeny.https_ok ? (
                      <Check className="h-4 w-4 text-primary mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5" />
                    )}
                    <span>{stavSubdomeny.hlaska}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="space-y-3 border-t border-border/50 pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Mail className="h-4 w-4" /> {t("ui.4_pozvanka")}
          </div>
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox
              checked={form.poslat_pozvanku}
              onCheckedChange={(v) => setForm({ ...form, poslat_pozvanku: v === true })}
            />
            <span className="text-sm">
              {t("ui.poslat_pozvanku_e_mailom")}
              <span className="block text-xs text-muted-foreground">
                {t("ui.obsahuje_jednorazovy_odkaz_na_ktorom_si_orga")}
              </span>
            </span>
          </label>
        </section>

        <div className="flex justify-end gap-2 border-t border-border/50 pt-6">
          <Button type="button" variant="ghost" onClick={() => setForm(prazdny)}>
            {t("ui.vycistit")}
          </Button>
          <Button type="button" onClick={() => zalozenie.mutate()} disabled={!mozeUlozit}>
            {zalozenie.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            {t("ui.zalozit_organizatora")}
          </Button>
        </div>
      </Card>

      {/* Žiadosti z verejnej registrácie majú vlastnú frontu: od sprievodcu na
          `/onboarding` je k nim logo, popis, siete, storno podmienky aj IBAN,
          a to sa do zoznamu s dvoma tlačidlami nevojde. */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-start gap-2">
          <Inbox className="mt-0.5 h-4 w-4 text-muted-foreground" />
          <div>
            <div className="text-sm font-semibold">{t("ui.ziadosti_z_registracie")}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("ui.kto_sa_prihlasil_sam_na")}{" "}
              <span className="font-mono">{t("ui.register")}</span>{" "}
              {t("ui.a_presiel_sprievodcom_rolu_dostane_az_schval")}
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/admin/eticketo/organizer-approvals">{t("ui.otvorit_frontu_ziadosti")}</Link>
        </Button>
      </Card>
    </div>
  );
}
