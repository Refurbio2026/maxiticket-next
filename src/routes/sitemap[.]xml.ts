// Mapa stránok pre vyhľadávače.
//
// Bez nej sa Google k jednotlivým podujatiam dostane len cez odkazy
// z katalógu, čo pri termínoch, ktoré rýchlo pribúdajú a miznú, znamená
// oneskorenie. Pri ticketingu je organické vyhľadávanie najlacnejší zdroj
// návštevnosti, aký existuje.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { siteUrl } from "@/lib/site-url.server";
import { kontextZHosta, subdomenySCertifikatom } from "@/lib/subdomena.server";
import { adresaSubdomeny } from "@/lib/subdomena";
import { podujatiaSBuducimTerminom } from "@/lib/podujatia-v-predaji.server";
import { externalEventsEnabled } from "@/lib/affiliate/index.ts";
import { cestaPodujatia } from "@/lib/adresa-podujatia";
import { COM_ORIGIN, KRAJINY_EU, jeComHost } from "@/lib/krajina";
import { listEvents } from "@/lib/events.functions";
import { MIN_PRE_INDEX, prehlad } from "@/lib/landing";

/** XML nepustí surové `&`, `<` ani `>` — adresy podujatí ich obsahovať môžu. */
function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Mapa subdomény organizátora (bbd.eticketo.eu/sitemap.xml): len jej koreň.
 * Podujatia majú kanonickú adresu na eticketo.eu, takže patria do hlavnej mapy.
 */
function mapaSubdomeny(subdomena: string): Response {
  const koren = `${adresaSubdomeny(subdomena, siteUrl())}/`;
  const telo = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${xml(koren)}</loc><changefreq>daily</changefreq></url>
</urlset>
`;
  return new Response(telo, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

/**
 * Mapa pre eticketo.com (ET-160): úvod, stránka o Austrálii, katalóg a
 * podujatia mimo SK/CZ — tie majú kanonickú adresu na .com.
 */
async function mapaCom(): Promise<Response> {
  const { data: podujatia } = await supabaseAdmin
    .from("events")
    .select("id, slug, updated_at, image_url, title")
    .eq("status", "published")
    .not("country", "in", `(${KRAJINY_EU.join(",")})`)
    .order("updated_at", { ascending: false })
    .limit(5000);
  const buduce = await podujatiaSBuducimTerminom();
  const polozky = [
    ...["", "/australia", "/events"].map(
      (cesta) => `  <url><loc>${xml(COM_ORIGIN + cesta)}</loc><changefreq>daily</changefreq></url>`,
    ),
    ...(podujatia || [])
      .filter((e) => buduce.has(e.id))
      .map(
        (e) =>
          `  <url><loc>${xml(`${COM_ORIGIN}${cestaPodujatia(e)}`)}</loc>` +
          `<lastmod>${new Date(e.updated_at).toISOString().slice(0, 10)}</lastmod>` +
          `<changefreq>daily</changefreq></url>`,
      ),
  ];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${polozky.join("\n")}
</urlset>
`,
    {
      status: 200,
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    },
  );
}

async function handler({ request }: { request: Request }) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const kontext = await kontextZHosta(host).catch(() => null);
  if (kontext?.subdomena) {
    if (!kontext.organizer_id) return new Response("Not found", { status: 404 });
    return mapaSubdomeny(kontext.subdomena);
  }
  if (jeComHost(host)) return mapaCom();
  const origin = siteUrl();
  const certifikovane = await subdomenySCertifikatom();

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
    "/vstupenky",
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
    .select("id, slug, updated_at, image_url, title")
    .eq("status", "published")
    // Na eticketo.eu len SK/CZ; zahraničné majú kanonickú adresu na eticketo.com (ET-160).
    .in("country", [...KRAJINY_EU])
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

  // Vstupné stránky (mesto, mesto × kategória, kategória, miesto konania) —
  // len tie, ktoré majú aspoň MIN_PRE_INDEX podujatí; tenšie sú noindex.
  const vstupne: string[] = [];
  try {
    const p = prehlad(await listEvents({ data: { limit: 500 } }));
    const plne = <T extends { pocet: number }>(x: T[]) => x.filter((y) => y.pocet >= MIN_PRE_INDEX);
    for (const m of plne(p.mesta)) vstupne.push(`/vstupenky/${m.kluc}`);
    for (const mk of plne(p.mestoKategoria)) vstupne.push(`/vstupenky/${mk.mesto}/${mk.kategoria}`);
    for (const k of plne(p.kategorie)) vstupne.push(`/kategoria/${k.kluc}`);
    for (const mi of plne(p.miesta)) vstupne.push(`/miesto/${mi.kluc}`);
  } catch {
    // Mapa bez vstupných stránok je lepšia než mapa, ktorá spadne.
  }

  const polozky = [
    ...staticke.map(
      (cesta) => `  <url><loc>${xml(origin + cesta)}</loc><changefreq>daily</changefreq></url>`,
    ),
    ...vstupne.map(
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
          // Subdoména s certifikátom má kanonickú adresu na svojom koreni.
          `  <url><loc>${xml(
            certifikovane.has(String(o.subdomain).toLowerCase())
              ? `${adresaSubdomeny(o.subdomain as string, origin)}/`
              : `${origin}/o/${o.subdomain}`,
          )}</loc><changefreq>weekly</changefreq></url>`,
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
          // Plagát do Google Obrázkov — GoOut ho v mape nemá.
          (e.image_url && /^https:\/\//.test(e.image_url)
            ? `<image:image><image:loc>${xml(e.image_url)}</image:loc></image:image>`
            : "") +
          `<changefreq>daily</changefreq></url>`,
      ),
  ];

  const telo = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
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
