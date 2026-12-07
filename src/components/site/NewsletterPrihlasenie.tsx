// Prihlásenie na newsletter v pätke. Pošle potvrdzovací e-mail — do Breva
// ide kontakt až po kliknutí na odkaz (double opt-in).
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/hooks/use-i18n";
import { prihlasitNewsletter } from "@/lib/brevo/newsletter.functions";

export function NewsletterPrihlasenie() {
  const { t, lang } = useI18n();
  const prihlas = useServerFn(prihlasitNewsletter);
  const [email, setEmail] = useState("");
  const [stav, setStav] = useState<"nic" | "posiela" | "hotovo" | "chyba">("nic");
  const [chyba, setChyba] = useState("");

  const odosli = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return;
    setStav("posiela");
    try {
      const r = await prihlas({ data: { email, jazyk: lang } });
      if (r.ok) {
        setStav("hotovo");
      } else {
        setChyba(r.chyba ?? t("newsletter.chyba"));
        setStav("chyba");
      }
    } catch {
      setChyba(t("newsletter.chyba"));
      setStav("chyba");
    }
  };

  if (stav === "hotovo") {
    return (
      <p className="mt-6 max-w-sm rounded-md bg-primary/10 p-3 text-sm text-foreground">
        {t("newsletter.skontrolujEmail")}
      </p>
    );
  }

  return (
    <form onSubmit={odosli} className="mt-6 max-w-sm">
      <div className="font-display text-sm font-semibold">{t("newsletter.nadpis")}</div>
      <div className="mt-2 flex gap-2">
        <Input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("newsletter.placeholder")}
          aria-label={t("newsletter.placeholder")}
          className="h-9"
        />
        <Button
          type="submit"
          size="sm"
          className="h-9 shrink-0 gap-1.5"
          disabled={stav === "posiela"}
        >
          {stav === "posiela" ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Mail className="size-3.5" />
          )}
          {t("newsletter.odoslat")}
        </Button>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {t("newsletter.suhlas")}
      </p>
      {stav === "chyba" && <p className="mt-1 text-xs text-destructive">{chyba}</p>}
    </form>
  );
}
