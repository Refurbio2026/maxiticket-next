// Vrátenia peňazí bankovým prevodom — admin. Logika a stavy sú vo
// `vratenia-prevodom.ts`, tu je len prístup k databáze a kontrola práv.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { vsetkyPreHodnoty, vsetkyStrany } from "./db-davky.server";
import {
  chybaPredSchvalenim,
  cistyIban,
  daSaUpravit,
  mozePrejst,
  OTVORENE,
  platnyIban,
  sepaPrikaz,
  type StavVratenia,
} from "./vratenia-prevodom";

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

export type VratenieRiadok = {
  id: string;
  order_id: string | null;
  transaction_id: string | null;
  amount: number;
  currency: string;
  iban: string | null;
  holder_name: string | null;
  reason: string;
  status: StavVratenia;
  reject_reason: string | null;
  note: string | null;
  export_batch_id: string | null;
  outgoing_transaction_id: string | null;
  created_at: string;
  updated_at: string;
  objednavka: {
    kratke_id: string;
    zakaznik: string | null;
    email: string | null;
    podujatie: string | null;
    vs: string | null;
  } | null;
};

const STLPCE =
  "id, order_id, transaction_id, amount, currency, iban, holder_name, reason, status, reject_reason, note, export_batch_id, outgoing_transaction_id, created_at, updated_at";

export const listVratenia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ rozsah: z.enum(["otvorene", "vsetky"]).default("otvorene") }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    type Riadok = Omit<VratenieRiadok, "objednavka" | "amount"> & { amount: number | string };
    let riadky: Riadok[];
    if (data.rozsah === "otvorene") {
      riadky = await vsetkyStrany<Riadok>(
        (od, d) =>
          supabaseAdmin
            .from("refund_tasks")
            .select(STLPCE)
            .in("status", OTVORENE)
            .order("created_at", { ascending: true })
            .order("id")
            .range(od, d) as never,
      );
    } else {
      const { data: r, error } = await supabaseAdmin
        .from("refund_tasks")
        .select(STLPCE)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      riadky = (r ?? []) as Riadok[];
    }

    const idsObj = [...new Set(riadky.map((r) => r.order_id).filter(Boolean))] as string[];
    type Obj = {
      id: string;
      customer_name: string | null;
      customer_email: string | null;
      payment_vs: string | number | null;
      event_id: string | null;
    };
    const objednavky = await vsetkyPreHodnoty<Obj, string>(
      idsObj,
      (davka, od, d) =>
        supabaseAdmin
          .from("orders")
          .select("id, customer_name, customer_email, payment_vs, event_id")
          .in("id", davka)
          .order("id")
          .range(od, d) as never,
    );
    const idsPod = [...new Set(objednavky.map((o) => o.event_id).filter(Boolean))] as string[];
    const podujatia = await vsetkyPreHodnoty<{ id: string; title: string }, string>(
      idsPod,
      (davka, od, d) =>
        supabaseAdmin
          .from("events")
          .select("id, title")
          .in("id", davka)
          .order("id")
          .range(od, d) as never,
    );
    const nazovPod = new Map(podujatia.map((p) => [p.id, p.title]));
    const obj = new Map(objednavky.map((o) => [o.id, o]));

    const vysledok: VratenieRiadok[] = riadky.map((r) => {
      const o = r.order_id ? obj.get(r.order_id) : undefined;
      return {
        ...r,
        amount: Number(r.amount),
        objednavka: r.order_id
          ? {
              kratke_id: r.order_id.slice(0, 8),
              zakaznik: o?.customer_name ?? null,
              email: o?.customer_email ?? null,
              podujatie: o?.event_id ? (nazovPod.get(o.event_id) ?? null) : null,
              vs: o?.payment_vs != null ? String(o.payment_vs) : null,
            }
          : null,
      };
    });

    const { data: nast } = await supabaseAdmin
      .from("platform_settings")
      .select("transfer_iban, transfer_holder")
      .eq("id", true)
      .maybeSingle();

    return {
      riadky: vysledok,
      ucetPlatformy: nast?.transfer_iban
        ? { iban: nast.transfer_iban, nazov: nast.transfer_holder ?? "" }
        : null,
    };
  });

export const upravVratenie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        iban: z.string().trim().max(40).nullable(),
        holder_name: z.string().trim().max(140).nullable(),
        note: z.string().trim().max(1000).nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: u, error } = await supabaseAdmin
      .from("refund_tasks")
      .select("status")
      .eq("id", data.id)
      .single();
    if (error || !u) throw new Error("Vrátenie sa nenašlo.");
    const iban = data.iban ? cistyIban(data.iban) : null;
    if (iban && !platnyIban(iban)) throw new Error("IBAN nie je platný (kontrolný súčet nesedí).");

    // Po schválení sa príjemca nemení — inak by peniaze mohli odísť na iný
    // účet, než aký niekto skontroloval. Poznámka sa dá doplniť vždy.
    const zmena: { note: string | null; iban?: string | null; holder_name?: string | null } = {
      note: data.note || null,
    };
    if (daSaUpravit(u.status as StavVratenia)) {
      zmena.iban = iban;
      zmena.holder_name = data.holder_name || null;
    }
    const { error: e2 } = await supabaseAdmin
      .from("refund_tasks")
      .update(zmena)
      .eq("id", data.id)
      .eq("status", u.status);
    if (e2) throw new Error(e2.message);
    return { ok: true };
  });

