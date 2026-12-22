// Správa používateľov a rolí (admin).
//
// Do `user_roles` predtým nezapisovalo žiadne miesto v aplikácii okrem seedu
// demo účtov — nového organizátora sa dalo vyrobiť jedine ručným SQL v databáze.
// Tieto funkcie to zavádzajú ako bežnú admin operáciu.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  adminCache,
  requireSupabaseAuth,
  sekcieCache,
} from "@/integrations/supabase/auth-middleware";
import { jeSekcia, KLUCE_SEKCII } from "./admin-sekcie";

export type AppRole = "user" | "organizer" | "admin";
export const APP_ROLES: AppRole[] = ["user", "organizer", "admin"];

export type AdminUserRow = {
  id: string;
  email: string;
  full_name: string | null;
  roles: AppRole[];
  created_at: string | null;
  last_sign_in_at: string | null;
  events_count: number;
  /** Má zapnuté dvojfázové overenie (overený TOTP faktor). */
  mfa: boolean;
  /** Účet je zablokovaný (Supabase `banned_until` v budúcnosti). */
  blokovany: boolean;
  /** Admin so značkou zamestnanca (eviduje dochádzku). */
  zamestnanec: boolean;
};

function jeBlokovany(bannedUntil: string | null | undefined): boolean {
  return !!bannedUntil && Date.parse(bannedUntil) > Date.now();
}

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: vyžaduje sa rola admin");
}

/** Používatelia z auth spojení s profilom a rolami. */
export const listUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        search: z.string().max(200).optional(),
        role: z.enum(["user", "organizer", "admin", "zamestnanec", "all"]).default("all"),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<AdminUserRow[]> => {
    await assertAdmin(context.userId);

    const { data: authList, error } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (error) throw new Error(error.message);
    const users = authList?.users || [];
    const ids = users.map((u) => u.id);
    if (ids.length === 0) return [];

    const [{ data: profiles }, { data: roles }, { data: events }, { data: zam }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("id, full_name").in("id", ids),
        supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", ids),
        supabaseAdmin.from("events").select("organizer_id").in("organizer_id", ids),
        supabaseAdmin.from("zamestnanci").select("user_id").eq("aktivny", true),
      ]);
    const zamestnanci = new Set((zam ?? []).map((z) => z.user_id));

    const names = new Map((profiles || []).map((p) => [p.id, p.full_name]));
    const roleMap = new Map<string, AppRole[]>();
    for (const r of roles || []) {
      const list = roleMap.get(r.user_id) || [];
      list.push(r.role as AppRole);
      roleMap.set(r.user_id, list);
    }
    const eventCounts = new Map<string, number>();
    for (const e of events || []) {
      const id = e.organizer_id as string;
      eventCounts.set(id, (eventCounts.get(id) || 0) + 1);
    }

    const needle = data.search?.trim().toLowerCase();
    return users
      .map((u) => ({
        id: u.id,
        email: u.email || "",
        full_name: names.get(u.id) ?? null,
        // Poradie rolí držíme od najsilnejšej, nech sa dá farbiť podľa prvej.
        roles: APP_ROLES.filter((r) => (roleMap.get(u.id) || []).includes(r)).reverse(),
        created_at: u.created_at ?? null,
        last_sign_in_at: u.last_sign_in_at ?? null,
        events_count: eventCounts.get(u.id) || 0,
        mfa: (u.factors ?? []).some((f) => f.status === "verified"),
        blokovany: jeBlokovany((u as { banned_until?: string | null }).banned_until),
        zamestnanec: zamestnanci.has(u.id),
      }))
      .filter((u) =>
        data.role === "all"
          ? true
          : data.role === "zamestnanec"
            ? u.zamestnanec
            : u.roles.includes(data.role as AppRole),
      )
      .filter((u) =>
        needle
          ? u.email.toLowerCase().includes(needle) ||
            (u.full_name || "").toLowerCase().includes(needle)
          : true,
      )
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  });

/** Pridelí alebo odoberie rolu. Prideľovať smie výhradne admin (vynútené aj RLS). */
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        role: z.enum(["user", "organizer", "admin"]),
        enabled: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    // Poistka proti zamknutiu sa z konzoly: vlastnú admin rolu si odobrať nedá.
    // Späť by ju vedel vrátiť už len zásah priamo v databáze.
    if (data.user_id === context.userId && data.role === "admin" && !data.enabled) {
      throw new Error("Vlastnú rolu admin si odobrať nemôžeš.");
    }

    if (data.enabled) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.user_id, role: data.role }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", data.role);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/**
 * Založí účet aj s rolou — na organizátora, ktorý sa ešte nezaregistroval.
 * E-mail rovno potvrdzujeme, aby sa vedel prihlásiť bez overovacieho odkazu.
 */
