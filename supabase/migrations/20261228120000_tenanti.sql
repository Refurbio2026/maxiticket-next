-- Whitelabel, fáza 1 (prvá časť): register tenantov.
--
-- Len nové tabuľky. Existujúce tabuľky sa tu NEMENIA (tenant_id na podujatiach,
-- objednávkach atď. príde v ďalšej migrácii fázy 1), takže dnešný kód beží
-- bez zmeny. Tenant založený v admine sa na svojej doméne začne obsluhovať až
-- vo fáze 2 (resolveTenant podľa Host).
--
-- Rozhodnutia z auditu (docs/whitelabel-audit.md, 17. 12. 2026):
--   1. uuid + unikátny slug, eTicketo má slug 'eticketo';
--   4. subdomény organizátorov ostávajú len pod eTicketom a slugy tenantov
--      sa s nimi nesmú prekrývať (stráž v oboch smeroch nižšie);
--   5. peniaze prijíma a fakturuje tenant vlastnou bránou — prístupy sem
--      nepatria, prídu do šifrovaných integration_credentials vo fáze 4.
--
-- Prístup: RLS zapnuté bez politík, anon ani authenticated nič. Číta a píše
-- výhradne server (service role) cez tenanty.functions.ts s kontrolou admina.
-- Rollback: supabase/migrations/rollback/20261228120000_tenanti.down.sql

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  nazov text not null check (length(btrim(nazov)) between 2 and 120),
  stav text not null default 'navrh'
    check (stav in ('navrh', 'aktivny', 'pozastaveny')),
  whitelabel_ziadost_id uuid references public.whitelabel_ziadosti(id) on delete set null,
  poznamka text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenants_slug_tvar check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$')
);
create unique index if not exists tenants_slug_unique on public.tenants (lower(slug));

create table if not exists public.tenant_domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  domena text not null,
  primarna boolean not null default false,
  overena_at timestamptz,
  created_at timestamptz not null default now(),
  constraint tenant_domains_tvar check (
    domena = lower(domena)
    and domena ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$'
  )
);
create unique index if not exists tenant_domains_domena_unique on public.tenant_domains (domena);
-- Najviac jedna primárna doména na tenanta.
create unique index if not exists tenant_domains_primarna_unique
  on public.tenant_domains (tenant_id) where primarna;
create index if not exists tenant_domains_tenant_idx on public.tenant_domains (tenant_id);

create table if not exists public.tenant_settings (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  nazov_znacky text,
  logo_url text,
  farba_primarna text check (farba_primarna is null or farba_primarna ~ '^#[0-9a-fA-F]{6}$'),
  farba_akcent text check (farba_akcent is null or farba_akcent ~ '^#[0-9a-fA-F]{6}$'),
  email_odosielatel text,
  email_podpora text,
  predvoleny_jazyk text not null default 'sk' check (predvoleny_jazyk in ('sk', 'en', 'de', 'hu')),
  mena text not null default 'EUR' check (mena ~ '^[A-Z]{3}$'),
  -- Feature flagy (fáza 5); affiliate je len pre eTicketo.
  funkcie jsonb not null default '{}'::jsonb,
  -- Fakturačné údaje prevádzkovateľa (firma, IČO, DIČ, adresa) — nie prístupy.
  fakturacne_udaje jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rola text not null default 'admin' check (rola in ('admin', 'spravca')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index if not exists tenant_members_user_idx on public.tenant_members (user_id);

-- updated_at
drop trigger if exists tenants_updated_at on public.tenants;
create trigger tenants_updated_at before update on public.tenants
  for each row execute function public.update_updated_at_column();
drop trigger if exists tenant_settings_updated_at on public.tenant_settings;
create trigger tenant_settings_updated_at before update on public.tenant_settings
  for each row execute function public.update_updated_at_column();

-- Stráž: slug tenanta ≠ subdoména organizátora (a naopak).
create or replace function public.tenant_slug_strazca()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.profiles p where lower(p.subdomain) = lower(new.slug)) then
    raise exception 'TENANT_SLUG_OBSADENY: slug % už používa organizátor ako subdoménu', new.slug
      using errcode = '23505';
  end if;
  return new;
end;
$$;
drop trigger if exists tenants_slug_strazca on public.tenants;
create trigger tenants_slug_strazca before insert or update of slug on public.tenants
  for each row execute function public.tenant_slug_strazca();

create or replace function public.profil_subdomena_vs_tenant()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.subdomain is not null
     and exists (select 1 from public.tenants t where lower(t.slug) = lower(new.subdomain)) then
    raise exception 'SUBDOMENA_JE_TENANT: subdoména % je slug tenanta', new.subdomain
      using errcode = '23505';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_subdomena_vs_tenant on public.profiles;
create trigger profiles_subdomena_vs_tenant before insert or update of subdomain on public.profiles
  for each row execute function public.profil_subdomena_vs_tenant();

-- Prístup len pre service role.
alter table public.tenants enable row level security;
alter table public.tenant_domains enable row level security;
alter table public.tenant_settings enable row level security;
alter table public.tenant_members enable row level security;
revoke all on public.tenants, public.tenant_domains, public.tenant_settings, public.tenant_members
  from anon, authenticated;
grant all on public.tenants, public.tenant_domains, public.tenant_settings, public.tenant_members
  to service_role;
revoke all on function public.tenant_slug_strazca() from public, anon, authenticated;
revoke all on function public.profil_subdomena_vs_tenant() from public, anon, authenticated;

-- Tenant eTicketo (prevádzkovateľ platformy) a jeho domény.
insert into public.tenants (slug, nazov, stav, poznamka)
values ('eticketo', 'eTicketo', 'aktivny', 'Prevádzkovateľ platformy; jediný tenant so záložnými prístupmi z .env.')
on conflict do nothing;

insert into public.tenant_settings (tenant_id, nazov_znacky, predvoleny_jazyk, mena, funkcie)
select id, 'eTicketo', 'sk', 'EUR', '{"affiliate": true}'::jsonb
from public.tenants where slug = 'eticketo'
on conflict (tenant_id) do nothing;

insert into public.tenant_domains (tenant_id, domena, primarna, overena_at)
select t.id, d.domena, d.domena = 'eticketo.eu', now()
from public.tenants t
cross join (values ('eticketo.eu'), ('www.eticketo.eu'), ('eticketo.com'), ('www.eticketo.com')) as d(domena)
where t.slug = 'eticketo'
on conflict (domena) do nothing;
