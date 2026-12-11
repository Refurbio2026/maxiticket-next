// Odchod na affiliate partnera: zapíše klik a presmeruje (302).
//
//   /go/<provider>/<uuid>          podujatie (external_events) alebo zážitok
//                                  (external_experiences) — cieľ z databázy
//   /go/<provider>/hladaj?q=<text> vyhľadávanie u partnera (zážitky v meste,
//                                  sekundárny trh) — adresu skladá provider
//
// Cieľ sa NIKDY neberie z URL ako adresa: pri uuid len z databázy, pri
// hľadaní z `searchUrl()` providera (pevná doména partnera, `q` je len text).
// Inak by to bolo otvorené presmerovanie zneužiteľné na phishing.
//
// Každý klik dostane `click_id` (32 hex) — ide do `affiliate_clicks` a
// partnerovi ako clickref / subid / pubref, aby sa dali spárovať konverzie.
// Bez IP a osobných údajov: hash user-agenta a doména odkazujúcej stránky.
// Roboty sa nezapisujú. Zlyhanie zápisu presmerovanie nezastaví.
import { createFileRoute } from "@tanstack/react-router";
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { externalEventsEnabled, PROVIDER_REGEX, provider } from "@/lib/affiliate/index.ts";
import { jeRobot } from "@/lib/navstevnost/roboty";

const NENAJDENE = () =>
  new Response("Nenájdené", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
  });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function domenaOdkazu(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname.slice(0, 300) || null;
  } catch {
    return null;
  }
}

/** Cieľ z databázy: podujatie, inak zážitok. Provider v ceste musí sedieť. */
async function cielZDb(providerId: string, id: string) {
  const { data: ev } = await supabaseAdmin
    .from("external_events")
    .select("id, provider, url")
    .eq("id", id)
    .maybeSingle();
  if (ev)
    return ev.provider === providerId ? { url: ev.url, eventId: ev.id, experienceId: null } : null;
  const { data: zz } = await supabaseAdmin
    .from("external_experiences")
    .select("id, provider, url")
    .eq("id", id)
    .maybeSingle();
  if (zz)
    return zz.provider === providerId ? { url: zz.url, eventId: null, experienceId: zz.id } : null;
  return null;
}

async function handler({
  request,
  params,
}: {
  request: Request;
  params: { provider: string; id: string };
}) {
  if (!externalEventsEnabled(process.env)) return NENAJDENE();
  const providerId = decodeURIComponent(params.provider);
  if (!PROVIDER_REGEX.test(providerId)) return NENAJDENE();
  const p = provider(process.env, providerId);
  if (!p || !p.isEnabled()) return NENAJDENE();

  const clickId = randomBytes(16).toString("hex");
  let ciel: string | null = null;
  let eventId: string | null = null;
  let experienceId: string | null = null;

  if (UUID.test(params.id)) {
    const z = await cielZDb(providerId, params.id);
    if (!z || !/^https?:\/\//.test(z.url)) return NENAJDENE();
    ciel = p.withClickId(z.url, clickId);
    eventId = z.eventId;
    experienceId = z.experienceId;
  } else if (params.id === "hladaj") {
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    ciel = q && p.searchUrl ? p.searchUrl(q, clickId) : null;
    if (!ciel) return NENAJDENE();
  } else {
    return NENAJDENE();
  }

  const ua = request.headers.get("user-agent");
  if (!jeRobot(ua)) {
    const { error } = await supabaseAdmin.from("affiliate_clicks").insert({
      provider: providerId,
      external_event_id: eventId,
      external_experience_id: experienceId,
      click_id: clickId,
      referrer: domenaOdkazu(request.headers.get("referer")),
      user_agent_hash: ua ? createHash("sha256").update(ua).digest("hex") : null,
    });
    if (error) console.error("[go] zápis kliku zlyhal:", error.message);
  }

  return new Response(null, {
    status: 302,
    headers: {
      location: ciel,
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer-when-downgrade",
    },
  });
}

export const Route = createFileRoute("/go/$provider/$id")({
  server: { handlers: { GET: handler } },
});
