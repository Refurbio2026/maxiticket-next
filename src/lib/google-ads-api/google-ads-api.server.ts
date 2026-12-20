// Google Ads API — LEN ČÍTANIE výsledkov kampaní pre admina platformy.
//
// Prístup: OAuth klient (Desktop) + refresh token; access token sa vymení
// na oauth2.googleapis.com a drží sa v pamäti procesu do vypršania.
// Kľúče sú len v prostredí servera (`/opt/maxiticket/.env`), nikdy v gite
// ani v prehliadači:
//   GOOGLE_ADS_DEVELOPER_TOKEN   — povinný pre každé volanie API
//   GOOGLE_ADS_CLIENT_ID / GOOGLE_ADS_CLIENT_SECRET / GOOGLE_ADS_REFRESH_TOKEN
//   GOOGLE_ADS_CUSTOMER_ID       — účet bez pomlčiek
//   GOOGLE_ADS_LOGIN_CUSTOMER_ID — MCC, ak účet spravuje manažérsky účet
//   GOOGLE_ADS_API_VERSION       — predvolene v26
//
// Žiadna zmena kampaní: volá sa výhradne `googleAds:search`.
import { dni, hladaneVyrazy, kampane, overDatum, sucty, zMikro, type RiadokApi } from "./vysledky";

const PREMENNE = [
  "GOOGLE_ADS_DEVELOPER_TOKEN",
  "GOOGLE_ADS_CLIENT_ID",
  "GOOGLE_ADS_CLIENT_SECRET",
  "GOOGLE_ADS_REFRESH_TOKEN",
  "GOOGLE_ADS_CUSTOMER_ID",
] as const;

export function chybajuceNastavenia(): string[] {
  return PREMENNE.filter((k) => !process.env[k]?.trim());
}

function idUctu(v: string | undefined): string {
  return (v ?? "").replace(/-/g, "").trim();
}

let token: { hodnota: string; platiDo: number } | null = null;

async function accessToken(): Promise<string> {
  if (token && token.platiDo > Date.now() + 60_000) return token.hodnota;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.GOOGLE_ADS_CLIENT_ID!,
      client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_ADS_REFRESH_TOKEN!,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!r.ok || !j.access_token) {
    throw new Error(`Google OAuth odmietol obnovenie prístupu (${j.error ?? r.status}).`);
  }
  token = { hodnota: j.access_token, platiDo: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.hodnota;
}

/** GAQL dotaz so stránkovaním cez `pageToken`. */
async function hladaj(gaql: string, max = 10_000): Promise<RiadokApi[]> {
  const verzia = process.env.GOOGLE_ADS_API_VERSION?.trim() || "v26";
  const ucet = idUctu(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const mcc = idUctu(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID);
  const url = `https://googleads.googleapis.com/${verzia}/customers/${ucet}/googleAds:search`;
  const hlavicky: Record<string, string> = {
    authorization: `Bearer ${await accessToken()}`,
    "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN!,
    "content-type": "application/json",
  };
  if (mcc) hlavicky["login-customer-id"] = mcc;

  const vysledok: RiadokApi[] = [];
  let pageToken: string | undefined;
  do {
    const r = await fetch(url, {
      method: "POST",
      headers: hlavicky,
      body: JSON.stringify({ query: gaql, ...(pageToken ? { pageToken } : {}) }),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await r.json().catch(() => ({}))) as {
      results?: RiadokApi[];
      nextPageToken?: string;
      error?: { message?: string; status?: string };
    };
    if (!r.ok) {
      throw new Error(
        `Google Ads API: ${j.error?.status ?? r.status} ${j.error?.message ?? ""}`.trim(),
      );
    }
    vysledok.push(...(j.results ?? []));
    pageToken = j.nextPageToken || undefined;
  } while (pageToken && vysledok.length < max);
  return vysledok;
}

export type PrehladGoogleAds =
  | { nastavene: false; chyba: string[] }
  | {
      nastavene: true;
      ucet: { id: string; nazov: string; mena: string };
      obdobie: { od: string; do: string };
      sucty: ReturnType<typeof sucty>;
      cenaCelkom: number;
      kampane: ReturnType<typeof kampane>;
      dni: ReturnType<typeof dni>;
      hladaneVyrazy: ReturnType<typeof hladaneVyrazy>;
    };

export async function prehladGoogleAds(od: string, doDna: string): Promise<PrehladGoogleAds> {
  const chyba = chybajuceNastavenia();
  if (chyba.length) return { nastavene: false, chyba };
  const a = overDatum(od);
  const b = overDatum(doDna);
  const obdobie = `segments.date BETWEEN '${a}' AND '${b}'`;

  const [ucet, zoznam, poKampaniach, poDnoch, vyrazy, celkom] = await Promise.all([
    hladaj(
      "SELECT customer.id, customer.descriptive_name, customer.currency_code FROM customer LIMIT 1",
    ),
    hladaj(
      "SELECT campaign.id, campaign.name, campaign.status, campaign.primary_status, " +
        "campaign.bidding_strategy_type, campaign_budget.amount_micros FROM campaign " +
        "WHERE campaign.status != 'REMOVED'",
    ),
    hladaj(
      "SELECT campaign.id, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions " +
        `FROM campaign WHERE ${obdobie} AND campaign.status != 'REMOVED'`,
    ),
    hladaj(
      "SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions " +
        `FROM campaign WHERE ${obdobie}`,
    ),
    hladaj(
      "SELECT search_term_view.search_term, campaign.name, metrics.impressions, metrics.clicks, " +
        `metrics.cost_micros, metrics.conversions FROM search_term_view WHERE ${obdobie} ` +
        "ORDER BY metrics.clicks DESC LIMIT 25",
      25,
    ),
    hladaj("SELECT metrics.cost_micros FROM customer"),
  ]);

  const c = (ucet[0]?.customer ?? {}) as Record<string, unknown>;
  const k = kampane(zoznam, poKampaniach);
  return {
    nastavene: true,
    ucet: {
      id: String(c.id ?? idUctu(process.env.GOOGLE_ADS_CUSTOMER_ID)),
      nazov: String(c.descriptiveName ?? ""),
      mena: String(c.currencyCode ?? "EUR"),
    },
    obdobie: { od: a, do: b },
    sucty: sucty(k),
    cenaCelkom: celkom.reduce(
      (s, r) => s + zMikro(((r.metrics ?? {}) as Record<string, unknown>).costMicros),
      0,
    ),
    kampane: k,
    dni: dni(poDnoch),
    hladaneVyrazy: hladaneVyrazy(vyrazy),
  };
}
