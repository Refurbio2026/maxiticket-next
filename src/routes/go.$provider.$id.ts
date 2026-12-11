// Odchod na affiliate partnera: zapíše klik a presmeruje (302) na sledovaný
// odkaz uložený v `external_events.url`.
//
// Cieľ sa NIKDY neberie z URL ani z tela — len z databázy podľa id. Inak by to
// bolo otvorené presmerovanie, ktoré by sa dalo zneužiť na phishing pod našou
// doménou. Provider v ceste musí sedieť so záznamom.
//
// Klik sa ukladá bez IP a bez osobných údajov: hash user-agenta (aby sa dali
// odfiltrovať opakované kliky) a len doména odkazujúcej stránky. Roboty sa
// nezapisujú. Zlyhanie zápisu presmerovanie nezastaví.
import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { externalEventsEnabled } from "@/lib/affiliate/index.ts";
import { jeRobot } from "@/lib/navstevnost/roboty";

const NENAJDENE = () =>
  new Response("Nenájdené", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
  });

function domenaOdkazu(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname.slice(0, 300) || null;
  } catch {
    return null;
  }
}

async function handler({
  request,
  params,
}: {
  request: Request;
  params: { provider: string; id: string };
}) {
  if (!externalEventsEnabled(process.env)) return NENAJDENE();
  if (!/^[0-9a-f-]{36}$/i.test(params.id) || !/^[a-z]{2,20}$/.test(params.provider)) {
    return NENAJDENE();
  }
  const { data: ev } = await supabaseAdmin
    .from("external_events")
    .select("id, provider, url")
    .eq("id", params.id)
    .maybeSingle();
  if (!ev || ev.provider !== params.provider || !/^https?:\/\//.test(ev.url)) return NENAJDENE();

  const ua = request.headers.get("user-agent");
  if (!jeRobot(ua)) {
    const { error } = await supabaseAdmin.from("affiliate_clicks").insert({
      provider: ev.provider,
      external_event_id: ev.id,
      referrer: domenaOdkazu(request.headers.get("referer")),
      user_agent_hash: ua ? createHash("sha256").update(ua).digest("hex") : null,
    });
    if (error) console.error("[go] zápis kliku zlyhal:", error.message);
  }

  return new Response(null, {
    status: 302,
    headers: {
      location: ev.url,
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer-when-downgrade",
    },
  });
}

export const Route = createFileRoute("/go/$provider/$id")({
  server: { handlers: { GET: handler } },
});
