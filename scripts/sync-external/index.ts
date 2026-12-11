#!/usr/bin/env node
// Sync zahraničných podujatí od affiliate partnerov do `external_events`.
//
//   node scripts/sync-external/index.ts                       všetci zapnutí provideri
//   node scripts/sync-external/index.ts --provider=ticketmaster
//   node scripts/sync-external/index.ts --dry-run             stiahne a zmapuje, nezapíše
//   node scripts/sync-external/index.ts --limit=50            strop podujatí na providera
//   node scripts/sync-external/index.ts --help
//
// Node 22.18+ spúšťa TypeScript priamo (type stripping), build netreba.
// Podrobnosti v README.md vedľa.

import {
  IMPORTOVANI,
  externalEventsEnabled,
  vsetciProvideri,
} from "../../src/lib/affiliate/index.ts";
import { klient, overVelkost, uprac, zapis } from "./lib/ciel.ts";
import { env, nastavenie } from "./lib/env.ts";
import { logger } from "./lib/log.ts";

const args = new Map(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : "true"] as const;
  }),
);

if (args.has("help")) {
  console.log(`Použitie: node scripts/sync-external/index.ts [--provider=<id>] [--dry-run] [--limit=N]
Provideri s importom: ${IMPORTOVANI.join(", ")}`);
  process.exit(0);
}

const log = logger("sync-external");
const nasucho = args.get("dry-run") === "true";
const iba = args.get("provider");
const limit = args.has("limit") ? Number(args.get("limit")) : undefined;

async function main(): Promise<number> {
  if (iba && !IMPORTOVANI.includes(iba as (typeof IMPORTOVANI)[number])) {
    log.error(`neznámy provider "${iba}" (s importom: ${IMPORTOVANI.join(", ")})`);
    return 2;
  }
  if (!externalEventsEnabled(env) && !nasucho) {
    log.info("EXTERNAL_EVENTS_ENABLED nie je true — nič nerobím");
    return 0;
  }

  const provideri = vsetciProvideri(env).filter(
    (p) => IMPORTOVANI.includes(p.id) && (!iba || p.id === iba),
  );
  const zapnuti = provideri.filter((p) => p.isEnabled());
  for (const p of provideri) if (!p.isEnabled()) log.info(`${p.id}: bez kľúčov, preskakujem`);
  if (!zapnuti.length) {
    log.info("žiadny provider nemá kľúče — hotovo");
    return 0;
  }

  const sb = nasucho ? null : klient();
  if (sb) await overVelkost(log);

  const from = new Date();
  const to = new Date(from.getTime() + nastavenie.dniDopredu * 86_400_000);
  const uspesni: string[] = [];
  let chyby = 0;

  for (const p of zapnuti) {
    const plog = logger(p.id);
    const zaciatok = Date.now();
    try {
      const udalosti = await p.fetchEvents({ from, to, limit, log: (m, d) => plog.info(m, d) });
      plog.info(
        `stiahnutých ${udalosti.length} za ${((Date.now() - zaciatok) / 1000).toFixed(1)} s`,
      );
      if (nasucho || !sb) {
        for (const u of udalosti.slice(0, 3)) {
          plog.info("ukážka", {
            id: u.external_id,
            title: u.title,
            start: u.start_at,
            city: u.city,
          });
        }
        continue;
      }
      const v = await zapis(sb, p.id, udalosti, plog);
      plog.info("zapísané", v);
      // Úplne prázdny výsledok berieme ako podozrivý (výpadok, zmena feedu) —
      // podľa neho sa nemaže „nevidené".
      if (udalosti.length > 0) uspesni.push(p.id);
    } catch (e) {
      chyby++;
      plog.error(e instanceof Error ? e.message : String(e));
      if (e instanceof Error && e.name === "PrekrocenyLimit") break;
    }
  }

  if (sb) await uprac(sb, uspesni, log, nasucho);
  else log.info("--dry-run: bez zápisu aj bez upratovania");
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
