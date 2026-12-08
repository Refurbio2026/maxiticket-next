// Ktoré publikované podujatia majú ešte budúci termín v predaji.
//
// Verejný katalóg aj sitemap ukazujú len tie — odohrané podujatie (všetky
// termíny v minulosti alebo zrušené) z nich zmizne samo, bez ručného skriptu.
// Detail na priamej adrese ostáva dostupný (stará vstupenka, odkaz z e-mailu).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { vsetkyStrany } from "./db-davky.server";

/** Dnešný dátum v slovenskom čase (YYYY-MM-DD). */
export function dnesVBratislave(teraz = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bratislava" }).format(teraz);
}

/** Id podujatí s aspoň jedným termínom dnes alebo neskôr, ktorý nie je zrušený. */
export async function podujatiaSBuducimTerminom(): Promise<Set<string>> {
  const dnes = dnesVBratislave();
  const riadky = await vsetkyStrany<{ event_id: string }>((od, d) =>
    supabaseAdmin
      .from("event_dates")
      .select("event_id")
      .gte("event_date", dnes)
      .neq("status", "cancelled")
      .order("id")
      .range(od, d),
  );
  return new Set(riadky.map((r) => r.event_id));
}
