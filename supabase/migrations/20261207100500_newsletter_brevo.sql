-- Odberatelia newslettera a ich súhlas; prenos do Breva.
--
-- Súhlas sa dáva vedome — zaškrtávacie pole pri nákupe je predvolene
-- PRÁZDNE. Kúpa vstupenky sama o sebe nie je súhlas s marketingom
-- (GDPR čl. 7, zákon č. 452/2021 Z. z. § 116). Preto sa ukladá:
--   • kedy a odkiaľ súhlas prišiel (`consent_at`, `source`, `source_order_id`),
--   • presné znenie, ktoré človek videl (`consent_text`) — na preukázanie,
--   • odvolanie (`unsubscribed_at`); riadok sa nemaže, aby bolo vidieť, že
--     súhlas bol odvolaný a nesmie sa „obnoviť" ďalším importom.
--
-- Brevo je cieľ, nie zdroj pravdy: synchronizácia (cron) pošle nových
-- a zmenených, odhlásenie z e-mailu Breva príde späť webhookom.

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text,
  last_name text,
  consent_at timestamptz not null default now(),
  consent_text text not null,
  source text not null default 'checkout' check (source in ('checkout', 'web', 'import')),
  source_order_id uuid references public.orders (id) on delete set null,
  unsubscribed_at timestamptz,
  -- Treba poslať do Breva. Príznak namiesto porovnania časov: trigger
  -- posúva updated_at aj pri zápise výsledku synchronizácie, takže
  -- „updated_at > brevo_synced_at" by bolo pravda navždy.
  brevo_dirty boolean not null default true,
  brevo_synced_at timestamptz,
  brevo_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists newsletter_subscribers_email_unique
  on public.newsletter_subscribers (lower(email));

create index if not exists newsletter_subscribers_dirty_idx
  on public.newsletter_subscribers (updated_at) where brevo_dirty;

drop trigger if exists trg_newsletter_subscribers_updated_at on public.newsletter_subscribers;
create trigger trg_newsletter_subscribers_updated_at
  before update on public.newsletter_subscribers
  for each row execute function public.update_updated_at_column();

alter table public.newsletter_subscribers enable row level security;
-- Kontakty číta a zapisuje len server; admin cez serverové funkcie.
revoke all on public.newsletter_subscribers from anon, authenticated;

alter table public.orders
  add column if not exists newsletter_consent boolean;

-- Segmenty pre Brevo: čo kontakt kupoval. Jeden riadok na e-mail, aby sa
-- nenarazilo na limit 1000 riadkov PostgREST-u.
create or replace function public.newsletter_segmenty(p_emails text[])
returns table (
  email text,
  nakupy integer,
  posledny_nakup date,
  kategorie text,
  mesta text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    lower(o.customer_email),
    count(distinct o.id)::integer,
    max((coalesce(o.paid_at, o.created_at) at time zone 'Europe/Bratislava')::date),
    string_agg(distinct nullif(e.category, ''), ', '),
    string_agg(distinct nullif(e.city, ''), ', ')
  from public.orders o
  join public.events e on e.id = o.event_id
  where lower(o.customer_email) = any (p_emails)
    and o.status = 'paid'
  group by lower(o.customer_email);
$$;

revoke all on function public.newsletter_segmenty(text[]) from public, anon, authenticated;
grant execute on function public.newsletter_segmenty(text[]) to service_role;
