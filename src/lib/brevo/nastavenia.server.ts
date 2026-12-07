// Brevo — prístupy z administrácie a stav pre kartu v Systém → Platobné brány.
import { createHmac } from "node:crypto";
import { hodnota, polozka } from "@/lib/pristupy.server";
import type { PolozkaKonfiguracie } from "@/lib/payment-gateways/types";

export const PROVIDER = "brevo";

export function brevoKluc(): string | null {
  return hodnota(PROVIDER, "BREVO_API_KEY")?.trim() || null;
}

/** Číslo zoznamu v Brevo (Contacts → Lists), kam idú odberatelia. */
export function brevoZoznam(): number | null {
  const n = Number(hodnota(PROVIDER, "BREVO_LIST_ID"));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Tajomstvo v adrese webhooku. Brevo webhooky nepodpisuje, takže jediná
 * ochrana je nehádateľná adresa. Odvodí sa zo serverového tajomstva —
 * netreba ďalšiu premennú a pri zmene tajomstva sa zmení aj ono.
 */
export function webhookKluc(): string | null {
  const zaklad = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!zaklad) return null;
  return createHmac("sha256", zaklad).update("brevo-webhook-v1").digest("hex").slice(0, 32);
}

export function webhookAdresa(): string | null {
  const k = webhookKluc();
  const web = (process.env.PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  return k && web ? `${web}/api/public/brevo/webhook?key=${k}` : null;
}

export function brevoKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER, {
      premenna: "BREVO_API_KEY",
      nazov: "API kľúč",
      popis: "Brevo → SMTP & API → API Keys → Generate. Začína na xkeysib-.",
      povinna: true,
      tajna: true,
    }),
    polozka(PROVIDER, {
      premenna: "BREVO_LIST_ID",
      nazov: "Číslo zoznamu",
      popis: "Brevo → Contacts → Lists — číslo zoznamu, kam pribúdajú odberatelia (napr. 7).",
      povinna: true,
    }),
  ];
}

/**
 * Stav pre administráciu: čo je nastavené, koľko je odberateľov a akú
 * adresu treba zadať v Brevo ako webhook pre odhlásenia.
 */
export async function brevoStav(): Promise<{ pripravene: boolean; detail: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const pocet = async (f: (q: ReturnType<typeof zaklad>) => ReturnType<typeof zaklad>) => {
    const { count } = await f(zaklad());
    return count ?? 0;
  };
  function zaklad() {
    return supabaseAdmin
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true });
  }
  const [aktivni, nepotvrdeni, caka, odhlaseni, chyby] = await Promise.all([
    pocet((q) => q.is("unsubscribed_at", null).not("confirmed_at", "is", null)),
    pocet((q) => q.is("unsubscribed_at", null).is("confirmed_at", null)),
    pocet((q) => q.eq("brevo_dirty", true)),
    pocet((q) => q.not("unsubscribed_at", "is", null)),
    pocet((q) => q.eq("brevo_dirty", true).not("brevo_error", "is", null)),
  ]);
  const cisla = `Odberatelia: ${aktivni}, nepotvrdení (z webu): ${nepotvrdeni}, odhlásení: ${odhlaseni}, čaká na prenos: ${caka}${chyby ? ` (z toho ${chyby} s chybou)` : ""}.`;
  const webhook = webhookAdresa();
  const navod = webhook
    ? ` Webhook pre odhlásenia (Brevo → Settings → Webhooks → Marketing, udalosti Unsubscribed a Marked as spam): ${webhook}`
    : "";
  if (!brevoKluc() || !brevoZoznam()) {
    return {
      pripravene: false,
      detail: `Nie je nastavený API kľúč alebo zoznam — súhlasy sa zbierajú a prenesú sa, keď ich doplníš. ${cisla}`,
    };
  }
  return { pripravene: true, detail: `Prenos beží v crone. ${cisla}${navod}` };
}
