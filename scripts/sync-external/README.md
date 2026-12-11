# Sync zahraničných podujatí a zážitkov (affiliate)

Sťahuje podujatia do `external_events` (verejná sekcia `/zahranicie`) a zážitky
bez pevného dátumu do `external_experiences` (`/zazitky`). Vlastné podujatia
(`events`) sa tu nepoužívajú ani nemenia.

- Provideri: `src/lib/affiliate/` (rovnaký kód používa aj web)
- Schéma: `supabase/migrations/20261211130000_external_events_affiliate.sql`
  a `20261212100000_affiliate_providers_v2.sql`
- Prehľad v admine: Systém → Affiliate partneri (`/admin/system/affiliate`)

| Provider       | Zdroj                       | Import do DB            | Kľúče (odkaz / import)                                        |
| -------------- | --------------------------- | ----------------------- | ------------------------------------------------------------- |
| `ticketmaster` | Discovery API v2            | podujatia               | `TICKETMASTER_API_KEY`                                        |
| `awin:<slug>`  | AWIN datafeed (gzip CSV)    | podujatia alebo zážitky | `AWIN_PUBLISHER_ID` / + `AWIN_FEED_API_KEY`, `AWIN_MERCHANTS` |
| `tiqets`       | Tiqets API v2 (neoverené)   | zážitky                 | `TIQETS_PARTNER_ID` / + `TIQETS_API_TOKEN`                    |
| `gyg`          | GYG Partner API (neoverené) | zážitky                 | `GYG_PARTNER_ID` / + `GYG_API_KEY`                            |
| `stubhub`      | Partnerize odkaz            | nie (TODO)              | `STUBHUB_AFFILIATE_ID`                                        |
| `classictic`   | šablóna odkazu              | nie                     | `CLASSICTIC_AFFILIATE_ID` + `CLASSICTIC_LINK_TEMPLATE`        |
| `tickadoo`     | šablóna odkazu              | nie                     | `TICKADOO_AFFILIATE_ID` + `TICKADOO_LINK_TEMPLATE`            |

Každý provider beží v samostatnom `try/catch` — chyba jedného nezastaví
ostatných (výnimka: databáza nad limitom zastaví zápis všetkým). Na konci behu
je v logu súhrn (načítané / nové / aktualizované / preskočené / čas) a za každého
providera riadok v `job_runs` (`job = sync-external:<provider>`).

Duplicity (ten istý koncert od Ticketmastera aj Eventimu) sa nemažú — worker
každému podujatiu vypočíta `dedup_key` (normalizovaný názov + miesto + deň)
a zoznam na webe ukáže z každej skupiny jedno podľa `AFFILIATE_PROVIDER_PRIORITY`.

**Bez kľúčov sa provider ticho preskočí.** Celé napojenie má hlavný vypínač
`EXTERNAL_EVENTS_ENABLED` (default vypnuté) — kým nie je `true`, worker nič
nesťahuje a web sekciu neukazuje. Premenné sú opísané v `.env.example` v koreni
repa; patria do `/opt/maxiticket/.env` (alebo `scripts/sync-external/.env`).

## Spustenie

Node 22.18+ spúšťa TypeScript priamo, build netreba.

```bash
node scripts/sync-external/index.ts                             # všetci s importom
node scripts/sync-external/index.ts --provider=ticketmaster     # jeden
node scripts/sync-external/index.ts --provider=awin:eventim_de  # AWIN merchant
node scripts/sync-external/index.ts --dry-run --limit=20     # stiahne a ukáže, nezapíše
node scripts/sync-external/index.ts --help
```

`--dry-run` beží aj pri vypnutom `EXTERNAL_EVENTS_ENABLED` — tak sa dajú nové
kľúče vyskúšať ešte pred zapnutím sekcie. Nezapisuje, nemaže a nekontroluje
veľkosť DB.

Upsert je idempotentný na `(provider, external_id)`; opakovaný beh len obnoví
údaje a `synced_at`.

## Ochrana disku

Supabase má 8 GB disku a pri OM syncu sa raz zaplnil (incident 16. 9. 2026).
Preto:

- **`EXTERNAL_DB_SIZE_LIMIT_MB` je povinný** — bez neho worker nezapíše nič.
  Pred každou dávkou (500 riadkov) prečíta `pg_database_size()` cez pooler
  (`SUPABASE_DB_PASSWORD`) a nad limitom skončí. Rovnaký princíp ako
  `OM_DB_SIZE_LIMIT_MB` v sync-om; odporúčanie: o ~300 MB nad dnešnou veľkosťou
  a pod limitom OM syncu.
- `EXTERNAL_EVENTS_MAX_ROWS` (default 50 000) — **spoločný pre podujatia aj zážitky**; nad stropom sa existujúce
  záznamy ďalej aktualizujú, nové sa nepridajú (prednosť majú najbližšie).
