// Google pre marketing — Firemný profil (príspevky), YouTube (nahrávanie videí)
// a Google Analytics 4 (čítanie návštevnosti). Len na serveri.
//
// Pripojenie: admin zadá OAuth klienta (Systém → Integrácie → Google — marketing),
// potom v Marketing → Príspevky klikne „Pripojiť Google“ a prihlási sa firemným
// účtom. Refresh token sa uloží zašifrovaný; access token žije len v pamäti.
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { hodnota, polozka, pripravPristupy, ulozPristupy } from "@/lib/pristupy.server";
import type { PolozkaKonfiguracie } from "@/lib/payment-gateways/types";
import { siteUrl } from "@/lib/site-url.server";
import {
  KLUCE_GOOGLE as K,
  PROVIDER_GOOGLE_MARKETING as PROVIDER,
  SCOPES_GOOGLE,
  normalizujGa4,
  normalizujLokaciu,
  spracujDniGa,
  spracujZdrojeGa,
  spracujTabulkuGa,
  lievikZRiadkov,
  KROKY_LIEVIKA,
  type KrokLievika,
  type RiadokTabulkyGa,
  type RiadokGa,
  type ZdrojGa,
} from "./google";
import { nazovVidea, type VysledokPlatformy } from "./prispevky";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const PLATNOST_STAVU_MS = 15 * 60 * 1000;
const UCEL_STAVU = "google-marketing";

export function googleMarketingKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER, {
      premenna: K.clientId,
      nazov: "OAuth Client ID",
      popis:
        "Google Cloud Console → API a služby → Prihlasovacie údaje → OAuth klient typu Webová aplikácia. Povolená adresa presmerovania: https://eticketo.eu/api/public/google-marketing/callback. Zapnite API: My Business (Business Profile), YouTube Data API v3 a Google Analytics Data API.",
      povinna: true,
    }),
    polozka(PROVIDER, {
      premenna: K.clientSecret,
      nazov: "OAuth Client secret",
      popis: "Z toho istého OAuth klienta.",
      povinna: true,
      tajna: true,
    }),
    polozka(PROVIDER, {
      premenna: K.lokacia,
      nazov: "Firemný profil — lokácia",
      popis:
        "Nepovinné, bez nej sa do Firemného profilu nezverejňuje. Tvar accounts/123…/locations/456… (Business Profile API). Prístup k API treba vopred vyžiadať u Google.",
      povinna: false,
    }),
    polozka(PROVIDER, {
      premenna: K.ga4,
      nazov: "Google Analytics 4 — ID vlastníctva",
      popis: "Nepovinné. Číslo vlastníctva z Analytics → Správca → Podrobnosti o vlastníctve.",
      povinna: false,
    }),
  ];
}

export type StavGoogleMarketing = {
  klientNastaveny: boolean;
  pripojeny: boolean;
  ucet: string | null;
  firemnyProfil: boolean;
  analytics: boolean;
  youtube: boolean;
};

export async function stavGoogleMarketing(): Promise<StavGoogleMarketing> {
  await pripravPristupy();
  const pripojeny = !!hodnota(PROVIDER, K.refreshToken);
  return {
    klientNastaveny: !!(hodnota(PROVIDER, K.clientId) && hodnota(PROVIDER, K.clientSecret)),
    pripojeny,
    ucet: hodnota(PROVIDER, K.ucet) ?? null,
    firemnyProfil: pripojeny && !!normalizujLokaciu(hodnota(PROVIDER, K.lokacia)),
    analytics: pripojeny && !!normalizujGa4(hodnota(PROVIDER, K.ga4)),
    youtube: pripojeny,
  };
}

export function presmerovanieGoogle(): string {
  return `${siteUrl()}/api/public/google-marketing/callback`;
}

function tajomstvo(): string {
  const t = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!t) throw new Error("Chýba serverové tajomstvo.");
  return t;
}

const podpis = (text: string) =>
  createHmac("sha256", tajomstvo()).update(`${UCEL_STAVU}:${text}`).digest("base64url");

export function podpisStavuGoogle(userId: string, teraz = Date.now()): string {
  const telo = `${userId}.${teraz}`;
  return `${telo}.${podpis(telo)}`;
}

export function overStavGoogle(stav: string, teraz = Date.now()): string | null {
  const casti = stav.split(".");
  if (casti.length !== 3) return null;
  const [userId, cas, p] = casti;
  const ocakavany = Buffer.from(podpis(`${userId}.${cas}`));
  const prijaty = Buffer.from(p);
  if (ocakavany.length !== prijaty.length || !timingSafeEqual(ocakavany, prijaty)) return null;
  const t = Number(cas);
  if (!Number.isFinite(t) || teraz - t > PLATNOST_STAVU_MS || t > teraz + 60_000) return null;
  return /^[0-9a-f-]{36}$/.test(userId) ? userId : null;
}