export const zmenStavVratenia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        stav: z.enum(["requested", "approved", "sent", "confirmed", "rejected"]),
        dovod: z.string().trim().max(500).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: u, error } = await supabaseAdmin
      .from("refund_tasks")
      .select("status, iban, holder_name, amount")
      .eq("id", data.id)
      .single();
    if (error || !u) throw new Error("Vrátenie sa nenašlo.");
    const z0 = u.status as StavVratenia;
    if (!mozePrejst(z0, data.stav)) {
      throw new Error(`Zo stavu „${z0}" sa nedá prejsť na „${data.stav}".`);
    }

    const zmena: Record<string, unknown> = { status: data.stav };
    if (data.stav === "approved") {
      const chyby = chybaPredSchvalenim({
        iban: u.iban,
        holder_name: u.holder_name,
        amount: Number(u.amount),
      });
      if (chyby.length) throw new Error(`Nedá sa schváliť: ${chyby.join(", ")}.`);
      zmena.approved_by = context.userId;
    }
    if (data.stav === "rejected") {
      if (!data.dovod) throw new Error("Pri zamietnutí treba uviesť dôvod.");
      zmena.reject_reason = data.dovod;
    }
    if (data.stav === "requested") {
      zmena.reject_reason = null;
      zmena.export_batch_id = null;
      zmena.approved_by = null;
    }
    if (data.stav === "confirmed" && data.dovod) {
      zmena.note = data.dovod;
    }

    // Podmienka na pôvodný stav: dvaja admini naraz neprepíšu jeden druhého.
    const { data: zmenene, error: e2 } = await supabaseAdmin
      .from("refund_tasks")
      .update(zmena as never)
      .eq("id", data.id)
      .eq("status", z0)
      .select("id");
    if (e2) throw new Error(e2.message);
    if (!zmenene?.length) throw new Error("Vrátenie medzitým zmenil niekto iný. Obnov stránku.");
    return { ok: true };
  });

/**
 * Hromadný príkaz SEPA zo schválených vrátení. Vrátenia sa preklopia na
 * „V príkaze" s id dávky — opätovný export tej istej úlohy tak nevznikne
 * omylom (peniaze by odišli dvakrát). Keď sa príkaz v banke nepodarí nahrať,
 * vráti sa úloha späť na schválenie a exportuje znova.
 */
export const exportujSepa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        ids: z.array(z.string().uuid()).min(1).max(500),
        splatnost: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: nast } = await supabaseAdmin
      .from("platform_settings")
      .select("transfer_iban, transfer_holder")
      .eq("id", true)
      .maybeSingle();
    if (!nast?.transfer_iban) {
      throw new Error("Chýba IBAN účtu platformy (Systém → Platobné brány → Prevod na účet).");
    }

    const { data: ulohy, error } = await supabaseAdmin
      .from("refund_tasks")
      .select("id, amount, currency, iban, holder_name, order_id, status")
      .in("id", data.ids);
    if (error) throw new Error(error.message);
    const zle = (ulohy ?? []).filter((u) => u.status !== "approved");
    if (zle.length) {
      throw new Error(
        `Do príkazu idú len schválené vrátenia — ${zle.length} z vybraných nie je v stave „Schválené".`,
      );
    }
    if ((ulohy ?? []).some((u) => u.currency !== "EUR")) {
      throw new Error("SEPA príkaz vie len eurá.");
    }

    const idsObj = (ulohy ?? []).map((u) => u.order_id).filter(Boolean) as string[];
    const { data: obj } = idsObj.length
      ? await supabaseAdmin.from("orders").select("id, payment_vs").in("id", idsObj)
      : { data: [] as { id: string; payment_vs: string | number | null }[] };
    const vs = new Map(
      (obj ?? []).map((o) => [o.id, o.payment_vs == null ? null : String(o.payment_vs)]),
    );

    const idDavky = crypto.randomUUID();
    const teraz = new Date().toISOString();
    const xml = sepaPrikaz({
      platitel: { iban: nast.transfer_iban, nazov: nast.transfer_holder ?? "eticketo.eu" },
      idDavky: `VRAT-${idDavky.replace(/-/g, "").slice(0, 20)}`,
      vytvorene: teraz,
      splatnost: data.splatnost,
      polozky: (ulohy ?? []).map((u) => {
        const v = u.order_id ? vs.get(u.order_id) : null;
        return {
          id: u.id,
          amount: Number(u.amount),
          iban: u.iban ?? "",
          holder_name: u.holder_name ?? "",
          vs: v && /^\d{1,10}$/.test(v) ? v : null,
          sprava: u.order_id
            ? `Vratenie platby eticketo.eu, objednavka ${u.order_id.slice(0, 8)}`
            : "Vratenie platby eticketo.eu",
        };
      }),
    });

    const { data: zmenene, error: e2 } = await supabaseAdmin
      .from("refund_tasks")
      .update({ status: "exported", export_batch_id: idDavky })
      .in("id", data.ids)
      .eq("status", "approved")
      .select("id");
    if (e2) throw new Error(e2.message);
    if ((zmenene?.length ?? 0) !== data.ids.length) {
      // Niekto medzitým časť úloh zmenil — príkaz by nesedel s evidenciou.
      await supabaseAdmin
        .from("refund_tasks")
        .update({ status: "approved", export_batch_id: null })
        .eq("export_batch_id", idDavky);
      throw new Error("Časť vrátení sa medzitým zmenila. Obnov stránku a exportuj znova.");
    }

    return {
      xml,
      subor: `vratenia-${teraz.slice(0, 10)}-${idDavky.slice(0, 8)}.xml`,
      pocet: data.ids.length,
    };
  });
