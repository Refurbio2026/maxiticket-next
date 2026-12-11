#!/usr/bin/env node
// Sync zahraničných podujatí a zážitkov od affiliate partnerov do
// `external_events` / `external_experiences`.
//
//   node scripts/sync-external/index.ts                          všetci s importom
//   node scripts/sync-external/index.ts --provider=ticketmaster
//   node scripts/sync-external/index.ts --provider=awin:eventim_de
//   node scripts/sync-external/index.ts --dry-run --limit=20     stiahne, ukáže, nezapíše
//   node scripts/sync-external/index.ts --help
//
// Každý provider beží zvlášť — chyba jedného nezastaví ostatných. Na konci
// súhrn: provider, načítané / nové / aktualizované / preskočené, čas.
// Node 22.18+ spúšťa TypeScript priamo (type stripping), build netreba.

import {
  chybyKonfiguracie,
  externalEventsEnabled,
  vsetciProvideri,
  type ExternalProvider,
} from "../../src/lib/affiliate/index.ts";
import { dedupKluc } from "../../src/lib/affiliate/dedup.ts";
import { klient, overVelkost, uprac, zapis, zapisBeh, type Tabulka } from "./lib/ciel.ts";
import { env, nastavenie } from "./lib/env.ts";
import { logger } from "./lib/log.ts";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : "true"] as const;
  }),
);

const log = logger("sync-external");
const vsetci = vsetciProvideri(env);

if (args.has("help")) {
  console.log(`Použitie: node scripts/sync-external/index.ts [--provider=<id>] [--dry-run] [--limit=N]
Provideri: ${vsetci.map((p) => `${p.id}${p.kind === "links" ? " (len odkaz)" : ""}`).join(", ")}`);
  process.exit(0);
}

const nasucho = args.get("dry-run") === "true";
const iba = args.get("provider");
const limit = args.has("limit") ? Number(args.get("limit")) : undefined;

type Riadok = {
  provider: string;
  stav: "ok" | "chyba" | "vypnutý";
  nacitane: number;
  nove: number;
  aktualizovane: number;
  preskocene: number;
  vynechane: number;
  sekundy: number;
  chyba?: string;
};

const prazdny = (provider: string, stav: Riadok["stav"], chyba?: string): Riadok => ({
  provider,
  stav,
  nacitane: 0,
  nove: 0,
  aktualizovane: 0,
  preskocene: 0,
  vynechane: 0,
  sekundy: 0,
  chyba,
});

function suhrn(riadky: Riadok[]) {
  if (!riadky.length) return;
  const hlavicka = "provider              stav     načítané  nové  aktual.  preskoč.      čas";
  const telo = riadky.map((r) =>
    [
      r.provider.padEnd(21),
      r.stav.padEnd(8),
      String(r.nacitane).padStart(8),
      String(r.nove).padStart(5),
      String(r.aktualizovane).padStart(8),
      String(r.preskocene).padStart(9),
      `${r.sekundy.toFixed(1)} s`.padStart(8),
      r.chyba ? `  ${r.chyba}` : "",
    ].join(" "),
  );
  log.info("súhrn:\n" + [hlavicka, ...telo].join("\n"));
}

