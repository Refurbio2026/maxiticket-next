// GET /api/flights/homepage — akciové letenky a obľúbené destinácie pre homepage.
//
// Verejný endpoint, číta výhradne z cache (Travelpayouts nevolá nikdy). Pri
// akejkoľvek chybe vráti prázdne sekcie, nie 500 — homepage sa kvôli letenkám
// nesmie pokaziť. Brzda je v pamäti procesu: odpoveď je lacná a hit_rate_limit
// v databáze by stál viac než samotná odpoveď.
import { createFileRoute } from "@tanstack/react-router";
import { PRAZDNA_ODPOVED } from "@/lib/letenky/data";
import { jeVerejnaIp } from "@/lib/ip";

const OKNO_MS = 60_000;
const NA_IP = 60;
// Kým OPNsense prepisuje zdrojovú adresu, IP nerozlišuje návštevníkov —
// vtedy platí spoločný voľnejší strop (pozri client-ip.server.ts).
const SPOLOCNY = 3000;
const pocty = new Map<string, { od: number; n: number }>();

function pustit(ip: string): boolean {
  const kluc = jeVerejnaIp(ip) ? `ip:${ip}` : "spolocny";
  const strop = kluc === "spolocny" ? SPOLOCNY : NA_IP;
  const teraz = Date.now();
  const z = pocty.get(kluc);
  if (!z || teraz - z.od > OKNO_MS) {
    if (pocty.size > 5000) pocty.clear();
    pocty.set(kluc, { od: teraz, n: 1 });
    return true;
  }
  z.n++;
  return z.n <= strop;
}

const json = (data: unknown, stav = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status: stav,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });

export const Route = createFileRoute("/api/flights/homepage")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const ip = request.headers.get("x-real-ip")?.trim() ?? "";
        if (!pustit(ip)) return json(PRAZDNA_ODPOVED, 429, { "retry-after": "60" });
        try {
          const { snimok } = await import("@/lib/letenky/letenky.server");
          return json(await snimok(), 200, { "cache-control": "public, max-age=300" });
        } catch {
          return json(PRAZDNA_ODPOVED, 200, { "cache-control": "no-store" });
        }
      },
    },
  },
});