export async function odkazNaSuhlasGoogle(userId: string): Promise<string> {
  await pripravPristupy();
  const clientId = hodnota(PROVIDER, K.clientId);
  if (!clientId) throw new Error("Najprv zadajte OAuth klienta v Systém → Integrácie.");
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: presmerovanieGoogle(),
    response_type: "code",
    scope: SCOPES_GOOGLE.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: podpisStavuGoogle(userId),
  });
  return `${AUTH_URL}?${q}`;
}

type TokenOdpoved = {
  ok: boolean;
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  id_token?: string;
  error?: string;
  error_description?: string;
};

async function ziadostOToken(telo: Record<string, string>): Promise<TokenOdpoved> {
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(telo),
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await r.json().catch(() => ({}))) as Omit<TokenOdpoved, "ok">;
  return { ok: r.ok, ...j };
}

let tokenCache: { token: string; platiDo: number; refresh: string } | null = null;

function emailZIdTokenu(idToken: string | undefined): string {
  try {
    const telo = idToken?.split(".")[1];
    if (!telo) return "";
    const j = JSON.parse(Buffer.from(telo, "base64url").toString("utf8")) as { email?: string };
    return typeof j.email === "string" ? j.email.slice(0, 200) : "";
  } catch {
    return "";
  }
}

export async function dokonciPripojenieGoogle(kod: string, userId: string): Promise<string> {
  await pripravPristupy();
  const clientId = hodnota(PROVIDER, K.clientId);
  const clientSecret = hodnota(PROVIDER, K.clientSecret);
  if (!clientId || !clientSecret) throw new Error("Chýba OAuth klient.");
  const t = await ziadostOToken({
    code: kod,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: presmerovanieGoogle(),
    grant_type: "authorization_code",
  });
  if (!t.ok || !t.access_token) {
    throw new Error(
      `Google odmietol prihlásenie: ${t.error_description || t.error || "neznáma chyba"}`,
    );
  }
  if (!t.refresh_token) {
    throw new Error(
      "Google nevrátil refresh token. Odoberte appke prístup v účte Google a pripojte znova.",
    );
  }
  const email = emailZIdTokenu(t.id_token);
  tokenCache = {
    token: t.access_token,
    platiDo: Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000,
    refresh: t.refresh_token,
  };
  await ulozPristupy(PROVIDER, { [K.refreshToken]: t.refresh_token, [K.ucet]: email }, userId);
  return email;
}

export async function odpojGoogle(userId: string): Promise<void> {
  tokenCache = null;
  await ulozPristupy(PROVIDER, { [K.refreshToken]: null, [K.ucet]: null }, userId);
}

async function accessToken(): Promise<string> {
  await pripravPristupy();
  const refresh = hodnota(PROVIDER, K.refreshToken);
  if (!refresh) throw new Error("Google nie je pripojený.");
  if (tokenCache && tokenCache.refresh === refresh && tokenCache.platiDo > Date.now())
    return tokenCache.token;
  const t = await ziadostOToken({
    refresh_token: refresh,
    client_id: hodnota(PROVIDER, K.clientId) ?? "",
    client_secret: hodnota(PROVIDER, K.clientSecret) ?? "",
    grant_type: "refresh_token",
  });
  if (!t.ok || !t.access_token) {
    if (t.error === "invalid_grant")
      throw new Error(
        "Pripojenie ku Google vypršalo alebo bolo zrušené. Pripojte Google znova v admine.",
      );
    throw new Error(`Google: ${t.error_description || t.error || "token sa nepodarilo obnoviť"}`);
  }
  tokenCache = {
    token: t.access_token,
    platiDo: Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000,
    refresh,
  };
  return t.access_token;
}

async function volaj<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const r = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers || {}),
      authorization: `Bearer ${token}`,
    },
    signal: init.signal ?? AbortSignal.timeout(60_000),
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(`Google (${r.status}): ${(j?.error?.message || r.statusText).slice(0, 300)}`);
  }
  return (await r.json()) as T;
}

const teraz = () => new Date().toISOString();

