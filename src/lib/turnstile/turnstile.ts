// Cloudflare Turnstile — čistá logika overenia odpovede (bez siete), aby sa
// dala otestovať.

export type OdpovedTurnstile = {
  success?: boolean;
  "error-codes"?: string[];
  hostname?: string;
  action?: string;
};

/**
 * Prešlo overenie? Okrem `success` sa kontroluje aj akcia (token z registrácie
 * sa nesmie použiť na prihlásenie) a — keď ju Cloudflare vráti — doména.
 */
export function overOdpoved(
  o: OdpovedTurnstile,
  akcia: string,
  povoleneDomeny: string[],
): { ok: true } | { ok: false; dovod: string } {
  if (!o.success) return { ok: false, dovod: (o["error-codes"] ?? []).join(",") || "neuspech" };
  if (o.action && o.action !== akcia) return { ok: false, dovod: `akcia:${o.action}` };
  if (
    o.hostname &&
    povoleneDomeny.length &&
    !povoleneDomeny.some((d) => jeDomena(o.hostname!, d))
  ) {
    return { ok: false, dovod: `domena:${o.hostname}` };
  }
  return { ok: true };
}

function jeDomena(host: string, domena: string): boolean {
  const h = host.toLowerCase();
  const d = domena.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}
