// Prihlásenie a registrácia na webe s overením Cloudflare Turnstile.
//
// Pri zapnutom overení ide prihlásenie cez server: ten najprv overí token
// z widgetu a až potom sa prihlási do Supabase verejným kľúčom (ako by to
// spravil prehliadač) a vráti reláciu. Heslo sa nikam neukladá ani neloguje.
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { clientIp } from "@/lib/client-ip.server";
import { overTurnstile, verejnyKluc } from "@/lib/turnstile/turnstile.server";

type Relacia = { access_token: string; refresh_token: string } | null;

function anonKlient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const kluc = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !kluc) throw new Error("Chýba nastavenie Supabase.");
  return createClient(url, kluc, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function limit(bucket: string, max: number, sekundy: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_limit: max,
    p_window_seconds: sekundy,
  });
  return error ? true : data !== false;
}

export const turnstileNastavenie = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ siteKey: string | null }> => ({ siteKey: await verejnyKluc() }),
);

export const prihlasitSOverenim = createServerFn({ method: "POST" })
  .inputValidator((v) =>
    z
      .object({
        email: z.string().trim().email().max(320),
        password: z.string().min(1).max(200),
        token: z.string().max(4096).nullable().optional(),
      })
      .parse(v),
  )
  .handler(async ({ data }): Promise<{ relacia: Relacia; chyba?: string }> => {
    const ip = clientIp();
    if (!(await limit(`login:ip:${ip}`, 30, 600))) {
      return { relacia: null, chyba: "Príliš veľa pokusov o prihlásenie. Skús to o pár minút." };
    }
    const over = await overTurnstile(data.token, "login", ip);
    if (!over.ok) return { relacia: null, chyba: over.chyba };
    const { data: r, error } = await anonKlient().auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });
    if (error || !r.session)
      return { relacia: null, chyba: error?.message ?? "Prihlásenie zlyhalo" };
    return {
      relacia: { access_token: r.session.access_token, refresh_token: r.session.refresh_token },
    };
  });

export const registrovatSOverenim = createServerFn({ method: "POST" })
  .inputValidator((v) =>
    z
      .object({
        email: z.string().trim().email().max(320),
        password: z.string().min(6).max(200),
        meta: z.record(z.string(), z.string().max(500).nullable().optional()),
        token: z.string().max(4096).nullable().optional(),
      })
      .parse(v),
  )
  .handler(async ({ data }): Promise<{ relacia: Relacia; chyba?: string }> => {
    const ip = clientIp();
    if (!(await limit(`signup:ip:${ip}`, 10, 3600))) {
      return { relacia: null, chyba: "Príliš veľa registrácií z tejto siete. Skús to neskôr." };
    }
    const over = await overTurnstile(data.token, "signup", ip);
    if (!over.ok) return { relacia: null, chyba: over.chyba };
    const { data: r, error } = await anonKlient().auth.signUp({
      email: data.email,
      password: data.password,
      options: { data: data.meta },
    });
    if (error) return { relacia: null, chyba: error.message };
    return {
      relacia: r.session
        ? { access_token: r.session.access_token, refresh_token: r.session.refresh_token }
        : null,
    };
  });
