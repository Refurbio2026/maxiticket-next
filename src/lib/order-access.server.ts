// Server-only per-order access token.
//
// Order summaries (customer PII, invoice links) must not be readable by anyone
// who merely guesses/obtains an order UUID. We derive a short HMAC token from
// the order id and require it to reveal personal data. The token is generated
// server-side (embedded in the GoPay return URL) so the buyer's own device can
// see their details, while a stranger with just the order id cannot.
import crypto from "crypto";

function getSecret(): string {
  const secret = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error(
      "Chýba TICKET_QR_SECRET (alebo SUPABASE_SERVICE_ROLE_KEY) pre prístupové tokeny.",
    );
  }
  return secret;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function signOrderAccess(orderId: string): string {
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update("order:" + orderId)
    .digest()
    .slice(0, 16);
  return b64url(sig);
}

export function verifyOrderAccess(orderId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = signOrderAccess(orderId);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function podpis(ucel: string, id: string): string {
  return b64url(
    crypto
      .createHmac("sha256", getSecret())
      .update(ucel + ":" + id)
      .digest()
      .slice(0, 16),
  );
}

function rovnake(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Token na JEDNU vstupenku (Apple Wallet). Z QR kódu jednej vstupenky sa
 * nesmie dať vyrobiť token celej objednávky — ten otvára meno, e-mail, faktúru
 * aj QR ostatných vstupeniek.
 */
export function signTicketAccess(ticketId: string): string {
  return podpis("ticket", ticketId);
}

export function verifyTicketAccess(ticketId: string, token: string | null | undefined): boolean {
  return !!token && rovnake(token, signTicketAccess(ticketId));
}

/**
 * Podpis návratovej adresy brány (tatrapay+). Návratová routa vydáva token
 * objednávky; bez podpisu by si ho ktokoľvek vypýtal pre ľubovoľné `orderId`.
 */
export function signReturnUrl(orderId: string): string {
  return podpis("return", orderId);
}

export function verifyReturnUrl(orderId: string, token: string | null | undefined): boolean {
  return !!token && rovnake(token, signReturnUrl(orderId));
}
