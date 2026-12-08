// Správa automatizovaného marketingu: admin zapína pravidlá a vidí výsledky,
// organizátor si zapína propagáciu svojich podujatí so slabým predajom.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { renderEmail } from "@/lib/email-templates.server";
import { DEFAULT_TEMPLATES } from "@/lib/email-templates";
import { isMailConfigured, sendMail } from "@/lib/mailer.server";
import { vsetkyStrany } from "@/lib/db-davky.server";
import { siteUrl } from "@/lib/site-url.server";
import { odkazOdhlasenia } from "./odhlasenie.server";
import { PRAVIDLA, kampan, zoznamPodujatiHtml, type Pravidlo } from "./pravidla";

const PRAVIDLO = z.enum(["nedokonceny_nakup", "po_podujati", "nove_podujatia", "slaby_predaj"]);

async function maRolu(userId: string, role: ("admin" | "organizer")[]): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", role);
  return (data?.length ?? 0) > 0;
}

async function assertAdmin(userId: string) {
  if (!(await maRolu(userId, ["admin"]))) throw new Error("Forbidden: vyžaduje sa rola admin");
}

async function pocetOdberatelov(): Promise<number> {
  const { count } = await supabaseAdmin
    .from("newsletter_subscribers")
    .select("id", { count: "exact", head: true })
    .not("confirmed_at", "is", null)
    .is("unsubscribed_at", null);
  return count ?? 0;
}

export type RiadokAutomacie = {
  id: Pravidlo;
  nazov: string;
  popis: string;
  zapnute: boolean;
  updated_at: string | null;
  /** Za posledných 30 dní. */
  odoslane: number;
  chyby: number;
  kliknute: number;
  nakupy: number;
  trzba: number;
};

export const listAutomacie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{
      pravidla: RiadokAutomacie[];
      odberatelov: number;
      mailZapnuty: boolean;
      propagujucichOrganizatorov: number;
    }> => {
      await assertAdmin(context.userId);
      const od = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [{ data: nastavenia }, odoslane, nakupy, odberatelov, { count: org }] =
        await Promise.all([
          supabaseAdmin.from("marketing_automacie").select("pravidlo, zapnute, updated_at"),
          vsetkyStrany<{ pravidlo: string; stav: string; kliknute_at: string | null }>((o, d) =>
            supabaseAdmin
              .from("marketing_odoslane")
              .select("pravidlo, stav, kliknute_at")
              .gte("odoslane_at", od)
              .order("id")
              .range(o, d),
          ),
          vsetkyStrany<{ utm_campaign: string | null; total_amount: number | null }>((o, d) =>
            supabaseAdmin
              .from("orders")
              .select("utm_campaign, total_amount")
              .eq("status", "paid")
              .like("utm_campaign", "auto\\_%")
              .gte("paid_at", od)
              .order("id")
              .range(o, d),
          ),
          pocetOdberatelov(),
          supabaseAdmin
            .from("pixel_settings")
            .select("organizer_id", { count: "exact", head: true })
            .eq("auto_promote", true),
        ]);
      const nast = new Map((nastavenia ?? []).map((r) => [r.pravidlo, r]));
      return {
        pravidla: PRAVIDLA.map((p) => {
          const moje = odoslane.filter((r) => r.pravidlo === p.id);
          const kupy = nakupy.filter((r) => r.utm_campaign === kampan(p.id));
          return {
            id: p.id,
            nazov: p.nazov,
            popis: p.popis,
            zapnute: !!nast.get(p.id)?.zapnute,
            updated_at: nast.get(p.id)?.updated_at ?? null,
            odoslane: moje.filter((r) => r.stav === "ok").length,
            chyby: moje.filter((r) => r.stav === "error").length,
            kliknute: moje.filter((r) => r.kliknute_at).length,
            nakupy: kupy.length,
            trzba:
              Math.round(kupy.reduce((s, r) => s + Number(r.total_amount ?? 0), 0) * 100) / 100,
          };
        }),
        odberatelov,
        mailZapnuty: isMailConfigured(),
        propagujucichOrganizatorov: org ?? 0,
      };
    },
  );

export const prepniAutomaciu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ pravidlo: PRAVIDLO, zapnute: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("marketing_automacie")
      .update({
        zapnute: data.zapnute,
        updated_at: new Date().toISOString(),
        updated_by: context.userId,
      })
      .eq("pravidlo", data.pravidlo);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Skúšobný e-mail pravidla adminovi (s ukážkovými údajmi, nezapočíta sa). */
