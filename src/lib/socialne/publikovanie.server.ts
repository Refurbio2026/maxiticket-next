// Zverejnenie schválených príspevkov — krok cronu `socialne-prispevky`.
//
// Príspevok si beh „zaberie“ podmieneným prepnutím `schvaleny` → `zverejnuje_sa`,
// takže dva súbežné behy ho nepošlú dvakrát. Platformy, na ktoré sa už raz
// podarilo zverejniť, sa pri opakovaní preskočia (`vysledky[platforma].ok`).
// Príspevok, ktorý ostal visieť v `zverejnuje_sa` (spadnutý proces), sa po
// 30 minútach vráti na `chyba` — nezverejňuje sa naslepo znova, lebo nevieme,
// či už na niektorej sieti nevyšiel; rozhodne človek tlačidlom „Skúsiť znova“.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { zverejniNaFacebooku, zverejniNaInstagrame } from "./meta.server";
import { nahrajNaYoutube, zverejniVoFiremnomProfile } from "./google.server";
import {
  chybyPrispevku,
  textSOdkazom,
  zostavajuce,
  type Platforma,
  type Prispevok,
  type VysledokPlatformy,
} from "./prispevky";

const MAX_ZA_BEH = 5;

async function zverejniNa(p: Prispevok, platforma: Platforma): Promise<VysledokPlatformy> {
  switch (platforma) {
    case "facebook":
      return zverejniNaFacebooku({ text: p.text, odkaz: p.odkaz, obrazokUrl: p.obrazok_url });
    case "instagram":
      return zverejniNaInstagrame({
        text: textSOdkazom(p.text, p.odkaz),
        obrazokUrl: p.obrazok_url,
      });
    case "google_profil":
      return zverejniVoFiremnomProfile({ text: p.text, odkaz: p.odkaz, obrazokUrl: p.obrazok_url });
    case "youtube":
      return nahrajNaYoutube({
        cesta: p.video_cesta ?? "",
        nazov: p.video_nazov ?? "",
        popis: textSOdkazom(p.text, p.odkaz),
      });
  }
}

/** Zverejní jeden príspevok, ktorý si volajúci už zabral (stav `zverejnuje_sa`). */
export async function zverejniZabraty(p: Prispevok): Promise<Prispevok["stav"]> {
  const vysledky = { ...(p.vysledky ?? {}) };
  const chyby = chybyPrispevku(p);
  if (chyby.length) {
    await supabaseAdmin
      .from("socialne_prispevky")
      .update({ stav: "chyba", chyba: chyby.join(" ") })
      .eq("id", p.id);
    return "chyba";
  }
  for (const pl of zostavajuce(p.platformy, vysledky)) {
    vysledky[pl] = await zverejniNa(p, pl);
    // Priebežný zápis: keď proces spadne, vieme, kde už príspevok vyšiel.
    await supabaseAdmin.from("socialne_prispevky").update({ vysledky }).eq("id", p.id);
  }
  const neuspesne = p.platformy.filter((pl) => !vysledky[pl]?.ok);
  const stav = neuspesne.length ? "chyba" : "zverejneny";
  await supabaseAdmin
    .from("socialne_prispevky")
    .update({
      stav,
      vysledky,
      chyba: neuspesne.length
        ? neuspesne
            .map((pl) => `${pl}: ${vysledky[pl]?.chyba ?? "neznáma chyba"}`)
            .join(" | ")
            .slice(0, 2000)
        : null,
      zverejnene_at: neuspesne.length === p.platformy.length ? null : new Date().toISOString(),
    })
    .eq("id", p.id);
  return stav;
}

export async function zaberPrispevok(id: string): Promise<Prispevok | null> {
  const { data } = await supabaseAdmin
    .from("socialne_prispevky")
    .update({ stav: "zverejnuje_sa", chyba: null })
    .eq("id", id)
    .eq("stav", "schvaleny")
    .select("*")
    .maybeSingle();
  return (data as Prispevok | null) ?? null;
}

export async function zverejniNaplanovane(teraz = new Date()): Promise<{
  zverejnene: number;
  chyby: number;
  uviaznute: number;
}> {
  const { data: uviaznute } = await supabaseAdmin
    .from("socialne_prispevky")
    .update({
      stav: "chyba",
      chyba: "Zverejňovanie sa prerušilo. Skontrolujte siete a skúste znova.",
    })
    .eq("stav", "zverejnuje_sa")
    .lt("updated_at", new Date(teraz.getTime() - 30 * 60_000).toISOString())
    .select("id");

  const { data, error } = await supabaseAdmin
    .from("socialne_prispevky")
    .select("id")
    .eq("stav", "schvaleny")
    .or(`naplanovane_na.is.null,naplanovane_na.lte.${teraz.toISOString()}`)
    .order("naplanovane_na", { ascending: true, nullsFirst: true })
    .limit(MAX_ZA_BEH);
  if (error) throw new Error(error.message);

  let zverejnene = 0;
  let chyby = 0;
  for (const { id } of data ?? []) {
    const p = await zaberPrispevok(id);
    if (!p) continue;
    const stav = await zverejniZabraty(p);
    if (stav === "zverejneny") zverejnene++;
    else chyby++;
  }
  return { zverejnene, chyby, uviaznute: uviaznute?.length ?? 0 };
}
