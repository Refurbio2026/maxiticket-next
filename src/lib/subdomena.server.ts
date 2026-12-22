// Rozpoznanie organizátora z adresy, na ktorú prišla požiadavka.
//
// `bbd.eticketo.eu` má ukázať ten istý obchod, len zúžený na podujatia jedného
// organizátora. Appka dosiaľ o hlavičke `Host` nevedela nič — mala jedno
// `PUBLIC_SITE_URL` — takže toto je jediné miesto, kde sa adresa prekladá na
// organizátora, a používa sa raz, v koreni stránky.
//
// POZOR na platby a e-maily: odkazy, ktoré opúšťajú server (návrat z brány,
// notifikácia, odkaz na vstupenky), sa aj naďalej skladajú z `PUBLIC_SITE_URL`,
// teda z hlavnej adresy. Je to zámer — brány majú návratovú adresu
// zaregistrovanú a wildcard by im nesedel. Zákazník teda kúpi na subdoméne
// a vráti sa na hlavnú adresu.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { siteUrl } from "./site-url.server";
import { subdomenaZHosta } from "./subdomena";

export type KontextSubdomeny = {
  /** `null` = hlavná adresa, obchod sa nefiltruje. */
  subdomena: string | null;
  organizer_id: string | null;
  nazov: string | null;
  /** Subdoména v adrese bola, ale nepatrí žiadnemu organizátorovi. */
  neznama: boolean;
};

const PRAZDNY: KontextSubdomeny = {
  subdomena: null,
  organizer_id: null,
  nazov: null,
  neznama: false,
};

/**
 * Subdomény, ktoré má certifikát (zoznam pre `deploy/nasad-subdomeny.sh`).
 * Kanonickú adresu na subdoménu dávame len im — odkaz na subdoménu bez
 * certifikátu by vyhľadávač hlásil ako chybu a návštevník by videl varovanie.
 */
const SUBOR_SUBDOMEN = process.env.SUBDOMENY_SUBOR || "/opt/maxiticket/deploy/subdomeny.txt";
let pamatSubdomen: { kedy: number; mena: Set<string> } | null = null;

export async function subdomenySCertifikatom(): Promise<Set<string>> {
  if (pamatSubdomen && Date.now() - pamatSubdomen.kedy < 5 * 60_000) return pamatSubdomen.mena;
  let mena = new Set<string>();
  try {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(SUBOR_SUBDOMEN, "utf8");
    mena = new Set(
      text
        .split(/\r?\n/)
        .map((r) => r.replace(/#.*/, "").trim().toLowerCase())
        .filter(Boolean),
    );
  } catch {
    // Bez zoznamu ostanú kanonické adresy na hlavnej doméne (bezpečná voľba).
  }
  pamatSubdomen = { kedy: Date.now(), mena };
  return mena;
}

/** Hostiteľ z požiadavky; `x-forwarded-host` má prednosť, pred appkou stojí nginx. */
export function hostZPoziadavky(): string | null {
  const request = getRequest();
  if (!request?.headers) return null;
  return request.headers.get("x-forwarded-host") || request.headers.get("host");
}

export async function kontextZHosta(host: string | null): Promise<KontextSubdomeny> {
  const subdomena = subdomenaZHosta(host, siteUrl());
  if (!subdomena) return PRAZDNY;

  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, company_name")
    .ilike("subdomain", subdomena)
    .maybeSingle();

  if (!data) return { subdomena, organizer_id: null, nazov: null, neznama: true };

  return {
    subdomena,
    organizer_id: data.id,
    nazov: data.company_name || data.full_name || null,
    neznama: false,
  };
}

/**
 * Kontext pre prehliadač. Volá sa raz v koreni stránky; výsledok si stránky
 * podujatí pridajú do dopytu ako `organizer_id`.
 */
export const getSubdomainContext = createServerFn({ method: "GET" }).handler(
  async (): Promise<KontextSubdomeny> => kontextZHosta(hostZPoziadavky()),
);

/** Adresa, ktorú má stránka organizátora uviesť ako kanonickú (bez lomky na konci). */
export async function kanonickaOrganizatora(subdomena: string): Promise<string> {
  const { adresaSubdomeny } = await import("./subdomena");
  const origin = siteUrl();
  return (await subdomenySCertifikatom()).has(subdomena.toLowerCase())
    ? adresaSubdomeny(subdomena, origin)
    : `${origin.replace(/\/$/, "")}/o/${subdomena}`;
}

/** Kanonická adresa stránky organizátora — pre loader (beží aj z prehliadača). */
export const getKanonickaOrganizatora = createServerFn({ method: "GET" })
  .inputValidator((v: unknown) => String(v ?? "").slice(0, 80))
  .handler(async ({ data }) => kanonickaOrganizatora(data));
