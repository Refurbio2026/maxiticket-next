// Webhook z Breva — odhlásenie z newslettera.
//
// Brevo webhooky nepodpisuje; adresa nesie nehádateľný kľúč odvodený zo
// serverového tajomstva (brevo/nastavenia.server.ts). Telo sa používa LEN
// na odhlásenie — horšie, čo by podvrhnutá požiadavka s uniknutým kľúčom
// dokázala, je odhlásiť niekoho z newslettera. Prihlásiť nikoho nevie.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { webhookKluc } from "@/lib/brevo/nastavenia.server";
import { jeOdhlasenie } from "@/lib/brevo/brevo";

function rovnake(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const json = (status: number, telo: unknown) =>
  new Response(JSON.stringify(telo), { status, headers: { "content-type": "application/json" } });

async function handler({ request }: { request: Request }) {
  const kluc = webhookKluc();
  const podany = new URL(request.url).searchParams.get("key") || "";
  if (!kluc || !rovnake(kluc, podany)) return json(404, { error: "Not found" });

  let telo: unknown;
  try {
    telo = await request.json();
  } catch {
    return json(400, { error: "Neplatné telo" });
  }
  // Brevo posiela jednu udalosť, niektoré nastavenia aj pole udalostí.
  const udalosti = (Array.isArray(telo) ? telo : [telo]) as Record<string, unknown>[];
  let odhlasenych = 0;
  for (const u of udalosti.slice(0, 500)) {
    const email = typeof u?.email === "string" ? u.email.trim() : "";
    if (!email || !jeOdhlasenie(u.event)) continue;
    const { data } = await supabaseAdmin
      .from("newsletter_subscribers")
      .update({
        unsubscribed_at: new Date().toISOString(),
        // Brevo o odhlásení vie — netreba mu ho posielať späť.
        brevo_dirty: false,
      })
      .ilike(
        "email",
        email.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .is("unsubscribed_at", null)
      .select("id");
    odhlasenych += data?.length ?? 0;
  }
  return json(200, { ok: true, odhlasenych });
}

export const Route = createFileRoute("/api/public/brevo/webhook")({
  server: { handlers: { POST: handler } },
});
