// Návrat z prihlásenia Google pri pripájaní Google Disku v admine.
//
// Overuje podpísaný `state` (vydá ho len `pripojGoogleDisk` adminovi so
// sekciou Systém, platí 15 minút) a až potom vymení kód za refresh token.
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { dokonciPripojenie, overStav } from "@/lib/google-disk/disk.server";

function spat(parametre: Record<string, string>) {
  return new Response(null, {
    status: 302,
    headers: {
      location: `/admin/google-disk?${new URLSearchParams(parametre)}`,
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
  const userId = overStav(url.searchParams.get("state") ?? "");
  if (!userId) return spat({ chyba: "Odkaz na pripojenie vypršal. Skúste to znova." });
  const { data: rola } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!rola) return spat({ chyba: "Pripojiť Disk smie len admin." });
  const kod = url.searchParams.get("code");
  if (!kod || kod.length > 2000) return spat({ chyba: "Google nevrátil autorizačný kód." });
  try {
    await dokonciPripojenie(kod, userId);
    return spat({ pripojene: "1" });
  } catch (e) {
    console.error("Google Disk: pripojenie zlyhalo", e);
    return spat({ chyba: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
  }
}

export const Route = createFileRoute("/api/public/google-disk/callback")({
  server: { handlers: { GET: handler } },
});
