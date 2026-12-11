# Sync zahraničných podujatí (affiliate)

Sťahuje podujatia od affiliate partnerov do tabuľky `external_events`, z ktorej
čerpá verejná sekcia `/zahranicie`. Vlastné podujatia (`events`) sa tu
nepoužívajú ani nemenia.

- Provideri: `src/lib/affiliate/` (rovnaký kód používa aj web)
- Schéma: `supabase/migrations/20261211130000_external_events_affiliate.sql`

| Provider       | Zdroj                    | Import do DB | Kľúče                                                                                      |
| -------------- | ------------------------ | ------------ | ------------------------------------------------------------------------------------------ |
| `ticketmaster` | Discovery API v2         | áno          | `TICKETMASTER_API_KEY`                                                                     |
| `eventim`      | AWIN datafeed (gzip CSV) | áno          | `AWIN_PUBLISHER_ID`, `AWIN_FEED_API_KEY`, `EVENTIM_AWIN_FEED_IDS` alebo `EVENTIM_AWIN_MID` |
| `ticketio`     | AWIN datafeed            | áno          | `AWIN_*` + `TICKETIO_AWIN_MID` (alebo `TICKETIO_AWIN_FEED_IDS`)                            |
| `tiqets`/`gyg` | len odkaz a widget       | nie          | `TIQETS_PARTNER_ID`, `GYG_PARTNER_ID`                                                      |
| `stubhub`      | TODO, kostra             | nie          | —                                                                                          |

**Bez kľúčov sa provider ticho preskočí.** Celé napojenie má hlavný vypínač
`EXTERNAL_EVENTS_ENABLED` (default vypnuté) — kým nie je `true`, worker nič
nesťahuje a web sekciu neukazuje. Premenné sú opísané v `.env.example` v koreni
repa; patria do `/opt/maxiticket/.env` (alebo `scripts/sync-external/.env`).

## Spustenie

Node 22.18+ spúšťa TypeScript priamo, build netreba.

```bash
node scripts/sync-external/index.ts                          # všetci zapnutí
node scripts/sync-external/index.ts --provider=ticketmaster  # jeden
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
- `EXTERNAL_EVENTS_MAX_ROWS` (default 50 000) — nad stropom sa existujúce
  záznamy ďalej aktualizujú, nové sa nepridajú (prednosť majú najbližšie).
- Ukladá sa len okno od dnes do `EXTERNAL_EVENTS_DAYS_AHEAD` (default 180) dní.
- `raw` je orezaný výber na ladenie (~2 kB, v DB stráži check 4 kB).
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

## AWIN (Eventim, ticket.io)

Feed sa sťahuje a parsuje prúdom (gzip → text → CSV po kúskoch), do pamäte sa
nenačíta celý. Feedy sa berú z `*_AWIN_FEED_IDS`, inak sa nájdu v zozname feedov
podľa `*_AWIN_MID`. Odkaz je `aw_deep_link`, ak nesie náš publisher ID, inak sa
zloží `https://www.awin1.com/cread.php?awinmid=…&awinaffid=…&ued=…`.

**Mapovanie stĺpcov treba overiť na skutočnom feede.** Štandardné stĺpce AWIN
sú známe, ale dátum, miesto a mesto nesie každý obchodník inak (často
`custom_1`…`custom_9`). Záznam bez rozpoznaného dátumu sa preskočí a worker to
v logu povie. Po schválení účtu:

```bash
node scripts/sync-external/index.ts --provider=eventim --dry-run --limit=5
# keď hlási „žiadny záznam nemá rozpoznaný dátum", pozri hlavičku feedu a nastav napr.
EVENTIM_AWIN_FIELD_MAP={"start_at":"custom_1","city":"custom_3","venue_name":"custom_2"}
```

Polia mapovania: `external_id, title, description, start_at, end_at, venue_name,
city, country_code, image_url, price, price_max, currency, category, deep_link,
merchant_deep_link, lat, lng`. Časy bez zóny sa čítajú v `AWIN_FEED_TIMEZONE`
(default `Europe/Berlin`). Voliteľne `AWIN_FEED_COLUMNS` = zoznam stĺpcov pre
URL feedu (bez neho AWIN vráti predvolené).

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