export const skusobnyEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ pravidlo: PRAVIDLO }).parse(input))
  .handler(async ({ data, context }): Promise<{ komu: string }> => {
    await assertAdmin(context.userId);
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const komu = u?.user?.email;
    if (!komu) throw new Error("Tvoj účet nemá e-mail.");
    const p = PRAVIDLA.find((x) => x.id === data.pravidlo)!;
    const web = siteUrl();
    const vzor = Object.fromEntries(
      DEFAULT_TEMPLATES[p.sablona].variables.map((v) => [v.key, v.example]),
    );
    const r = await renderEmail(p.sablona, {
      ...vzor,
      meno: "Jana",
      event_url: `${web}/events`,
      katalog_url: `${web}/events`,
      podujatia_html: zoznamPodujatiHtml([
        {
          id: "1",
          title: "Ukážkový koncert",
          datum: "2026-12-20",
          cas: "19:00",
          venue: "Dom kultúry",
          city: "Trnava",
          cenaOd: 15,
          url: `${web}/events`,
        },
        {
          id: "2",
          title: "Ukážkové divadlo",
          datum: "2027-01-10",
          cas: "18:00",
          venue: "Divadlo",
          city: "Nitra",
          cenaOd: 12,
          url: `${web}/events`,
        },
      ]),
      odhlasit_url: odkazOdhlasenia(komu),
    });
    const sent = await sendMail({
      to: komu,
      subject: `[TEST] ${r.subject}`,
      html: r.html,
      text: r.text,
    });
    if (!sent.ok) throw new Error(sent.message);
    return { komu };
  });

// --- Organizátor: automatická propagácia --------------------------------------

async function organizatorPre(userId: string, requested?: string | null): Promise<string> {
  if (requested && requested !== userId) {
    await assertAdmin(userId);
    return requested;
  }
  if (!(await maRolu(userId, ["organizer", "admin"]))) {
    throw new Error("Forbidden: propagáciu nastavuje organizátor");
  }
  return userId;
}

export const getAutoPropagacia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ organizer_id: z.string().uuid().optional() }).parse(input ?? {}),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      zapnute: boolean;
      pravidloZapnute: boolean;
      odberatelov: number;
      odoslane30: number;
    }> => {
      const org = await organizatorPre(context.userId, data.organizer_id);
      const od = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [{ data: px }, { data: pr }, odberatelov, { data: ev }] = await Promise.all([
        supabaseAdmin
          .from("pixel_settings")
          .select("auto_promote")
          .eq("organizer_id", org)
          .maybeSingle(),
        supabaseAdmin
          .from("marketing_automacie")
          .select("zapnute")
          .eq("pravidlo", "slaby_predaj")
          .maybeSingle(),
        pocetOdberatelov(),
        supabaseAdmin.from("events").select("id").eq("organizer_id", org).limit(1000),
      ]);
      const ids = (ev ?? []).map((e) => e.id);
      let odoslane30 = 0;
      if (ids.length) {
        const { count } = await supabaseAdmin
          .from("marketing_odoslane")
          .select("id", { count: "exact", head: true })
          .eq("pravidlo", "slaby_predaj")
          .eq("stav", "ok")
          .gte("odoslane_at", od)
          .in("event_id", ids.slice(0, 300));
        odoslane30 = count ?? 0;
      }
      return {
        zapnute: !!px?.auto_promote,
        pravidloZapnute: !!pr?.zapnute,
        odberatelov,
        odoslane30,
      };
    },
  );

export const nastavAutoPropagaciu = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ organizer_id: z.string().uuid().optional(), zapnute: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const org = await organizatorPre(context.userId, data.organizer_id);
    // Len tento stĺpec — `updatePixelSettings` by prázdnymi poliami zmazal
    // meracie kódy organizátora.
    const { data: existuje } = await supabaseAdmin
      .from("pixel_settings")
      .select("organizer_id")
      .eq("organizer_id", org)
      .maybeSingle();
    const { error } = existuje
      ? await supabaseAdmin
          .from("pixel_settings")
          .update({ auto_promote: data.zapnute, updated_at: new Date().toISOString() })
          .eq("organizer_id", org)
      : await supabaseAdmin
          .from("pixel_settings")
          .insert({ organizer_id: org, auto_promote: data.zapnute });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
