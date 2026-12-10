// Záporný riadok v `payments` — stopa po peniazoch, ktoré odišli späť.
//
// Vyúčtovanie organizátorov odpočítava refundácie výhradne zo záporných
// riadkov v `payments` (podľa dátumu ich vzniku). Storno z pokladne ani
// chargeback z banky ich predtým nezakladali, takže stornovaný predaj sa
// organizátorovi vyplatil, akoby sa nič nestalo.
//
// Volaj vždy, keď sa peniaze za objednávku vrátia inou cestou než cez
// `vratPeniaze()` (tá si riadok zakladá sama). Je idempotentná podľa `kluc`.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";

type Provider = Database["public"]["Enums"]["payment_provider"];

export async function zapisZapornuPlatbu(opts: {
  orderId: string;
  /** Vrátená suma — kladné číslo, zapíše sa so záporným znamienkom. */
  amount: number;
  provider: Provider;
  /** Jedinečný kľúč udalosti, napr. `void:<orderId>` alebo `chargeback:<txId>`. */
  kluc: string;
  currency?: string;
  raw?: Json;
}): Promise<void> {
  const suma = Math.abs(Number(opts.amount) || 0);
  if (suma <= 0) return;

  const { data: existuje, error: chybaCitania } = await supabaseAdmin
    .from("payments")
    .select("id")
    .eq("order_id", opts.orderId)
    .eq("provider", opts.provider)
    .eq("provider_payment_id", opts.kluc)
    .maybeSingle();
  if (chybaCitania) throw new Error(chybaCitania.message);
  if (existuje) return;

  const { error } = await supabaseAdmin.from("payments").insert({
    order_id: opts.orderId,
    provider: opts.provider,
    provider_payment_id: opts.kluc,
    amount: -suma,
    currency: opts.currency || "EUR",
    status: "refunded",
    raw_response: opts.raw ?? null,
  });
  // 23505 = súbežné volanie ho práve zapísalo (unikátny index payments_zaporna_udalost_uq pre kľúče storno:/void:/chargeback:).
  if (error && error.code !== "23505") throw new Error(error.message);
}
