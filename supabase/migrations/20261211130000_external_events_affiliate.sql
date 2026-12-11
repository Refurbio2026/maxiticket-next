-- Zahraničné podujatia z affiliate partnerov (Ticketmaster, Eventim, ticket.io)
-- a kliky na odkazy k nim.
--
-- Úplne oddelené od vlastných `events`: nič z predaja, vyúčtovania ani
-- katalógu na tieto tabuľky nesiaha. Plní ich worker `scripts/sync-external/`
-- (service role), číta verejná sekcia /zahranicie.
--
-- Disk Supabase má 8 GB a pri OM syncu sa raz zaplnil — preto:
--   - worker ukladá len podujatia od dnes do +180 dní,
--   - `raw` je orezaný výber (do ~2 kB) a stráži ho check nižšie,
--   - strop počtu riadkov a veľkosti DB kontroluje worker pred zápisom,
--   - skončené podujatia worker maže pri každom behu.

create table public.external_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('ticketmaster', 'eventim', 'ticketio', 'tiqets', 'gyg', 'stubhub')),
  external_id text not null check (length(external_id) between 1 and 200),
  title text not null check (length(title) between 1 and 300),
  description text check (description is null or length(description) <= 2100),
  start_at timestamptz not null,
  end_at timestamptz,
  timezone text,
  venue_name text,
  city text,
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  lat double precision,
  lng double precision,
  image_url text check (image_url is null or image_url ~ '^https?://'),
  price_min numeric(10, 2),
  price_max numeric(10, 2),
  currency char(3),
  category text,
  -- Odkaz na kúpu už s affiliate sledovaním. Klient ho nevidí priamo — ide sa
  -- cez /go/<provider>/<id>, ktorá klik zapíše a presmeruje.
  url text not null check (url ~ '^https?://'),
  raw jsonb not null default '{}'::jsonb check (pg_column_size(raw) <= 4096),
  updated_at timestamptz not null default now(),
  -- Kedy worker záznam naposledy videl vo zdroji. Čo zo zdroja zmizne
  -- (zrušené, vypredané a stiahnuté), worker po pár dňoch zmaže.
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);

create index external_events_start_at_idx on public.external_events (start_at);
create index external_events_country_idx on public.external_events (country_code, start_at);
create index external_events_city_idx on public.external_events (lower(city), start_at);
create index external_events_provider_synced_idx on public.external_events (provider, synced_at);

alter table public.external_events enable row level security;

-- Verejné čítanie. Stĺpcový grant zámerne vynecháva `raw` (ladiace dáta
-- zdroja) a `url` (sledovaný odkaz sa vydáva len cez /go, aby sa klik zapísal).
create policy external_events_public_read on public.external_events
  for select to anon, authenticated using (true);

revoke all on public.external_events from anon, authenticated;
grant select (
  id, provider, external_id, title, description, start_at, end_at, timezone,
  venue_name, city, country_code, lat, lng, image_url, price_min, price_max,
  currency, category, updated_at
) on public.external_events to anon, authenticated;


-- Kliky na affiliate odkazy. Bez IP a bez osobných údajov: len hash
-- user-agenta (na odfiltrovanie robotov a opakovaných klikov) a doména
-- odkazujúcej stránky.
create table public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id uuid references public.external_events (id) on delete set null,
  created_at timestamptz not null default now(),
  referrer text check (referrer is null or length(referrer) <= 300),
  user_agent_hash text check (user_agent_hash is null or length(user_agent_hash) = 64)
);

create index affiliate_clicks_created_idx on public.affiliate_clicks (created_at);
create index affiliate_clicks_provider_idx on public.affiliate_clicks (provider, created_at);

-- RLS bez politík: zapisuje len server (service role) v /go route, čítať
-- bude admin cez server funkciu.
alter table public.affiliate_clicks enable row level security;
revoke all on public.affiliate_clicks from anon, authenticated;
