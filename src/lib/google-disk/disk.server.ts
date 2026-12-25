// Google Disk — volania Drive API v3 cez REST, len na serveri.
//
// Prístupy (OAuth klient, refresh token, id priečinka) sú zašifrované
// v `integration_credentials` pod providerom `google_drive`. Access token
// žije len v pamäti procesu (hodinu), refresh token nikdy neopustí server.
// Celá appka pracuje len v priečinku eTicketo — prehliadač aj nahrávanie
// overujú, že cieľ leží v ňom, aby obmedzený admin nevidel zvyšok Disku.
import { createHmac, timingSafeEqual } from "node:crypto";
import { hodnota, pripravPristupy, ulozPristupy } from "@/lib/pristupy.server";
import { siteUrl } from "@/lib/site-url.server";
import {
  HLAVNY_PRIECINOK,
  KLUCE,
  MIME_PRIECINOK,
  PODPRIECINKY,
  PROVIDER,
  SCOPE,
  multipartTelo,
  naSubor,
  qRetazec,
  cistyNazov,
  type Podpriecinok,
  type SuborDisku,
} from "./disk";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const POLIA = "id,name,mimeType,size,modifiedTime,webViewLink,parents,trashed";
const PLATNOST_STAVU_MS = 15 * 60 * 1000;

export type StavDisku = {
  klientNastaveny: boolean;
  pripojeny: boolean;
  ucet: string | null;
  priecinokId: string | null;
};

export async function stavDisku(): Promise<StavDisku> {
  await pripravPristupy();
  return {
    klientNastaveny: !!(hodnota(PROVIDER, KLUCE.clientId) && hodnota(PROVIDER, KLUCE.clientSecret)),
    pripojeny: !!hodnota(PROVIDER, KLUCE.refreshToken),
    ucet: hodnota(PROVIDER, KLUCE.ucet) ?? null,
    priecinokId: hodnota(PROVIDER, KLUCE.priecinok) ?? null,
  };
}

export function presmerovanie(): string {
  return `${siteUrl()}/api/public/google-disk/callback`;
}

function tajomstvo(): string {
  const t = process.env.TICKET_QR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!t) throw new Error("Chýba serverové tajomstvo.");
  return t;
}

function podpis(text: string): string {
  return createHmac("sha256", tajomstvo()).update(`google-disk-v1:${text}`).digest("base64url");
}

/** Stav pre OAuth: kto pripojenie spustil a kedy, podpísaný serverom. */
export function podpisStavu(userId: string, teraz = Date.now()): string {
  const telo = `${userId}.${teraz}`;
  return `${telo}.${podpis(telo)}`;
}

/** Vráti id používateľa, ak je stav pravý a nie starší ako 15 minút. */
export function overStav(stav: string, teraz = Date.now()): string | null {
  const m = /^([0-9a-f-]{36})\.(\d{10,16})\.([A-Za-z0-9_-]{20,})$/.exec(stav);
  if (!m) return null;
  const ocakavany = Buffer.from(podpis(`${m[1]}.${m[2]}`));
  const prijaty = Buffer.from(m[3]);
  if (ocakavany.length !== prijaty.length || !timingSafeEqual(ocakavany, prijaty)) return null;
  const cas = Number(m[2]);
  if (!(cas <= teraz && teraz - cas < PLATNOST_STAVU_MS)) return null;
  return m[1];
}

export async function odkazNaSuhlas(userId: string): Promise<string> {
  await pripravPristupy();
  const clientId = hodnota(PROVIDER, KLUCE.clientId);
  if (!clientId) throw new Error("Najprv zadajte Client ID a Client secret OAuth klienta.");
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: presmerovanie(),
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: podpisStavu(userId),
  });
  return `${AUTH_URL}?${q}`;
}

let tokenCache: { token: string; platiDo: number; refresh: string } | null = null;

async function ziadostOToken(telo: Record<string, string>) {
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(telo),
  });
  const j = (await r.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  return { ok: r.ok, ...j };
}

