// Dvojfázové overenie (TOTP) pre adminov.
//
// Admin bez druhého faktora (aal2) sa k admin funkciám nedostane — stráži to
// databáza (has_role) aj server funkcie (requireSupabaseAuth). Táto brána ho
// pred obsahom prevedie:
//   - nemá zaregistrovanú aplikáciu → QR kód a prvý kód (nastavenie),
//   - má ju, ale prihlásil sa len heslom → zadanie 6-miestneho kódu.
// Ostatných používateľov (organizátor bez roly admin) pustí rovno ďalej, adminov
// aj vtedy, keď je overenie dočasne vypnuté (platform_settings.admin_2fa_required).
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2, LogOut, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Stav =
  | { krok: "nacitava" }
  | { krok: "ok" }
  | { krok: "overit"; factorId: string }
  | { krok: "nastavit"; factorId: string; qr: string; secret: string }
  | { krok: "chyba"; sprava: string };

export function DvojfazoveOverenie({ children }: { children: ReactNode }) {
  const { isAdmin, signOut } = useAuth();
  const [stav, setStav] = useState<Stav>({ krok: "nacitava" });
  const [kod, setKod] = useState("");
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);

  const zisti = useCallback(async () => {
    if (!isAdmin) return setStav({ krok: "ok" });
    const { data: aal, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) return setStav({ krok: "chyba", sprava: error.message });
    if (aal.currentLevel === "aal2") return setStav({ krok: "ok" });

    // Dočasne vypnuté v platform_settings.admin_2fa_required (napr. počas
    // testovania) — databáza aj server ho vtedy tiež nevyžadujú. Pri chybe
    // ostáva brána zatvorená, rovnako ako na serveri.
    const { data: vyzaduje, error: eV } = await supabase.rpc("admin_2fa_vyzadovane");
    if (!eV && vyzaduje === false) return setStav({ krok: "ok" });

    const { data: f, error: e2 } = await supabase.auth.mfa.listFactors();
    if (e2) return setStav({ krok: "chyba", sprava: e2.message });
    const overeny = f.totp.find((x) => x.status === "verified");
    if (overeny) return setStav({ krok: "overit", factorId: overeny.id });

    // Nedokončené pokusy o registráciu treba upratať, inak enroll zlyhá na
    // duplicitnom názve.
    for (const x of f.all.filter((x) => x.status !== "verified")) {
      await supabase.auth.mfa.unenroll({ factorId: x.id });
    }
    const { data: en, error: e3 } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `eticketo-${new Date().toISOString().slice(0, 10)}`,
    });
    if (e3) return setStav({ krok: "chyba", sprava: e3.message });
    setStav({ krok: "nastavit", factorId: en.id, qr: en.totp.qr_code, secret: en.totp.secret });
  }, [isAdmin]);

  useEffect(() => {
    void zisti();
  }, [zisti]);

  const over = async (factorId: string) => {
    setPracuje(true);
    setChyba(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: kod.trim() });
    setPracuje(false);
    if (error) {
      setChyba("Kód nesedí. Skús aktuálny kód z aplikácie (mení sa každých 30 sekúnd).");
      setKod("");
      return;
    }
    setKod("");
    await zisti();
  };

  if (stav.krok === "ok") return <>{children}</>;

  return (
    <div className="min-h-screen bg-background text-foreground grid place-items-center px-4">
      <Card className="w-full max-w-md p-6 space-y-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="size-6 text-primary" />
          <h1 className="font-display text-xl font-bold">Dvojfázové overenie</h1>
        </div>

        {stav.krok === "nacitava" && (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        )}

        {stav.krok === "chyba" && <p className="text-sm text-destructive">{stav.sprava}</p>}

        {stav.krok === "nastavit" && (
          <>
            <p className="text-sm text-muted-foreground">
              Admin účet chráni okrem hesla aj kód z overovacej aplikácie (Google Authenticator,
              Microsoft Authenticator, 1Password…). Naskenuj QR kód a zadaj 6-miestny kód, ktorý
              aplikácia ukáže.
            </p>
            <div className="flex justify-center rounded-lg bg-white p-3">
              <img src={stav.qr} alt="QR kód pre overovaciu aplikáciu" className="size-48" />
            </div>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Nedá sa skenovať? Zadaj kľúč ručne</summary>
              <code className="mt-2 block break-all rounded bg-muted p-2 font-mono">
                {stav.secret}
              </code>
            </details>
          </>
        )}

        {stav.krok === "overit" && (
          <p className="text-sm text-muted-foreground">
            Zadaj 6-miestny kód z overovacej aplikácie.
          </p>
        )}

        {(stav.krok === "nastavit" || stav.krok === "overit") && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void over(stav.factorId);
            }}
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="123456"
              value={kod}
              onChange={(e) => setKod(e.target.value.replace(/\D/g, ""))}
              className="h-12 text-center text-2xl tracking-[0.4em]"
              autoFocus
            />
            {chyba && <p className="text-sm text-destructive">{chyba}</p>}
            <Button type="submit" className="w-full" disabled={pracuje || kod.length !== 6}>
              {pracuje && <Loader2 className="mr-2 size-4 animate-spin" />}
              {stav.krok === "nastavit" ? "Zapnúť overenie" : "Overiť"}
            </Button>
          </form>
        )}

        <div className="border-t pt-4 text-xs text-muted-foreground space-y-2">
          <p>
            Stratený telefón? Iný admin ti overenie zruší v Systém → Používatelia a nastavíš si ho
            znova.
          </p>
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => void signOut()}>
            <LogOut className="mr-1.5 size-3.5" /> Odhlásiť sa
          </Button>
        </div>
      </Card>
    </div>
  );
}
