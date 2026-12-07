// Prenos odberateľov newslettera do Breva. Beží z cronu (reconcile routa).
//
//  • nový alebo zmenený odberateľ (`brevo_dirty`) → vytvorí / aktualizuje
//    kontakt v zozname a doplní segmenty (počet nákupov, posledný nákup,
//    kategórie a mestá podujatí),
//  • odhlásený → vyradí sa zo zoznamu; v Brevo ostane, aby sa mu omylom
//    nič neposlalo ani po opätovnom importe,
//  • bez API kľúča alebo zoznamu sa nerobí nič (a nič sa ani nestráca —
//    príznak `brevo_dirty` počká na nastavenie).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pripravPristupy } from "@/lib/pristupy.server";
import { brevoKluc, brevoZoznam } from "./nastavenia.server";
import { atributyKontaktu, ATRIBUTY } from "./brevo";

const API = "https://api.brevo.com/v3";
const DAVKA = 100;

async function volaj(kluc: string, cesta: string, telo: unknown, metoda = "POST") {
  const res = await fetch(`${API}${cesta}`, {
    method: metoda,
    headers: { "api-key": kluc, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(telo),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

/** Vlastné atribúty kontaktu — Brevo ich musí poznať skôr, než ich dostane. */
async function zalozAtributy(kluc: string): Promise<void> {
  for (const [meno, typ] of Object.entries(ATRIBUTY)) {
    const r = await volaj(kluc, `/contacts/attributes/normal/${meno}`, { type: typ });
    // 400 „already exists" je v poriadku.
    if (!r.ok && r.status !== 400) throw new Error(`Atribút ${meno}: HTTP ${r.status} ${r.text}`);
  }
}

export async function synchronizujNewsletter(): Promise<{
  poslane: number;
  odhlasene: number;
  chyby: number;
  preskocene?: string;
}> {
  await pripravPristupy();
  const kluc = brevoKluc();
  const zoznam = brevoZoznam();
  if (!kluc || !zoznam) return { poslane: 0, odhlasene: 0, chyby: 0, preskocene: "nenastavene" };

  const { data: rady, error } = await supabaseAdmin
    .from("newsletter_subscribers")
    .select("id, email, first_name, last_name, consent_at, unsubscribed_at")
    .eq("brevo_dirty", true)
    // Nepotvrdený odber z webu do Breva nejde; odhlásenie áno vždy.
    .or("confirmed_at.not.is.null,unsubscribed_at.not.is.null")
    .order("updated_at")
    .limit(DAVKA);
  if (error) throw new Error(error.message);
  if (!rady || rady.length === 0) return { poslane: 0, odhlasene: 0, chyby: 0 };

  await zalozAtributy(kluc);

  const prihlaseni = rady.filter((r) => !r.unsubscribed_at);
  const { data: segmenty } = prihlaseni.length
    ? await supabaseAdmin.rpc("newsletter_segmenty", {
        p_emails: prihlaseni.map((r) => r.email.toLowerCase()),
      })
    : { data: [] };
  const podlaEmailu = new Map((segmenty || []).map((s) => [s.email, s]));

  let poslane = 0;
  let odhlasene = 0;
  let chyby = 0;
  for (const r of rady) {
    let vysledok: { ok: boolean; status: number; text: string };
    try {
      if (r.unsubscribed_at) {
        vysledok = await volaj(kluc, `/contacts/lists/${zoznam}/contacts/remove`, {
          emails: [r.email],
        });
        // Kontakt, ktorý v zozname nie je, je presne to, čo chceme.
        if (!vysledok.ok && (vysledok.status === 400 || vysledok.status === 404)) {
          vysledok = { ...vysledok, ok: true };
        }
        if (vysledok.ok) odhlasene++;
      } else {
        vysledok = await volaj(kluc, "/contacts", {
          email: r.email,
          listIds: [zoznam],
          updateEnabled: true,
          attributes: atributyKontaktu(r, podlaEmailu.get(r.email.toLowerCase()) ?? null),
        });
        if (vysledok.ok) poslane++;
      }
    } catch (e) {
      vysledok = { ok: false, status: 0, text: e instanceof Error ? e.message : String(e) };
    }

    if (vysledok.ok) {
      await supabaseAdmin
        .from("newsletter_subscribers")
        .update({
          brevo_dirty: false,
          brevo_synced_at: new Date().toISOString(),
          brevo_error: null,
        })
        .eq("id", r.id);
    } else {
      chyby++;
      // Príznak ostáva — skúsi sa znova pri ďalšom behu.
      await supabaseAdmin
        .from("newsletter_subscribers")
        .update({ brevo_error: `HTTP ${vysledok.status}: ${vysledok.text}`.slice(0, 500) })
        .eq("id", r.id);
    }
  }
  return { poslane, odhlasene, chyby };
}
