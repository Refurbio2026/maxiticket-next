-- Meta katalóg: štítky pre produktové skupiny (Product Sets) podľa žánru,
-- kraja a krajiny.
--
-- - events.genre    — žáner podujatia (voľný text, ako pri účinkujúcich),
-- - venues.region   — kraj / región miesta konania,
-- - venues.country  — krajina miesta konania.
-- Kraj a krajina sa jednorazovo doplnia zo súradníc miesta
-- (scripts/geo/kraj-zo-suradnic.mjs, OpenStreetMap) a dajú sa opraviť v admine.
-- Prázdne = nezistené; nič sa nedomýšľa.

alter table public.events add column if not exists genre text;
alter table public.venues add column if not exists region text;
alter table public.venues add column if not exists country text;

-- anon má na events len stĺpcový grant (bez scanner_token), verejný katalóg
-- vypisuje stĺpce menovite — nový stĺpec mu treba povoliť zvlášť.
grant select (genre) on public.events to anon;
