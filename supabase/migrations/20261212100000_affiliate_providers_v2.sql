-- Affiliate, druhá vlna: AWIN merchanti (awin:<slug>), StubHub, Tiqets,
-- GetYourGuide, Classictic, tickadoo; zážitky bez dátumu; deduplikácia
-- zoznamu; click_id na párovanie konverzií.
--
-- Nadväzuje na 20261211130000_external_events_affiliate.sql. Tabuľky sú
-- prázdne (sekcia je vypnutá, kým nie sú kľúče), takže zmena checku nič
-- neprepisuje.

-- 1) Provider ako text s regexom — AWIN merchanti pribúdajú konfiguráciou.
--    Rovnaký výraz je v kóde ako PROVIDER_REGEX (src/lib/affiliate/types.ts).
alter table public.external_events drop constraint if exists external_events_provider_check;
alter table public.external_events add constraint external_events_provider_check
  check (provider ~ '^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$');

-- 2) Deduplikácia na úrovni zobrazenia (normalizovaný názov + miesto + deň,
--    počíta worker — src/lib/affiliate/dedup.ts) a príznak vypredania
--    (jediný prípad, keď sa ponúkne sekundárny trh).
alter table public.external_events
  add column if not exists dedup_key text check (dedup_key is null or length(dedup_key) <= 300),
  add column if not exists sold_out boolean not null default false;
create index if not exists external_events_dedup_idx on public.external_events (dedup_key, start_at);

grant select (dedup_key, sold_out) on public.external_events to anon, authenticated;

-- 3) Zážitky a atrakcie (Tiqets, GetYourGuide, AWIN merchant typu experiences).
--    Bez pevného dátumu, preto oddelene od podujatí.
create table if not exists public.external_experiences (
  id uuid primary key default gen_random_uuid(),
  provider text not null
    check (provider ~ '^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$'),
  external_id text not null check (length(external_id) between 1 and 200),
  title text not null check (length(title) between 1 and 300),
  description text check (description is null or length(description) <= 1100),
  city text not null check (length(city) between 1 and 120),
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  price_from numeric(10, 2),
  currency char(3),
  rating numeric(3, 2) check (rating is null or rating between 0 and 5),
  url text not null check (url ~ '^https?://'),
  raw jsonb not null default '{}'::jsonb check (pg_column_size(raw) <= 4096),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);
create index if not exists external_experiences_city_idx
  on public.external_experiences (lower(city), provider);
create index if not exists external_experiences_provider_synced_idx
  on public.external_experiences (provider, synced_at);

alter table public.external_experiences enable row level security;
drop policy if exists external_experiences_public_read on public.external_experiences;
create policy external_experiences_public_read on public.external_experiences
  for select to anon, authenticated using (true);
-- Ako pri podujatiach: bez `raw` a bez `url` (odkaz ide cez /go so zápisom kliku).
revoke all on public.external_experiences from anon, authenticated;
grant select (
  id, provider, external_id, title, description, city, country_code, image_url,
  price_from, currency, rating, updated_at
) on public.external_experiences to anon, authenticated;

-- 4) Kliky: click_id (posiela sa partnerovi ako clickref / subid / pubref),
--    väzba na zážitok a kontrola providera.
alter table public.affiliate_clicks
  add column if not exists click_id text check (click_id is null or click_id ~ '^[a-f0-9]{32}$'),
  add column if not exists external_experience_id uuid
    references public.external_experiences (id) on delete set null;
alter table public.affiliate_clicks drop constraint if exists affiliate_clicks_provider_check;
alter table public.affiliate_clicks add constraint affiliate_clicks_provider_check
  check (provider ~ '^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$');
create unique index if not exists affiliate_clicks_click_id_key
  on public.affiliate_clicks (click_id) where click_id is not null;

-- 5) Zoznam podujatí s deduplikáciou. Musí to byť v databáze — keby sa
--    duplicity vyhadzovali až v Node, nesedelo by stránkovanie ani počet.
--    Z každej skupiny `dedup_key` ostane jeden záznam podľa `p_priorita`
--    (AFFILIATE_PROVIDER_PRIORITY); záznam bez kľúča je skupina sám pre seba.
create or replace function public.external_events_zoznam(
  p_od timestamptz,
  p_do timestamptz,
  p_krajina text,
  p_mesto text,
  p_kategoria text,
  p_provider text,
  p_priorita text[],
  p_limit int,
  p_offset int
)
returns table (
  id uuid,
  provider text,
  title text,
  start_at timestamptz,
  timezone text,
  venue_name text,
  city text,
  country_code text,
  image_url text,
  category text,
  sold_out boolean,
  total bigint
)
language sql
stable
set search_path = public
as $$
  with vyber as (
    select e.*
    from public.external_events e
    where e.start_at >= p_od
      and (p_do is null or e.start_at < p_do)
      and (p_krajina is null or e.country_code = p_krajina)
      and (p_mesto is null or lower(e.city) = lower(p_mesto))
      and (p_kategoria is null or e.category = p_kategoria)
      and (p_provider is null or e.provider = p_provider)
  ),
  jedinecne as (
    select distinct on (coalesce(v.dedup_key, v.id::text)) v.*
    from vyber v
    order by coalesce(v.dedup_key, v.id::text),
             coalesce(array_position(p_priorita, v.provider), 2147483647),
             v.provider,
             v.id
  )
  select j.id, j.provider, j.title, j.start_at, j.timezone, j.venue_name, j.city,
         j.country_code::text, j.image_url, j.category, j.sold_out,
         count(*) over () as total
  from jedinecne j
  order by j.start_at, j.id
  limit greatest(1, least(p_limit, 100))
  offset greatest(0, p_offset)
$$;

revoke all on function public.external_events_zoznam(timestamptz, timestamptz, text, text, text, text, text[], int, int)
  from public, anon, authenticated;
grant execute on function public.external_events_zoznam(timestamptz, timestamptz, text, text, text, text, text[], int, int)
  to service_role;
