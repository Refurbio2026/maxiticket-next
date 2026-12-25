// Kópia súboru zmluvy na Google Disk (priečinok eTicketo/Zmluvy).
// Súbor ostáva aj v súkromnom buckete `zmluvy` — Disk je druhá kópia
// a miesto, kde ju nájde účtovníčka. Zlyhanie nahrávania nikdy nezhodí
// uloženie zmluvy.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { nahrajNaDisk, stavDisku } from "./disk.server";

export async function zmluvaNaDisk(id: string): Promise<{ id: string; odkaz: string | null }> {
  const { data: z, error } = await supabaseAdmin
    .from("zmluvy")
    .select("subor_cesta, subor_nazov, subor_typ, nazov")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!z?.subor_cesta) throw new Error("Zmluva nemá súbor.");
  const { data: blob, error: e2 } = await supabaseAdmin.storage
    .from("zmluvy")
    .download(z.subor_cesta);
  if (e2 || !blob) throw new Error(e2?.message || "Súbor zmluvy sa nepodarilo načítať.");
  const nahrate = await nahrajNaDisk({
    nazov: z.subor_nazov || `${z.nazov}.pdf`,
    mime: z.subor_typ || blob.type || "application/octet-stream",
    data: new Uint8Array(await blob.arrayBuffer()),
    kam: "zmluvy",
  });
  const { error: e3 } = await supabaseAdmin
    .from("zmluvy")
    .update({ google_drive_id: nahrate.id, google_drive_url: nahrate.odkaz })
    .eq("id", id);
  if (e3) throw new Error(e3.message);
  return { id: nahrate.id, odkaz: nahrate.odkaz };
}

/** Po uložení zmluvy s novým súborom — len keď je Disk pripojený, chyby vráti ako text. */
export async function zmluvaNaDiskPoUlozeni(id: string): Promise<string | null> {
  try {
    const s = await stavDisku();
    if (!s.pripojeny) return null;
    await zmluvaNaDisk(id);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
