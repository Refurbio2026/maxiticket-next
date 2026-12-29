// Zverejňovanie na Facebook stránku a Instagram eTicketa cez Meta Graph API.
//
// Prístup (token stránky, id stránky, id Instagram účtu) sa zadáva v admine
// (Systém → Integrácie → Meta — zverejňovanie príspevkov), ukladá sa zašifrovane
// v `integration_credentials`; záloha sú rovnomenné premenné v .env. Token sa
// nikdy nevracia do prehliadača ani nezapisuje do logu.
import { hodnota, polozka, pripravPristupy } from "@/lib/pristupy.server";
import type { PolozkaKonfiguracie } from "@/lib/payment-gateways/types";
import type { VysledokPlatformy } from "./prispevky";

export const PROVIDER_META_SOCIAL = "meta_social";

export function metaSocialKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER_META_SOCIAL, {
      premenna: "META_SOCIAL_PAGE_TOKEN",
      nazov: "Prístupový token stránky",
      popis:
        "Business Manager → Systémoví používatelia → priradiť Facebook stránku eTicketa a Instagram účet → Vygenerovať token s oprávneniami pages_manage_posts, pages_read_engagement, instagram_basic a instagram_content_publish. Token systémového používateľa nevyprší.",
      povinna: true,
      tajna: true,
    }),
    polozka(PROVIDER_META_SOCIAL, {
      premenna: "META_SOCIAL_PAGE_ID",
      nazov: "ID Facebook stránky",
      popis: "Stránka eTicketa → Informácie → Priehľadnosť stránky → ID stránky.",
      povinna: true,
    }),
    polozka(PROVIDER_META_SOCIAL, {
      premenna: "META_SOCIAL_IG_ID",
      nazov: "ID Instagram firemného účtu",
      popis:
        "Nepovinné, bez neho sa na Instagram nezverejňuje. Instagram musí byť firemný alebo autorský účet prepojený s Facebook stránkou; ID je v Business Manageri → Instagram účty.",
      povinna: false,
    }),
    polozka(PROVIDER_META_SOCIAL, {
      premenna: "META_SOCIAL_API_VERSION",
      nazov: "Verzia Graph API",
      popis: "Nepovinné, predvolene v21.0.",
      povinna: false,
    }),
  ];
}

type Pristup = { token: string; stranka: string; ig: string | null; verzia: string };

function pristup(): Pristup | null {
  const token = hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_PAGE_TOKEN")?.trim();
  const stranka = hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_PAGE_ID")?.trim();
  if (!token || !stranka || !/^\d{5,25}$/.test(stranka)) return null;
  const ig = hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_IG_ID")?.trim() || null;
  const v = hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_API_VERSION")?.trim();
  return {
    token,
    stranka,
    ig: ig && /^\d{5,25}$/.test(ig) ? ig : null,
    verzia: v && /^v\d+\.\d+$/.test(v) ? v : "v21.0",
  };
}

export function metaSocialStav(): {
  pripravene: boolean;
  facebook: boolean;
  instagram: boolean;
  detail: string;
} {
  const p = pristup();
  if (!p) {
    const nieco =
      hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_PAGE_TOKEN") ||
      hodnota(PROVIDER_META_SOCIAL, "META_SOCIAL_PAGE_ID");
    return {
      pripravene: false,
      facebook: false,
      instagram: false,
      detail: nieco ? "Chýba token alebo platné ID stránky." : "Nenastavené.",
    };
  }
  return {
    pripravene: true,
    facebook: true,
    instagram: !!p.ig,
    detail: p.ig
      ? "Zverejňuje sa na Facebook stránku aj Instagram."
      : "Zverejňuje sa na Facebook stránku. Instagram nie je nastavený.",
  };
}

/**
 * Zverejňovať na stránku sa dá len tokenom stránky. Keď je v admine token
 * systémového používateľa (so stránkou priradenou v Business Manageri),
 * token stránky si z neho vypýtame a na pár minút si ho zapamätáme. Ak už je
 * zadaný priamo token stránky, Meta vráti ten istý — funguje oboje.
 */
let tokenStrankyCache: { zdroj: string; stranka: string; token: string; do: number } | null = null;

