-- Automatizovaný marketing: štyri e-mailové pravidlá, LEN pre ľudí so súhlasom.
--
-- Súhlas = potvrdený odber newslettera (`newsletter_subscribers.confirmed_at`,
-- `unsubscribed_at is null`). `orders.marketing_consent` je súhlas s reklamnými
-- cookies, NIE s e-mailmi — na posielanie sa nepoužíva.
--
-- Pravidlá (`marketing_automacie`) sú predvolene vypnuté; zapína ich admin.
-- Každý odoslaný e-mail má riadok v `marketing_odoslane`:
--   - `kluc` drží jedinečnosť (rovnaký e-mail k rovnakej veci len raz),
--   - z neho sa počíta strop 2 marketingové e-maily na adresu za 7 dní,
--   - `token` je v odkaze (/api/public/marketing/klik) a zapíše `kliknute_at`.
-- Nákupy z e-mailu sa počítajú z `orders.utm_campaign = 'auto_<pravidlo>'`.
--
-- Prístup výhradne cez service role (RLS bez politík).

create table if not exists public.marketing_automacie (
  pravidlo text primary key
    check (pravidlo in ('nedokonceny_nakup', 'po_podujati', 'nove_podujatia', 'slaby_predaj')),
  zapnute boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.marketing_automacie (pravidlo) values
  ('nedokonceny_nakup'), ('po_podujati'), ('nove_podujatia'), ('slaby_predaj')
on conflict (pravidlo) do nothing;

create table if not exists public.marketing_odoslane (
  id uuid primary key default gen_random_uuid(),
  pravidlo text not null references public.marketing_automacie (pravidlo),
  email text not null,
  kluc text not null,
  event_id uuid references public.events (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  token text not null unique,
  stav text not null default 'ok' check (stav in ('ok', 'error')),
  chyba text,
  odoslane_at timestamptz not null default now(),
  kliknute_at timestamptz
);

create unique index if not exists marketing_odoslane_jedinecne
  on public.marketing_odoslane (pravidlo, lower(email), kluc);
create index if not exists marketing_odoslane_email_cas
  on public.marketing_odoslane (lower(email), odoslane_at desc);
create index if not exists marketing_odoslane_pravidlo_cas
  on public.marketing_odoslane (pravidlo, odoslane_at desc);

alter table public.marketing_automacie enable row level security;
alter table public.marketing_odoslane enable row level security;
revoke all on public.marketing_automacie, public.marketing_odoslane from anon, authenticated;

-- Týždenný súhrn: podujatie sa do súhrnu dostane raz. V pondelok sa zaradia
-- všetky zverejnené budúce podujatia, ktoré v súhrne ešte neboli, a celý týždeň
-- (aj keď posielanie trvá viac behov cronu) sa posiela ten istý zoznam.
create table if not exists public.marketing_suhrn (
  event_id uuid primary key references public.events (id) on delete cascade,
  tyzden text not null,
  zaradene_at timestamptz not null default now()
);
create index if not exists marketing_suhrn_tyzden on public.marketing_suhrn (tyzden);
alter table public.marketing_suhrn enable row level security;
revoke all on public.marketing_suhrn from anon, authenticated;