export const createUserWithRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(8).max(200),
        full_name: z.string().min(1).max(200),
        // „zamestnanec“ = admin s plným prístupom + evidencia dochádzky.
        role: z.enum(["user", "organizer", "admin", "zamestnanec"]).default("organizer"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await assertAdmin(context.userId);

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error || !created?.user) {
      throw new Error(error?.message || "Účet sa nepodarilo vytvoriť");
    }
    const userId = created.user.id;

    // `handle_new_user()` profil aj rolu `user` založí sám; doplníme len meno
    // (trigger ho berie z metadát, ale nespoliehame sa naň) a vyžiadanú rolu.
    await supabaseAdmin
      .from("profiles")
      .upsert({ id: userId, full_name: data.full_name }, { onConflict: "id" });
    if (data.role !== "user") {
      const rola = data.role === "zamestnanec" ? "admin" : data.role;
      const { error: roleErr } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: userId, role: rola }, { onConflict: "user_id,role" });
      if (roleErr) throw new Error(roleErr.message);
      if (data.role === "zamestnanec") {
        const { error: zErr } = await supabaseAdmin
          .from("zamestnanci")
          .upsert({ user_id: userId, aktivny: true }, { onConflict: "user_id" });
        if (zErr) throw new Error(zErr.message);
      }
    }
    return { id: userId };
  });

/**
 * Zruší dvojfázové overenie inému používateľovi (stratený telefón). Pri ďalšom
 * vstupe do adminu si ho nastaví znova. Vlastné si zrušiť nedá — tak by sa
 * dalo ochrany zbaviť bez druhého admina.
 */
export const zrusDvojfazove = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ zrusenych: number }> => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) {
      throw new Error("Vlastné overenie si zrušiť nemôžeš — požiadaj iného admina.");
    }
    const { data: f, error } = await supabaseAdmin.auth.admin.mfa.listFactors({
      userId: data.user_id,
    });
    if (error) throw new Error(error.message);
    let zrusenych = 0;
    for (const factor of f?.factors ?? []) {
      const { error: e } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
        id: factor.id,
        userId: data.user_id,
      });
      if (e) throw new Error(e.message);
      zrusenych++;
    }
    return { zrusenych };
  });

// --- Detail účtu, heslo a blokovanie ---------------------------------------

export type DetailPouzivatela = {
  id: string;
  email: string;
  telefon: string | null;
  meno: string | null;
  roly: AppRole[];
  zalozeny: string | null;
  poslednePrihlasenie: string | null;
  emailPotvrdeny: string | null;
  blokovanyDo: string | null;
  mfa: boolean;
  profil: {
    firma: string | null;
    ico: string | null;
    dic: string | null;
    mesto: string | null;
    web: string | null;
    subdomena: string | null;
    stavOrganizatora: string | null;
    provizia: number | null;
    iban: string | null;
  } | null;
  podujatia: number;
  objednavky: { pocet: number; zaplatene: number; suma: number };
  /** Sekcie admina; `null` = plný prístup (alebo nie je admin). */
  sekcie: string[] | null;
  /** Zamestnanec (eviduje dochádzku); `null` = nie je. */
  zamestnanec: { pozicia: string | null; aktivny: boolean } | null;
  /** Prečo sa účet nedá zmazať (organizátorské dáta); prázdne = dá sa. */
  brániZmazaniu: string[];
};

/** Organizátorské dáta, ktoré by zmazanie účtu zmazalo kaskádou alebo zablokovalo. */
const DATA_ORGANIZATORA: Array<[string, string]> = [
  ["events", "podujatia"],
  ["settlements", "vyúčtovacie protokoly"],
  ["organizer_costs", "náklady"],
  ["pos_sessions", "smeny pokladne"],
  ["pos_closings", "uzávierky"],
  ["fiscal_receipts", "doklady eKasy"],
  ["pos_documents", "doklady pokladne"],
  ["coupons", "kupóny"],
  ["ad_campaigns", "kampane"],
];

async function brániZmazaniu(userId: string): Promise<string[]> {
  const pocty = await Promise.all(
    DATA_ORGANIZATORA.map(async ([tabulka, nazov]) => {
      const { count, error } = await supabaseAdmin
        .from(tabulka as "events")
        .select("organizer_id", { count: "exact", head: true })
        .eq("organizer_id", userId);
      if (error) throw new Error(error.message);
      return count ? `${nazov}: ${count}` : null;
    }),
  );
  return pocty.filter((x): x is string => !!x);
}