async function behProvidera(
  p: ExternalProvider,
  sb: ReturnType<typeof klient> | null,
  from: Date,
  to: Date,
): Promise<{ riadok: Riadok; tabulka: Tabulka }> {
  const plog = logger(p.id);
  const zaciatok = new Date();
  const preskocene = new Map<string, number>();
  const params = {
    from,
    to,
    limit,
    log: (m: string, d?: unknown) => plog.info(m, d),
    preskoc: (d: string) => preskocene.set(d, (preskocene.get(d) ?? 0) + 1),
  };
  const tabulka: Tabulka = p.kind === "experiences" ? "external_experiences" : "external_events";
  const riadok = prazdny(p.id, "ok");
  try {
    if (tabulka === "external_events") {
      const udalosti = (await p.fetchEvents(params)).map((u) => ({
        ...u,
        dedup_key: dedupKluc(u),
      }));
      riadok.nacitane = udalosti.length;
      if (nasucho || !sb) {
        for (const u of udalosti.slice(0, 3)) {
          plog.info("ukážka", {
            id: u.external_id,
            title: u.title,
            start: u.start_at,
            city: u.city,
            dedup: u.dedup_key,
          });
        }
      } else {
        const v = await zapis(sb, tabulka, p.id, udalosti, plog, (a, b) =>
          a.start_at.localeCompare(b.start_at),
        );
        Object.assign(riadok, v);
      }
    } else {
      const zazitky = (await p.fetchExperiences?.(params)) ?? [];
      riadok.nacitane = zazitky.length;
      if (nasucho || !sb) {
        for (const u of zazitky.slice(0, 3)) {
          plog.info("ukážka", {
            id: u.external_id,
            title: u.title,
            city: u.city,
            cena: u.price_from,
          });
        }
      } else {
        Object.assign(riadok, await zapis(sb, tabulka, p.id, zazitky, plog));
      }
    }
  } catch (e) {
    riadok.stav = "chyba";
    riadok.chyba = e instanceof Error ? e.message : String(e);
    plog.error(riadok.chyba);
  }
  riadok.preskocene = [...preskocene.values()].reduce((a, b) => a + b, 0);
  riadok.sekundy = (Date.now() - zaciatok.getTime()) / 1000;
  if (preskocene.size) plog.info("preskočené podľa dôvodu", Object.fromEntries(preskocene));
  if (sb && !nasucho) {
    await zapisBeh(
      sb,
      p.id,
      zaciatok,
      riadok.stav === "ok" ? "ok" : "failed",
      {
        nacitane: riadok.nacitane,
        nove: riadok.nove,
        aktualizovane: riadok.aktualizovane,
        preskocene: riadok.preskocene,
        vynechane: riadok.vynechane,
        sekundy: riadok.sekundy,
        preskocene_dovody: Object.fromEntries(preskocene),
      },
      riadok.chyba ?? null,
      plog,
    );
  }
  return { riadok, tabulka };
}

async function main(): Promise<number> {
  for (const ch of chybyKonfiguracie(env)) log.warn(`konfigurácia: ${ch}`);

  if (iba && !vsetci.some((p) => p.id === iba)) {
    log.error(`neznámy provider "${iba}" (známi: ${vsetci.map((p) => p.id).join(", ")})`);
    return 2;
  }
  if (!externalEventsEnabled(env) && !nasucho) {
    log.info("EXTERNAL_EVENTS_ENABLED nie je true — nič nerobím");
    return 0;
  }

  const riadky: Riadok[] = [];
  const naImport: ExternalProvider[] = [];
  for (const p of vsetci.filter((x) => !iba || x.id === iba)) {
    if (p.kind === "links") {
      if (iba) log.info(`${p.id}: len odkaz, import nemá`);
      continue;
    }
    if (!p.canImport()) {
      log.info(`${p.id}: bez kľúčov na import, preskakujem`);
      riadky.push(prazdny(p.id, "vypnutý"));
      continue;
    }
    naImport.push(p);
  }
  if (!naImport.length) {
    log.info("žiadny provider nemá kľúče na import — hotovo");
    return 0;
  }

  const sb = nasucho ? null : klient();
  if (sb) await overVelkost(log);

  const from = new Date();
  const to = new Date(from.getTime() + nastavenie.dniDopredu * 86_400_000);
  const uspesni: { id: string; tabulka: Tabulka }[] = [];
  let chyby = 0;
  let disk = false;

  for (const p of naImport) {
    if (disk) {
      riadky.push(prazdny(p.id, "chyba", "preskočené — databáza nad limitom"));
      continue;
    }
    const { riadok, tabulka } = await behProvidera(p, sb, from, to);
    riadky.push(riadok);
    if (riadok.stav === "chyba") {
      chyby++;
      // Plná databáza zastaví zápis aj ďalším providerom — ostatné chyby nie.
      if (riadok.chyba?.includes("EXTERNAL_DB_SIZE_LIMIT_MB")) disk = true;
    } else if (riadok.nacitane > 0) {
      // Prázdny výsledok je podozrivý (výpadok, zmena feedu) — podľa neho sa
      // „nevidené" nemaže.
      uspesni.push({ id: p.id, tabulka });
    }
  }

  if (sb) await uprac(sb, uspesni, log);
  else log.info("--dry-run: bez zápisu aj bez upratovania");
  suhrn(riadky);
  log.info(`koniec, chýb: ${chyby}`);
  return chyby ? 1 : 0;
}

main().then(
  (kod) => process.exit(kod),
  (e) => {
    log.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
