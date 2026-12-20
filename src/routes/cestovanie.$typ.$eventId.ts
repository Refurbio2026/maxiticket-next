// Odchod na ubytovanie / výlety k podujatiu cez Travelpayouts (302).
//
//   /cestovanie/ubytovanie/<id podujatia>
//   /cestovanie/vylety/<id podujatia>
//
// Cieľ sa skladá zo šablóny v admine a mesta + dátumu podujatia z databázy —
// nikdy z URL (inak otvorené presmerovanie). Partnerský odkaz vytvorí
// Travelpayouts pri kliku so sub_id = click_id; keď API zlyhá, návštevník ide
// na pôvodnú adresu (bez provízie) a chyba sa zaloguje. Klik sa zapíše do
// affiliate_clicks bez IP (hash user-agenta, doména odkazujúcej stránky).
import { createFileRoute } from "@tanstack/react-router";
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pripravPristupy } from "@/lib/pristupy.server";
import { jeRobot } from "@/lib/navstevnost/roboty";
import {
  dalsiDen,
  doplnSablonu,
  jeTypCestovania,
  mestoNaHladanie,
} from "@/lib/travelpayouts/odkazy";
import { sablonaTypu, vytvorPartnerskyOdkaz } from "@/lib/travelpayouts/nastavenia.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
  params: { typ: string; eventId: string };
}) {
  if (!jeTypCestovania(params.typ) || !UUID.test(params.eventId)) return NENAJDENE();
  await pripravPristupy();
  const sablona = sablonaTypu(params.typ);
  if (!sablona) return NENAJDENE();

  const { data: ev } = await supabaseAdmin
    .from("events")
    .select("id, city, event_date, status")
    .eq("id", params.eventId)
    .maybeSingle();
  if (!ev || ev.status !== "published" || !ev.city) return NENAJDENE();

  const od = ev.event_date ?? new Date().toISOString().slice(0, 10);
  const ciel = doplnSablonu(sablona, { mesto: mestoNaHladanie(ev.city), od, do: dalsiDen(od) });
  if (!ciel) return NENAJDENE();

  const clickId = randomBytes(16).toString("hex");
  const { url: partner, chyba } = await vytvorPartnerskyOdkaz(ciel, clickId);
  if (chyba) console.error("[travelpayouts] partnerský odkaz zlyhal:", chyba);

  const ua = request.headers.get("user-agent");
  if (!jeRobot(ua)) {
    const { error } = await supabaseAdmin.from("affiliate_clicks").insert({
      provider: `travelpayouts:${params.typ}`,
      event_id: ev.id,
      click_id: clickId,
      referrer: domenaOdkazu(request.headers.get("referer")),
      user_agent_hash: ua ? createHash("sha256").update(ua).digest("hex") : null,
    });
    if (error) console.error("[travelpayouts] zápis kliku zlyhal:", error.message);
  }

  return new Response(null, {
    status: 302,
    headers: {
      location: partner ?? ciel,
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer-when-downgrade",
    },
  });
}

export const Route = createFileRoute("/cestovanie/$typ/$eventId")({
  server: { handlers: { GET: handler } },
});
