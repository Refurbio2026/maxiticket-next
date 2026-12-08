// Webhook Telegram bota pre skupinu eTicketa.
//
// Telegram posiela hlavičku X-Telegram-Bot-Api-Secret-Token s tajomstvom
// nastaveným pri setWebhook (`scripts/telegram-nastav.mjs`). Bez tajomstva
// v prostredí je routa mŕtva (404), so zlým tajomstvom tiež 404.
// Odpovedáme 200 aj pri chybe spracovania — inak by Telegram tú istú
// aktualizáciu posielal dokola a zablokoval ďalšie.
import { createFileRoute } from "@tanstack/react-router";
import {
  rovnakeTajomstvo,
  spracujUpdate,
  webhookTajomstvo,
} from "@/lib/telegram/telegram-webhook.server";
import type { TgUpdate } from "@/lib/telegram/telegram";

const json = (status: number, telo: unknown) =>
  new Response(JSON.stringify(telo), { status, headers: { "content-type": "application/json" } });

async function handler({ request }: { request: Request }) {
  const tajomstvo = webhookTajomstvo();
  const podane = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!tajomstvo || !rovnakeTajomstvo(tajomstvo, podane)) return json(404, { error: "Not found" });

  // Aktualizácia má pár kB; 1 MB je veľkorysý strop proti nafúknutému telu.
  const dlzka = Number(request.headers.get("content-length") || "0");
  if (dlzka > 1_000_000) return json(413, { error: "Príliš veľké" });

  let telo: TgUpdate;
  try {
    telo = (await request.json()) as TgUpdate;
  } catch {
    return json(200, { ok: true });
  }
  try {
    const vysledok = await spracujUpdate(telo);
    if (vysledok.startsWith("párovanie") || vysledok.startsWith("chyba")) {
      console.log("telegram:", vysledok, telo?.message?.chat?.id ?? "");
    }
  } catch (e) {
    console.error("telegram webhook:", e instanceof Error ? e.message : e);
  }
  return json(200, { ok: true });
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: { handlers: { POST: handler } },
});
