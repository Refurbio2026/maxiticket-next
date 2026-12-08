// Odhlásenie z noviniek odkazom z e-mailu (aj jedným klikom, RFC 8058).
//
// Odkaz nesie e-mail a HMAC podpis — bez podpisu by sa dal odhlásiť ktokoľvek
// podľa adresy. Odhlásenie zapíše `newsletter_subscribers.unsubscribed_at`
// (a `brevo_dirty`, aby ho cron poslal aj do Breva); riadok sa nemaže, je
// dôkazom, že súhlas bol odvolaný.
import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { siteUrl } from "@/lib/site-url.server";

function tajomstvo(): string {
  const s = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Chýba TICKET_QR_SECRET pre odkazy na odhlásenie.");
  return s;
}

const b64url = (b: Buffer) => b.toString("base64url");

export function podpisOdhlasenia(email: string): string {
  return b64url(
    crypto
      .createHmac("sha256", tajomstvo())
      .update(`odhlasenie:${email.trim().toLowerCase()}`)
      .digest(),
  ).slice(0, 32);
}

export function overOdhlasenie(eB64: string, t: string): string | null {
  let email: string;
  try {
    email = Buffer.from(eB64, "base64url").toString("utf8").trim().toLowerCase();
  } catch {
    return null;
  }
  if (!email || email.length > 320 || !email.includes("@")) return null;
  const ocak = Buffer.from(podpisOdhlasenia(email));
  const dane = Buffer.from(String(t));
  return ocak.length === dane.length && crypto.timingSafeEqual(ocak, dane) ? email : null;
}

/** Parametre odkazu (`?e=…&t=…`). */
export function parametreOdhlasenia(email: string): string {
  const e = b64url(Buffer.from(email.trim().toLowerCase()));
  return `e=${e}&t=${podpisOdhlasenia(email)}`;
}

/** Stránka s potvrdením (pre ľudí). */
export function odkazOdhlasenia(email: string): string {
  return `${siteUrl()}/newsletter/odhlasit?${parametreOdhlasenia(email)}`;
}

/** Endpoint pre jeden klik z poštového klienta (POST, List-Unsubscribe-Post). */
export function odkazOdhlaseniaJednymKlikom(email: string): string {
  return `${siteUrl()}/api/public/newsletter/odhlasit?${parametreOdhlasenia(email)}`;
}

export async function odhlasEmail(email: string): Promise<boolean> {
  const vzor = email.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabaseAdmin
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: new Date().toISOString(), brevo_dirty: true })
    .ilike("email", vzor)
    .is("unsubscribed_at", null)
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
