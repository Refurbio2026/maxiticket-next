// Meta Marketing API — LEN ČÍTANIE výsledkov kampaní pre admina platformy.
// Volajú sa výhradne GET požiadavky (účet, kampane, insights); nič sa nemení.
import { pripravPristupy } from "@/lib/pristupy.server";
import { metaAdsPristup } from "./nastavenia.server";
import { cislo, dniMeta, kampaneMeta, overDatumMeta, suctyMeta, type RiadokMeta } from "./vysledky";

async function get(
  url: string,
  token: string,
): Promise<{ data?: RiadokMeta[]; paging?: { next?: string } } & RiadokMeta> {
  const r = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await r.json().catch(() => ({}))) as RiadokMeta & {
    error?: { message?: string; code?: number };
  };
  if (!r.ok || j.error) {
    const e = j.error ?? {};
    throw new Error(`Meta API: ${e.code ?? r.status} ${e.message ?? ""}`.trim());
  }
  return j as { data?: RiadokMeta[]; paging?: { next?: string } } & RiadokMeta;
}

/** Zoznam so stránkovaním cez `paging.next` (adresa už nesie všetky parametre). */
async function vsetko(url: string, token: string, max = 5000): Promise<RiadokMeta[]> {
  const out: RiadokMeta[] = [];
  let dalsia: string | undefined = url;
  while (dalsia && out.length < max) {
    const j = await get(dalsia, token);
    out.push(...(j.data ?? []));
    dalsia = j.paging?.next;
  }
  return out;
}

export type PrehladMetaAds =
  | { nastavene: false }
  | {
      nastavene: true;
      ucet: { id: string; nazov: string; mena: string; utrataCelkom: number };
      obdobie: { od: string; do: string };
      sucty: ReturnType<typeof suctyMeta>;
      kampane: ReturnType<typeof kampaneMeta>;
      dni: ReturnType<typeof dniMeta>;
    };

export async function prehladMetaAds(od: string, doDna: string): Promise<PrehladMetaAds> {
  await pripravPristupy();
  const p = metaAdsPristup();
  if (!p) return { nastavene: false };
  const a = overDatumMeta(od);
  const b = overDatumMeta(doDna);
  const zaklad = `https://graph.facebook.com/${p.verzia}/${p.ucet}`;
  const obdobie = encodeURIComponent(JSON.stringify({ since: a, until: b }));
  const metriky = "impressions,reach,clicks,inline_link_clicks,spend,actions,action_values";

  const [ucet, zoznam, poKampaniach, poDnoch] = await Promise.all([
    get(`${zaklad}?fields=name,currency,amount_spent,account_status`, p.token),
    vsetko(
      `${zaklad}/campaigns?fields=id,name,status,effective_status,objective,daily_budget,lifetime_budget` +
        `&filtering=${encodeURIComponent(JSON.stringify([{ field: "effective_status", operator: "NOT_IN", value: ["DELETED", "ARCHIVED"] }]))}` +
        "&limit=200",
      p.token,
    ),
    vsetko(
      `${zaklad}/insights?level=campaign&fields=campaign_id,campaign_name,${metriky}` +
        `&time_range=${obdobie}&limit=500`,
      p.token,
    ),
    vsetko(
      `${zaklad}/insights?fields=${metriky}&time_increment=1&time_range=${obdobie}&limit=500`,
      p.token,
    ),
  ]);

  const k = kampaneMeta(zoznam, poKampaniach);
  return {
    nastavene: true,
    ucet: {
      id: p.ucet,
      nazov: String(ucet.name ?? ""),
      mena: String(ucet.currency ?? "EUR"),
      // amount_spent je v najmenších jednotkách meny
      utrataCelkom: Math.round(cislo(ucet.amount_spent)) / 100,
    },
    obdobie: { od: a, do: b },
    sucty: suctyMeta(k),
    kampane: k,
    dni: dniMeta(poDnoch),
  };
}