/** Detail účtu pre admina — auth údaje, profil, roly a súhrn nákupov. */
export const detailPouzivatela = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<DetailPouzivatela> => {
    await assertAdmin(context.userId);
    const { data: a, error } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
    if (error || !a?.user) throw new Error(error?.message || "Účet neexistuje");
    const u = a.user as typeof a.user & { banned_until?: string | null };

    const [
      { data: p },
      { data: roly },
      { count: podujatia },
      { data: objUcet },
      { data: objMail },
    ] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select(
          "full_name, phone, company_name, ico, dic, city, website, subdomain, organizer_status, commission_rate, payout_iban",
        )
        .eq("id", data.user_id)
        .maybeSingle(),
      supabaseAdmin.from("user_roles").select("role").eq("user_id", data.user_id),
      supabaseAdmin
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("organizer_id", data.user_id),
      // Nákupy podľa účtu aj e-mailu — objednávky bez prihlásenia majú len e-mail.
      // Dva dotazy (nie `.or()` s e-mailom v reťazci filtra) a zlúčenie podľa id.
      supabaseAdmin
        .from("orders")
        .select("id, status, total_amount, refunded_amount")
        .eq("user_id", data.user_id)
        .limit(1000),
      u.email
        ? supabaseAdmin
            .from("orders")
            .select("id, status, total_amount, refunded_amount")
            .eq("customer_email", u.email)
            .limit(1000)
        : Promise.resolve({
            data: [] as Array<{
              id: string;
              status: string;
              total_amount: number;
              refunded_amount: number | null;
            }>,
          }),
    ]);

    const [{ data: sek }, prekazky, { data: zam }] = await Promise.all([
      supabaseAdmin.from("admin_sekcie").select("sekcie").eq("user_id", data.user_id).maybeSingle(),
      brániZmazaniu(data.user_id),
      supabaseAdmin
        .from("zamestnanci")
        .select("pozicia, aktivny")
        .eq("user_id", data.user_id)
        .maybeSingle(),
    ]);
    const obj = [
      ...new Map([...(objUcet ?? []), ...(objMail ?? [])].map((o) => [o.id, o])).values(),
    ];
    const zaplatene = obj.filter((o) => o.status === "paid");
    const iban = p?.payout_iban
      ? `••••${String(p.payout_iban).replace(/\s/g, "").slice(-4)}`
      : null;
    return {
      id: u.id,
      email: u.email || "",
      telefon: p?.phone || u.phone || null,
      meno: p?.full_name ?? null,
      roly: APP_ROLES.filter((r) => (roly ?? []).some((x) => x.role === r)).reverse(),
      zalozeny: u.created_at ?? null,
      poslednePrihlasenie: u.last_sign_in_at ?? null,
      emailPotvrdeny: u.email_confirmed_at ?? null,
      blokovanyDo: jeBlokovany(u.banned_until) ? (u.banned_until ?? null) : null,
      mfa: (u.factors ?? []).some((f) => f.status === "verified"),
      profil: p
        ? {
            firma: p.company_name ?? null,
            ico: p.ico ?? null,
            dic: p.dic ?? null,
            mesto: p.city ?? null,
            web: p.website ?? null,
            subdomena: p.subdomain ?? null,
            stavOrganizatora: p.organizer_status ?? null,
            provizia: p.commission_rate != null ? Number(p.commission_rate) : null,
            iban,
          }
        : null,
      podujatia: podujatia ?? 0,
      objednavky: {
        pocet: obj.length,
        zaplatene: zaplatene.length,
        suma:
          Math.round(
            zaplatene.reduce(
              (s, o) => s + Number(o.total_amount || 0) - Number(o.refunded_amount || 0),
              0,
            ) * 100,
          ) / 100,
      },
      sekcie: sek ? (sek.sekcie ?? []) : null,
      zamestnanec: zam ? { pozicia: zam.pozicia ?? null, aktivny: zam.aktivny } : null,
      brániZmazaniu: prekazky,
    };
  });

/**
 * Nastaví účtu nové heslo. Admin ho zadá sám a odovzdá človeku — e-mail sa
 * neposiela. Vlastné heslo sa mení v účte, nie tu.
 */
export const nastavHesloPouzivatela = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), heslo: z.string().min(8).max(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) {
      throw new Error("Vlastné heslo si zmeň v Môj účet, nie tu.");
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      password: data.heslo,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Zablokuje alebo odblokuje účet (Supabase ban). Zablokovaný sa neprihlási
 * a neobnoví si prihlásenie; už vydané prihlásenie dobehne najneskôr do hodiny.
 * Objednávky, vstupenky ani podujatia sa nemenia.
 */
export const blokujPouzivatela = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), blokovat: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) {
      throw new Error("Vlastný účet zablokovať nemôžeš.");
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      ban_duration: data.blokovat ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// --- Oprávnenia adminov podľa sekcií a zmazanie účtu -----------------------

/** Moja rola a sekcie — pre menu a stráž stránok v administrácii. */
export const mojeAdminSekcie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ sekcie: string[] | null }> => {
    const { data } = await supabaseAdmin
      .from("admin_sekcie")
      .select("sekcie")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { sekcie: data ? (data.sekcie ?? []) : null };
  });

