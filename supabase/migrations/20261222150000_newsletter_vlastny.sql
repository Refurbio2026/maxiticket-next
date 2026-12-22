-- Vlastné rozosielanie newslettera (bez Breva).
--
-- Kampaň napíše admin v Marketing → Newsletter. Pri spustení sa zoznam
-- adresátov zmrazí do `newsletter_odoslane` (len potvrdení a neodhlásení
-- odberatelia) a cron ich rozposiela po dávkach. Riadok adresáta sa prepne
-- na „odoslaný“ podmieneným UPDATE ešte PRED odoslaním — súbežný beh ani
-- opakovanie ten istý e-mail neodošle dvakrát.

create table if not exists public.newsletter_kampane (
  id uuid primary key default gen_random_uuid(),
  nazov text not null check (char_length(nazov) between 1 and 200),
  predmet text not null check (char_length(predmet) between 1 and 200),
  nahlad text check (nahlad is null or char_length(nahlad) <= 200),
  obsah text not null default '' check (char_length(obsah) <= 20000),
  podujatia uuid[] not null default '{}',
  tlacidlo_text text check (tlacidlo_text is null or char_length(tlacidlo_text) <= 60),
  tlacidlo_url text check (tlacidlo_url is null or char_length(tlacidlo_url) <= 500),
  stav text not null default 'koncept'
    check (stav in ('koncept', 'odosiela', 'odoslana', 'zrusena')),
  spustene_at timestamptz,
  dokoncene_at timestamptz,
  prijemcov integer not null default 0,
  odoslanych integer not null default 0,
  chyb integer not null default 0,
  vytvoril uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.newsletter_odoslane (
  id uuid primary key default gen_random_uuid(),
  kampan_id uuid not null references public.newsletter_kampane (id) on delete cascade,
  email text not null,
  meno text,
  stav text not null default 'caka'
    check (stav in ('caka', 'odoslany', 'chyba', 'preskoceny')),
  chyba text,
  odoslane_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists newsletter_odoslane_unikat
  on public.newsletter_odoslane (kampan_id, lower(email));
create index if not exists newsletter_odoslane_caka
  on public.newsletter_odoslane (kampan_id) where stav = 'caka';

drop trigger if exists newsletter_kampane_updated_at on public.newsletter_kampane;
create trigger newsletter_kampane_updated_at before update on public.newsletter_kampane
  for each row execute function public.update_updated_at_column();

alter table public.newsletter_kampane enable row level security;
alter table public.newsletter_odoslane enable row level security;
revoke all on public.newsletter_kampane, public.newsletter_odoslane from anon;

drop policy if exists newsletter_kampane_admin on public.newsletter_kampane;
create policy newsletter_kampane_admin on public.newsletter_kampane for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
drop policy if exists newsletter_odoslane_admin on public.newsletter_odoslane;
create policy newsletter_odoslane_admin on public.newsletter_odoslane for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