- Ukladá sa len okno od dnes do `EXTERNAL_EVENTS_DAYS_AHEAD` (default 180) dní.
- `raw` je orezaný výber na ladenie (~2 kB, v DB stráži check 4 kB).
- Zážitkov je najviac `EXPERIENCES_PER_CITY` (default 100, strop 500) na mesto a providera.
- Každý beh maže skončené podujatia (6 h po konci, resp. začiatku), podujatia
  za oknom a podujatia, ktoré úspešný beh providera nevidel
  `EXTERNAL_EVENTS_STALE_DAYS` (default 3) dni. Prázdny alebo zlyhaný beh
  providera „nevidené" nemaže — výpadok API by inak vymazal všetko.

Odhad: riadok má ~1,5–3 kB vrátane indexov, 50 000 riadkov je ~100–150 MB.

## Ticketmaster

Limit API je 5 požiadaviek/s a 5 000/deň. Worker ide 4/s a v jednom behu
spraví najviac `TICKETMASTER_MAX_REQUESTS_PER_RUN` (default 1 000; pri cron
4× denne to je 4 000 ≤ 5 000). Na 429 čaká podľa `Retry-After`.

API vráti z jedného dotazu najviac 1 000 výsledkov (`page * size < 1000`), preto
sa ide po krajinách (`TICKETMASTER_COUNTRIES`, default `AT,CZ,PL,HU,DE`)
a 14-dňových oknách; okno s 1 000+ výsledkami sa rozpolí (najmenej na 6 h).

Affiliate sledovanie robí Impact — Publisher ID sa naviaže na API kľúč
v developer portáli Ticketmastera, odkazy z API sa preto neupravujú.

## AWIN (Eventim, ticket.io a ďalší)

Merchanti sa pridávajú konfiguráciou, nie kódom — `AWIN_MERCHANTS`:

```
AWIN_MERCHANTS=eventim_de:11388:12345:Eventim DE,ticketio_de:1234:67890:ticket.io
# slug:mid:feedId|feedId:Názov[:events|experiences]; provider v DB = awin:<slug>
```

Feed sa sťahuje a parsuje prúdom (gzip → text → CSV po kúskoch). Bez feedId sa
feedy nájdu v zozname feedov podľa `mid`. Odkaz je `aw_deep_link`, ak nesie náš
publisher ID, inak `https://www.awin1.com/cread.php?awinmid=…&awinaffid=…&ued=…`;
`/go` doň pridá `clickref=<click_id>`.

**Mapovanie stĺpcov treba overiť na skutočnom feede.** Dátum, miesto a mesto
nesie každý obchodník inak (často `custom_1`…`custom_9`). Záznam bez dátumu sa
preskočí a súhrn povie prečo. Vlastné mapovanie sa dá len v JSON tvare:

```bash
node scripts/sync-external/index.ts --provider=awin:eventim_de --dry-run --limit=5
AWIN_MERCHANTS=[{"slug":"eventim_de","mid":"11388","feeds":["12345"],"label":"Eventim DE",
  "fields":{"start_at":"custom_1","city":"custom_3","venue_name":"custom_2"}}]
```

Časy bez zóny sa čítajú v `AWIN_FEED_TIMEZONE` (default `Europe/Berlin`).

## Tiqets a GetYourGuide

Bez API kľúča ukazujú len odkaz (resp. widget GYG po súhlase s cookies) na
vyhľadávanie v meste, cez `/go/<provider>/hladaj?q=<mesto>`. S kľúčom sa
importujú zážitky pre `TIQETS_CITIES` / `GYG_CITIES` (default Vienna, Prague,
Budapest, Krakow). **Import je napísaný podľa verejnej dokumentácie, ostrým
kľúčom neoverený** — prvý beh pusti s `--dry-run`.

## StubHub, Classictic, tickadoo

Len odkazy. StubHub sa ukáže výhradne pri vypredanom podujatí Ticketmastera
(nikdy pri Eventime) s upozornením, že ide o sekundárny trh. Classictic
a tickadoo potrebujú šablónu odkazu z partnerského dashboardu
(`{url}`, `{id}`, `{clickid}`); bez nej sú vypnutí.

## Cron

```
15 */6 * * * /opt/maxiticket/app/scripts/sync-external/cron.sh
```

Každých 6 hodín (00:15, 06:15, 12:15, 18:15) — mimo :00, kde beží väčšina úloh.
`cron.sh` drží `flock`, takže dva behy naraz nepôjdu. Log:
`EXTERNAL_SYNC_LOG_DIR`, inak `/var/log/external-sync/` (ak sa doň dá písať),
inak `/opt/maxiticket/logs/external-sync/`. Rotácia: `logrotate.conf` (skopíruje
root do `/etc/logrotate.d/external-sync`).

**Pri builde cron pozastav**, rovnako ako OM sync. Build berie väčšinu pamäte
a worker by mu ju bral; zároveň počas výmeny `.output` nemá čo bežať nič, čo
číta zdrojáky z repa. Postup:

```bash
crontab -l > /tmp/crontab.bak
crontab -l | sed 's|^\(.*sync-external/cron.sh.*\)$|#PAUZA \1|' | crontab -
# … build a pm2 restart …
crontab /tmp/crontab.bak
```
