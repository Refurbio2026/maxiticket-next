// Prístup k Meta Marketing API (len čítanie výsledkov kampaní) — zadáva sa
// v admine (Systém → Platobné brány → Meta Ads), ukladá sa zašifrovane
// v `integration_credentials`; záloha sú rovnomenné premenné v .env.
import { hodnota, polozka } from "@/lib/pristupy.server";
import type { PolozkaKonfiguracie } from "@/lib/payment-gateways/types";
import { idUctuMeta } from "./vysledky";

export const PROVIDER_META_ADS = "meta_ads";

export function metaAdsKonfiguracia(): PolozkaKonfiguracie[] {
  return [
    polozka(PROVIDER_META_ADS, {
      premenna: "META_ADS_ACCESS_TOKEN",
      nazov: "Prístupový token (systémový používateľ)",
      popis:
        "Business Manager → Nastavenia firmy → Používatelia → Systémoví používatelia → Vygenerovať token s oprávnením ads_read pre reklamný účet. Token systémového používateľa nevyprší.",
      povinna: true,
      tajna: true,
    }),
    polozka(PROVIDER_META_ADS, {
      premenna: "META_ADS_ACCOUNT_ID",
      nazov: "ID reklamného účtu",
      popis: "Číslo z Ads Managera (act_123456789 alebo len 123456789).",
      povinna: true,
    }),
    polozka(PROVIDER_META_ADS, {
      premenna: "META_ADS_API_VERSION",
      nazov: "Verzia Graph API",
      popis: "Nepovinné, predvolene v21.0.",
      povinna: false,
    }),
  ];
}

export function metaAdsPristup(): { token: string; ucet: string; verzia: string } | null {
  const token = hodnota(PROVIDER_META_ADS, "META_ADS_ACCESS_TOKEN");
  const ucet = idUctuMeta(hodnota(PROVIDER_META_ADS, "META_ADS_ACCOUNT_ID"));
  if (!token || !ucet) return null;
  const v = hodnota(PROVIDER_META_ADS, "META_ADS_API_VERSION")?.trim();
  return { token, ucet, verzia: v && /^v\d+\.\d+$/.test(v) ? v : "v21.0" };
}

export function metaAdsStav(): { pripravene: boolean; detail: string } {
  const token = hodnota(PROVIDER_META_ADS, "META_ADS_ACCESS_TOKEN");
  const surove = hodnota(PROVIDER_META_ADS, "META_ADS_ACCOUNT_ID");
  if (!token && !surove) return { pripravene: false, detail: "Nenastavené." };
  if (!token) return { pripravene: false, detail: "Chýba prístupový token." };
  if (!idUctuMeta(surove)) return { pripravene: false, detail: "Chýba alebo je neplatné ID účtu." };
  return { pripravene: true, detail: "Výsledky kampaní sa čítajú v Marketing → Meta Ads." };
}
