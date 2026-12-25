// Hlásenia prehliadača o porušení Content-Security-Policy (zatiaľ report-only).
// Zapisuje do logu riadky `[csp] <smernica> <doména> <stránka>`, každú
// kombináciu najviac raz za hodinu, aby log nezaplavil jeden návštevník.
import { createFileRoute } from "@tanstack/react-router";
import { citajHlasenia } from "@/lib/csp-hlasenie";

const MAX_TELO = 16 * 1024;
const videne = new Map<string, number>();

async function handler({ request }: { request: Request }) {
  const dlzka = Number(request.headers.get("content-length") ?? "0");
  if (dlzka > MAX_TELO) return new Response(null, { status: 413 });
  const telo = (await request.text()).slice(0, MAX_TELO);
  const teraz = Date.now();
  if (videne.size > 500) {
    for (const [k, t] of videne) if (teraz - t > 3_600_000) videne.delete(k);
    if (videne.size > 500) videne.clear();
  }
  for (const h of citajHlasenia(telo)) {
    const kluc = `${h.smernica}|${h.zdroj}`;
    const posledne = videne.get(kluc);
    if (posledne && teraz - posledne < 3_600_000) continue;
    videne.set(kluc, teraz);
    console.warn(`[csp] ${h.smernica} ${h.zdroj} ${h.stranka}`);
  }
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/public/csp-report")({
  server: { handlers: { POST: handler } },
});
