// Newsletter v administrácii (Marketing → Newsletter): kampane, test,
// rozosielanie, odberatelia a import. Rozosiela sa vlastným systémom cez
// Resend (mailer.server.ts), Brevo na to netreba.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

const STLPCE =
  "id, nazov, predmet, nahlad, obsah, podujatia, tlacidlo_text, tlacidlo_url, stav, spustene_at, dokoncene_at, prijemcov, odoslanych, chyb, created_at, updated_at";

export type KampanRiadok = {
  id: string;
  nazov: string;
  predmet: string;
  nahlad: string | null;
  obsah: string;
  podujatia: string[];
  tlacidlo_text: string | null;
  tlacidlo_url: string | null;
  stav: "koncept" | "odosiela" | "odoslana" | "zrusena";
  spustene_at: string | null;
  dokoncene_at: string | null;
  prijemcov: number;
  odoslanych: number;
  chyb: number;
  created_at: string;
  updated_at: string;
  /** Nákupy z odkazov tejto kampane (orders.utm_campaign). */
  nakupy: number;
  trzba: number;
};

export type PrehladNewslettera = {
  kampane: KampanRiadok[];
  odberatelia: { aktivni: number; nepotvrdeni: number; odhlaseni: number };
  mailNastaveny: boolean;
};

export const prehladNewslettera = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PrehladNewslettera> => {
    await assertAdmin(context.userId);
    const { isMailConfigured } = await import("@/lib/mailer.server");
    const { utmKampane } = await import("./rozosielanie.server");
    const { data, error } = await supabaseAdmin
      .from("newsletter_kampane")
      .select(STLPCE)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    const pocet = async (f: (q: ReturnType<typeof zaklad>) => ReturnType<typeof zaklad>) => {
      const { count } = await f(zaklad());
      return count ?? 0;
    };
    const zaklad = () =>
      supabaseAdmin.from("newsletter_subscribers").select("id", { count: "exact", head: true });
    const [aktivni, nepotvrdeni, odhlaseni] = await Promise.all([
      pocet((q) => q.not("confirmed_at", "is", null).is("unsubscribed_at", null)),
      pocet((q) => q.is("confirmed_at", null).is("unsubscribed_at", null)),
      pocet((q) => q.not("unsubscribed_at", "is", null)),
    ]);
    const kampane = (data ?? []) as Omit<KampanRiadok, "nakupy" | "trzba">[];
    const znacky = kampane.filter((k) => k.stav !== "koncept").map((k) => utmKampane(k));
    const nakupy = new Map<string, { n: number; suma: number }>();
    if (znacky.length) {
      const { data: obj } = await supabaseAdmin
        .from("orders")
        .select("utm_campaign, total_amount, refunded_amount")
        .in("utm_campaign", znacky)
        .eq("status", "paid")
        .limit(5000);
      for (const o of obj ?? []) {
        const r = nakupy.get(o.utm_campaign!) ?? { n: 0, suma: 0 };
        r.n += 1;
        r.suma += Number(o.total_amount || 0) - Number(o.refunded_amount || 0);
        nakupy.set(o.utm_campaign!, r);
      }
    }
    return {
      kampane: kampane.map((k) => {
        const n = nakupy.get(utmKampane(k));
        return { ...k, nakupy: n?.n ?? 0, trzba: Math.round((n?.suma ?? 0) * 100) / 100 };
      }),
      odberatelia: { aktivni, nepotvrdeni, odhlaseni },
      mailNastaveny: isMailConfigured(),
    };
  });

const URL_ = z
  .string()
  .trim()
  .max(500)
  .refine((u) => !u || /^https?:\/\//i.test(u), "Adresa tlačidla musí začínať https://")
  .optional()
  .nullable();

/** Uloží koncept kampane (odoslanú už meniť nejde). */
export const ulozKampan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid().optional(),
        nazov: z.string().trim().min(1, "Zadaj názov kampane.").max(200),
        predmet: z.string().trim().min(1, "Zadaj predmet e-mailu.").max(200),
        nahlad: z.string().trim().max(200).optional().nullable(),
        obsah: z.string().max(20000),
        podujatia: z.array(z.string().uuid()).max(12),
        tlacidlo_text: z.string().trim().max(60).optional().nullable(),
        tlacidlo_url: URL_,
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await assertAdmin(context.userId);
    const riadok = {
      nazov: data.nazov,
      predmet: data.predmet,
      nahlad: data.nahlad || null,
      obsah: data.obsah,
      podujatia: data.podujatia,
      tlacidlo_text: data.tlacidlo_text || null,
      tlacidlo_url: data.tlacidlo_url || null,
    };
    if (data.id) {
      const { data: r, error } = await supabaseAdmin
        .from("newsletter_kampane")
        .update(riadok)
        .eq("id", data.id)
        .eq("stav", "koncept")
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!r) throw new Error("Odoslanú kampaň už meniť nejde — skopíruj ju ako novú.");
      return { id: r.id };
    }
    const { data: r, error } = await supabaseAdmin
      .from("newsletter_kampane")
      .insert({ ...riadok, vytvoril: context.userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: r.id };
  });

