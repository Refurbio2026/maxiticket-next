// Žiadosti o whitelabel: verejný formulár (/whitelabel) a vybavovanie v admine
// (/admin/whitelabel). Verejné odoslanie má limit na IP aj e-mail a skrytú
// pascu na roboty; do tabuľky píše len server.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const SUHLAS_WHITELABEL =
  "Súhlasím so spracovaním uvedených údajov na účel vybavenia žiadosti o whitelabel a kontaktovania zo strany MaxiTicket s.r.o.";

export const STAVY_ZIADOSTI = [
  "nova",
  "kontaktovana",
  "v_rieseni",
  "prijata",
  "zamietnuta",
] as const;
export type StavZiadosti = (typeof STAVY_ZIADOSTI)[number];

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const ZiadostSchema = z.object({
  firma: z.string().trim().min(2, "Vyplňte názov organizácie.").max(200),
  ico: text(20),
  kontakt_meno: z.string().trim().min(2, "Vyplňte meno.").max(120),
  email: z.string().trim().toLowerCase().email("Zadajte platný e-mail.").max(254),
  telefon: text(40),
  web: text(300),
  pozadovana_domena: text(200),
  typ_organizacie: text(60),
  podujatia_rocne: z.coerce.number().int().min(0).max(100000).optional().nullable(),
  vstupenky_rocne: z.coerce.number().int().min(0).max(10000000).optional().nullable(),
  poznamka: text(3000),
  suhlas: z.literal(true, { message: "Bez súhlasu so spracovaním údajov žiadosť neodošleme." }),
  // pasca na roboty — človek ju nevidí a nechá prázdnu
  web2: z.string().max(0).optional(),
});

async function brzda(bucket: string, limit: number, okno: number): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: okno,
  });
  return data !== false;
}

export const poziadajWhitelabel = createServerFn({ method: "POST" })
  .inputValidator((i) => ZiadostSchema.parse(i))
  .handler(async ({ data }): Promise<{ ok: boolean; chyba?: string }> => {
    const { ipBucket } = await import("@/lib/client-ip.server");
    const ip = ipBucket("wl:ip:");
    if (ip && !(await brzda(ip, 5, 3600))) {
      return { ok: false, chyba: "Príliš veľa žiadostí. Skúste to o hodinu." };
    }
    if (!(await brzda(`wl:email:${data.email}`, 3, 86400))) {
      return { ok: false, chyba: "Z tohto e-mailu sme dnes žiadosť už dostali. Ozveme sa." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("whitelabel_ziadosti").insert({
      firma: data.firma,
      ico: data.ico,
      kontakt_meno: data.kontakt_meno,
      email: data.email,
      telefon: data.telefon,
      web: data.web,
      pozadovana_domena: data.pozadovana_domena,
      typ_organizacie: data.typ_organizacie,
      podujatia_rocne: data.podujatia_rocne ?? null,
      vstupenky_rocne: data.vstupenky_rocne ?? null,
      poznamka: data.poznamka,
      suhlas_text: SUHLAS_WHITELABEL,
    });
    if (error) return { ok: false, chyba: "Žiadosť sa nepodarilo odoslať. Skúste to znova." };
    // Upozornenie adminom — zlyhanie e-mailu žiadosť nezhodí, je už uložená.
    try {
      await upozorniNaZiadost(data);
    } catch (e) {
      console.error("[whitelabel] upozornenie zlyhalo", e);
    }
    return { ok: true };
  });

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Komu ide upozornenie: WHITELABEL_EMAIL (čiarkou oddelené), inak všetci admini. */
async function prijemcoviaUpozornenia(): Promise<string[]> {
  const zEnv = (process.env.WHITELABEL_EMAIL ?? "")
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a.includes("@"));
  if (zEnv.length) return zEnv;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: roly } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  const adresy = await Promise.all(
    (roly ?? []).map(async (r) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(r.user_id);
      return data.user?.email ?? null;
    }),
  );
  return [...new Set(adresy.filter((a): a is string => !!a))];
}

async function upozorniNaZiadost(z: z.infer<typeof ZiadostSchema>) {
  const { sendMail } = await import("@/lib/mailer.server");
  const site = (process.env.PUBLIC_SITE_URL || "https://eticketo.eu").replace(/\/+$/, "");
  const riadky: Array<[string, string | number | null | undefined]> = [
    ["Organizácia", z.firma],
    ["IČO", z.ico],
    ["Kontakt", z.kontakt_meno],
    ["E-mail", z.email],
    ["Telefón", z.telefon],
    ["Typ", z.typ_organizacie],
    ["Web", z.web],
    ["Požadovaná doména", z.pozadovana_domena],
    ["Podujatí ročne", z.podujatia_rocne],
    ["Vstupeniek ročne", z.vstupenky_rocne],
  ];
  const vyplnene = riadky.filter(([, v]) => v !== null && v !== undefined && v !== "");
  const html = `<p>Na eticketo.eu prišla nová žiadosť o whitelabel.</p>
<table cellpadding="4" style="border-collapse:collapse">${vyplnene
    .map(
      ([k, v]) =>
        `<tr><td style="color:#666">${escapeHtml(k)}</td><td><strong>${escapeHtml(String(v))}</strong></td></tr>`,
    )
    .join("")}</table>
${z.poznamka ? `<p style="white-space:pre-wrap">${escapeHtml(z.poznamka)}</p>` : ""}
<p><a href="${site}/admin/whitelabel">Otvoriť žiadosti v admine</a></p>`;
  const text = [
    "Na eticketo.eu prišla nová žiadosť o whitelabel.",
    "",
    ...vyplnene.map(([k, v]) => `${k}: ${v}`),
    ...(z.poznamka ? ["", z.poznamka] : []),
    "",
    `${site}/admin/whitelabel`,
  ].join("\n");
  for (const to of await prijemcoviaUpozornenia()) {
    const r = await sendMail({
      to,
      subject: `Žiadosť o whitelabel: ${z.firma}`.slice(0, 150),
      html,
      text,
    });
    if (!r.ok) console.error("[whitelabel] e-mail neodišiel", to, r.message);
  }
}

async function overAdmina(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export const zoznamWhitelabel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await overAdmina(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("whitelabel_ziadosti")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error("Žiadosti sa nepodarilo načítať.");
    return data ?? [];
  });

export const upravWhitelabel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        stav: z.enum(STAVY_ZIADOSTI),
        admin_poznamka: z.string().trim().max(3000).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    await overAdmina(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("whitelabel_ziadosti")
      .update({
        stav: data.stav,
        admin_poznamka: data.admin_poznamka || null,
        vybavil: context.userId,
      })
      .eq("id", data.id);
    if (error) throw new Error("Žiadosť sa nepodarilo uložiť.");
    return { ok: true };
  });