async function tokenStranky(p: Pristup): Promise<string> {
  const c = tokenStrankyCache;
  if (c && c.zdroj === p.token && c.stranka === p.stranka && c.do > Date.now()) return c.token;
  const r = await fetch(`https://graph.facebook.com/${p.verzia}/${p.stranka}?fields=access_token`, {
    headers: { authorization: `Bearer ${p.token}` },
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await r.json().catch(() => null)) as { access_token?: string } | null;
  const token = j?.access_token || p.token;
  tokenStrankyCache = { zdroj: p.token, stranka: p.stranka, token, do: Date.now() + 10 * 60_000 };
  return token;
}

async function graf<T>(p: Pristup, cesta: string, telo?: Record<string, string>): Promise<T> {
  const url = `https://graph.facebook.com/${p.verzia}/${cesta}`;
  const r = await fetch(url, {
    method: telo ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${await tokenStranky(p)}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: telo ? new URLSearchParams(telo) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const j = (await r.json().catch(() => null)) as
    (T & { error?: { message?: string; code?: number } }) | null;
  if (!r.ok || !j || j.error) {
    const sprava = j?.error?.message || `HTTP ${r.status}`;
    throw new Error(`Meta: ${sprava.slice(0, 300)}`);
  }
  return j;
}

const teraz = () => new Date().toISOString();

/** Príspevok na Facebook stránku: s obrázkom ako fotka, inak text s odkazom. */
export async function zverejniNaFacebooku(opt: {
  text: string;
  odkaz: string | null;
  obrazokUrl: string | null;
}): Promise<VysledokPlatformy> {
  await pripravPristupy();
  const p = pristup();
  if (!p) return { ok: false, chyba: "Meta nie je nastavená.", at: teraz() };
  try {
    if (opt.obrazokUrl) {
      const text =
        opt.odkaz && !opt.text.includes(opt.odkaz) ? `${opt.text}\n\n${opt.odkaz}` : opt.text;
      const r = await graf<{ id: string; post_id?: string }>(p, `${p.stranka}/photos`, {
        url: opt.obrazokUrl,
        caption: text.trim(),
        published: "true",
      });
      const id = r.post_id || r.id;
      return { ok: true, id, url: `https://www.facebook.com/${id}`, at: teraz() };
    }
    const telo: Record<string, string> = { message: opt.text.trim() };
    if (opt.odkaz) telo.link = opt.odkaz;
    const r = await graf<{ id: string }>(p, `${p.stranka}/feed`, telo);
    return { ok: true, id: r.id, url: `https://www.facebook.com/${r.id}`, at: teraz() };
  } catch (e) {
    return { ok: false, chyba: e instanceof Error ? e.message : String(e), at: teraz() };
  }
}

/** Príspevok na Instagram: kontajner s obrázkom, potom zverejnenie. */
export async function zverejniNaInstagrame(opt: {
  text: string;
  obrazokUrl: string | null;
}): Promise<VysledokPlatformy> {
  await pripravPristupy();
  const p = pristup();
  if (!p?.ig) return { ok: false, chyba: "Instagram nie je nastavený.", at: teraz() };
  if (!opt.obrazokUrl) return { ok: false, chyba: "Instagram potrebuje obrázok.", at: teraz() };
  try {
    const kontajner = await graf<{ id: string }>(p, `${p.ig}/media`, {
      image_url: opt.obrazokUrl,
      caption: opt.text.trim(),
    });
    // Meta spracúva obrázok asynchrónne; zverejnenie pred dokončením vráti chybu.
    for (let i = 0; i < 10; i++) {
      const s = await graf<{ status_code?: string }>(p, `${kontajner.id}?fields=status_code`);
      if (s.status_code === "FINISHED") break;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED")
        throw new Error(`Meta: obrázok sa nespracoval (${s.status_code}).`);
      await new Promise((r) => setTimeout(r, 3000));
    }
    const pub = await graf<{ id: string }>(p, `${p.ig}/media_publish`, {
      creation_id: kontajner.id,
    });
    let url: string | undefined;
    try {
      url = (await graf<{ permalink?: string }>(p, `${pub.id}?fields=permalink`)).permalink;
    } catch {
      url = undefined;
    }
    return { ok: true, id: pub.id, url, at: teraz() };
  } catch (e) {
    return { ok: false, chyba: e instanceof Error ? e.message : String(e), at: teraz() };
  }
}
