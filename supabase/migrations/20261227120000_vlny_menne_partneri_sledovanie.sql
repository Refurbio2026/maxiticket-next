-- Dynamická cena (vlny podľa predaja), menné vstupenky, partneri predaja
-- (vlastný affiliate program) a sledovanie organizátora.

-- 1) Vlny podľa predaja: typy s poradím sa predávajú postupne, vždy prvý
--    nevypredaný v rámci termínu (pravidlo je v cenove-vlny.ts / vlny-predaja.server.ts).
alter table public.ticket_types
  add column if not exists poradie_vlny smallint
    check (poradie_vlny is null or poradie_vlny between 1 and 99);

-- 2) Menné vstupenky
alter table public.events
  add column if not exists menne_vstupenky boolean not null default false;
alter table public.order_items
  add column if not exists mena_drzitelov text[];
alter table public.tickets
  add column if not exists holder_name text
    check (holder_name is null or char_length(holder_name) between 2 and 120);

-- issue_tickets zapisuje aj meno držiteľa (zvyšok bez zmeny: zámok na objednávke,
-- kontrola aj zápis v jednej transakcii).
create or replace function public.issue_tickets(p_order_id uuid, p_tickets jsonb)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_pocet int;
begin
  perform 1 from public.orders where id = p_order_id for update;

  if exists (select 1 from public.tickets where order_id = p_order_id) then
    return 0;
  end if;

  insert into public.tickets (id, order_id, event_id, event_date_id, seat_id, seat_label, qr_code, qr_token, holder_name)
  select (t->>'id')::uuid,
         p_order_id,
         (t->>'event_id')::uuid,
         (t->>'event_date_id')::uuid,
         nullif(t->>'seat_id', ''),
         t->>'seat_label',
         t->>'qr_code',
         t->>'qr_token',
         nullif(btrim(t->>'holder_name'), '')
    from jsonb_array_elements(p_tickets) as t;

  get diagnostics v_pocet = row_count;
  return v_pocet;
end $function$;
revoke all on function public.issue_tickets(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.issue_tickets(uuid, jsonb) to service_role;

-- 3) Partneri predaja: predaj sa meria z orders.utm_campaign = 'p_<kód>'.
create table if not exists public.partneri_predaja (
  id uuid primary key default gen_random_uuid(),
  kod text not null check (kod ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  nazov text not null,
  email text,
  kontakt text,
  provizia_pct numeric(5,2) not null default 5 check (provizia_pct between 0 and 50),
  aktivny boolean not null default true,
  poznamka text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists partneri_predaja_kod_uq on public.partneri_predaja (kod);
create index if not exists orders_partner_idx on public.orders (utm_campaign)
  where utm_source = 'partner';
alter table public.partneri_predaja enable row level security;
revoke all on public.partneri_predaja from anon, authenticated;

-- 4) Sledovanie organizátora (double opt-in).
create table if not exists public.sledovania_organizatorov (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  suhlas_text text not null,
  confirm_sent_at timestamptz,
  potvrdene_at timestamptz,
  odhlasene_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists sledovania_org_email_uq
  on public.sledovania_organizatorov (organizer_id, email);
create index if not exists sledovania_aktivne_idx
  on public.sledovania_organizatorov (organizer_id)
  where potvrdene_at is not null and odhlasene_at is null;
alter table public.sledovania_organizatorov enable row level security;
revoke all on public.sledovania_organizatorov from anon, authenticated;

create table if not exists public.sledovania_odoslane (
  sledovanie_id uuid not null references public.sledovania_organizatorov(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  odoslane_at timestamptz not null default now(),
  primary key (sledovanie_id, event_id)
);
alter table public.sledovania_odoslane enable row level security;
revoke all on public.sledovania_odoslane from anon, authenticated;

alter table public.events
  add column if not exists sledujucim_oznamene_at timestamptz;
-- Existujúce podujatia sa neoznamujú — len tie, ktoré pribudnú po nasadení.
update public.events set sledujucim_oznamene_at = now() where sledujucim_oznamene_at is null;