/**
 * Obmedzí admina na sekcie (`null` = plný prístup). Smie ten, kto má sekciu
 * Systém (stráži middleware). Sám sebe nie a vždy musí ostať aspoň jeden
 * admin s plným prístupom — inak by sa nedalo nič vrátiť späť.
 */
export const nastavAdminSekcie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        sekcie: z.array(z.string()).max(20).nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) {
      throw new Error("Vlastné oprávnenia si meniť nemôžeš.");
    }
    const { data: rola } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user_id)
      .eq("role", "admin")
      .maybeSingle();
    if (!rola) throw new Error("Sekcie sa nastavujú len účtu s rolou admin.");

    if (data.sekcie === null) {
      const { error } = await supabaseAdmin
        .from("admin_sekcie")
        .delete()
        .eq("user_id", data.user_id);
      if (error) throw new Error(error.message);
    } else {
      const sekcie = [...new Set(data.sekcie)].filter(jeSekcia);
      if (sekcie.length !== data.sekcie.length) throw new Error("Neznáma sekcia.");
      // Aspoň jeden iný admin s plným prístupom musí ostať.
      const [{ data: admini }, { data: obmedzeni }] = await Promise.all([
        supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin"),
        supabaseAdmin.from("admin_sekcie").select("user_id"),
      ]);
      const obm = new Set((obmedzeni ?? []).map((x) => x.user_id));
      const plni = (admini ?? []).filter((a) => a.user_id !== data.user_id && !obm.has(a.user_id));
      if (plni.length === 0) {
        throw new Error("Musí ostať aspoň jeden admin s plným prístupom.");
      }
      const { error } = await supabaseAdmin.from("admin_sekcie").upsert(
        {
          user_id: data.user_id,
          sekcie: KLUCE_SEKCII.filter((k) => sekcie.includes(k)),
          upravil: context.userId,
          upravene_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      if (error) throw new Error(error.message);
    }
    sekcieCache.delete(data.user_id);
    return { ok: true };
  });

/**
 * Natrvalo zmaže účet. Len bežný účet: nie vlastný, nie admina a nie účet
 * s organizátorskými dátami (podujatia by sa zmazali kaskádou) — tie sa
 * blokujú. Objednávky a vstupenky ostávajú, viažu sa na e-mail.
 */
export const zmazPouzivatela = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ user_id: z.string().uuid(), potvrdenie: z.string().max(320) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.user_id === context.userId) throw new Error("Vlastný účet zmazať nemôžeš.");

    const { data: a, error: e1 } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
    if (e1 || !a?.user) throw new Error(e1?.message || "Účet neexistuje");
    if ((a.user.email || "").toLowerCase() !== data.potvrdenie.trim().toLowerCase()) {
      throw new Error("Na potvrdenie treba presne prepísať e-mail účtu.");
    }
    const { data: rola } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.user_id)
      .eq("role", "admin")
      .maybeSingle();
    if (rola) throw new Error("Účet má rolu admin — najprv mu ju odober.");

    const prekazky = await brániZmazaniu(data.user_id);
    if (prekazky.length) {
      throw new Error(
        `Účet má organizátorské dáta (${prekazky.join(", ")}) a zmazanie by ich zničilo. Zablokuj ho namiesto zmazania.`,
      );
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    adminCache.delete(data.user_id);
    sekcieCache.delete(data.user_id);
    return { ok: true };
  });

/**
 * Označí admina ako zamestnanca (eviduje dochádzku) alebo značku zruší.
 * Rola sa nemení — značka len určuje, komu sa ponúkne záznam príchodu
 * a súhrn práce pri odhlásení. Zrušenie značky dochádzku nemaže.
 */
export const nastavZamestnanca = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        user_id: z.string().uuid(),
        zamestnanec: z.boolean(),
        pozicia: z.string().trim().max(80).optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await assertAdmin(context.userId);
    if (!data.zamestnanec) {
      const { error } = await supabaseAdmin
        .from("zamestnanci")
        .update({ aktivny: false })
        .eq("user_id", data.user_id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    // Zamestnanec je admin — rolu pridelí rovno (plný prístup, kým mu niekto
    // neobmedzí sekcie v detaile účtu).
    const { error: rErr } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: data.user_id, role: "admin" }, { onConflict: "user_id,role" });
    if (rErr) throw new Error(rErr.message);
    const { error } = await supabaseAdmin
      .from("zamestnanci")
      .upsert(
        { user_id: data.user_id, pozicia: data.pozicia || null, aktivny: true },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
