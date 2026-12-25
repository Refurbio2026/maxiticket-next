// Google Disk v admine: pripojenie firemného účtu, prehliadač priečinka
// eTicketo, kópie zmlúv a exportov. Tajomstvá (client secret, refresh token)
// sa do prehliadača nikdy nevracajú.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ulozPristupy } from "@/lib/pristupy.server";
import {
  KLUCE,
  MAX_EXPORT_BYTES,
  POVOLENE_MIME,
  PROVIDER,
  ID_DISKU,
  type SuborDisku,
} from "@/lib/google-disk/disk";
import {
  nahrajNaDisk,
  obsahPriecinka,
  odkazNaSuhlas,
  presmerovanie,
  stavDisku,
  zabudniToken,
  type ObsahPriecinka,
} from "@/lib/google-disk/disk.server";
import { zmluvaNaDisk } from "@/lib/google-disk/zmluvy.server";

async function jeAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

async function assertAdmin(userId: string) {
  if (!(await jeAdmin(userId))) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export type StavGoogleDisku = {
  admin: boolean;
  klientNastaveny: boolean;
  pripojeny: boolean;
  ucet: string | null;
  presmerovanie: string | null;
};

/** Stav pripojenia — pre neadmina len `admin: false` (tlačidlá sa skryjú). */
export const stavGoogleDisku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StavGoogleDisku> => {
    if (!(await jeAdmin(context.userId))) {
      return {
        admin: false,
        klientNastaveny: false,
        pripojeny: false,
        ucet: null,
        presmerovanie: null,
      };
    }
    const s = await stavDisku();
    let adresa: string | null = null;
    try {
      adresa = presmerovanie();
    } catch {
      adresa = null;
    }
    return {
      admin: true,
      klientNastaveny: s.klientNastaveny,
      pripojeny: s.pripojeny,
      ucet: s.ucet,
      presmerovanie: adresa,
    };
  });

export const nastavGoogleDisk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        clientId: z
          .string()
          .trim()
          .min(10)
          .max(300)
          .regex(
            /\.apps\.googleusercontent\.com$/,
            "Client ID končí na .apps.googleusercontent.com",
          ),
        clientSecret: z.string().trim().max(300).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await ulozPristupy(
      PROVIDER,
      {
        [KLUCE.clientId]: data.clientId,
        ...(data.clientSecret ? { [KLUCE.clientSecret]: data.clientSecret } : {}),
      },
      context.userId,
    );
    return { ok: true };
  });

/** Adresa súhlasu Google — prehliadač na ňu presmeruje. */
export const pripojGoogleDisk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ url: string }> => {
    await assertAdmin(context.userId);
    return { url: await odkazNaSuhlas(context.userId) };
  });

export const odpojGoogleDisk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    await ulozPristupy(
      PROVIDER,
      { [KLUCE.refreshToken]: null, [KLUCE.ucet]: null, [KLUCE.priecinok]: null },
      context.userId,
    );
    zabudniToken();
    return { ok: true };
  });

export const obsahGoogleDisku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        priecinok: z.string().regex(ID_DISKU).optional().nullable(),
        hladaj: z.string().max(100).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<ObsahPriecinka> => {
    await assertAdmin(context.userId);
    return obsahPriecinka(data.priecinok ?? null, data.hladaj);
  });

/** Uloží vygenerovaný export (PDF, Excel, CSV) do eTicketo/Reporty. */
export const ulozExportNaDisk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        nazov: z.string().trim().min(1).max(200),
        mime: z.enum(POVOLENE_MIME),
        base64: z
          .string()
          .min(1)
          .max(Math.ceil((MAX_EXPORT_BYTES * 4) / 3) + 8),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ odkaz: string | null; nazov: string }> => {
    await assertAdmin(context.userId);
    const bajty = Uint8Array.from(Buffer.from(data.base64, "base64"));
    if (bajty.length > MAX_EXPORT_BYTES) throw new Error("Súbor je väčší ako 15 MB.");
    const r = await nahrajNaDisk({
      nazov: data.nazov,
      mime: data.mime,
      data: bajty,
      kam: "reporty",
    });
    return { odkaz: r.odkaz, nazov: r.nazov };
  });

/** Ručné nahratie zmluvy na Disk (napr. zmluvy z obdobia pred pripojením). */
export const ulozZmluvuNaDisk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ odkaz: string | null }> => {
    await assertAdmin(context.userId);
    const r = await zmluvaNaDisk(data.id);
    return { odkaz: r.odkaz };
  });

export type { SuborDisku, ObsahPriecinka };