/** Výmena autorizačného kódu po návrate z Google za refresh token. */
export async function dokonciPripojenie(kod: string, userId: string): Promise<string> {
  await pripravPristupy();
  const clientId = hodnota(PROVIDER, KLUCE.clientId);
  const clientSecret = hodnota(PROVIDER, KLUCE.clientSecret);
  if (!clientId || !clientSecret) throw new Error("Chýba OAuth klient.");
  const t = await ziadostOToken({
    code: kod,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: presmerovanie(),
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
  tokenCache = {
    token: t.access_token,
    platiDo: Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000,
    refresh: t.refresh_token,
  };
  const about = await api<{ user?: { emailAddress?: string } }>("/about?fields=user(emailAddress)");
  await ulozPristupy(
    PROVIDER,
    { [KLUCE.refreshToken]: t.refresh_token, [KLUCE.ucet]: about.user?.emailAddress ?? "" },
    userId,
  );
  await hlavnyPriecinok(userId);
  return about.user?.emailAddress ?? "";
}

async function accessToken(): Promise<string> {
  await pripravPristupy();
  const refresh = hodnota(PROVIDER, KLUCE.refreshToken);
  if (!refresh) throw new Error("Google Disk nie je pripojený.");
  if (tokenCache && tokenCache.refresh === refresh && tokenCache.platiDo > Date.now())
    return tokenCache.token;
  const t = await ziadostOToken({
    refresh_token: refresh,
    client_id: hodnota(PROVIDER, KLUCE.clientId) ?? "",
    client_secret: hodnota(PROVIDER, KLUCE.clientSecret) ?? "",
    grant_type: "refresh_token",
  });
  if (!t.ok || !t.access_token) {
    if (t.error === "invalid_grant") {
      throw new Error(
        "Pripojenie ku Google Disku vypršalo alebo bolo zrušené. Pripojte Disk znova v admine.",
      );
    }
    throw new Error(
      `Google Disk: ${t.error_description || t.error || "token sa nepodarilo obnoviť"}`,
    );
  }
  tokenCache = {
    token: t.access_token,
    platiDo: Date.now() + (t.expires_in ?? 3600) * 1000 - 60_000,
    refresh,
  };
  return t.access_token;
}

async function api<T>(cesta: string, init: RequestInit = {}, zaklad = API): Promise<T> {
  const token = await accessToken();
  const r = await fetch(`${zaklad}${cesta}`, {
    ...init,
    headers: { ...(init.headers || {}), authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(`Google Disk (${r.status}): ${j?.error?.message || r.statusText}`);
  }
  return (await r.json()) as T;
}

type Polozka = Parameters<typeof naSubor>[0] & { parents?: string[]; trashed?: boolean };

async function polozka(id: string): Promise<Polozka> {
  return api<Polozka>(`/files/${encodeURIComponent(id)}?fields=${POLIA}&supportsAllDrives=true`);
}

async function najdiPriecinok(nazov: string, rodic: string | null): Promise<string | null> {
  const q = [
    `name = ${qRetazec(nazov)}`,
    `mimeType = '${MIME_PRIECINOK}'`,
    "trashed = false",
    rodic ? `${qRetazec(rodic)} in parents` : "'root' in parents",
  ].join(" and ");
  const r = await api<{ files: Polozka[] }>(
    `/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true`,
  );
  return r.files[0]?.id ?? null;
}

async function vytvorPriecinok(nazov: string, rodic: string | null): Promise<string> {
  const r = await api<{ id: string }>(`/files?fields=id&supportsAllDrives=true`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: nazov,
      mimeType: MIME_PRIECINOK,
      ...(rodic ? { parents: [rodic] } : {}),
    }),
  });
  return r.id;
}

/** Priečinok eTicketo — overí uložený, inak nájde alebo založí nový. */
export async function hlavnyPriecinok(userId?: string): Promise<string> {
  await pripravPristupy();
  const ulozeny = hodnota(PROVIDER, KLUCE.priecinok);
  if (ulozeny) {
    const p = await polozka(ulozeny).catch(() => null);
    if (p && !p.trashed && p.mimeType === MIME_PRIECINOK) return ulozeny;
  }
  const id =
    (await najdiPriecinok(HLAVNY_PRIECINOK, null)) ??
    (await vytvorPriecinok(HLAVNY_PRIECINOK, null));
  if (userId) await ulozPristupy(PROVIDER, { [KLUCE.priecinok]: id }, userId);
  return id;
}

async function podpriecinok(kam: Podpriecinok): Promise<string> {
  const hlavny = await hlavnyPriecinok();
  const nazov = PODPRIECINKY[kam];
  return (await najdiPriecinok(nazov, hlavny)) ?? (await vytvorPriecinok(nazov, hlavny));
}

/** Nahrá súbor do podpriečinka eTicketo a vráti jeho id a odkaz. */
export async function nahrajNaDisk(opt: {
  nazov: string;
  mime: string;
  data: Uint8Array;
  kam: Podpriecinok;
}): Promise<{ id: string; odkaz: string | null; nazov: string }> {
  const rodic = await podpriecinok(opt.kam);
  const hranica = `eticketo${Math.random().toString(36).slice(2)}`;
  const telo = multipartTelo(
    { name: cistyNazov(opt.nazov), parents: [rodic] },
    opt.data,
    opt.mime,
    hranica,
  );
  const r = await api<{ id: string; webViewLink?: string; name: string }>(
    `?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true`,
    {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${hranica}` },
      body: telo as unknown as BodyInit,
    },
    UPLOAD,
  );
  return { id: r.id, odkaz: r.webViewLink ?? null, nazov: r.name };
}

/** Či priečinok leží v strome eTicketo (najviac 12 úrovní hore). */
async function jeVPriecinku(id: string, hlavny: string): Promise<boolean> {
  let aktualny = id;
  for (let i = 0; i < 12; i++) {
    if (aktualny === hlavny) return true;
    const p = await polozka(aktualny).catch(() => null);
    const rodic = p?.parents?.[0];
    if (!rodic) return false;
    aktualny = rodic;
  }
  return false;
}

export type ObsahPriecinka = {
  priecinok: { id: string; nazov: string; rodic: string | null; jeHlavny: boolean };
  polozky: SuborDisku[];
};

/** Obsah priečinka v strome eTicketo (bez id = hlavný priečinok). */
export async function obsahPriecinka(id: string | null, hladaj?: string): Promise<ObsahPriecinka> {
  const hlavny = await hlavnyPriecinok();
  const cielId = id ?? hlavny;
  if (cielId !== hlavny && !(await jeVPriecinku(cielId, hlavny))) {
    throw new Error("Priečinok nie je v priečinku eTicketo.");
  }
  const info = await polozka(cielId);
  const q = [`${qRetazec(cielId)} in parents`, "trashed = false"];
  if (hladaj?.trim()) q.push(`name contains ${qRetazec(hladaj.trim().slice(0, 100))}`);
  const polozky: SuborDisku[] = [];
  let strana: string | undefined;
  for (let i = 0; i < 10; i++) {
    const r = await api<{ files: Polozka[]; nextPageToken?: string }>(
      `/files?q=${encodeURIComponent(q.join(" and "))}&fields=nextPageToken,files(${POLIA})` +
        `&orderBy=folder,name&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (strana ? `&pageToken=${encodeURIComponent(strana)}` : ""),
    );
    polozky.push(...r.files.map(naSubor));
    strana = r.nextPageToken;
    if (!strana) break;
  }
  return {
    priecinok: {
      id: cielId,
      nazov: info.name,
      rodic: cielId === hlavny ? null : (info.parents?.[0] ?? null),
      jeHlavny: cielId === hlavny,
    },
    polozky,
  };
}

/** Zabudne token v pamäti (po odpojení). */
export function zabudniToken() {
  tokenCache = null;
}
