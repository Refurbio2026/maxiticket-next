// Rozosielanie newslettera po dávkach (cron + okamžitá prvá dávka).
//
// Poistky:
// - adresát sa prepne na „odoslaný“ podmieneným UPDATE (stav = 'caka')
//   ešte pred odoslaním — súbežný beh ani opakovanie nepošle dvakrát;
// - tesne pred odoslaním sa overí, že sa medzitým neodhlásil;
// - každý e-mail má odhlásenie jedným klikom (List-Unsubscribe).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isMailConfigured, sendMail } from "@/lib/mailer.server";
import { siteUrl } from "@/lib/site-url.server";
import { cestaPodujatia } from "@/lib/adresa-podujatia";
import { vsetkyStrany } from "@/lib/db-davky.server";
import {
  odkazOdhlasenia,
  odkazOdhlaseniaJednymKlikom,
} from "@/lib/marketing-auto/odhlasenie.server";
import { vykresliNewsletter, type PodujatieNewslettera } from "./sablona";

/** Koľko e-mailov odíde za jeden beh cronu (cron beží každých 10 minút). */
export const DAVKA = Math.max(10, Number(process.env.NEWSLETTER_DAVKA) || 200);

export type Kampan = {
  id: string;
  nazov: string;
  predmet: string;
  nahlad: string | null;
  obsah: string;
  podujatia: string[];
  tlacidlo_text: string | null;
  tlacidlo_url: string | null;
  stav: "koncept" | "odosiela" | "odoslana" | "zrusena";
};

export function domenaWebu(): string {
  return new URL(siteUrl()).hostname.replace(/^www\./, "");
}

/** Značka kampane do `utm_campaign` (len a-z0-9_, max 40). */
export function utmKampane(k: { id: string; nazov: string }): string {
  const z = k.nazov
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 30);
  return `nl_${z || k.id.slice(0, 8)}`;
}

function datumPodujatia(d: string | null, cas: string | null): string {
  if (!d) return "";
  const [y, m, dd] = d.split("-");
  return `${Number(dd)}. ${Number(m)}. ${y}${cas ? ` · ${cas.slice(0, 5)}` : ""}`;
}

export async function nacitajPodujatia(ids: string[]): Promise<PodujatieNewslettera[]> {
  if (!ids.length) return [];
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, slug, title, event_date, event_time, venue, city, image_url")
    .in("id", ids);
  const origin = siteUrl().replace(/\/$/, "");
  const podla = new Map((data ?? []).map((e) => [e.id, e]));
  return ids
    .map((id) => podla.get(id))
    .filter((e): e is NonNullable<typeof e> => !!e)
    .map((e) => ({
      nazov: e.title,
      kedy: datumPodujatia(e.event_date, e.event_time),
      kde: [e.venue, e.city].filter(Boolean).join(", "),
      url: `${origin}${cestaPodujatia(e)}`,
      obrazok: e.image_url ?? null,
    }));
}

export async function vykresliPre(k: Kampan, komu: { email: string; meno?: string | null }) {
  const podujatia = await nacitajPodujatia(k.podujatia);
  return vykresliNewsletter(
    { ...k, podujatia },
    { meno: komu.meno, odhlasitUrl: odkazOdhlasenia(komu.email) },
    { domena: domenaWebu(), kampan: utmKampane(k), webUrl: `${siteUrl().replace(/\/$/, "")}/` },
  );
}

/** Potvrdení a neodhlásení odberatelia — jediný zdroj adresátov. */
export async function aktivniOdberatelia(): Promise<{ email: string; meno: string | null }[]> {
  const riadky = await vsetkyStrany<{ email: string; first_name: string | null }>((od, po) =>
    supabaseAdmin
      .from("newsletter_subscribers")
      .select("email, first_name")
      .not("confirmed_at", "is", null)
      .is("unsubscribed_at", null)
      .order("created_at")
      .range(od, po),
  );
  const videne = new Set<string>();
  return riadky
    .filter((r) => {
      const e = r.email.trim().toLowerCase();
      if (!e || videne.has(e)) return false;
      videne.add(e);
      return true;
    })
    .map((r) => ({ email: r.email.trim(), meno: r.first_name }));
}

