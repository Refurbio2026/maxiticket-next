// Google Disk — čisté pomocníky bez sieťových volaní (testovateľné).
//
// Pripojenie je jeden firemný účet pre celú platformu: admin raz klikne na
// „Pripojiť Google Disk“, prihlási sa a server si uloží refresh token
// (zašifrovaný v `integration_credentials`, provider `google_drive`).
// Do prehliadača sa token nikdy nedostane.

export const PROVIDER = "google_drive";

/** Kľúče v `integration_credentials`. */
export const KLUCE = {
  clientId: "CLIENT_ID",
  clientSecret: "CLIENT_SECRET",
  refreshToken: "REFRESH_TOKEN",
  ucet: "UCET",
  priecinok: "PRIECINOK_ID",
} as const;

/**
 * Plný prístup k Disku — prehliadač v admine má vidieť aj súbory, ktoré do
 * priečinka eTicketo niekto nahrá priamo na Disku (`drive.file` by ukázal len
 * súbory, ktoré vytvorila appka).
 */
export const SCOPE = "https://www.googleapis.com/auth/drive";

export const HLAVNY_PRIECINOK = "eTicketo";
export const PODPRIECINKY = { zmluvy: "Zmluvy", reporty: "Reporty" } as const;
export type Podpriecinok = keyof typeof PODPRIECINKY;

export const MIME_PRIECINOK = "application/vnd.google-apps.folder";

/** Typy súborov, ktoré admin smie poslať na Disk z exportov. */
export const POVOLENE_MIME = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
] as const;

export const MAX_EXPORT_BYTES = 15 * 1024 * 1024;

/** Hodnota do dopytu Drive API `q` — apostrof a spätná lomka sa escapujú. */
export function qRetazec(s: string): string {
  return `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Bezpečný názov súboru na Disku (bez lomiek a riadiacich znakov). */
export function cistyNazov(nazov: string): string {
  const n = Array.from(nazov, (z) =>
    z.charCodeAt(0) < 32 || z.charCodeAt(0) === 127 || z === "/" || z === "\\" ? "-" : z,
  )
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  return n || "subor";
}

/** Telo `multipart/related` pre nahratie súboru s metadátami naraz. */
export function multipartTelo(
  metadata: Record<string, unknown>,
  obsah: Uint8Array,
  mime: string,
  hranica: string,
): Uint8Array {
  const enc = new TextEncoder();
  const hlavicka = enc.encode(
    `--${hranica}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n--${hranica}\r\nContent-Type: ${mime}\r\n\r\n`,
  );
  const koniec = enc.encode(`\r\n--${hranica}--`);
  const out = new Uint8Array(hlavicka.length + obsah.length + koniec.length);
  out.set(hlavicka, 0);
  out.set(obsah, hlavicka.length);
  out.set(koniec, hlavicka.length + obsah.length);
  return out;
}

export type SuborDisku = {
  id: string;
  nazov: string;
  mime: string;
  priecinok: boolean;
  velkost: number | null;
  upravene: string | null;
  odkaz: string | null;
};

/** Prevod položky z Drive API na náš tvar. */
export function naSubor(f: {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}): SuborDisku {
  return {
    id: f.id,
    nazov: f.name,
    mime: f.mimeType,
    priecinok: f.mimeType === MIME_PRIECINOK,
    velkost: f.size ? Number(f.size) : null,
    upravene: f.modifiedTime ?? null,
    odkaz: f.webViewLink ?? null,
  };
}

/** Id súboru alebo priečinka v Drive (bez lomiek a medzier). */
export const ID_DISKU = /^[A-Za-z0-9_-]{10,200}$/;
