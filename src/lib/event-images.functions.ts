// Nahrávanie obrázka podujatia do Supabase Storage.
//
// Doteraz sa dal zadať len odkaz na cudzí web — obrázok tak zmizol, keď ho
// zdroj zmazal, a organizátor musel mať súbor kam najprv nahrať. Bucket
// `event-images` je verejný na čítanie (obrázok visí na verejnom katalógu,
// v e-mailoch aj v PDF), zapisuje doň výhradne táto funkcia service-role
// kľúčom — klient sa k storage nedostane.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "event-images";

/** Musí sedieť s `allowed_mime_types` bucketu v migrácii. */
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** 5 MB, rovnako ako `file_size_limit` bucketu (ten to vynúti aj pri nahratí). */
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Obrázky smie nahrávať len ten, kto zakladá podujatia. Bez tejto kontroly
 * by hociktorý prihlásený návštevník mal zadarmo úložisko.
 *
 * Rolu `organizer` pridelí až admin pri schválení, ale logo si organizátor
 * nahráva už v sprievodcovi registráciou — inak by si ho musel niekam
 * nahrať sám a vložiť odkaz. Preto prechádza aj rozpracovaná a odoslaná
 * žiadosť; obyčajný kupujúci (stav 'none') sa k úložisku nedostane.
 */
async function overNahravanie(userId: string) {
  const [{ data: role }, { data: profil }] = await Promise.all([
    supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .in("role", ["organizer", "admin"])
      .maybeSingle(),
    supabaseAdmin.from("profiles").select("organizer_status").eq("id", userId).maybeSingle(),
  ]);
  const ziadaOUcet = ["onboarding", "pending", "approved"].includes(
    profil?.organizer_status ?? "none",
  );
  if (!role && !ziadaOUcet) {
    throw new Error("Forbidden: vyžaduje sa rola organizátor alebo admin");
  }
}

/**
 * Jednorazový odkaz na nahratie obrázka PRIAMO do úložiska.
 *
 * Predtým išiel obrázok ako base64 cez server funkciu, a tú nginx pred
 * appkou púšťa najviac do 1 MB tela — base64 je o tretinu väčší, takže
 * zlyhal každý obrázok nad ~750 kB, hoci formulár sľuboval 5 MB
 * (hlásenie z 17. 11. 2026). Súbor teraz ide z prehliadača rovno do
 * Supabase Storage; server len overí oprávnenie a vydá podpísaný odkaz.
 * Veľkosť a typ stráži aj bucket (`file_size_limit`, `allowed_mime_types`).
 */
export const pripravNahratieObrazka = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        content_type: z.string().min(1).max(120),
        velkost: z.number().int().positive(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ path: string; token: string; url: string }> => {
    await overNahravanie(context.userId);
    const ext = EXTENSIONS[data.content_type];
    if (!ext) throw new Error("Podporujeme JPG, PNG, WEBP, GIF a AVIF.");
    if (data.velkost > MAX_BYTES) throw new Error("Obrázok má viac ako 5 MB.");

    // Cesta začína id používateľa — v Storage je tak vidno, komu súbor patrí,
    // a náhodné meno bráni tomu, aby si dvaja prepísali obrázok navzájom.
    const path = `${context.userId}/${crypto.randomUUID()}.${ext}`;
    const { data: podpis, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUploadUrl(path);
    if (error || !podpis) throw new Error(error?.message || "Nahrávanie sa nepodarilo pripraviť");
    const { data: pub } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
    return { path, token: podpis.token, url: pub.publicUrl };
  });
