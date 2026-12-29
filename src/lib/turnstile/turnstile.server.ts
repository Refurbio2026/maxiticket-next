// Cloudflare Turnstile pri prihlásení a registrácii na webe.
//
// Kľúče sa zadávajú v admine (Systém → Integrácie → Cloudflare Turnstile),
// tajný kľúč sa ukladá zašifrovane a do prehliadača nejde nikdy. Kým nie sú
// zadané oba kľúče, overenie je vypnuté a prihlásenie funguje ako predtým.
//
// Mobilné appky sa prihlasujú priamo cez Supabase a overením neprechádzajú
// (rozhodnutie 29. 12. 2026) — ochrana je na webových formulároch.
import { domenyTenantov } from "@/lib/znacka/znacka.server";
import { hodnota, polozka, pripravPristupy } from "@/lib/pristupy.server";
import type { PolozkaKonfiguracie } from "@/lib/payment-gateways/types";
import { overOdpoved, type OdpovedTurnstile } from "./turnstile";

export const PROVIDER_TURNSTILE = "cloudflare_turnstile";
const DOMENY = ["eticketo.eu", "eticketo.com", "localhost", "127.0.0.1"];

export function turnstileKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER_TURNSTILE, {
      premenna: "TURNSTILE_SITE_KEY",
      nazov: "Site key (verejný)",
      popis:
        "Cloudflare → Turnstile → Add widget: doména eticketo.eu (a eticketo.com, domény whitelabel tenantov), režim Managed. Site key je verejný, ukazuje sa v prehliadači.",
      povinna: true,
    }),
    polozka(PROVIDER_TURNSTILE, {
      premenna: "TURNSTILE_SECRET_KEY",
      nazov: "Secret key",
      popis: "Z toho istého widgetu. Ostáva len na serveri.",
      povinna: true,
      tajna: true,
    }),
  ];
}

function kluce(): { site: string; secret: string } | null {
  const site = hodnota(PROVIDER_TURNSTILE, "TURNSTILE_SITE_KEY")?.trim();
  const secret = hodnota(PROVIDER_TURNSTILE, "TURNSTILE_SECRET_KEY")?.trim();
  return site && secret ? { site, secret } : null;
}

export function turnstileStav(): { pripravene: boolean; detail: string } {
  return kluce()
    ? { pripravene: true, detail: "Zapnuté — prihlásenie a registrácia na webe sa overujú." }
    : { pripravene: false, detail: "Vypnuté — chýba site key alebo secret key." };
}

/** Verejný site key, keď je overenie zapnuté; inak `null`. */
export async function verejnyKluc(): Promise<string | null> {
  await pripravPristupy();
  return kluce()?.site ?? null;
}

/**
 * Overí token z widgetu. Pri vypnutom overení prejde vždy. Keď Cloudflare
 * neodpovie, prihlásenie sa radšej odmietne — inak by výpadok vypol ochranu.
 */
export async function overTurnstile(
  token: string | null | undefined,
  akcia: "login" | "signup",
  ip: string | null,
): Promise<{ ok: true } | { ok: false; chyba: string }> {
  await pripravPristupy();
  const k = kluce();
  if (!k) return { ok: true };
  if (!token) return { ok: false, chyba: "Potvrď, prosím, že nie si robot." };
  try {
    const telo = new URLSearchParams({ secret: k.secret, response: token });
    if (ip) telo.set("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: telo,
      signal: AbortSignal.timeout(8000),
    });
    const o = (await r.json()) as OdpovedTurnstile;
    // Whitelabel: aj domény aktívnych tenantov (napr. maxiticket.sk).
    const v = overOdpoved(o, akcia, [...DOMENY, ...(await domenyTenantov())]);
    if (v.ok) return { ok: true };
    console.warn(`[turnstile] zamietnuté (${akcia}): ${v.dovod}`);
    return { ok: false, chyba: "Overenie „nie som robot“ neprešlo. Skús to znova." };
  } catch (e) {
    console.error("[turnstile] overenie zlyhalo:", e);
    return { ok: false, chyba: "Overenie „nie som robot“ sa nepodarilo. Skús to o chvíľu." };
  }
}
