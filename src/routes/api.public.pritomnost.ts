// Hlásenie „som na tejto stránke“ z prehliadača (pozri lib/pritomnost).
// Žiadne cookies ani IP — len náhodné id stránky (žije v pamäti karty) a cesta.
import { createFileRoute } from "@tanstack/react-router";
import { nehlasit, podujatieZCesty, stavZCesty } from "@/lib/pritomnost/pritomnost";
import { zapisPritomnost } from "@/lib/pritomnost/pritomnost.server";
import { normalizujDomenu } from "@/lib/tenanty";

async function handler({ request }: { request: Request }) {
  try {
    const telo = (await request.json()) as { id?: unknown; cesta?: unknown };
    const id = typeof telo.id === "string" ? telo.id : "";
    const cesta = typeof telo.cesta === "string" ? telo.cesta.slice(0, 300) : "";
    if (/^[a-z0-9]{12,40}$/i.test(id) && cesta.startsWith("/") && !nehlasit(cesta)) {
      const ua = request.headers.get("user-agent") ?? "";
      if (!/bot|crawl|spider|headless|lighthouse|preview/i.test(ua)) {
        const host = normalizujDomenu(
          request.headers.get("x-forwarded-host") || request.headers.get("host") || "",
        ).slice(0, 80);
        zapisPritomnost(id, { stav: stavZCesty(cesta), podujatie: podujatieZCesty(cesta), host });
      }
    }
  } catch {
    /* nečitateľné telo — ignorovať */
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/public/pritomnost")({
  server: { handlers: { POST: handler } },
});