/** Príspevok do Firemného profilu (Business Profile API v4, localPosts). */
export async function zverejniVoFiremnomProfile(opt: {
  text: string;
  odkaz: string | null;
  obrazokUrl: string | null;
}): Promise<VysledokPlatformy> {
  await pripravPristupy();
  const lokacia = normalizujLokaciu(hodnota(PROVIDER, K.lokacia));
  if (!lokacia) return { ok: false, chyba: "Firemný profil nie je nastavený.", at: teraz() };
  try {
    const telo: Record<string, unknown> = {
      languageCode: "sk",
      summary: opt.text.trim().slice(0, 1500),
      topicType: "STANDARD",
    };
    if (opt.obrazokUrl) telo.media = [{ mediaFormat: "PHOTO", sourceUrl: opt.obrazokUrl }];
    if (opt.odkaz) telo.callToAction = { actionType: "LEARN_MORE", url: opt.odkaz };
    const r = await volaj<{ name?: string; searchUrl?: string }>(
      `https://mybusiness.googleapis.com/v4/${lokacia}/localPosts`,
      { method: "POST", body: JSON.stringify(telo) },
    );
    return { ok: true, id: r.name, url: r.searchUrl, at: teraz() };
  } catch (e) {
    return { ok: false, chyba: e instanceof Error ? e.message : String(e), at: teraz() };
  }
}

const MAX_VIDEO_BAJTOV = 100 * 1024 * 1024;

/**
 * Nahratie videa na YouTube kanál pripojeného účtu. Video sa berie zo súkromného
 * bucketu `marketing-materialy` (nahráva sa tam v Marketing podujatí).
 */
