// Serverová časť zákazníckej appky: verejný katalóg so súradnicami a
// vstupenky prihláseného zákazníka. Poloha telefónu sem nikdy nechodí —
// vzdialenosť počíta appka sama.
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { listEvents } from "@/lib/events.functions";
import { cestaPodujatia } from "@/lib/adresa-podujatia";
import { viditelnyTermin } from "@/lib/stav-terminu";
import { dnesVBratislave } from "@/lib/podujatia-v-predaji.server";
import { presnyLike } from "@/lib/like";
import { vsetkyPreHodnoty } from "@/lib/db-davky.server";
import {
  VERZIA_PROTOKOLU,
  type OdpovedPodujatia,
  type OdpovedVstupenky,
  type VstupenkaAppky,
} from "./protokol";

export class ChybaAppky extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function chybaAkoOdpoved(e: unknown): Response {
  if (e instanceof ChybaAppky) return Response.json({ chyba: e.message }, { status: e.status });
  console.error("[appka]", e);
  return Response.json({ chyba: "Nastala chyba servera." }, { status: 500 });
}

export async function podujatiaPreAppku(): Promise<OdpovedPodujatia> {
  const dnes = dnesVBratislave();
  const podujatia = await listEvents({ data: { limit: 500 } });
  const venueIds = [...new Set(podujatia.map((e) => e.venue_id).filter((x): x is string => !!x))];
  const suradnice = new Map<string, { lat: number; lng: number }>();
  if (venueIds.length) {
    const { data, error } = await supabaseAdmin
      .from("venues")
      .select("id, lat, lng")
      .in("id", venueIds)
      .not("lat", "is", null);
    if (error) throw new Error(error.message);
    for (const v of data ?? []) suradnice.set(v.id, { lat: Number(v.lat), lng: Number(v.lng) });
  }
  return {
    verzia: VERZIA_PROTOKOLU,
    aktualizovane: new Date().toISOString(),
    podujatia: podujatia
      .map((e) => {
        const ceny = [e.base_price, ...(e.tickets ?? []).map((t) => t.price)]
          .map((c) => Number(c ?? 0))
          .filter((c) => c > 0);
        const s = e.venue_id ? suradnice.get(e.venue_id) : undefined;
        return {
          id: e.id,
          cesta: cestaPodujatia(e),
          nazov: e.title,
          kategoria: e.category,
          mesto: e.city,
          miesto: e.venue,
          obrazok: e.image_url && /^https:\/\//.test(e.image_url) ? e.image_url : null,
          cenaOd: ceny.length ? Math.min(...ceny) : null,
          terminy: (e.dates ?? [])
            .filter((d) => viditelnyTermin(d.status) && d.event_date >= dnes)
            .sort((a, b) =>
              (a.event_date + a.event_time).localeCompare(b.event_date + b.event_time),
            )
            .map((d) => ({
              id: d.id,
              datum: d.event_date,
              cas: (d.event_time ?? "").slice(0, 5),
              stav: d.status,
            })),
          lat: s?.lat ?? null,
          lng: s?.lng ?? null,
        };
      })
      .filter((p) => p.terminy.length > 0),
  };
}

/** Overí prihlásenie z `Authorization: Bearer <jwt>` a vráti e-mail z overeného tokenu. */
async function overZakaznika(request: Request): Promise<{ userId: string; email: string }> {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) throw new ChybaAppky(401, "Prihláste sa.");
  const url = process.env.SUPABASE_URL;
  const kluc = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !kluc) throw new ChybaAppky(500, "Server nemá nastavené prihlasovanie.");
  const klient = createClient(url, kluc, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await klient.auth.getClaims(auth.slice(7).trim());
  const c = data?.claims as { sub?: string; email?: string } | undefined;
  if (error || !c?.sub) throw new ChybaAppky(401, "Prihlásenie vypršalo. Prihláste sa znova.");
  let email = c.email;
  if (!email) {
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(c.sub);
    email = u.user?.email ?? undefined;
  }
  if (!email) throw new ChybaAppky(403, "Účet nemá e-mail.");
  return { userId: c.sub, email };
}

/**
 * Platné vstupenky zákazníka — z objednávok na e-mail z overeného
 * prihlásenia (ako „Moje vstupenky“ na webe), bez refundovaných a len na
 * termíny od včera. Dátum a miesto berie z termínu, nie z podujatia.
 */
export async function vstupenkyZakaznika(request: Request): Promise<OdpovedVstupenky> {
  const { email } = await overZakaznika(request);
  const { data: objednavky, error } = await supabaseAdmin
    .from("orders")
    .select("id")
    .eq("status", "paid")
    .ilike("customer_email", presnyLike(email));
  if (error) throw new Error(error.message);
  const ids = (objednavky ?? []).map((o) => o.id);
  if (!ids.length) return { verzia: VERZIA_PROTOKOLU, vstupenky: [] };

  type Riadok = {
    id: string;
    qr_code: string | null;
    seat_label: string | null;
    used_at: string | null;
    event_id: string;
    event_date_id: string | null;
  };
  const listky = await vsetkyPreHodnoty<Riadok, string>(
    ids,
    (davka, od, d) =>
      supabaseAdmin
        .from("tickets")
        .select("id, qr_code, seat_label, used_at, event_id, event_date_id")
        .in("order_id", davka)
        .is("refunded_at", null)
        .order("id")
        .range(od, d) as never,
  );
  const eventIds = [...new Set(listky.map((t) => t.event_id))];
  const dateIds = [...new Set(listky.map((t) => t.event_date_id).filter((x): x is string => !!x))];
  const [{ data: podujatia }, { data: terminy }] = await Promise.all([
    supabaseAdmin
      .from("events")
      .select("id, slug, title, venue, city, event_date, event_time")
      .in("id", eventIds),
    dateIds.length
      ? supabaseAdmin
          .from("event_dates")
          .select("id, event_date, event_time, status")
          .in("id", dateIds)
      : Promise.resolve({
          data: [] as { id: string; event_date: string; event_time: string; status: string }[],
        }),
  ]);
  const ev = new Map((podujatia ?? []).map((e) => [e.id, e]));
  const te = new Map((terminy ?? []).map((t) => [t.id, t]));
  const vcera = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  const vstupenky: VstupenkaAppky[] = [];
  for (const t of listky) {
    const e = ev.get(t.event_id);
    if (!e || !t.qr_code) continue;
    const termin = t.event_date_id ? te.get(t.event_date_id) : undefined;
    if (termin?.status === "cancelled") continue;
    const datum = termin?.event_date ?? e.event_date;
    if (datum < vcera) continue;
    vstupenky.push({
      id: t.id,
      kod: t.qr_code,
      sedadlo: t.seat_label,
      nazov: e.title,
      datum,
      cas: ((termin?.event_time ?? e.event_time) || "").slice(0, 5),
      miesto: e.venue,
      mesto: e.city,
      cesta: cestaPodujatia(e),
      pouzita: !!t.used_at,
    });
  }
  vstupenky.sort((a, b) => (a.datum + a.cas).localeCompare(b.datum + b.cas));
  return { verzia: VERZIA_PROTOKOLU, vstupenky };
}
