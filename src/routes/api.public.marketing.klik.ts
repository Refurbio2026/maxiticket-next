// Odkaz z marketingového e-mailu: zapíše klik a presmeruje na náš web.
//
// Cieľ je len cesta na našom webe (`bezpecnaCesta`) — nie otvorené
// presmerovanie. UTM značky pravidla pridá server podľa tokenu, aby sa nákup
// z e-mailu dal spočítať (`orders.utm_campaign = auto_<pravidlo>`).
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { bezpecnaCesta, sUtm, type Pravidlo } from "@/lib/marketing-auto/pravidla";

async function handler({ request }: { request: Request }) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t") ?? "";
  let ciel = bezpecnaCesta(url.searchParams.get("u"));
  if (/^[0-9a-f]{32}$/.test(token)) {
    const { data } = await supabaseAdmin
      .from("marketing_odoslane")
      .select("pravidlo, kliknute_at")
      .eq("token", token)
      .maybeSingle();
    if (data) {
      ciel = sUtm(ciel, data.pravidlo as Pravidlo);
      if (!data.kliknute_at) {
        await supabaseAdmin
          .from("marketing_odoslane")
          .update({ kliknute_at: new Date().toISOString() })
          .eq("token", token)
          .is("kliknute_at", null);
      }
    }
  }
  return new Response(null, {
    status: 302,
    headers: { location: ciel, "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/public/marketing/klik")({
  server: { handlers: { GET: handler } },
});
