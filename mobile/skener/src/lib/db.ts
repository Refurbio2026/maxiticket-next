// Miestne úložisko zariadenia (SQLite):
//   baliky    — stiahnuté termíny (kedy, koľko vstupeniek)
//   vstupenky — odtlačky kódov a stav vnútri/vonku, po termínoch
//   skeny     — každý sken; neodoslané čakajú na synchronizáciu
// Kódy vstupeniek sa neukladajú, len ich odtlačky (SHA-256).
import * as SQLite from "expo-sqlite";
import type { OfflineBalik, Smer, VysledokSkenu } from "./protokol";
import type { StavVstupenky } from "./rozhodnutie";

let db: SQLite.SQLiteDatabase | null = null;

export async function databaza(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  const d = await SQLite.openDatabaseAsync("skener.db");
  await d.execAsync("PRAGMA journal_mode = WAL;");
  const verzia =
    (await d.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  if (verzia < 1) {
    await d.execAsync(`
      CREATE TABLE IF NOT EXISTS baliky (
        event_date_id TEXT PRIMARY KEY NOT NULL,
        event_id TEXT NOT NULL,
        nazov TEXT NOT NULL,
        datum TEXT NOT NULL,
        cas TEXT NOT NULL,
        stiahnute TEXT NOT NULL,
        pocet INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS vstupenky (
        event_date_id TEXT NOT NULL,
        h TEXT NOT NULL,
        k TEXT NOT NULL,
        m TEXT,
        x INTEGER NOT NULL DEFAULT 0,
        v INTEGER NOT NULL DEFAULT 0,
        p INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (event_date_id, h)
      );
      CREATE INDEX IF NOT EXISTS vstupenky_k ON vstupenky (event_date_id, k);
      CREATE TABLE IF NOT EXISTS skeny (
        id TEXT PRIMARY KEY NOT NULL,
        event_date_id TEXT NOT NULL,
        kod TEXT NOT NULL,
        smer TEXT NOT NULL,
        cas TEXT NOT NULL,
        vysledok TEXT NOT NULL,
        sprava TEXT,
        miesto TEXT,
        k TEXT,
        offline INTEGER NOT NULL,
        odoslany INTEGER NOT NULL DEFAULT 0,
        server_vysledok TEXT,
        rozpor INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS skeny_termin ON skeny (event_date_id, cas DESC);
      CREATE INDEX IF NOT EXISTS skeny_neodoslane ON skeny (odoslany) WHERE odoslany = 0;
      PRAGMA user_version = 1;
    `);
  }
  db = d;
  return d;
}

export type Balik = {
  event_date_id: string;
  event_id: string;
  nazov: string;
  datum: string;
  cas: string;
  stiahnute: string;
  pocet: number;
};

export async function ulozBalik(b: OfflineBalik): Promise<void> {
  const d = await databaza();
  await d.withExclusiveTransactionAsync(async (t) => {
    await t.runAsync("DELETE FROM vstupenky WHERE event_date_id = ?", b.event_date_id);
    const st = await t.prepareAsync(
      "INSERT OR REPLACE INTO vstupenky (event_date_id, h, k, m, x, v, p) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    try {
      for (const v of b.vstupenky) {
        await st.executeAsync([
          b.event_date_id,
          v.h,
          v.k,
          v.m,
          v.x ? 1 : 0,
          v.v ? 1 : 0,
          v.p ? 1 : 0,
        ]);
      }
    } finally {
      await st.finalizeAsync();
    }
    // Skeny z tohto zariadenia, ktoré server ešte nevidel, musia prežiť nové
    // stiahnutie — inak by sa vstupenka, ktorá pred chvíľou prešla, znova tvárila voľná.
    const cakajuce = await t.getAllAsync<{ k: string; smer: string }>(
      `SELECT k, smer FROM skeny
        WHERE event_date_id = ? AND odoslany = 0 AND k IS NOT NULL
          AND vysledok IN ('valid', 'reentry', 'exit')
        ORDER BY cas`,
      b.event_date_id,
    );
    for (const c of cakajuce) {
      await t.runAsync(
        c.smer === "in"
          ? "UPDATE vstupenky SET v = 1, p = 1 WHERE event_date_id = ? AND k = ?"
          : "UPDATE vstupenky SET v = 0 WHERE event_date_id = ? AND k = ?",
        b.event_date_id,
        c.k,
      );
    }
    await t.runAsync(
      "INSERT OR REPLACE INTO baliky (event_date_id, event_id, nazov, datum, cas, stiahnute, pocet) VALUES (?, ?, ?, ?, ?, ?, ?)",
      b.event_date_id,
      b.event_id,
      b.nazov,
      b.datum,
      b.cas,
      b.stiahnute,
      b.vstupenky.length,
    );
  });
}

export async function balik(eventDateId: string): Promise<Balik | null> {
  const d = await databaza();
  return d.getFirstAsync<Balik>("SELECT * FROM baliky WHERE event_date_id = ?", eventDateId);
}

export async function vsetkyBaliky(): Promise<Balik[]> {
  const d = await databaza();
  return d.getAllAsync<Balik>("SELECT * FROM baliky ORDER BY datum, cas");
}

export async function zmazBalik(eventDateId: string): Promise<void> {
  const d = await databaza();
  await d.runAsync("DELETE FROM vstupenky WHERE event_date_id = ?", eventDateId);
  await d.runAsync("DELETE FROM baliky WHERE event_date_id = ?", eventDateId);
}

export type MiestnaVstupenka = { k: string; m: string | null } & StavVstupenky;

export async function najdiVstupenku(
  eventDateId: string,
  h: string,
): Promise<MiestnaVstupenka | null> {
  const d = await databaza();
  const r = await d.getFirstAsync<{ k: string; m: string | null; x: number; v: number; p: number }>(
    "SELECT k, m, x, v, p FROM vstupenky WHERE event_date_id = ? AND h = ?",
    eventDateId,
    h,
  );
  return r ? { k: r.k, m: r.m, x: !!r.x, v: !!r.v, p: !!r.p } : null;
}

export async function nastavStav(eventDateId: string, k: string, s: StavVstupenky): Promise<void> {
  const d = await databaza();
  await d.runAsync(
    "UPDATE vstupenky SET x = ?, v = ?, p = ? WHERE event_date_id = ? AND k = ?",
    s.x ? 1 : 0,
    s.v ? 1 : 0,
    s.p ? 1 : 0,
    eventDateId,
    k,
  );
}

export async function stavPodlaKluca(
  eventDateId: string,
  k: string,
): Promise<MiestnaVstupenka | null> {
  const d = await databaza();
  const r = await d.getFirstAsync<{ k: string; m: string | null; x: number; v: number; p: number }>(
    "SELECT k, m, x, v, p FROM vstupenky WHERE event_date_id = ? AND k = ?",
    eventDateId,
    k,
  );
  return r ? { k: r.k, m: r.m, x: !!r.x, v: !!r.v, p: !!r.p } : null;
}

export async function pocetVnutri(eventDateId: string): Promise<{ vnutri: number; spolu: number }> {
  const d = await databaza();
  const r = await d.getFirstAsync<{ vnutri: number; spolu: number }>(
    "SELECT COALESCE(SUM(v), 0) AS vnutri, COUNT(*) AS spolu FROM vstupenky WHERE event_date_id = ? AND x = 0",
    eventDateId,
  );
  return r ?? { vnutri: 0, spolu: 0 };
}

export type MiestnySken = {
  id: string;
  event_date_id: string;
  kod: string;
  smer: Smer;
  cas: string;
  vysledok: VysledokSkenu;
  sprava: string | null;
  miesto: string | null;
  k: string | null;
  offline: number;
  odoslany: number;
  server_vysledok: VysledokSkenu | null;
  rozpor: number;
};

export async function ulozSken(s: Omit<MiestnySken, "server_vysledok" | "rozpor">): Promise<void> {
  const d = await databaza();
  await d.runAsync(
    `INSERT OR REPLACE INTO skeny (id, event_date_id, kod, smer, cas, vysledok, sprava, miesto, k, offline, odoslany)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    s.id,
    s.event_date_id,
    s.kod,
    s.smer,
    s.cas,
    s.vysledok,
    s.sprava,
    s.miesto,
    s.k,
    s.offline,
    s.odoslany,
  );
}

export async function neodoslaneSkeny(limit = 200): Promise<MiestnySken[]> {
  const d = await databaza();
  return d.getAllAsync<MiestnySken>(
    "SELECT * FROM skeny WHERE odoslany = 0 ORDER BY cas LIMIT ?",
    limit,
  );
}

export async function oznacOdoslany(
  id: string,
  serverVysledok: VysledokSkenu,
  rozpor: boolean,
): Promise<void> {
  const d = await databaza();
  await d.runAsync(
    "UPDATE skeny SET odoslany = 1, server_vysledok = ?, rozpor = ? WHERE id = ?",
    serverVysledok,
    rozpor ? 1 : 0,
    id,
  );
}

export async function posledneSkeny(eventDateId: string, pocet = 30): Promise<MiestnySken[]> {
  const d = await databaza();
  return d.getAllAsync<MiestnySken>(
    "SELECT * FROM skeny WHERE event_date_id = ? ORDER BY cas DESC LIMIT ?",
    eventDateId,
    pocet,
  );
}

export async function pocetNeodoslanych(): Promise<number> {
  const d = await databaza();
  return (
    (await d.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM skeny WHERE odoslany = 0"))
      ?.n ?? 0
  );
}

export async function pocetRozporov(eventDateId: string): Promise<number> {
  const d = await databaza();
  return (
    (
      await d.getFirstAsync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM skeny WHERE event_date_id = ? AND rozpor = 1",
        eventDateId,
      )
    )?.n ?? 0
  );
}