export async function nahrajNaYoutube(opt: {
  cesta: string;
  nazov: string;
  popis: string;
}): Promise<VysledokPlatformy> {
  try {
    const { data, error } = await supabaseAdmin.storage
      .from("marketing-materialy")
      .download(opt.cesta);
    if (error || !data)
      throw new Error(`Video sa nepodarilo načítať: ${error?.message ?? "neznáma chyba"}`);
    if (data.size > MAX_VIDEO_BAJTOV) throw new Error("Video má viac ako 100 MB.");
    const typ = data.type && data.type.startsWith("video/") ? data.type : "video/mp4";
    const token = await accessToken();
    const zaciatok = await fetch(
      "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json; charset=UTF-8",
          "x-upload-content-type": typ,
          "x-upload-content-length": String(data.size),
        },
        body: JSON.stringify({
          snippet: {
            title: nazovVidea(opt.nazov),
            description: opt.popis.slice(0, 5000),
            categoryId: "24",
          },
          status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
    const miesto = zaciatok.headers.get("location");
    if (!zaciatok.ok || !miesto) {
      const j = (await zaciatok.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      throw new Error(
        `YouTube (${zaciatok.status}): ${(j?.error?.message || zaciatok.statusText).slice(0, 300)}`,
      );
    }
    const nahratie = await fetch(miesto, {
      method: "PUT",
      headers: { "content-type": typ, "content-length": String(data.size) },
      body: Buffer.from(await data.arrayBuffer()),
      signal: AbortSignal.timeout(15 * 60_000),
    });
    const j = (await nahratie.json().catch(() => null)) as {
      id?: string;
      error?: { message?: string };
    } | null;
    if (!nahratie.ok || !j?.id)
      throw new Error(
        `YouTube (${nahratie.status}): ${(j?.error?.message || nahratie.statusText).slice(0, 300)}`,
      );
    return { ok: true, id: j.id, url: `https://www.youtube.com/watch?v=${j.id}`, at: teraz() };
  } catch (e) {
    return { ok: false, chyba: e instanceof Error ? e.message : String(e), at: teraz() };
  }
}

export type PrehladAnalytics = {
  nastavene: boolean;
  chyba: string | null;
  dni: RiadokGa[];
  zdroje: ZdrojGa[];
  sucet: { pouzivatelia: number; navstevy: number; zobrazenia: number; udalosti: number };
};

/** Návštevnosť z Google Analytics 4 za posledných `dni` dní (len čítanie). */
export async function nacitajAnalytics(dni: number): Promise<PrehladAnalytics> {
  await pripravPristupy();
  const prazdne = { pouzivatelia: 0, navstevy: 0, zobrazenia: 0, udalosti: 0 };
  const vlastnictvo = normalizujGa4(hodnota(PROVIDER, K.ga4));
  if (!vlastnictvo || !hodnota(PROVIDER, K.refreshToken))
    return { nastavene: false, chyba: null, dni: [], zdroje: [], sucet: prazdne };
  const obdobie = [{ startDate: `${Math.max(1, Math.min(365, dni))}daysAgo`, endDate: "today" }];
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${vlastnictvo}:runReport`;
  try {
    const [poDnoch, zdroje] = await Promise.all([
      volaj<Parameters<typeof spracujDniGa>[0]>(url, {
        method: "POST",
        body: JSON.stringify({
          dateRanges: obdobie,
          dimensions: [{ name: "date" }],
          metrics: [
            { name: "activeUsers" },
            { name: "sessions" },
            { name: "screenPageViews" },
            { name: "keyEvents" },
          ],
        }),
      }),
      volaj<Parameters<typeof spracujZdrojeGa>[0]>(url, {
        method: "POST",
        body: JSON.stringify({
          dateRanges: obdobie,
          dimensions: [{ name: "sessionDefaultChannelGroup" }],
          metrics: [{ name: "sessions" }, { name: "activeUsers" }],
          limit: 15,
        }),
      }),
    ]);
    const riadky = spracujDniGa(poDnoch);
    const sucet = riadky.reduce(
      (s, r) => ({
        pouzivatelia: s.pouzivatelia + r.pouzivatelia,
        navstevy: s.navstevy + r.navstevy,
        zobrazenia: s.zobrazenia + r.zobrazenia,
        udalosti: s.udalosti + r.udalosti,
      }),
      prazdne,
    );
    return { nastavene: true, chyba: null, dni: riadky, zdroje: spracujZdrojeGa(zdroje), sucet };
  } catch (e) {
    return {
      nastavene: true,
      chyba: e instanceof Error ? e.message : String(e),
      dni: [],
      zdroje: [],
      sucet: prazdne,
    };
  }
}

export type KampanGa = {
  zdroj: string;
  medium: string;
  kampan: string;
  navstevy: number;
  pouzivatelia: number;
  nakupy: number;
  trzba: number;
};
export type KampanAds = {
  kampan: string;
  naklady: number;
  kliky: number;
  zobrazenia: number;
};
export type PodrobnostiAnalytics = {
  nastavene: boolean;
  /** Chyby jednotlivých častí — ostatné časti sa aj tak ukážu. */
  chyby: string[];
  kampane: KampanGa[];
  reklamy: KampanAds[];
  lievik: KrokLievika[];
};

/**
 * Kampane, výdavky Google Ads a nákupný lievik z GA4 za posledných `dni` dní.
 * Google Ads časť je prázdna, kým nie je Ads v GA4 prepojené; lievik, kým web
 * neposiela e-commerce udalosti. Každá časť zlyháva samostatne.
 */
export async function nacitajAnalyticsPodrobne(dni: number): Promise<PodrobnostiAnalytics> {
  await pripravPristupy();
  const vlastnictvo = normalizujGa4(hodnota(PROVIDER, K.ga4));
  const prazdne = { chyby: [], kampane: [], reklamy: [], lievik: lievikZRiadkov([]) };
  if (!vlastnictvo || !hodnota(PROVIDER, K.refreshToken)) return { nastavene: false, ...prazdne };
  const obdobie = [{ startDate: `${Math.max(1, Math.min(365, dni))}daysAgo`, endDate: "today" }];
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${vlastnictvo}:runReport`;
  const report = (telo: object) =>
    volaj<Parameters<typeof spracujTabulkuGa>[0]>(url, {
      method: "POST",
      body: JSON.stringify({ dateRanges: obdobie, ...telo }),
    }).then(spracujTabulkuGa);
  const chyby: string[] = [];
  const zachyt = (cast: string) => (e: unknown) => {
    chyby.push(`${cast}: ${e instanceof Error ? e.message : String(e)}`);
    return [] as RiadokTabulkyGa[];
  };
  const [kampane, reklamy, udalosti] = await Promise.all([
    report({
      dimensions: [
        { name: "sessionSource" },
        { name: "sessionMedium" },
        { name: "sessionCampaignName" },
      ],
      metrics: [
        { name: "sessions" },
        { name: "activeUsers" },
        { name: "ecommercePurchases" },
        { name: "purchaseRevenue" },
      ],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 50,
    }).catch(zachyt("Kampane")),
    report({
      dimensions: [{ name: "sessionGoogleAdsCampaignName" }],
      metrics: [
        { name: "advertiserAdCost" },
        { name: "advertiserAdClicks" },
        { name: "advertiserAdImpressions" },
      ],
      orderBys: [{ metric: { metricName: "advertiserAdCost" }, desc: true }],
      limit: 50,
    }).catch(zachyt("Google Ads")),
    report({
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: {
        filter: {
          fieldName: "eventName",
          inListFilter: { values: KROKY_LIEVIKA.map((k) => k.udalost) },
        },
      },
    }).catch(zachyt("Nákupný proces")),
  ]);
  return {
    nastavene: true,
    chyby,
    kampane: kampane.map((r) => ({
      zdroj: r.d[0],
      medium: r.d[1],
      kampan: r.d[2],
      navstevy: r.m[0] ?? 0,
      pouzivatelia: r.m[1] ?? 0,
      nakupy: r.m[2] ?? 0,
      trzba: r.m[3] ?? 0,
    })),
    reklamy: reklamy
      .filter((r) => r.d[0] !== "(not set)" && r.d[0] !== "(neurčené)")
      .map((r) => ({
        kampan: r.d[0],
        naklady: r.m[0] ?? 0,
        kliky: r.m[1] ?? 0,
        zobrazenia: r.m[2] ?? 0,
      })),
    lievik: lievikZRiadkov(udalosti),
  };
}
