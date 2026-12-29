import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { TurnstileWidget, useTurnstile } from "@/components/auth/Turnstile";
import { Wordmark } from "@/components/site/Wordmark";
import { track } from "@/lib/merania/prehliadac";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Registrácia · eticketo.eu" }] }),
  component: RegisterPage,
});

type AccountType = "user" | "organizer";

function RegisterPage() {
  const { t: tr } = useI18n();
  const navigate = useNavigate();
  const { signUp } = useAuth();
  const [accountType, setAccountType] = useState<AccountType>("user");
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [busy, setBusy] = useState(false);
  const turnstile = useTurnstile();
  const [overenie, setOverenie] = useState<string | null>(null);
  const [resetOverenia, setResetOverenia] = useState(0);

  const upd = <K extends keyof typeof form>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast.error(tr("ui.heslo_musi_mat_aspon_6_znakov"));
      return;
    }
    if (form.password !== form.confirm) {
      toast.error(tr("ui.hesla_sa_nezhoduju"));
      return;
    }
    if (turnstile.zapnute && !overenie) {
      toast.error(tr("ui.potvrd_ze_nie_si_robot"));
      return;
    }
    setBusy(true);
    const res = await signUp(
      {
        email: form.email,
        password: form.password,
        first_name: form.first_name,
        last_name: form.last_name,
        role: accountType,
      },
      turnstile.zapnute ? { turnstile: overenie } : undefined,
    );
    setBusy(false);
    if (!res.ok) {
      if (turnstile.zapnute) setResetOverenia((n) => n + 1);
      toast.error(res.error);
      return;
    }
    toast.success(tr("ui.ucet_vytvoreny"));
    // Konverzia až po úspešnom založení účtu, nie po kliknutí na tlačidlo.
    track("sign_up", { method: "email", account_type: accountType });
    // Organizátora vedieme rovno do sprievodcu — rolu dostane až po schválení,
    // takže do `/organizer` by ho stráž pustiť nemohla.
    navigate({ to: accountType === "organizer" ? "/onboarding" : "/account" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4 py-10">
      <Toaster />
      <Card className="w-full max-w-xl p-8 bg-card/60 backdrop-blur-xl border-border/50">
        <Link to="/" className="flex items-center gap-2 mb-6">
          <Wordmark className="h-10" />
        </Link>
        <h1 className="font-display text-2xl font-bold mb-1">{tr("ui.vytvor_si_ucet")}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {tr("ui.staci_e_mail_a_heslo_organizatora_potom_prev")}
        </p>

        <div className="mb-6">
          <Label className="mb-2 block">{tr("ui.typ_uctu")}</Label>
          <div className="grid grid-cols-2 gap-3">
            {(["user", "organizer"] as AccountType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAccountType(t)}
                className={`p-4 rounded-xl border text-left transition ${
                  accountType === t
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border/50 bg-muted/20 text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className="font-semibold">
                  {t === "user" ? tr("ui.bezny_pouzivatel") : tr("ui.organizator_c9f9")}
                </div>
                <div className="text-xs mt-1 opacity-80">
                  {t === "user"
                    ? tr("ui.nakup_vstupeniek_a_sprava_uctu")
                    : tr("ui.predaj_vstupeniek_vlastna_adresa_profilu")}
                </div>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">{tr("ui.meno")}</Label>
              <Input
                id="first_name"
                required
                value={form.first_name}
                onChange={(e) => upd("first_name", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">{tr("ui.priezvisko")}</Label>
              <Input
                id="last_name"
                required
                value={form.last_name}
                onChange={(e) => upd("last_name", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{tr("ui.email")}</Label>
            <Input
              id="email"
              type="email"
              required
              value={form.email}
              onChange={(e) => upd("email", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="password">{tr("ui.heslo")}</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => upd("password", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">{tr("ui.potvrdenie_hesla")}</Label>
              <Input
                id="confirm"
                type="password"
                required
                minLength={6}
                value={form.confirm}
                onChange={(e) => upd("confirm", e.target.value)}
              />
            </div>
          </div>

          {accountType === "organizer" && (
            <div className="space-y-2 rounded-xl border border-border/50 bg-muted/10 p-4 text-sm">
              <div className="font-semibold">{tr("ui.co_bude_po_registracii")}</div>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>{tr("ui.prevedieme_ta_nastavenim_profilu_nazov_logo_")}</li>
                <li>{tr("ui.doplnis_fakturacne_udaje_a_cislo_uctu_na_vyp")}</li>
                <li>{tr("ui.ziadost_si_pozrieme_a_ucet_schvalime_ozveme_")}</li>
              </ol>
              <p className="text-xs text-muted-foreground">
                {tr("ui.rozpracovane_sa_uklada_takze_to_nemusis_stih")}
              </p>
            </div>
          )}

          {turnstile.siteKey && (
            <TurnstileWidget
              siteKey={turnstile.siteKey}
              akcia="signup"
              onToken={setOverenie}
              resetKluc={resetOverenia}
            />
          )}
          <Button
            type="submit"
            disabled={busy || turnstile.nacitava || (turnstile.zapnute && !overenie)}
            className="w-full bg-gradient-flame text-primary-foreground shadow-glow"
          >
            {busy ? tr("ui.registrujem") : tr("ui.vytvorit_ucet")}
          </Button>
        </form>
        <div className="mt-6 text-sm text-muted-foreground text-center">
          {tr("ui.uz_mas_ucet")}{" "}
          <Link to="/login" className="text-primary hover:underline">
            {tr("ui.prihlas_sa")}
          </Link>
        </div>
      </Card>
    </div>
  );
}