/** Zmrazí adresátov kampane a prepne ju na „odosiela“. Vráti počet adresátov. */
export async function spustiKampan(id: string): Promise<number> {
  const { data: k, error } = await supabaseAdmin
    .from("newsletter_kampane")
    .update({ stav: "odosiela", spustene_at: new Date().toISOString() })
    .eq("id", id)
    .eq("stav", "koncept")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!k) throw new Error("Kampaň sa už odosiela alebo bola odoslaná.");
  const adresati = await aktivniOdberatelia();
  for (let i = 0; i < adresati.length; i += 500) {
    const { error: e } = await supabaseAdmin
      .from("newsletter_odoslane")
      .insert(
        adresati.slice(i, i + 500).map((a) => ({ kampan_id: id, email: a.email, meno: a.meno })),
      );
    if (e) {
      await supabaseAdmin.from("newsletter_kampane").update({ stav: "koncept" }).eq("id", id);
      await supabaseAdmin.from("newsletter_odoslane").delete().eq("kampan_id", id);
      throw new Error(`Adresátov sa nepodarilo pripraviť: ${e.message}`);
    }
  }
  await supabaseAdmin
    .from("newsletter_kampane")
    .update({ prijemcov: adresati.length })
    .eq("id", id);
  return adresati.length;
}

async function prepocitaj(id: string) {
  const pocet = async (stav: string) => {
    const { count } = await supabaseAdmin
      .from("newsletter_odoslane")
      .select("id", { count: "exact", head: true })
      .eq("kampan_id", id)
      .eq("stav", stav);
    return count ?? 0;
  };
  const [odoslanych, chyb, caka] = await Promise.all([
    pocet("odoslany"),
    pocet("chyba"),
    pocet("caka"),
  ]);
  const zmena: {
    odoslanych: number;
    chyb: number;
    stav?: "odoslana";
    dokoncene_at?: string;
  } = { odoslanych, chyb };
  if (caka === 0) {
    zmena.stav = "odoslana";
    zmena.dokoncene_at = new Date().toISOString();
  }
  await supabaseAdmin.from("newsletter_kampane").update(zmena).eq("id", id).eq("stav", "odosiela");
}

async function jeOdhlaseny(email: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("newsletter_subscribers")
    .select("unsubscribed_at")
    .ilike(
      "email",
      email.replace(/[\\%_]/g, (c) => `\\${c}`),
    )
    .maybeSingle();
  return !data || !!data.unsubscribed_at;
}

/** Pošle najviac `limit` e-mailov zo všetkých bežiacich kampaní. */
export async function rozposliDavku(
  limit = DAVKA,
): Promise<{ odoslanych: number; chyb: number; preskocenych: number }> {
  const v = { odoslanych: 0, chyb: 0, preskocenych: 0 };
  if (!isMailConfigured()) return v;
  const { data: kampane } = await supabaseAdmin
    .from("newsletter_kampane")
    .select("id, nazov, predmet, nahlad, obsah, podujatia, tlacidlo_text, tlacidlo_url, stav")
    .eq("stav", "odosiela")
    .order("spustene_at");
  let zostava = limit;
  for (const k of (kampane ?? []) as Kampan[]) {
    if (zostava <= 0) break;
    const podujatia = await nacitajPodujatia(k.podujatia);
    const o = {
      domena: domenaWebu(),
      kampan: utmKampane(k),
      webUrl: `${siteUrl().replace(/\/$/, "")}/`,
    };
    const { data: rad } = await supabaseAdmin
      .from("newsletter_odoslane")
      .select("id, email, meno")
      .eq("kampan_id", k.id)
      .eq("stav", "caka")
      .limit(zostava);
    for (const a of rad ?? []) {
      // Zabrať adresáta pred odoslaním — kto ho nezabral, neposiela.
      const { data: zabrany } = await supabaseAdmin
        .from("newsletter_odoslane")
        .update({ stav: "odoslany", odoslane_at: new Date().toISOString() })
        .eq("id", a.id)
        .eq("stav", "caka")
        .select("id")
        .maybeSingle();
      if (!zabrany) continue;
      zostava--;
      if (await jeOdhlaseny(a.email)) {
        await supabaseAdmin
          .from("newsletter_odoslane")
          .update({ stav: "preskoceny", chyba: "medzitým sa odhlásil" })
          .eq("id", a.id);
        v.preskocenych++;
        continue;
      }
      const r = vykresliNewsletter(
        { ...k, podujatia },
        { meno: a.meno, odhlasitUrl: odkazOdhlasenia(a.email) },
        o,
      );
      const sent = await sendMail({
        to: a.email,
        subject: r.predmet,
        html: r.html,
        text: r.text,
        headers: {
          "List-Unsubscribe": `<${odkazOdhlaseniaJednymKlikom(a.email)}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }).catch((e: unknown) => ({ ok: false as const, message: String(e) }));
      if (sent.ok) {
        v.odoslanych++;
      } else {
        v.chyb++;
        await supabaseAdmin
          .from("newsletter_odoslane")
          .update({ stav: "chyba", chyba: sent.message.slice(0, 500) })
          .eq("id", a.id);
        await supabaseAdmin.from("email_logs").insert({
          recipient: a.email,
          subject: r.predmet,
          provider: "resend",
          status: "error",
          error_message: `newsletter: ${sent.message}`.slice(0, 1000),
        });
      }
    }
    await prepocitaj(k.id);
  }
  return v;
}
