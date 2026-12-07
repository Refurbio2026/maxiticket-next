// Podpis odkazu na potvrdenie odberu newslettera.
import { createHmac, timingSafeEqual } from "node:crypto";

function tajomstvo(): string {
  const s = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Chýba TICKET_QR_SECRET");
  return s;
}

/** Token viaže id odberateľa aj e-mail — zmena adresy starý odkaz zneplatní. */
export function podpisPotvrdenia(id: string, email: string): string {
  return createHmac("sha256", tajomstvo())
    .update(`newsletter:${id}:${email.trim().toLowerCase()}`)
    .digest("base64url")
    .slice(0, 32);
}

export function overPotvrdenie(id: string, email: string, token: string): boolean {
  const ocakavany = Buffer.from(podpisPotvrdenia(id, email));
  const dany = Buffer.from(token || "");
  return dany.length === ocakavany.length && timingSafeEqual(dany, ocakavany);
}
