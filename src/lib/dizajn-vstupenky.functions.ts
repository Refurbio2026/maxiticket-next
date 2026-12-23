// Editor dizajnu vstupenky: načítanie, uloženie, náhľad PDF a dizajn pre tlač
// z pokladne. Dizajn smie meniť admin alebo organizátor sám sebe; logá musia
// byť v našom úložisku (inak by ich server do PDF ani nestiahol).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_LOG,
  MAX_TEXT_DOLE,
  MAX_TEXT_HORE,
  zlozDizajn,
  type DizajnVstupenky,
} from "./dizajn-vstupenky";
import {
  jePovoleneLogo,
  nacitajDizajn,
  povolenyHost,
  textUsporiadatela,
  znackaZDizajnu,
} from "./ticket-branding.server";
import { generateTicketsPdfBase64 } from "./ticket-pdf.server";

async function jeAdmin(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return !!data;
}

/** Admin smie čokoľvek, organizátor len svoje. */
async function overOrganizatora(userId: string, organizerId: string) {
  if (userId === organizerId) return;
  if (await jeAdmin(userId)) return;
  throw new Error("Forbidden: dizajn vstupenky smie meniť len organizátor alebo admin");
}

async function overPodujatie(eventId: string, organizerId: string) {
  const { data } = await supabaseAdmin
    .from("events")
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!data) throw new Error("Podujatie sa nenašlo");
  if (data.organizer_id !== organizerId) throw new Error("Podujatie patrí inému organizátorovi");
}

const Logo = z
  .string()
  .max(600)
  .refine((u) => jePovoleneLogo(u, povolenyHost()), "Logo musí byť nahraté cez eTicketo");
const Text = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((t) => (t?.trim() ? t.trim() : null));
const Farba = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable();

const DizajnOrg = z.object({
  logo: Logo.nullable(),
  farba: Farba,
  loga: z.array(Logo).max(MAX_LOG),
  textHore: Text(MAX_TEXT_HORE),
  textDole: Text(MAX_TEXT_DOLE),
  ukazUsporiadatela: z.boolean(),
});
const DizajnPodujatia = z.object({
  loga: z.array(Logo).max(MAX_LOG),
  textHore: Text(MAX_TEXT_HORE),
});

export type DizajnOrgVstup = z.input<typeof DizajnOrg>;
export type DizajnPodujatiaVstup = z.input<typeof DizajnPodujatia>;

export type NastavenieDizajnu = {
  organizator: z.output<typeof DizajnOrg> & { nazov: string | null; usporiadatel: string | null };
  podujatie: z.output<typeof DizajnPodujatia> | null;
};

export const nacitajDizajnVstupenky = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({ organizer_id: z.string().uuid(), event_id: z.string().uuid().nullable() })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<NastavenieDizajnu> => {
    await overOrganizatora(context.userId, data.organizer_id);
    const { data: p, error } = await supabaseAdmin
      .from("profiles")
      .select(
        "display_name, logo_url, accent_color, company_name, ico, billing_address, ticket_info, ticket_show_organizer, ticket_loga, ticket_text_hore",
      )
      .eq("id", data.organizer_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) throw new Error("Organizátor sa nenašiel");
    let podujatie: NastavenieDizajnu["podujatie"] = null;
    if (data.event_id) {
      await overPodujatie(data.event_id, data.organizer_id);
      const { data: ev } = await supabaseAdmin
        .from("events")
        .select("ticket_loga, ticket_text_hore")
        .eq("id", data.event_id)
        .maybeSingle();
      podujatie = { loga: ev?.ticket_loga ?? [], textHore: ev?.ticket_text_hore ?? null };
    }
    return {
      organizator: {
        nazov: p.display_name,
        usporiadatel: textUsporiadatela(p),
        logo: p.logo_url,
        farba: p.accent_color,
        loga: p.ticket_loga ?? [],
        textHore: p.ticket_text_hore,
        textDole: p.ticket_info,
        ukazUsporiadatela: p.ticket_show_organizer !== false,
      },
      podujatie,
    };
  });

export const ulozDizajnVstupenky = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        organizer_id: z.string().uuid(),
        organizator: DizajnOrg,
        event_id: z.string().uuid().nullable(),
        podujatie: DizajnPodujatia.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await overOrganizatora(context.userId, data.organizer_id);
    const o = data.organizator;
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        logo_url: o.logo,
        accent_color: o.farba,
        ticket_loga: [...new Set(o.loga)],
        ticket_text_hore: o.textHore,
        ticket_info: o.textDole,
        ticket_show_organizer: o.ukazUsporiadatela,
      })
      .eq("id", data.organizer_id);
    if (error) throw new Error(error.message);
    if (data.event_id && data.podujatie) {
      await overPodujatie(data.event_id, data.organizer_id);
      const { error: e2 } = await supabaseAdmin
        .from("events")
        .update({
          ticket_loga: [...new Set(data.podujatie.loga)],
          ticket_text_hore: data.podujatie.textHore,
        })
        .eq("id", data.event_id);
      if (e2) throw new Error(e2.message);
    }
    return { ok: true };
  });

/** Neuložený dizajn z editora + vzorové podujatie → PDF (base64) na náhľad. */
export const nahladPdfVstupenky = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        organizer_id: z.string().uuid(),
        organizator: DizajnOrg,
        podujatie: DizajnPodujatia.nullable(),
        event: z.object({
          title: z.string().max(300),
          event_date: z.string().max(20),
          event_time: z.string().max(10),
          venue: z.string().max(200),
          city: z.string().max(120),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ base64: string }> => {
    await overOrganizatora(context.userId, data.organizer_id);
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select("display_name, company_name, ico, billing_address")
      .eq("id", data.organizer_id)
      .maybeSingle();
    const o = data.organizator;
    const dizajn = zlozDizajn(
      {
        nazov: p?.display_name ?? null,
        logo: o.logo,
        farba: o.farba,
        loga: o.loga,
        textHore: o.textHore,
        textDole: o.textDole,
        usporiadatel: o.ukazUsporiadatela && p ? textUsporiadatela(p) : null,
      },
      data.podujatie,
    );
    const base64 = await generateTicketsPdfBase64({
      orderId: "00000000-0000-4000-8000-000000000000",
      customerName: "Ján Vzorový",
      event: data.event,
      tickets: [
        {
          seat_label: "Prízemie · Rad 5 · 12",
          has_seat: true,
          qr_code: "NAHLAD-NEPLATNA-1",
        },
        { seat_label: "Vstupenka – základná", has_seat: false, qr_code: "NAHLAD-NEPLATNA-2" },
      ],
      branding: await znackaZDizajnu(dizajn),
    });
    return { base64 };
  });

/** Výsledný dizajn podujatia pre tlač z pokladne (organizátor podujatia alebo admin). */
export const dizajnPreTlac = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ event_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<DizajnVstupenky> => {
    const { data: ev } = await supabaseAdmin
      .from("events")
      .select("organizer_id")
      .eq("id", data.event_id)
      .maybeSingle();
    if (!ev?.organizer_id) throw new Error("Podujatie sa nenašlo");
    await overOrganizatora(context.userId, ev.organizer_id);
    return nacitajDizajn(ev.organizer_id, data.event_id);
  });
