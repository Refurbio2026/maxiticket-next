import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Delete, LogIn, Loader2, ShieldCheck, UserCircle2, Users } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { verifyCashierPin } from "@/lib/pos.functions";
import {
  usePosCashiers,
  useOpenPosSession,
  type PosCashierRecord,
  type PosSessionRecord,
} from "@/hooks/use-pos";

type Props = {
  organizerId: string;
  onAuthed: (cashier: PosCashierRecord, session: PosSessionRecord) => void;
};

/**
 * Prihlásenie pokladníka k pokladni.
 *
 * BEZPEČNOSŤ: PIN overuje server (`verifyCashierPin` aj `openPosSession`).
 * Kontrola v prehliadači by sa dala obísť konzolou a hash pokladníka by sme
 * museli poslať klientovi — ten sa tak k nemu vôbec nedostane.
 */
export function CashierLoginGate({ organizerId, onAuthed }: Props) {
  const { t } = useI18n();
  const { data: cashiers = [], isLoading } = usePosCashiers(organizerId);
  const verifyPin = useServerFn(verifyCashierPin);
  const openSession = useOpenPosSession();

  const [selected, setSelected] = useState<PosCashierRecord | null>(null);
  const [pin, setPin] = useState("");
  const [openingCash, setOpeningCash] = useState<string>("0");
  const [step, setStep] = useState<"pick" | "pin" | "cash">("pick");
  const [busy, setBusy] = useState(false);

  const active = useMemo(() => cashiers.filter((c) => c.status === "active"), [cashiers]);

  const initials = (c: PosCashierRecord) =>
    (c.first_name?.[0] ?? "") + (c.last_name?.[0] ?? "") || c.display_name.slice(0, 2);

  const pinKeys = useMemo(() => ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"], []);

  const pressKey = (k: string) => {
    if (k === "C") return setPin("");
    if (k === "⌫") return setPin((p) => p.slice(0, -1));
    if (pin.length >= 8) return;
    setPin((p) => p + k);
  };

  const submitPin = async (pinValue?: string) => {
    if (!selected) return;
    const value = pinValue ?? pin;
    if (value.length < 4) return toast.error(t("posGate.pinMin"));
    setBusy(true);
    try {
      const { ok } = await verifyPin({ data: { cashier_id: selected.id, pin: value } });
      if (!ok) {
        toast.error(t("posGate.pinWrong"));
        setPin("");
        return;
      }
      setStep("cash");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("posGate.pinFailed"));
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  // PIN môže mať 4 až 8 číslic — automatické odoslanie po štvrtej číslici
  // zablokovalo pokladníka s dlhším PIN-om (každý pokus bol „nesprávny"
  // a minul limit). Odosiela sa tlačidlom alebo Enterom.
  useEffect(() => {
    if (step !== "pin" || !selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) pressKey(e.key);
      else if (e.key === "Backspace") pressKey("⌫");
      else if (e.key === "Enter" && !busy) void submitPin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, step, selected, busy]);

  const finishLogin = async () => {
    if (!selected) return;
    const cash = Number(openingCash || "0");
    try {
      const session = await openSession.mutateAsync({
        cashier_id: selected.id,
        pin,
        opening_cash: isFinite(cash) ? cash : 0,
      });
      toast.success(t("posGate.welcome", { name: selected.display_name }));
      setPin("");
      onAuthed(selected, session);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("posGate.openFailed"));
      setStep("pin");
      setPin("");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (active.length === 0) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Card className="p-10 max-w-md text-center bg-card/70 border-dashed border-border/50">
          <Users className="size-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold">{t("posGate.noCashierTitle")}</h2>
          <p className="text-sm text-muted-foreground mt-2">{t("posGate.noCashierText")}</p>
          <Button asChild className="mt-6 bg-gradient-flame text-primary-foreground shadow-glow">
            <a href="/organizer/pos/cashiers">{t("posGate.manageCashiers")}</a>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-8">
      <Card className="w-full max-w-3xl p-6 sm:p-10 bg-card/70 border-border/50 shadow-glow">
        {step === "pick" && (
          <>
            <div className="text-center mb-8">
              <ShieldCheck className="size-10 text-primary mx-auto mb-3" />
              <h2 className="font-display text-3xl font-bold tracking-tight">
                {t("posGate.pickTitle")}
              </h2>
              <p className="text-sm text-muted-foreground mt-2">{t("posGate.pickText")}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {active.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelected(c);
                    setPin("");
                    setStep("pin");
                  }}
                  className="group p-5 rounded-2xl border border-border/50 bg-background hover:border-primary hover:shadow-glow transition text-left"
                >
                  <div className="flex flex-col items-center text-center gap-3">
                    <div className="size-16 rounded-full bg-gradient-flame text-primary-foreground flex items-center justify-center font-display font-bold text-xl uppercase shadow-glow">
                      {initials(c)}
                    </div>
                    <div>
                      <div className="font-semibold">{c.display_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {c.first_name} {c.last_name}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                        {c.open_session_id
                          ? t("posGate.openShift")
                          : t("posGate.permCount", { count: c.permissions.length })}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {step === "pin" && selected && (
          <div className="max-w-sm mx-auto">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 mb-4"
              onClick={() => {
                setSelected(null);
                setPin("");
                setStep("pick");
              }}
            >
              <ArrowLeft className="size-4 mr-1.5" /> {t("posGate.back")}
            </Button>
            <div className="text-center mb-6">
              <div className="size-16 rounded-full bg-gradient-flame text-primary-foreground flex items-center justify-center font-display font-bold text-xl uppercase shadow-glow mx-auto">
                {initials(selected)}
              </div>
              <div className="font-display text-xl font-bold mt-3">{selected.display_name}</div>
              <p className="text-xs text-muted-foreground">{t("posGate.enterPin")}</p>
            </div>

            <div className="flex justify-center gap-2 mb-5" aria-live="polite">
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <span
                  key={i}
                  className={`size-3.5 rounded-full transition ${
                    i < pin.length ? "bg-primary shadow-glow" : "bg-muted-foreground/30"
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {pinKeys.map((k) => (
                <button
                  key={k}
                  onClick={() => pressKey(k)}
                  className="h-14 rounded-xl bg-background border border-border/50 hover:border-primary hover:bg-muted/40 active:scale-95 transition text-xl font-semibold"
                >
                  {k === "⌫" ? <Delete className="size-5 mx-auto" /> : k}
                </button>
              ))}
            </div>

            <Button
              onClick={() => submitPin()}
              disabled={busy || pin.length < 4}
              className="w-full mt-5 h-12 bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {busy ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <LogIn className="size-4 mr-2" />
              )}
              {t("posGate.login")}
            </Button>
          </div>
        )}

        {step === "cash" && selected && (
          <div className="max-w-sm mx-auto">
            <div className="text-center mb-6">
              <UserCircle2 className="size-10 text-primary mx-auto mb-2" />
              <h2 className="font-display text-2xl font-bold">{selected.display_name}</h2>
              <p className="text-xs text-muted-foreground">{t("posGate.openingTitle")}</p>
            </div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("posGate.openingCash")}
            </Label>
            <Input
              type="number"
              step="0.01"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="h-12 text-lg mt-2"
              autoFocus
            />
            <Button
              onClick={finishLogin}
              disabled={openSession.isPending}
              className="w-full mt-5 h-12 bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {openSession.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("posGate.openRegister")}
            </Button>
            <button
              onClick={() => {
                setStep("pin");
                setPin("");
              }}
              className="w-full mt-3 text-xs text-muted-foreground hover:text-foreground"
            >
              {t("posGate.back")}
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
