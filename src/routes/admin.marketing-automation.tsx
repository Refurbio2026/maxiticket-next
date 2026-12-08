// Automatizovaný marketing — zapínanie pravidiel a výsledky za 30 dní.
// Posiela sa LEN odberateľom newslettera; texty sú v Systém → E-mailové šablóny.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Mail, Send, Users, Wand2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/error-message";
import {
  listAutomacie,
  prepniAutomaciu,
  skusobnyEmail,
} from "@/lib/marketing-auto/automacie.functions";
import { STROP_ZA_TYZDEN, type Pravidlo } from "@/lib/marketing-auto/pravidla";

export const Route = createFileRoute("/admin/marketing-automation")({
  head: () => ({ meta: [{ title: "Automatizácia marketingu · eticketo.eu Admin" }] }),
  component: Page,
});

const eur = (n: number) =>
  n.toLocaleString("sk-SK", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

function Page() {
  const qc = useQueryClient();
  const nacitaj = useServerFn(listAutomacie);
  const prepni = useServerFn(prepniAutomaciu);
  const test = useServerFn(skusobnyEmail);
  const q = useQuery({ queryKey: ["marketing-automacie"], queryFn: () => nacitaj() });

  const zmena = useMutation({
    mutationFn: (v: { pravidlo: Pravidlo; zapnute: boolean }) => prepni({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.zapnute ? "Pravidlo zapnuté" : "Pravidlo vypnuté");
      qc.invalidateQueries({ queryKey: ["marketing-automacie"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const skusobny = useMutation({
    mutationFn: (pravidlo: Pravidlo) => test({ data: { pravidlo } }),
    onSuccess: (r) => toast.success(`Skúšobný e-mail odišiel na ${r.komu}`),
    onError: (e) => toast.error(errorMessage(e)),
  });

  const d = q.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Automatizácia marketingu</h1>
        <p className="text-muted-foreground mt-1 max-w-3xl">
          Automatické e-maily idú <strong>len odberateľom newslettera</strong> (potvrdený súhlas).
          Najviac {STROP_ZA_TYZDEN} e-maily na adresu za týždeň, nič v noci (20:00 – 8:00), tá istá
          vec tomu istému človeku len raz a v každom e-maile je odhlásenie jedným klikom. Texty
          upravíš v{" "}
          <Link to="/admin/system/email-templates" className="text-primary hover:underline">
            e-mailových šablónach
          </Link>
          . Beží z cronu každých 10 minút.
        </p>
      </div>

      {q.isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : q.isError ? (
        <p className="text-destructive">{errorMessage(q.error)}</p>
      ) : d ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="p-4 bg-card/60">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <Users className="size-3.5" /> Odberatelia
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">
                {d.odberatelov}
              </div>
            </Card>
            <Card className="p-4 bg-card/60">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <Mail className="size-3.5" /> Odosielanie e-mailov
              </div>
              <div className="mt-1 font-semibold">
                {d.mailZapnuty ? "zapnuté (Resend)" : "vypnuté"}
              </div>
            </Card>
            <Card className="p-4 bg-card/60">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <Wand2 className="size-3.5" /> Organizátori s propagáciou
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">
                {d.propagujucichOrganizatorov}
              </div>
            </Card>
          </div>

          {d.odberatelov === 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              Zatiaľ nie je komu písať — newsletter nemá potvrdeného odberateľa. Odberatelia
              pribúdajú cez pole pri nákupe a prihlásenie v pätke webu.
            </div>
          )}

          <div className="space-y-3">
            {d.pravidla.map((p) => (
              <Card key={p.id} className="p-5 bg-card/60">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 max-w-2xl">
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={p.zapnute}
                        disabled={zmena.isPending}
                        onCheckedChange={(v) => zmena.mutate({ pravidlo: p.id, zapnute: v })}
                        aria-label={`Zapnúť ${p.nazov}`}
                      />
                      <h2 className="font-semibold">{p.nazov}</h2>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{p.popis}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 -ml-2"
                      disabled={skusobny.isPending || !d.mailZapnuty}
                      onClick={() => skusobny.mutate(p.id)}
                    >
                      <Send className="size-3.5 mr-1.5" /> Poslať skúšobný e-mail mne
                    </Button>
                  </div>
                  <div className="grid grid-cols-4 gap-4 text-right text-sm md:min-w-[22rem]">
                    <Cislo nazov="Odoslané" hodnota={String(p.odoslane)} />
                    <Cislo nazov="Kliknutia" hodnota={String(p.kliknute)} />
                    <Cislo nazov="Nákupy" hodnota={String(p.nakupy)} />
                    <Cislo nazov="Tržba" hodnota={eur(p.trzba)} />
                    {p.chyby > 0 && (
                      <div className="col-span-4 text-xs text-destructive">
                        {p.chyby} e-mailov sa nepodarilo odoslať (detail v Prehľade prevádzky /
                        e-mail logy)
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Čísla sú za posledných 30 dní. Nákup sa počíta, keď zákazník prišiel odkazom z e-mailu
            (utm_campaign auto_…) a zaplatil.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Cislo({ nazov, hodnota }: { nazov: string; hodnota: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{nazov}</div>
      <div className="font-display text-lg font-bold tabular-nums">{hodnota}</div>
    </div>
  );
}
