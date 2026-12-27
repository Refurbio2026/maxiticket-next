// Krok cronu: oznámenie nového podujatia tým, čo sledujú jeho organizátora.
//
// Podujatie sa oznámi raz — `events.sledujucim_oznamene_at`. Migrácia ho
// všetkým existujúcim podujatiam vyplnila, takže sa oznamujú len nové.
// Riadok v `sledovania_odoslane` sa zapisuje PRED odoslaním (primárny kľúč =
// nikdy dvakrát), nič sa neposiela 20:00–8:00 a najviac MAX_ZA_BEH e-mailov.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendMail } from "@/lib/mailer.server";
import { cestaPodujatia } from "@/lib/adresa-podujatia";
import { odkazSledovania } from "./podpis.server";

const MAX_ZA_BEH = 300;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function hodinaVBratislave(now: Date): number {
  return Number(
    new Intl.DateTimeFormat("sk-SK", {
      timeZone: "Europe/Bratislava",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
}

export async function oznamNovePodujatia(now = new Date()): Promise<{
  podujatia: number;
  odoslane: number;
  preskocene?: string;
}> {
  const h = hodinaVBratislave(now);
  if (h >= 20 || h < 8) return { podujatia: 0, odoslane: 0, preskocene: "noc" };

  const dnes = now.toISOString().slice(0, 10);
  const { data: podujatia, error } = await supabaseAdmin
    .from("events")
    .select("id, title, slug, organizer_id, event_date, venue, city")
    .eq("status", "published")
    .is("sledujucim_oznamene_at", null)
    .gte("event_date", dnes)
    .limit(20);
  if (error) throw new Error(error.message);

  let odoslane = 0;
  for (const e of podujatia || []) {
    if (odoslane >= MAX_ZA_BEH) break;
    const { data: org } = await supabaseAdmin
      .from("public_organizers")
      .select("display_name, company_name")
      .eq("id", e.organizer_id)
      .maybeSingle();
    const menoOrg = org?.display_name || org?.company_name || "Organizátor";
    const { data: sledujuci } = await supabaseAdmin
      .from("sledovania_organizatorov")
      .select("id, email")
      .eq("organizer_id", e.organizer_id)
      .not("potvrdene_at", "is", null)
      .is("odhlasene_at", null)
      .limit(MAX_ZA_BEH);

    let dokoncene = true;
    for (const s of sledujuci || []) {
      if (odoslane >= MAX_ZA_BEH) {
        dokoncene = false;
        break;
      }
      const { error: dup } = await supabaseAdmin
        .from("sledovania_odoslane")
        .insert({ sledovanie_id: s.id, event_id: e.id });
      if (dup) continue; // už odoslané (alebo súbežný beh)

      const web = (process.env.PUBLIC_SITE_URL || "https://eticketo.eu").replace(/\/+$/, "");
      const odkaz = `${web}${cestaPodujatia({ id: e.id, slug: e.slug })}?utm_source=eticketo&utm_medium=email&utm_campaign=sledovanie`;
      const odhlasit = odkazSledovania("odhlasit", s.id, s.email);
      const kde = [e.venue, e.city].filter(Boolean).join(", ");
      const datum = new Date(`${e.event_date}T00:00:00`).toLocaleDateString("sk-SK");
      try {
        const vysledok = await sendMail({
          to: s.email,
          subject: `${menoOrg}: ${e.title}`,
          text: `${menoOrg} pridal nové podujatie: ${e.title}\n${datum}${kde ? ` · ${kde}` : ""}\n\n${odkaz}\n\nTento e-mail dostávate, lebo sledujete ${menoOrg} na eticketo.eu. Odhlásiť: ${odhlasit}`,
          html:
            `<p><strong>${escapeHtml(menoOrg)}</strong> pridal nové podujatie:</p>` +
            `<h2 style="margin:8px 0">${escapeHtml(e.title)}</h2>` +
            `<p>${escapeHtml(datum)}${kde ? ` · ${escapeHtml(kde)}` : ""}</p>` +
            `<p><a href="${escapeHtml(odkaz)}" style="display:inline-block;padding:10px 18px;background:#f26419;color:#fff;border-radius:6px;text-decoration:none">Pozrieť a kúpiť vstupenky</a></p>` +
            `<p style="color:#777;font-size:12px">Tento e-mail dostávate, lebo sledujete ${escapeHtml(menoOrg)} na eticketo.eu. <a href="${escapeHtml(odhlasit)}">Zrušiť sledovanie</a></p>`,
          headers: {
            "List-Unsubscribe": `<${odhlasit}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
        if (vysledok.ok) odoslane += 1;
        else console.error("Oznámenie sledujúcemu neodišlo", vysledok.message);
      } catch (err) {
        console.error("Oznámenie sledujúcemu zlyhalo", err);
      }
    }
    if (dokoncene) {
      await supabaseAdmin
        .from("events")
        .update({ sledujucim_oznamene_at: new Date().toISOString() })
        .eq("id", e.id);
    }
  }
  return { podujatia: (podujatia || []).length, odoslane };
}
