// Tenant podľa domény (hlavička Host). Výsledok sa drží 60 s v pamäti, aby
// každá stránka nešla do databázy. Neznáma doména = eTicketo (null).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { SLUG_ETICKETO, normalizujDomenu } from "@/lib/tenanty";
import { bezpecnaAdresa, pataLogaZDb, pataTextZDb, type Znacka } from "./znacka";

const PLATNOST_MS = 60_000;
const cache = new Map<string, { hodnota: Znacka | null; do: number }>();
let domenyCache: { hodnota: string[]; do: number } | null = null;

async function nacitaj(domena: string): Promise<Znacka | null> {
  const kandidati = domena.startsWith("www.")
    ? [domena, domena.slice(4)]
    : [domena, `www.${domena}`];
  const { data: d, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("tenant_id, domena")
    .in("domena", kandidati)
    .limit(1);
  if (error) throw new Error(error.message);
  const tenantId = (d as unknown as { tenant_id: string }[] | null)?.[0]?.tenant_id;
  if (!tenantId) return null;
  return nacitajTenanta(tenantId);
}

async function nacitajTenanta(tenantId: string): Promise<Znacka | null> {
  const { data: t } = await supabaseAdmin
    .from("tenants" as never)
    .select("slug, nazov, stav")
    .eq("id", tenantId)
    .maybeSingle();
  const tenant = t as unknown as { slug: string; nazov: string; stav: string } | null;
  if (!tenant || tenant.stav !== "aktivny" || tenant.slug === SLUG_ETICKETO) return null;
  const { data: s } = await supabaseAdmin
    .from("tenant_settings" as never)
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  const n = (s ?? {}) as Record<string, string | null> & { pata_loga?: unknown };
  return {
    slug: tenant.slug,
    nazov: n.nazov_znacky?.trim() || tenant.nazov,
    logoSvetle: bezpecnaAdresa(n.logo_url),
    logoTmave: bezpecnaAdresa(n.logo_tmave_url) ?? bezpecnaAdresa(n.logo_url),
    favicon: bezpecnaAdresa(n.favicon_url),
    farbaPrimarna: n.farba_primarna ?? null,
    farbaAkcent: n.farba_akcent ?? null,
    pataLoga: pataLogaZDb(n.pata_loga),
    pataText: pataTextZDb(n.pata_text),
  };
}

export async function znackaPreHost(host: string | null | undefined): Promise<Znacka | null> {
  const domena = normalizujDomenu(host ?? "");
  if (!domena || domena === "localhost" || /^[\d.]+$/.test(domena)) return null;
  if (domena === "eticketo.eu" || domena.endsWith(".eticketo.eu")) return null;
  const c = cache.get(domena);
  if (c && c.do > Date.now()) return c.hodnota;
  try {
    const hodnota = await nacitaj(domena);
    cache.set(domena, { hodnota, do: Date.now() + PLATNOST_MS });
    return hodnota;
  } catch (e) {
    // Výpadok databázy nesmie zhodiť stránku — ukáže sa vzhľad eTicketa.
    console.error("[znacka]", e instanceof Error ? e.message : e);
    const hodnota = c?.hodnota ?? null;
    cache.set(domena, { hodnota, do: Date.now() + PLATNOST_MS });
    return hodnota;
  }
}

/**
 * Verejná adresa ostrej domény tenanta (https://maxiticket.sk), inak null.
 * Kanonické adresy, mapa stránok a robots.txt na nej majú ukazovať na ňu,
 * nie na eticketo.eu — inak by vyhľadávač pozície preniesol na eTicketo.
 */
export async function adresaTenanta(host: string | null | undefined): Promise<string | null> {
  const z = await znackaPreHost(host);
  if (!z || z.nahlad) return null;
  return `https://${normalizujDomenu(host ?? "")}`;
}

/** Po zmene v admine, aby sa nový vzhľad ukázal hneď. */
export function vymazCacheZnacky() {
  cache.clear();
  domenyCache = null;
}

/** Domény aktívnych tenantov (napr. pre Turnstile). Pri chybe prázdny zoznam. */
export async function domenyTenantov(): Promise<string[]> {
  if (domenyCache && domenyCache.do > Date.now()) return domenyCache.hodnota;
  try {
    const { data, error } = await supabaseAdmin
      .from("tenant_domains" as never)
      .select("domena, tenants!inner(stav)")
      .eq("tenants.stav", "aktivny");
    if (error) throw new Error(error.message);
    const hodnota = ((data ?? []) as unknown as { domena: string }[]).map((d) => d.domena);
    domenyCache = { hodnota, do: Date.now() + PLATNOST_MS };
    return hodnota;
  } catch (e) {
    console.error("[znacka] domény tenantov:", e instanceof Error ? e.message : e);
    domenyCache = { hodnota: domenyCache?.hodnota ?? [], do: Date.now() + PLATNOST_MS };
    return domenyCache.hodnota;
  }
}

const TVAR_SLUGU = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

/**
 * Náhľad vzhľadu tenanta na eticketo.eu (cookie znacka_nahlad, nastavuje
 * odkaz ?nahlad=<slug>). Len aktívny tenant; nič okrem vzhľadu nemení.
 */
export async function znackaPreNahlad(slug: string | null | undefined): Promise<Znacka | null> {
  if (!slug || !TVAR_SLUGU.test(slug) || slug === SLUG_ETICKETO) return null;
  const kluc = `nahlad:${slug}`;
  const c = cache.get(kluc);
  if (c && c.do > Date.now()) return c.hodnota;
  try {
    const { data } = await supabaseAdmin
      .from("tenants" as never)
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    const id = (data as unknown as { id: string } | null)?.id;
    const z = id ? await nacitajTenanta(id) : null;
    const hodnota = z ? { ...z, nahlad: true } : null;
    cache.set(kluc, { hodnota, do: Date.now() + PLATNOST_MS });
    return hodnota;
  } catch (e) {
    console.error("[znacka] náhľad:", e instanceof Error ? e.message : e);
    return null;
  }
}
