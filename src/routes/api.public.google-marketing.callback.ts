// Návrat z prihlásenia Google pri pripájaní Google pre marketing (Firemný
// profil, YouTube, Analytics). Overuje podpísaný `state` (vydá ho len
// `pripojGoogleMarketing` adminovi, platí 15 minút) a až potom vymení kód.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { dokonciPripojenieGoogle, overStavGoogle } from "@/lib/socialne/google.server";

function spat(parametre: Record<string, string>) {
  return new Response(null, {
    status: 302,
    headers: {
      location: `/admin/socialne-prispevky?${new URLSearchParams(parametre)}`,
      "cache-control": "no-store",
    },
  });
}

async function handler({ request }: { request: Request }) {
  const url = new URL(request.url);
  const chyba = url.searchParams.get("error");
  if (chyba)
    return spat({
      chyba: chyba === "access_denied" ? "Prihlásenie bolo zrušené." : chyba.slice(0, 100),
    });
  const userId = overStavGoogle(url.searchParams.get("state") ?? "");
  if (!userId) return spat({ chyba: "Odkaz na pripojenie vypršal. Skúste to znova." });
  const { data: rola } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!rola) return spat({ chyba: "Pripojiť Google smie len admin." });
  const kod = url.searchParams.get("code");
  if (!kod || kod.length > 2000) return spat({ chyba: "Google nevrátil autorizačný kód." });
  try {
    await dokonciPripojenieGoogle(kod, userId);
    return spat({ pripojene: "1" });
  } catch (e) {
    console.error("Google marketing: pripojenie zlyhalo", e instanceof Error ? e.message : e);
    return spat({ chyba: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
  }
}

export const Route = createFileRoute("/api/public/google-marketing/callback")({
  server: { handlers: { GET: handler } },
});