export const zmazKampan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    const { data: r, error } = await supabaseAdmin
      .from("newsletter_kampane")
      .delete()
      .eq("id", data.id)
      .eq("stav", "koncept")
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!r) throw new Error("Zmazať sa dá len koncept.");
    return { ok: true };
  });

async function nacitajKampan(id: string) {
  const { data, error } = await supabaseAdmin
    .from("newsletter_kampane")
    .select(STLPCE)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Kampaň neexistuje.");
  return data as Omit<KampanRiadok, "nakupy" | "trzba">;
}

/** HTML náhľad tak, ako ho dostane odberateľ (s ukážkovým menom). */
export const nahladKampane = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ predmet: string; html: string }> => {
    await assertAdmin(context.userId);
    const { vykresliPre } = await import("./rozosielanie.server");
    const k = await nacitajKampan(data.id);
    const r = await vykresliPre(k, { email: "ukazka@eticketo.eu", meno: "Jana" });
    return { predmet: r.predmet, html: r.html };
  });

/** Skúšobný e-mail na jednu adresu (nezapisuje sa do štatistiky kampane). */
export const posliTestKampane = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), email: z.string().trim().email().max(254) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    const { vykresliPre } = await import("./rozosielanie.server");
    const { sendMail } = await import("@/lib/mailer.server");
    const k = await nacitajKampan(data.id);
    const r = await vykresliPre(k, { email: data.email, meno: null });
    const sent = await sendMail({
      to: data.email,
      subject: `[TEST] ${r.predmet}`,
      html: r.html,
      text: r.text,
    });
    if (!sent.ok) throw new Error(`E-mail sa neodoslal: ${sent.message}`);
    return { ok: true };
  });

/**
 * Spustí rozosielanie: zmrazí adresátov a hneď pošle prvú dávku. Zvyšok
 * dorazí cronom (každých 10 minút ďalšia dávka).
 */
export const spustiRozosielanie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ prijemcov: number; odoslanych: number }> => {
    await assertAdmin(context.userId);
    const { isMailConfigured } = await import("@/lib/mailer.server");
    if (!isMailConfigured())
      throw new Error("Odosielanie e-mailov nie je nastavené (RESEND_API_KEY).");
    const { spustiKampan, rozposliDavku } = await import("./rozosielanie.server");
    const prijemcov = await spustiKampan(data.id);
    const v = await rozposliDavku(50);
    return { prijemcov, odoslanych: v.odoslanych };
  });

/** Zastaví rozosielanie — zvyšní adresáti sa preskočia. */
export const zastavRozosielanie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("newsletter_kampane")
      .update({ stav: "zrusena", dokoncene_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("stav", "odosiela");
    if (error) throw new Error(error.message);
    await supabaseAdmin
      .from("newsletter_odoslane")
      .update({ stav: "preskoceny", chyba: "rozosielanie zastavené" })
      .eq("kampan_id", data.id)
      .eq("stav", "caka");
    return { ok: true };
  });

/** Skopíruje kampaň ako nový koncept. */
export const kopirujKampan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await assertAdmin(context.userId);
    const k = await nacitajKampan(data.id);
    const { data: r, error } = await supabaseAdmin
      .from("newsletter_kampane")
      .insert({
        nazov: `${k.nazov} (kópia)`.slice(0, 200),
        predmet: k.predmet,
        nahlad: k.nahlad,
        obsah: k.obsah,
        podujatia: k.podujatia,
        tlacidlo_text: k.tlacidlo_text,
        tlacidlo_url: k.tlacidlo_url,
        vytvoril: context.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: r.id };
  });

/** Podujatia v predaji na výber do kampane. */
export const podujatiaPreNewsletter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ id: string; nazov: string; datum: string | null; mesto: string | null }[]> => {
      await assertAdmin(context.userId);
      const dnes = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabaseAdmin
        .from("events")
        .select("id, title, event_date, city")
        .eq("status", "published")
        .gte("event_date", dnes)
        .order("event_date")
        .limit(300);
      if (error) throw new Error(error.message);
      return (data ?? []).map((e) => ({
        id: e.id,
        nazov: e.title,
        datum: e.event_date,
        mesto: e.city,
      }));
    },
  );

export type Odberatel = {
  id: string;
  email: string;
  meno: string | null;
  zdroj: string;
  potvrdeny: string | null;
  odhlaseny: string | null;
  vytvoreny: string;
};

