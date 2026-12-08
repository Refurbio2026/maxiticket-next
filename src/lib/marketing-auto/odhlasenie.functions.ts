import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { odhlasEmail, overOdhlasenie } from "./odhlasenie.server";

/** Odhlásenie z noviniek podpísaným odkazom z e-mailu (bez prihlásenia). */
export const odhlasitNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ e: z.string().min(3).max(600), t: z.string().min(10).max(64) }).parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const email = overOdhlasenie(data.e, data.t);
    if (!email) return { ok: false };
    await odhlasEmail(email);
    return { ok: true };
  });
