// Mapa stránok pre vyhľadávače.
//
// Bez nej sa Google k jednotlivým podujatiam dostane len cez odkazy
// z katalógu, čo pri termínoch, ktoré rýchlo pribúdajú a miznú, znamená
// oneskorenie. Pri ticketingu je organické vyhľadávanie najlacnejší zdroj
// návštevnosti, aký existuje.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { siteUrl } from "@/lib/site-url.server";
import { podujatiaSBuducimTerminom } from "@/lib/podujatia-v-predaji.server";
import { externalEventsEnabled } from "@/lib/affiliate/index.ts";
import { cestaPodujatia } from "@/lib/adresa-podujatia";

/** XML nepustí surové `&`, `<` ani `>` — adresy podujatí ich obsahovať môžu. */
function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function handler() {
  const origin = siteUrl();

  // `/account` ani `/checkout` sem nepatria — sú za prihlásením a robots.txt
  // ich zakazuje; mať ich v mape by si protirečilo.
  const staticke = [
    "",
    "/events",
    "/artists",
    "/support",
    "/contact",
    "/doprava-a-platba",
    "/partners",
    "/impressum",
    // Zahraničné podujatia: len zoznam (detaily sú noindex) a len pri zapnutej sekcii.
    ...(externalEventsEnabled(process.env) ? ["/zahranicie", "/zazitky"] : []),
  ];
  // Obchodné podmienky a ďalšie obsahové stránky — len publikované,
  // nepublikovaná sa navonok tvári, že neexistuje.
  const { data: stranky } = await supabaseAdmin
    .from("site_pages")
    .select("slug, updated_at")
    .eq("published", true)
    .limit(500);
  // Verejné profily organizátorov (/o/<subdoména>) — tie isté, ktoré vie
  // zobraziť stránka profilu.
  const { data: organizatori } = await supabaseAdmin
    .from("public_organizers")
    .select("subdomain")
    .not("subdomain", "is", null)
    .limit(2000);
  const { data: podujatia } = await supabaseAdmin
    .from("events")
    .select("id, slug, updated_at")
    .eq("status", "published")
    .order("updated_at", { ascending: false })
    .limit(5000);
  // Odohrané podujatia do mapy nepatria — vyhľadávač by posielal ľudí na
  // predaj, ktorý sa skončil.
  const buduce = await podujatiaSBuducimTerminom();

  const { data: serie } = await supabaseAdmin
    .from("event_groups")
    .select("slug, updated_at")
    .eq("active", true)
    .limit(500);

  const polozky = [
    ...staticke.map(
      (cesta) => `  <url><loc>${xml(origin + cesta)}</loc><changefreq>daily</changefreq></url>`,
    ),
    ...(stranky || []).map(
      (p) =>
        `  <url><loc>${xml(`${origin}/p/${p.slug}`)}</loc>` +
        `<lastmod>${new Date(p.updated_at).toISOString().slice(0, 10)}</lastmod>` +
        `<changefreq>monthly</changefreq></url>`,
    ),
    ...(organizatori || [])
      .filter((o) => o.subdomain)
      .map(
        (o) =>
          `  <url><loc>${xml(`${origin}/o/${o.subdomain}`)}</loc><changefreq>weekly</changefreq></url>`,
      ),
    ...(serie || []).map(
      (g) =>
        `  <url><loc>${xml(`${origin}/seria/${g.slug}`)}</loc>` +
        `<lastmod>${new Date(g.updated_at).toISOString().slice(0, 10)}</lastmod>` +
        `<changefreq>daily</changefreq></url>`,
    ),
    ...(podujatia || [])
      .filter((e) => buduce.has(e.id))
      .map(
        (e) =>
          // Kanonická textová adresa; stará `/events/<id>` na ňu presmeruje.
          `  <url><loc>${xml(`${origin}${cestaPodujatia(e)}`)}</loc>` +
          `<lastmod>${new Date(e.updated_at).toISOString().slice(0, 10)}</lastmod>` +
          `<changefreq>daily</changefreq></url>`,
      ),
  ];

  const telo = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${polozky.join("\n")}
</urlset>
`;

  return new Response(telo, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // Katalóg sa mení po termínoch, nie po sekundách.
      "cache-control": "public, max-age=3600",
    },
  });
}

export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: handler } },
});