/** Zoznam odberateľov (hľadanie podľa e-mailu alebo mena, najviac 300). */
export const zoznamOdberatelov = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        hladaj: z.string().trim().max(100).optional(),
        stav: z.enum(["aktivni", "nepotvrdeni", "odhlaseni", "vsetci"]).default("aktivni"),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<Odberatel[]> => {
    await assertAdmin(context.userId);
    let q = supabaseAdmin
      .from("newsletter_subscribers")
      .select("id, email, first_name, last_name, source, confirmed_at, unsubscribed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (data.stav === "aktivni") q = q.not("confirmed_at", "is", null).is("unsubscribed_at", null);
    if (data.stav === "nepotvrdeni") q = q.is("confirmed_at", null).is("unsubscribed_at", null);
    if (data.stav === "odhlaseni") q = q.not("unsubscribed_at", "is", null);
    if (data.hladaj) {
      const h = data.hladaj.replace(/[\\%_,()]/g, " ").trim();
      if (h) q = q.or(`email.ilike.%${h}%,first_name.ilike.%${h}%,last_name.ilike.%${h}%`);
    }
    const { data: r, error } = await q;
    if (error) throw new Error(error.message);
    return (r ?? []).map((o) => ({
      id: o.id,
      email: o.email,
      meno: [o.first_name, o.last_name].filter(Boolean).join(" ") || null,
      zdroj: o.source,
      potvrdeny: o.confirmed_at,
      odhlaseny: o.unsubscribed_at,
      vytvoreny: o.created_at,
    }));
  });

/** Ručné odhlásenie (napr. na žiadosť e-mailom). Riadok ostáva ako dôkaz. */
export const odhlasOdberatela = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .update({ unsubscribed_at: new Date().toISOString(), brevo_dirty: true })
      .eq("id", data.id)
      .is("unsubscribed_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Import kontaktov (napr. export z Breva). Nové sa zapíšu ako potvrdené so
 * záznamom, odkiaľ súhlas pochádza. Existujúce sa nemenia — hlavne sa
 * nikdy znova neprihlási niekto, kto sa odhlásil.
 */
export const importujOdberatelov = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        riadky: z
          .array(
            z.object({
              email: z.string().trim().max(254),
              meno: z.string().trim().max(100).optional().nullable(),
              priezvisko: z.string().trim().max(100).optional().nullable(),
            }),
          )
          .min(1)
          .max(10000),
        suhlas: z
          .string()
          .trim()
          .min(10, "Popíš, kde a kedy kontakty dali súhlas (min. 10 znakov).")
          .max(500),
        potvrdzujem: z.literal(true, {
          errorMap: () => ({ message: "Potvrď, že kontakty dali súhlas so zasielaním noviniek." }),
        }),
      })
      .parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ pridanych: number; existujucich: number; neplatnych: number }> => {
      await assertAdmin(context.userId);
      const unik = new Map<
        string,
        { email: string; meno: string | null; priezvisko: string | null }
      >();
      let neplatnych = 0;
      for (const r of data.riadky) {
        const e = r.email.toLowerCase();
        if (!EMAIL.test(e)) {
          neplatnych++;
          continue;
        }
        if (!unik.has(e))
          unik.set(e, { email: e, meno: r.meno || null, priezvisko: r.priezvisko || null });
      }
      const adresy = [...unik.keys()];
      const existuju = new Set<string>();
      for (let i = 0; i < adresy.length; i += 100) {
        const { data: ex } = await supabaseAdmin
          .from("newsletter_subscribers")
          .select("email")
          .in("email", adresy.slice(i, i + 100));
        for (const x of ex ?? []) existuju.add(x.email.toLowerCase());
      }
      // E-maily uložené s veľkými písmenami `in()` nenájde — unikátny index
      // na lower(email) ich pri vkladaní aj tak odmietne (počítajú sa ako existujúce).
      const nove = adresy.filter((a) => !existuju.has(a));
      const teraz = new Date().toISOString();
      const suhlas = `Import ${teraz.slice(0, 10)}: ${data.suhlas}`;
      let pridanych = 0;
      for (let i = 0; i < nove.length; i += 200) {
        const davka = nove.slice(i, i + 200).map((e) => {
          const r = unik.get(e)!;
          return {
            email: r.email,
            first_name: r.meno,
            last_name: r.priezvisko,
            source: "import",
            consent_at: teraz,
            consent_text: suhlas,
            confirmed_at: teraz,
            brevo_dirty: false,
          };
        });
        const { error } = await supabaseAdmin.from("newsletter_subscribers").insert(davka);
        if (!error) {
          pridanych += davka.length;
          continue;
        }
        // Dávka narazila na existujúci e-mail — po jednom.
        for (const r of davka) {
          const { error: e } = await supabaseAdmin.from("newsletter_subscribers").insert(r);
          if (!e) pridanych++;
          else if (e.code !== "23505") throw new Error(e.message);
        }
      }
      return { pridanych, existujucich: adresy.length - pridanych, neplatnych };
    },
  );
