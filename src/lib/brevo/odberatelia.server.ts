// Zápis súhlasu s newsletterom. Volá ho `submitOrder`, keď zákazník
// zaškrtol (predvolene prázdne) pole pri nákupe.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function ulozSuhlasNewsletter(o: {
  email: string;
  first_name: string | null;
  last_name: string | null;
  consent_text: string;
  orderId: string;
}): Promise<void> {
  const email = o.email.trim();
  const zaznam = {
    first_name: o.first_name,
    last_name: o.last_name,
    consent_at: new Date().toISOString(),
    consent_text: o.consent_text,
    source: "checkout",
    source_order_id: o.orderId,
    // Nový výslovný súhlas platí aj po skoršom odhlásení — človek ho práve
    // vedome dal znova.
    unsubscribed_at: null,
    // Súhlas pri nákupe je potvrdený rovno — na tento e-mail chodia vstupenky.
    confirmed_at: new Date().toISOString(),
    brevo_dirty: true,
  };

  // Jedinečnosť je na lower(email), čo PostgREST upsert nevie — preto
  // najprv nájsť, potom zapísať; súbežný zápis toho istého e-mailu chytí
  // unikátny index a skončí aktualizáciou.
  const najdi = () =>
    supabaseAdmin
      .from("newsletter_subscribers")
      .select("id")
      .ilike(
        "email",
        email.replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .maybeSingle();

  const { data: existuje } = await najdi();
  if (existuje) {
    await supabaseAdmin.from("newsletter_subscribers").update(zaznam).eq("id", existuje.id);
    return;
  }
  const { error } = await supabaseAdmin.from("newsletter_subscribers").insert({ email, ...zaznam });
  if (error?.code === "23505") {
    const { data: medzitym } = await najdi();
    if (medzitym) {
      await supabaseAdmin.from("newsletter_subscribers").update(zaznam).eq("id", medzitym.id);
    }
  } else if (error) {
    throw new Error(error.message);
  }
}
