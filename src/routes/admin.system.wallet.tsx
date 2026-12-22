import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getWalletSettings,
  saveWalletCredentials,
  updateWalletSettings,
} from "@/lib/wallet-settings.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Smartphone, Wallet, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/system/wallet")({
  head: () => ({ meta: [{ title: "Wallet nastavenia · Admin · eticketo.eu" }] }),
  component: WalletSettingsPage,
});

type Form = {
  apple_enabled: boolean;
  apple_pass_type_identifier: string;
  apple_team_identifier: string;
  apple_organization_name: string;
  google_enabled: boolean;
  google_issuer_id: string;
  google_issuer_name: string;
};

function WalletSettingsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchSettings = useServerFn(getWalletSettings);
  const save = useServerFn(updateWalletSettings);
  const saveCreds = useServerFn(saveWalletCredentials);
  const [form, setForm] = useState<Form | null>(null);

  // Certifikáty sú mimo `form`: uložené hodnoty sa zo servera nevracajú,
  // takže prázdne pole znamená „nechať, čo tam je", nie „zmazať".
  const [tajne, setTajne] = useState({
    apple_cert: "",
    apple_wwdr: "",
    apple_passphrase: "",
    google_service_account: "",
  });

  const settings = useQuery({
    queryKey: ["wallet-settings"],
    queryFn: () => fetchSettings({ data: undefined as never }),
  });

  // Formulár napĺňame až z odpovede servera, nech sa needituje prázdny stav.
  useEffect(() => {
    if (!settings.data || form) return;
    setForm({
      apple_enabled: settings.data.apple.enabled,
      apple_pass_type_identifier: settings.data.apple.pass_type_identifier,
      apple_team_identifier: settings.data.apple.team_identifier,
      apple_organization_name: settings.data.apple.organization_name,
      google_enabled: settings.data.google.enabled,
      google_issuer_id: settings.data.google.issuer_id,
      google_issuer_name: settings.data.google.issuer_name,
    });
  }, [settings.data, form]);

  const saveMutation = useMutation({
    mutationFn: (f: Form) => save({ data: f }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wallet-settings"] });
      toast.success(t("ui.nastavenia_ulozene"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const credsMutation = useMutation({
    mutationFn: () => saveCreds({ data: tajne }),
    onSuccess: (r) => {
      setTajne({
        apple_cert: "",
        apple_wwdr: "",
        apple_passphrase: "",
        google_service_account: "",
      });
      qc.invalidateQueries({ queryKey: ["wallet-settings"] });
      toast.success(
        r.ulozene.length
          ? t("ui.ulozene_x", { join: r.ulozene.join(", ") })
          : t("ui.nebolo_co_ulozit"),
      );
    },
    // Chyba zo servera je konkrétna („Toto vyzerá na súbor .p12…"), preto ju
    // ukazujeme celú a necháme pole vyplnené, nech sa nemusí vkladať znova.
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  if (settings.isLoading || !form) {
    return (
      <div className="p-10 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const appleCert = settings.data?.apple.cert_configured ?? false;
  const appleWwdr = settings.data?.apple.wwdr_configured ?? false;
  const appleChyba = settings.data?.apple.chyba ?? [];
  const googleSa = settings.data?.google.service_account_configured ?? false;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">
          {t("ui.wallet_nastavenia")}
        </h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.vstupenka_v_apple_alebo_google_wallet_nastav")}
        </p>
      </div>

      <Card className="p-6 bg-card/60 border-border/50 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Smartphone className="size-5 text-primary" />
            <h2 className="font-display text-xl font-semibold">{t("ui.apple_wallet")}</h2>
          </div>
          <Switch
            checked={form.apple_enabled}
            onCheckedChange={(v) => setForm({ ...form, apple_enabled: v })}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("ui.pass_type_identifier")}>
            <Input
              placeholder={t("ui.pass_eu_eticketo_ticket")}
              value={form.apple_pass_type_identifier}
              onChange={(e) => setForm({ ...form, apple_pass_type_identifier: e.target.value })}
            />
          </Field>
          <Field label={t("ui.team_identifier")}>
            <Input
              value={form.apple_team_identifier}
              onChange={(e) => setForm({ ...form, apple_team_identifier: e.target.value })}
            />
          </Field>
          <Field label={t("ui.nazov_organizacie")} className="sm:col-span-2">
            <Input
              value={form.apple_organization_name}
              onChange={(e) => setForm({ ...form, apple_organization_name: e.target.value })}
            />
          </Field>
        </div>

        <div className="grid gap-4">
          <Field label={t("ui.podpisovy_certifikat_pem_certifikat_privatny")}>
            <Textarea
              rows={3}
              spellCheck={false}
              placeholder={
                appleCert
                  ? t("ui.ulozene_vloz_novy_len_vtedy_ked_ho_chces_vym")
                  : t("ui.begin_certificate")
              }
              value={tajne.apple_cert}
              onChange={(e) => setTajne({ ...tajne, apple_cert: e.target.value })}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("ui.zo_suboru_p12_z_apple_developer")}{" "}
              <code>openssl pkcs12 -in cert.p12 -out cert.pem -nodes -legacy</code>
            </p>
          </Field>

          <Field label={t("ui.apple_wwdr_medziclanok")}>
            <Textarea
              rows={2}
              spellCheck={false}
              placeholder={appleWwdr ? t("ui.ulozene_3956") : t("ui.begin_certificate")}
              value={tajne.apple_wwdr}
              onChange={(e) => setTajne({ ...tajne, apple_wwdr: e.target.value })}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("ui.z_apple_stiahni_wwdr_certifikat_a_preved")}{" "}
              <code>openssl x509 -inform der -in AppleWWDRCAG4.cer -out wwdr.pem</code>
            </p>
          </Field>

          <Field label={t("ui.heslo_k_certifikatu_nepovinne")}>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder={t("ui.zadaj_len_ak_je_kluc_zasifrovany_heslom")}
              value={tajne.apple_passphrase}
              onChange={(e) => setTajne({ ...tajne, apple_passphrase: e.target.value })}
            />
          </Field>
        </div>

        <StatusLine
          ok={appleChyba.length === 0}
          okText="Apple Wallet je nastavený — passy sa dajú podpísať."
          missingText={`Ešte chýba: ${appleChyba.join(" ")}`}
        />
      </Card>

      <Card className="p-6 bg-card/60 border-border/50 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Wallet className="size-5 text-primary" />
            <h2 className="font-display text-xl font-semibold">{t("ui.google_wallet")}</h2>
          </div>
          <Switch
            checked={form.google_enabled}
            onCheckedChange={(v) => setForm({ ...form, google_enabled: v })}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("ui.issuer_id")}>
            <Input
              value={form.google_issuer_id}
              onChange={(e) => setForm({ ...form, google_issuer_id: e.target.value })}
            />
          </Field>
          <Field label={t("ui.nazov_vydavatela")}>
            <Input
              value={form.google_issuer_name}
              onChange={(e) => setForm({ ...form, google_issuer_name: e.target.value })}
            />
          </Field>
        </div>

        <Field label={t("ui.servisny_ucet_json")}>
          <Textarea
            rows={3}
            spellCheck={false}
            placeholder={
              googleSa
                ? t("ui.ulozene_vloz_novy_len_vtedy_ked_ho_chces_vym")
                : t("ui.type_service_account")
            }
            value={tajne.google_service_account}
            onChange={(e) => setTajne({ ...tajne, google_service_account: e.target.value })}
            className="font-mono text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            {t("ui.cely_obsah_suboru_json_ktory_stiahnes_pri_vy")}
          </p>
        </Field>

        <StatusLine
          ok={googleSa && !!form.google_issuer_id}
          okText="Google Wallet je nastavený."
          missingText={
            googleSa ? "Chýba Issuer ID." : "Chýba servisný účet — passy sa nevygenerujú."
          }
        />
      </Card>

      <Separator />

      <div className="flex flex-wrap justify-end gap-3">
        <Button
          variant="outline"
          onClick={() => credsMutation.mutate()}
          disabled={credsMutation.isPending || !Object.values(tajne).some((v) => v.trim())}
        >
          {credsMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
          {t("ui.ulozit_certifikaty")}
        </Button>
        <Button
          onClick={() => saveMutation.mutate(form)}
          disabled={saveMutation.isPending}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          {saveMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
          {t("ui.ulozit_nastavenia")}
        </Button>
      </div>
    </div>
  );
}

function StatusLine({
  ok,
  okText,
  missingText,
}: {
  ok: boolean;
  okText: string;
  missingText: string;
}) {
  return (
    <div
      className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
        ok
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
      }`}
    >
      {ok ? (
        <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="size-4 shrink-0 mt-0.5" />
      )}
      <span>{ok ? okText : missingText}</span>
    </div>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
