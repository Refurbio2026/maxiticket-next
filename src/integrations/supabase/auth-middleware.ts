// Pôvodne generované (Lovable); upravené ručne — dvojfázové overenie adminov.
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { supabaseAdmin } from "./client.server";
import { SEKCIE, sekciaFunkcie, smieDoSekcie } from "@/lib/admin-sekcie";

// Admin musí byť prihlásený s druhým faktorom (aal2). Rovnaké pravidlo stráži
// databáza v has_role() — toto je to isté pre server funkcie, ktoré idú cez
// service role a RLS obchádzajú. Kto je admin, sa pamätá minútu.
export const adminCache = new Map<string, { admin: boolean; do: number }>();
export async function jeAdmin(userId: string): Promise<boolean> {
  const c = adminCache.get(userId);
  if (c && c.do > Date.now()) return c.admin;
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  const admin = !!data;
  adminCache.set(userId, { admin, do: Date.now() + 60_000 });
  return admin;
}

// Sekcie obmedzeného admina (`admin_sekcie`); `null` = plný prístup. Minúta
// v pamäti ako pri roli — zmena oprávnení sa prejaví najneskôr o minútu.
export const sekcieCache = new Map<string, { sekcie: string[] | null; do: number }>();
export async function sekcieAdmina(userId: string): Promise<string[] | null> {
  const c = sekcieCache.get(userId);
  if (c && c.do > Date.now()) return c.sekcie;
  const { data, error } = await supabaseAdmin
    .from("admin_sekcie")
    .select("sekcie")
    .eq("user_id", userId)
    .maybeSingle();
  // Tabuľka ešte neexistuje (kód nasadený pred migráciou) = nikto nie je
  // obmedzený. Iná chyba: nehádame, volanie zlyhá.
  if (error && error.code !== "42P01" && error.code !== "PGRST205") {
    throw new Error("Nepodarilo sa overiť oprávnenia admina.");
  }
  const sekcie = data ? (data.sekcie ?? []) : null;
  sekcieCache.set(userId, { sekcie, do: Date.now() + 60_000 });
  return sekcie;
}

// Prepínač platform_settings.admin_2fa_required (migrácia 20261214120000) —
// dočasné vypnutie počas testovania. Keď sa nedá prečítať, platí „zapnuté".
let dvojfazoveCache: { vyzaduje: boolean; do: number } | null = null;
export async function vyzadujeDvojfazove(): Promise<boolean> {
  if (dvojfazoveCache && dvojfazoveCache.do > Date.now()) return dvojfazoveCache.vyzaduje;
  const { data, error } = await supabaseAdmin.rpc("admin_2fa_vyzadovane");
  const vyzaduje = error ? true : data !== false;
  dvojfazoveCache = { vyzaduje, do: Date.now() + 60_000 };
  return vyzaduje;
}

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => {
    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      const missing = [
        ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
        ...(!SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
      ];
      const message = `Missing Supabase environment variable(s): ${missing.join(", ")}. Connect Supabase in Lovable Cloud.`;
      console.error(`[Supabase] ${message}`);
      throw new Error(message);
    }

    const request = getRequest();

    if (!request?.headers) {
      throw new Error("Unauthorized: No request headers available");
    }

    const authHeader = request.headers.get("authorization");

    if (!authHeader) {
      throw new Error("Unauthorized: No authorization header provided");
    }

    if (!authHeader.startsWith("Bearer ")) {
      throw new Error("Unauthorized: Only Bearer tokens are supported");
    }

    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      throw new Error("Unauthorized: No token provided");
    }

    const supabase = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        storage: undefined,
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data, error } = await supabase.auth.getClaims(token);
    if (error || !data?.claims) {
      throw new Error("Unauthorized: Invalid token");
    }

    if (!data.claims.sub) {
      throw new Error("Unauthorized: No user ID found in token");
    }

    if (
      (data.claims as { aal?: string }).aal !== "aal2" &&
      (await jeAdmin(data.claims.sub)) &&
      (await vyzadujeDvojfazove())
    ) {
      throw new Error(
        "Vyžaduje sa dvojfázové overenie: admin musí zadať kód z overovacej aplikácie.",
      );
    }

    // Obmedzený admin smie len funkcie zo svojich sekcií (admin-sekcie.ts).
    // Súbor mimo zoznamu sa mu odmietne celý — radšej zablokovať než pustiť.
    // Bez súboru (volanie počas SSR nesie len id) sa obmedzenému adminovi
    // nepovolí nič mapované — `undefined` znamená „odmietnuť".
    if (await jeAdmin(data.claims.sub)) {
      const povolene = await sekcieAdmina(data.claims.sub);
      if (povolene !== null) {
        const sekcia = serverFnMeta?.filename
          ? sekciaFunkcie(serverFnMeta.filename, serverFnMeta.name)
          : undefined;
        if (sekcia === undefined || !smieDoSekcie(povolene, sekcia)) {
          const prva = Array.isArray(sekcia) ? sekcia[0] : sekcia;
          const nazov = SEKCIE.find((x) => x.kluc === prva)?.nazov;
          throw new Error(
            nazov
              ? `Nemáš oprávnenie na sekciu „${nazov}“. Požiadaj admina so sekciou Systém.`
              : "Na túto akciu nemáš oprávnenie.",
          );
        }
      }
    }

    return next({
      context: {
        supabase,
        userId: data.claims.sub,
        claims: data.claims,
      },
    });
  },
);
