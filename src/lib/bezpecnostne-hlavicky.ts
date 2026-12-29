// Bezpečnostné hlavičky pre každú odpoveď aplikácie.
//
// PREČO V APLIKÁCII A NIE V NGINX: hlavičky patria k perimetru, ktorý si
// spravuje Patrik, a `deploy/bezpecnostne-hlavicky.conf` na jeho `include`
// čaká. Appka ich ale vie poslať sama a pokryje tým všetko, čo prejde cez
// `@app` — HTML stránky, serverové funkcie, API. Mimo ostávajú len statické
// `.js`/`.css`/obrázky, ktoré nginx vydáva priamo z `.output/public`;
// tam má význam hlavne `nosniff` a ten doplní až ten `include`.
//
// Content-Security-Policy ide zatiaľ len ako `Content-Security-Policy-Report-Only`:
// zle napísaná rozbije web potichu (vložené štýly, obrázky zo Supabase, meracie
// kódy po súhlase, odchod na platobnú bránu). Prehliadač nič neblokuje, len
// hlási porušenia na `/api/public/csp-report` (pm2 log, riadky `[csp]`). Keď
// hlásenia ukážu, že zoznam sedí, prepne sa názov hlavičky na vynucovanú.

/** Hlavičky, ktoré nezávisia od požiadavky. */
export const HLAVICKY: Record<string, string> = {
  // Prehliadač neháda typ obsahu, verí `Content-Type`.
  "X-Content-Type-Options": "nosniff",
  // Nikto nevloží stránku do rámu na cudzej doméne (clickjacking na pokladni).
  "X-Frame-Options": "SAMEORIGIN",
  // Pri odchode na cudzí web sa neposiela celá adresa — v tej je id objednávky.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Kamera v zozname zámerne nie je: skener vstupeniek ju potrebuje.
  "Permissions-Policy": "geolocation=(), microphone=(), payment=()",
};

/**
 * HSTS na rok (25. 12. 2026, predtým 5 minút na skúšku).
 *
 * Certifikát sa od decembra obnovuje sám (certbot) a http presmerúva na https,
 * takže dlhá platnosť je bezpečná. `includeSubDomains` chýba zámerne:
 * certifikát nie je zástupný, nová subdoména organizátora by bez neho bola
 * nedostupná, kým sa nedoplní do `deploy/subdomeny.txt`.
 */
export const HSTS = "max-age=31536000";

/** Adresa, kam prehliadač posiela hlásenia o porušení CSP. */
export const CSP_REPORT_CESTA = "/api/public/csp-report";

/**
 * Pravidlá CSP. Zoznam domén = to, čo web reálne načítava: Supabase (API
 * a realtime), meracie kódy po súhlase (Google, Meta, TikTok), widget
 * GetYourGuide, videá a mapa v detaile podujatia, platobné brány vo formulári.
 * `'unsafe-inline'` je nutné kvôli vloženým skriptom meracích kódov a štýlom
 * komponentov.
 */
export function cspPravidla(supabaseUrl: string | undefined): string {
  let supabase: string[] = [];
  try {
    if (supabaseUrl) {
      const u = new URL(supabaseUrl);
      supabase = [u.origin, `wss://${u.host}`];
    }
  } catch {
    supabase = [];
  }
  const google = [
    "https://www.googletagmanager.com",
    "https://*.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://www.google.com",
    "https://www.googleadservices.com",
    "https://googleads.g.doubleclick.net",
    "https://*.doubleclick.net",
  ];
  const pravidla: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      // Skener vstupeniek číta QR kód cez WebAssembly (zxing-wasm).
      "'wasm-unsafe-eval'",
      ...google,
      "https://connect.facebook.net",
      "https://analytics.tiktok.com",
      "https://widget.getyourguide.com",
      // Cloudflare Turnstile pri prihlásení a registrácii.
      "https://challenges.cloudflare.com",
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "font-src": ["'self'", "data:"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "connect-src": [
      "'self'",
      ...supabase,
      ...google,
      "https://www.facebook.com",
      "https://connect.facebook.net",
      "https://analytics.tiktok.com",
      "https://*.tiktok.com",
      "https://widget.getyourguide.com",
      // zxing-wasm si svoj .wasm sťahuje z jsDelivr (skener vstupeniek).
      "https://fastly.jsdelivr.net",
      "https://cdn.jsdelivr.net",
    ],
    "frame-src": [
      "'self'",
      "https://www.youtube-nocookie.com",
      "https://www.youtube.com",
      "https://player.vimeo.com",
      "https://www.openstreetmap.org",
      "https://www.google.com",
      "https://maps.google.com",
      "https://widget.getyourguide.com",
      "https://www.googletagmanager.com",
      "https://td.doubleclick.net",
      "https://www.facebook.com",
      "https://challenges.cloudflare.com",
    ],
    "worker-src": ["'self'", "blob:"],
    "media-src": ["'self'", "data:", "blob:", "https:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": [
      "'self'",
      "https://*.comgate.cz",
      "https://*.gopay.com",
      "https://*.gopay.cz",
      "https://*.gpwebpay.com",
      "https://*.tatrabanka.sk",
    ],
    "frame-ancestors": ["'self'"],
    "report-uri": [CSP_REPORT_CESTA],
  };
  return Object.entries(pravidla)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

let cspCache: string | null = null;
function csp(): string {
  if (cspCache === null) {
    const env = typeof process !== "undefined" ? process.env : {};
    cspCache = cspPravidla(env.VITE_SUPABASE_URL || env.SUPABASE_URL);
  }
  return cspCache;
}

/** Prišla požiadavka po HTTPS? Za nginxom to vie len `X-Forwarded-Proto`. */
export function jeHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return new URL(request.url).protocol === "https:";
}

/**
 * Doplní hlavičky do odpovede. Čo už odpoveď nastavila, neprepisuje —
 * konkrétna cesta môže mať dôvod (napr. `X-Frame-Options` pre vloženú mapu).
 *
 * Vracia novú `Response` s tým istým telom, takže prúdové SSR zostáva prúdové.
 */
export function pridajBezpecnostneHlavicky(response: Response, request: Request): Response {
  const hlavicky = new Headers(response.headers);
  for (const [nazov, hodnota] of Object.entries(HLAVICKY)) {
    if (!hlavicky.has(nazov)) hlavicky.set(nazov, hodnota);
  }
  if (jeHttps(request) && !hlavicky.has("Strict-Transport-Security")) {
    hlavicky.set("Strict-Transport-Security", HSTS);
  }
  // CSP má zmysel len pre dokumenty (HTML), nie pre JSON serverových funkcií.
  const typ = hlavicky.get("content-type") ?? "";
  if (
    typ.includes("text/html") &&
    !hlavicky.has("Content-Security-Policy") &&
    !hlavicky.has("Content-Security-Policy-Report-Only")
  ) {
    hlavicky.set("Content-Security-Policy-Report-Only", csp());
  }

  // 204/304 a odpovede bez tela telo mať nesmú — `new Response(body)` by spadla.
  const bezTela = response.status === 204 || response.status === 304;
  return new Response(bezTela ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: hlavicky,
  });
}
