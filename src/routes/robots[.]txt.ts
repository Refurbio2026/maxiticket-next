// robots.txt — hlavne kvôli odkazu na mapu stránok.
//
// Administrácia, pokladňa a čítačka do vyhľadávania nepatria: sú za
// prihlásením, takže robot z nich aj tak nič nedostane, len by na ne míňal
// čas a v prehľadoch by sa objavovali ako chyby.
import { createFileRoute } from "@tanstack/react-router";
import { adresaPreHost, siteUrl } from "@/lib/site-url.server";
import { kontextZHosta } from "@/lib/subdomena.server";
import { adresaSubdomeny } from "@/lib/subdomena";

async function handler({ request }: { request: Request }) {
  // Subdoména organizátora má vlastnú mapu stránok (len jej koreň).
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const kontext = await kontextZHosta(host).catch(() => null);
  const origin =
    kontext?.subdomena && kontext.organizer_id
      ? adresaSubdomeny(kontext.subdomena, siteUrl())
      : await adresaPreHost(host);
  const telo = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /organizer
Disallow: /scanner
Disallow: /checkout
Disallow: /account
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
`;
  return new Response(telo, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}

export const Route = createFileRoute("/robots.txt")({
  server: { handlers: { GET: handler } },
});
