// Prihlásenie na newsletter z webu (pätka) a jeho potvrdenie.
//
// Odpoveď na prihlásenie je vždy rovnaká, nech je adresa nová, už
// prihlásená alebo odhlásená — inak by sa formulárom dalo zisťovať, kto
// je v databáze.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipBucket } from "@/lib/client-ip.server";
import { sendMail } from "@/lib/mailer.server";
import { LANGS, nacitajJazyk, translate, type Lang } from "@/lib/i18n";
import { overPotvrdenie, podpisPotvrdenia } from "./potvrdenie.server";

const ROVNAKA_ODPOVED = { ok: true };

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

export const prihlasitNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email().max(254),
        jazyk: z.enum(LANGS).default("sk"),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; chyba?: string }> => {
    // Súhlas sa ukladá v znení, ktoré videl návštevník — aj v neskorom jazyku.
    await nacitajJazyk(data.jazyk).catch(() => {});
    const ip = ipBucket("nl:ip:");
    if (ip && !(await brzda(ip, 10, 3600))) {
      return { ok: false, chyba: translate(data.jazyk as Lang, "newsletter.privelaPokusov") };
    }
    // Jedna adresa dostane najviac 3 potvrdzovacie e-maily za deň — inak by
    // sa formulár dal použiť na zahltenie cudzej schránky.
    if (!(await brzda(`nl:email:${data.email}`, 3, 86400))) return ROVNAKA_ODPOVED;

    const { data: existuje } = await supabaseAdmin
      .from("newsletter_subscribers")
      .select("id, confirmed_at, unsubscribed_at")
      .ilike(
        "email",
        data.email.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .maybeSingle();
    if (existuje?.confirmed_at && !existuje.unsubscribed_at) return ROVNAKA_ODPOVED;

    const suhlas = translate(data.jazyk as Lang, "newsletter.suhlas");
    let id = existuje?.id;
    if (id) {
      await supabaseAdmin
        .from("newsletter_subscribers")
        .update({ consent_text: suhlas, confirm_sent_at: new Date().toISOString() })
        .eq("id", id);
    } else {
      const { data: novy, error } = await supabaseAdmin
        .from("newsletter_subscribers")
        .insert({
          email: data.email,
          consent_text: suhlas,
          source: "web",
          confirm_sent_at: new Date().toISOString(),
          // Nepotvrdený kontakt do Breva nejde; príznak sa zapne potvrdením.
          brevo_dirty: false,
        })
        .select("id")
        .single();
      if (error || !novy) return ROVNAKA_ODPOVED;
      id = novy.id;
    }

    const web = (process.env.PUBLIC_SITE_URL || "https://eticketo.eu").replace(/\/+$/, "");
    const odkaz = `${web}/newsletter/potvrdit?id=${id}&t=${podpisPotvrdenia(id, data.email)}`;
    const t = (k: string) => translate(data.jazyk as Lang, k);
    await sendMail({
      to: data.email,
      subject: t("newsletter.mailPredmet"),
      text: `${t("newsletter.mailText")}\n\n${odkaz}\n\n${t("newsletter.mailIgnoruj")}`,
      html:
        `<p>${escapeHtml(t("newsletter.mailText"))}</p>` +
        `<p><a href="${escapeHtml(odkaz)}" style="display:inline-block;padding:10px 18px;background:#f26419;color:#fff;border-radius:6px;text-decoration:none">${escapeHtml(t("newsletter.mailTlacidlo"))}</a></p>` +
        `<p style="color:#777;font-size:13px">${escapeHtml(t("newsletter.mailIgnoruj"))}</p>`,
    });
    return ROVNAKA_ODPOVED;
  });

export const potvrditNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), t: z.string().min(10).max(64) }).parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { data: o } = await supabaseAdmin
      .from("newsletter_subscribers")
      .select("id, email, confirmed_at, unsubscribed_at")
      .eq("id", data.id)
      .maybeSingle();
    if (!o || !overPotvrdenie(o.id, o.email, data.t)) return { ok: false };
    if (o.confirmed_at && !o.unsubscribed_at) return { ok: true };
    const teraz = new Date().toISOString();
    await supabaseAdmin
      .from("newsletter_subscribers")
      .update({
        confirmed_at: teraz,
        consent_at: teraz,
        unsubscribed_at: null,
        brevo_dirty: true,
      })
      .eq("id", o.id);
    return { ok: true };
  });
