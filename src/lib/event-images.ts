// Nahratie obrázka podujatia / loga z prehliadača priamo do Supabase Storage.
// Server (`pripravNahratieObrazka`) overí oprávnenie a vydá jednorazový odkaz;
// súbor potom nejde cez náš server ani nginx, takže ho neobmedzuje limit tela
// požiadavky (1 MB), len limit bucketu (5 MB).
import { supabase } from "@/integrations/supabase/client";
import type { pripravNahratieObrazka } from "./event-images.functions";

type Priprav = (args: {
  data: { content_type: string; velkost: number };
}) => ReturnType<typeof pripravNahratieObrazka>;

export async function nahrajObrazok(priprav: Priprav, subor: File): Promise<string> {
  const { path, token, url } = await priprav({
    data: { content_type: subor.type, velkost: subor.size },
  });
  const { error } = await supabase.storage
    .from("event-images")
    .uploadToSignedUrl(path, token, subor, {
      contentType: subor.type,
      // Meno je náhodné, obsah na ceste sa už nikdy nezmení.
      cacheControl: "31536000",
    });
  if (error) throw new Error(error.message);
  return url;
}
