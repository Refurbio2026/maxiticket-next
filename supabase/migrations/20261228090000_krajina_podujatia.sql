-- Krajina podujatia a miesta konania (ET-160).
--
-- eticketo.eu zobrazuje v katalógu len podujatia zo Slovenska a Česka,
-- eticketo.com všetky (vrátane zahraničných, napr. Austrália). Krajina je
-- ISO 3166-1 alpha-2 kód veľkými písmenami. Všetky doterajšie podujatia
-- a miesta sú na Slovensku (overené 28. 12. 2026: 163 podujatí, mestá SK,
-- mena EUR), preto predvolená hodnota 'SK'.
alter table public.venues
  add column if not exists country text not null default 'SK';
alter table public.events
  add column if not exists country text not null default 'SK';

alter table public.venues
  drop constraint if exists venues_country_iso2;
alter table public.venues
  add constraint venues_country_iso2 check (country ~ '^[A-Z]{2}$');
alter table public.events
  drop constraint if exists events_country_iso2;
alter table public.events
  add constraint events_country_iso2 check (country ~ '^[A-Z]{2}$');

create index if not exists events_country_idx on public.events (country);

-- anon má na events len stĺpcový grant (bez scanner_token) — nový stĺpec
-- treba povoliť výslovne, inak by verejné dotazy s country spadli na 42501.
grant select (country) on public.events to anon;
