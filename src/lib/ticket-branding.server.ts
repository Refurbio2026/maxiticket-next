// Značka organizátora na PDF vstupenke: meno, akcentová farba a logo.
//
// Logo sa sťahuje na serveri a **len z nášho úložiska Supabase** — adresa
// prichádza z profilu, ktorý vypĺňa organizátor, a server by inak vedel
// stiahnuť čokoľvek z vnútornej siete. jsPDF vie vložiť len PNG a JPEG; iný
// formát (napr. WebP) sa preskočí a vstupenka ostane s menom bez loga.
// Akékoľvek zlyhanie PDF nezhodí — značka je ozdoba, nie podmienka.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { PdfBranding } from "./ticket-pdf.server";
import { PRAZDNY_DIZAJN, zlozDizajn, type DizajnVstupenky } from "./dizajn-vstupenky";

const MAX_LOGO_B = 1_500_000;
const TIMEOUT_MS = 4000;

export function povolenyHost(): string | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

/** Len https adresa nášho úložiska; nič iné server nestiahne. */
export function jePovoleneLogo(adresa: string | null | undefined, host: string | null): boolean {
  if (!adresa || !host) return false;
  try {
    const u = new URL(adresa);
    return u.protocol === "https:" && u.host === host && u.pathname.startsWith("/storage/v1/");
  } catch {
    return false;
  }
}

/** Formát podľa prvých bajtov — hlavičke Content-Type sa nedôveruje. */
export function formatObrazka(b: Uint8Array): "PNG" | "JPEG" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return "PNG";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "JPEG";
  return null;
}

async function stiahniLogo(adresa: string): Promise<PdfBranding["logo"]> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(adresa, { signal: ctrl.signal, redirect: "error" });
    if (!r.ok) return null;
    const dlzka = Number(r.headers.get("content-length") || 0);
    if (dlzka > MAX_LOGO_B) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length === 0 || b.length > MAX_LOGO_B) return null;
    const format = formatObrazka(b);
    if (!format) return null;
    const mime = format === "PNG" ? "image/png" : "image/jpeg";
    return { dataUrl: `data:${mime};base64,${Buffer.from(b).toString("base64")}`, format };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Značka organizátora podujatia; pri akejkoľvek chybe prázdna (= eTicketo). */
/** „Usporiadateľ: Obchodné meno, IČO 12345678, Adresa“ — z toho, čo je vyplnené. */
export function textUsporiadatela(p: {
  company_name?: string | null;
  display_name?: string | null;
  ico?: string | null;
  billing_address?: string | null;
}): string | null {
  const meno = (p.company_name || p.display_name || "").trim();
  if (!meno) return null;
  const casti = [meno];
  if (p.ico?.trim()) casti.push(`IČO ${p.ico.trim()}`);
  if (p.billing_address?.trim()) casti.push(p.billing_address.replace(/\s*\n\s*/g, ", ").trim());
  return `Usporiadateľ: ${casti.join(", ")}`;
}

/** Dizajn vstupenky organizátora a doplnok podujatia (adresy, nič nesťahuje). */
export async function nacitajDizajn(
  organizerId: string,
  eventId?: string | null,
): Promise<DizajnVstupenky> {
  const { data: p } = await supabaseAdmin
    .from("profiles")
    .select(
      "display_name, logo_url, accent_color, company_name, ico, billing_address, ticket_info, ticket_show_organizer, ticket_loga, ticket_text_hore",
    )
    .eq("id", organizerId)
    .maybeSingle();
  if (!p) return PRAZDNY_DIZAJN;
  let podujatie: { loga: string[] | null; textHore: string | null } | null = null;
  if (eventId) {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("ticket_loga, ticket_text_hore")
      .eq("id", eventId)
      .maybeSingle();
    if (ev) podujatie = { loga: ev.ticket_loga, textHore: ev.ticket_text_hore };
  }
  return zlozDizajn(
    {
      nazov: p.display_name,
      logo: p.logo_url,
      farba: p.accent_color,
      loga: p.ticket_loga ?? [],
      textHore: p.ticket_text_hore,
      textDole: p.ticket_info,
      usporiadatel: p.ticket_show_organizer === false ? null : textUsporiadatela(p),
    },
    podujatie,
  );
}

/**
 * Dizajn → značka pre PDF: logá sa stiahnu (len z nášho úložiska, súbežne).
 * Logo, ktoré sa nedá stiahnuť alebo nie je PNG/JPEG, sa ticho vynechá.
 */
export async function znackaZDizajnu(d: DizajnVstupenky): Promise<PdfBranding> {
  const host = povolenyHost();
  const stiahni = (u: string | null) =>
    u && jePovoleneLogo(u, host) ? stiahniLogo(u) : Promise.resolve(null);
  const [logo, ...partneri] = await Promise.all([stiahni(d.logo), ...d.loga.map(stiahni)]);
  return {
    nazov: d.nazov,
    farba: d.farba,
    logo,
    usporiadatel: d.usporiadatel,
    info: d.textDole,
    textHore: d.textHore,
    partneri: partneri.filter((x): x is NonNullable<typeof x> => !!x),
  };
}

export async function znackaPodujatia(eventId: string | null | undefined): Promise<PdfBranding> {
  if (!eventId) return {};
  try {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("organizer_id")
      .eq("id", eventId)
      .maybeSingle();
    if (!ev?.organizer_id) return {};
    return await znackaZDizajnu(await nacitajDizajn(ev.organizer_id, eventId));
  } catch {
    return {};
  }
}
