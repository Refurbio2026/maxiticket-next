// Značka organizátora na PDF vstupenke: meno, akcentová farba a logo.
//
// Logo sa sťahuje na serveri a **len z nášho úložiska Supabase** — adresa
// prichádza z profilu, ktorý vypĺňa organizátor, a server by inak vedel
// stiahnuť čokoľvek z vnútornej siete. jsPDF vie vložiť len PNG a JPEG; iný
// formát (napr. WebP) sa preskočí a vstupenka ostane s menom bez loga.
// Akékoľvek zlyhanie PDF nezhodí — značka je ozdoba, nie podmienka.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { PdfBranding } from "./ticket-pdf.server";

const MAX_LOGO_B = 1_500_000;
const TIMEOUT_MS = 4000;

function povolenyHost(): string | null {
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

export async function znackaPodujatia(eventId: string | null | undefined): Promise<PdfBranding> {
  if (!eventId) return {};
  try {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("organizer_id")
      .eq("id", eventId)
      .maybeSingle();
    if (!ev?.organizer_id) return {};
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select(
        "display_name, logo_url, accent_color, company_name, ico, billing_address, ticket_info, ticket_show_organizer",
      )
      .eq("id", ev.organizer_id)
      .maybeSingle();
    if (!p) return {};
    const logo = jePovoleneLogo(p.logo_url, povolenyHost())
      ? await stiahniLogo(p.logo_url as string)
      : null;
    return {
      nazov: p.display_name,
      farba: p.accent_color,
      logo,
      usporiadatel: p.ticket_show_organizer === false ? null : textUsporiadatela(p),
      info: p.ticket_info,
    };
  } catch {
    return {};
  }
}
