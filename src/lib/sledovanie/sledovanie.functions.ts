// Sledovanie organizátora (verejné): prihlásenie s potvrdením e-mailom
// (double opt-in), potvrdenie a odhlásenie podpísaným odkazom.
// Odpoveď na prihlásenie je vždy rovnaká, aby sa nedalo zisťovať, kto čo sleduje.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendMail } from "@/lib/mailer.server";
import { ipBucket } from "@/lib/client-ip.server";
import { odkazSledovania, overSledovanie } from "./podpis.server";

const ROVNAKA = { ok: true } as const;
const SUHLAS =
  "Súhlasím so zasielaním e-mailov o nových podujatiach tohto organizátora. Súhlas môžem kedykoľvek odvolať odkazom v e-maile.";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function brzda(bucket: string, limit: number, okno: number): Promise<boolean> {
  const { data } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: okno,
  });
  return data !== false;
}

export const sledovatOrganizatora = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        organizer_id: z.string().uuid(),
        email: z.string().trim().toLowerCase().email().max(254),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; chyba?: string }> => {
    const ip = ipBucket("sled:ip:");
    if (ip && !(await brzda(ip, 10, 3600))) {
      return { ok: false, chyba: "Príliš veľa pokusov. Skúste to o hodinu." };
    }
    if (!(await brzda(`sled:email:${data.email}`, 3, 86400))) return ROVNAKA;

    const { data: org } = await supabaseAdmin
      .from("public_organizers")
      .select("id, display_name")
      .eq("id", data.organizer_id)
      .maybeSingle();
    if (!org) return ROVNAKA;

    const { data: existuje } = await supabaseAdmin
      .from("sledovania_organizatorov")
      .select("id, potvrdene_at, odhlasene_at")
      .eq("organizer_id", data.organizer_id)
      .eq("email", data.email)
      .maybeSingle();
    if (existuje?.potvrdene_at && !existuje.odhlasene_at) return ROVNAKA;

    let id = existuje?.id;
    if (id) {
      await supabaseAdmin
        .from("sledovania_organizatorov")
        .update({ confirm_sent_at: new Date().toISOString(), suhlas_text: SUHLAS })
        .eq("id", id);
    } else {
      const { data: novy, error } = await supabaseAdmin
        .from("sledovania_organizatorov")
        .insert({
          organizer_id: data.organizer_id,
          email: data.email,
          suhlas_text: SUHLAS,
          confirm_sent_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error || !novy) return ROVNAKA;
      id = novy.id;
    }

    const meno = org.display_name || "organizátora";
    const odkaz = odkazSledovania("potvrdit", id, data.email);
    await sendMail({
      to: data.email,
      subject: `Potvrďte sledovanie: ${meno}`,
      text: `Potvrďte, že chcete dostávať e-mail, keď ${meno} pridá nové podujatie na eticketo.eu:\n\n${odkaz}\n\nAk ste o to nežiadali, e-mail ignorujte.`,
      html:
        `<p>Potvrďte, že chcete dostávať e-mail, keď <strong>${escapeHtml(meno)}</strong> pridá nové podujatie na eticketo.eu.</p>` +
        `<p><a href="${escapeHtml(odkaz)}" style="display:inline-block;padding:10px 18px;background:#f26419;color:#fff;border-radius:6px;text-decoration:none">Potvrdiť sledovanie</a></p>` +
        `<p style="color:#777;font-size:13px">Ak ste o to nežiadali, e-mail ignorujte.</p>`,
    });
    return ROVNAKA;
  });

const OdkazInput = z.object({ id: z.string().uuid(), t: z.string().min(10).max(64) });

async function nacitaj(id: string) {
  const { data } = await supabaseAdmin
    .from("sledovania_organizatorov")
    .select("id, email, organizer_id")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { data: org } = await supabaseAdmin
    .from("public_organizers")
    .select("display_name")
    .eq("id", data.organizer_id)
    .maybeSingle();
  return { ...data, meno: org?.display_name ?? null };
}

export const potvrditSledovanie = createServerFn({ method: "POST" })
  .inputValidator((input) => OdkazInput.parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean; organizator?: string | null }> => {
    const s = await nacitaj(data.id);
    if (!s || !overSledovanie("potvrdit", s.id, s.email, data.t)) return { ok: false };
    await supabaseAdmin
      .from("sledovania_organizatorov")
      .update({ potvrdene_at: new Date().toISOString(), odhlasene_at: null })
      .eq("id", s.id);
    return { ok: true, organizator: s.meno };
  });

export const zrusitSledovanie = createServerFn({ method: "POST" })
  .inputValidator((input) => OdkazInput.parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean; organizator?: string | null }> => {
    const s = await nacitaj(data.id);
    if (!s || !overSledovanie("odhlasit", s.id, s.email, data.t)) return { ok: false };
    // Riadok ostáva — je dôkazom, že súhlas bol odvolaný.
    await supabaseAdmin
      .from("sledovania_organizatorov")
      .update({ odhlasene_at: new Date().toISOString() })
      .eq("id", s.id);
    return { ok: true, organizator: s.meno };
  });
