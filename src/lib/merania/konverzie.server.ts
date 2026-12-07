// Odoslanie zaplateného nákupu do Meta a TikToku zo servera.
//
// Volá sa z `dokoncZaplatenu` (order-settlement.server.ts) — teda raz, po
// tom, čo objednávka naozaj prešla na zaplatenú. Zlyhanie sa zapíše do
// `conversion_logs` a NIKDY nezhodí doúčtovanie platby.
//
// Pravidlá:
//  • bez `marketing_consent` sa neposiela nič,
//  • platforma bez tokenu sa preskočí (konfigurácia v Systém → Platobné
//    brány → Merania),
//  • `conversions_sent_at` zabráni druhému odoslaniu; platformy navyše
//    spájajú podľa event_id (= číslo objednávky),
//  • po odoslaní sa zmaže `conversion_context` (cookie a user-agent) —
//    ďalej ho nepotrebujeme a nemáme dôvod ho držať.
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hodnota, pripravPristupy } from "@/lib/pristupy.server";
import { overId } from "./kody";
import { metaTelo, tiktokTelo, type KontextKonverzie, type NakupPreKonverziu } from "./konverzie";
import { PROVIDER } from "./nastavenia.server";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const META_API = "https://graph.facebook.com/v21.0";
const TIKTOK_API = "https://business-api.tiktok.com/open_api/v1.3/event/track/";

async function zapis(orderId: string, platform: "meta" | "tiktok", ok: boolean, detail: string) {
  await supabaseAdmin.from("conversion_logs").insert({
    order_id: orderId,
    platform,
    status: ok ? "ok" : "error",
    detail: detail.slice(0, 1000),
  });
}

export async function posliKonverzieNakupu(orderId: string): Promise<void> {
  const { data: o } = await supabaseAdmin
    .from("orders")
    .select(
      "id, event_id, total_amount, currency, paid_at, customer_email, customer_phone, customer_name, click_id_type, click_id, marketing_consent, conversion_context, conversions_sent_at",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!o || !o.marketing_consent || o.conversions_sent_at) return;
  if (Number(o.total_amount) <= 0) return;

  await pripravPristupy();
  const metaPixel = overId("metaPixel", hodnota(PROVIDER, "MERANIA_META_PIXEL"));
  const metaToken = hodnota(PROVIDER, "MERANIA_META_CAPI_TOKEN");
  const tiktokPixel = overId("tiktokPixel", hodnota(PROVIDER, "MERANIA_TIKTOK_PIXEL"));
  const tiktokToken = hodnota(PROVIDER, "MERANIA_TIKTOK_EVENTS_TOKEN");
  const posielaMeta = !!(metaPixel && metaToken);
  const posielaTiktok = !!(tiktokPixel && tiktokToken);
  if (!posielaMeta && !posielaTiktok) return;

  const web = (process.env.PUBLIC_SITE_URL || "https://eticketo.eu").replace(/\/+$/, "");
  const n: NakupPreKonverziu = {
    orderId: o.id,
    cas: Math.floor(new Date(o.paid_at ?? Date.now()).getTime() / 1000),
    suma: Number(o.total_amount),
    mena: (o.currency || "EUR").toUpperCase(),
    email: o.customer_email,
    telefon: o.customer_phone,
    meno: o.customer_name,
    url: `${web}/events/${o.event_id}`,
    clickIdType: o.click_id_type,
    clickId: o.click_id,
    kontext: (o.conversion_context as KontextKonverzie | null) ?? {},
  };

  const ulohy: Promise<void>[] = [];
  if (posielaMeta) {
    ulohy.push(
      (async () => {
        try {
          const res = await fetch(
            `${META_API}/${metaPixel}/events?access_token=${encodeURIComponent(metaToken!)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(metaTelo(n, sha256, hodnota(PROVIDER, "MERANIA_META_TEST_KOD"))),
              signal: AbortSignal.timeout(10_000),
            },
          );
          const text = await res.text();
          await zapis(
            o.id,
            "meta",
            res.ok,
            res.ok ? text.slice(0, 200) : `HTTP ${res.status}: ${text}`,
          );
        } catch (e) {
          await zapis(o.id, "meta", false, e instanceof Error ? e.message : String(e));
        }
      })(),
    );
  }
  if (posielaTiktok) {
    ulohy.push(
      (async () => {
        try {
          const res = await fetch(TIKTOK_API, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Access-Token": tiktokToken! },
            body: JSON.stringify(tiktokTelo(n, tiktokPixel!, sha256)),
            signal: AbortSignal.timeout(10_000),
          });
          const text = await res.text();
          // TikTok vracia 200 aj pri chybe; rozhoduje `code` v tele (0 = OK).
          let ok = res.ok;
          try {
            ok = ok && (JSON.parse(text) as { code?: number }).code === 0;
          } catch {
            ok = false;
          }
          await zapis(o.id, "tiktok", ok, ok ? text.slice(0, 200) : `HTTP ${res.status}: ${text}`);
        } catch (e) {
          await zapis(o.id, "tiktok", false, e instanceof Error ? e.message : String(e));
        }
      })(),
    );
  }
  await Promise.all(ulohy);

  await supabaseAdmin
    .from("orders")
    .update({ conversions_sent_at: new Date().toISOString(), conversion_context: null })
    .eq("id", o.id);
}
