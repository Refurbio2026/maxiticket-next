// Podpis odkazov sledovania organizátora (potvrdenie a odhlásenie).
import { createHmac, timingSafeEqual } from "node:crypto";

function tajomstvo(): string {
  const s = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Chýba TICKET_QR_SECRET");
  return s;
}

export type UcelOdkazu = "potvrdit" | "odhlasit";

/** Token viaže účel, id sledovania aj e-mail — zmena adresy starý odkaz zneplatní. */
export function podpisSledovania(ucel: UcelOdkazu, id: string, email: string): string {
  return createHmac("sha256", tajomstvo())
    .update(`sledovanie:${ucel}:${id}:${email.trim().toLowerCase()}`)
    .digest("base64url")
    .slice(0, 32);
}

export function overSledovanie(ucel: UcelOdkazu, id: string, email: string, token: string): boolean {
  const ocakavany = Buffer.from(podpisSledovania(ucel, id, email));
  const dany = Buffer.from(token || "");
  return dany.length === ocakavany.length && timingSafeEqual(dany, ocakavany);
}

export function odkazSledovania(ucel: UcelOdkazu, id: string, email: string): string {
  const web = (process.env.PUBLIC_SITE_URL || "https://eticketo.eu").replace(/\/+$/, "");
  return `${web}/sledovanie/${ucel}?id=${id}&t=${podpisSledovania(ucel, id, email)}`;
}
