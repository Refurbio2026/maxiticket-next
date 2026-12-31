// „Práve na webe“ pre admin: prítomnosť z pamäte + košíky a platby z databázy.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PritomnostAdmin = {
  spolu: number;
  prehliada: number;
  vyber: number;
  pokladna: number;
  /** Relácie s rezervovanými sedadlami (košík so sedadlami). */
  kosiky: number;
  /** Objednávky čakajúce na zaplatenie za posledných 30 minút. */
  platby: number;
  podlaDomeny: { host: string; pocet: number }[];
  podujatia: { nazov: string; cesta: string; pocet: number }[];
  cas: string;
};

export const getPritomnost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PritomnostAdmin> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { pritomnostTeraz } = await import("./pritomnost.server");
    const { data: rola } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!rola) throw new Error("Forbidden: admin role required");

    const teraz = new Date();
    const p = pritomnostTeraz();
    const [drzane, cakajuce] = await Promise.all([
      supabaseAdmin
        .from("seat_inventory")
        .select("hold_session")
        .eq("status", "reserved")
        .is("order_id", null)
        .not("hold_session", "is", null)
        .gt("reserved_until", teraz.toISOString())
        .limit(5000),
      supabaseAdmin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "awaiting_payment"])
        .gte("created_at", new Date(teraz.getTime() - 30 * 60_000).toISOString()),
    ]);
    const kosiky = new Set((drzane.data ?? []).map((r) => r.hold_session)).size;

    // Názvy podujatí podľa slugu alebo id z adresy.
    const slugy = p.podujatia
      .filter((x) => x.kluc.startsWith("podujatia/"))
      .map((x) => x.kluc.slice(10));
    const idcka = p.podujatia
      .filter((x) => x.kluc.startsWith("events/"))
      .map((x) => x.kluc.slice(7))
      .filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    const [poSlugu, poId] = await Promise.all([
      slugy.length
        ? supabaseAdmin.from("events").select("slug, title").in("slug", slugy)
        : Promise.resolve({ data: [] as { slug: string; title: string }[] }),
      idcka.length
        ? supabaseAdmin.from("events").select("id, title").in("id", idcka)
        : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    ]);
    const nazvy = new Map<string, string>();
    for (const e of (poSlugu.data ?? []) as { slug: string; title: string }[])
      nazvy.set(`podujatia/${e.slug}`, e.title);
    for (const e of (poId.data ?? []) as { id: string; title: string }[])
      nazvy.set(`events/${e.id}`, e.title);

    return {
      spolu: p.spolu,
      prehliada: p.prehliada,
      vyber: p.vyber,
      pokladna: p.pokladna,
      kosiky,
      platby: cakajuce.count ?? 0,
      podlaDomeny: p.podlaDomeny,
      podujatia: p.podujatia.map((x) => ({
        nazov: nazvy.get(x.kluc) ?? x.kluc.split("/").slice(1).join("/"),
        cesta: `/${x.kluc}`,
        pocet: x.pocet,
      })),
      cas: teraz.toISOString(),
    };
  });
