-- Funkcie z porovnania so svetovými systémami (27. 12. 2026):
-- mena podujatia, permanentky, burza vstupeniek a verejné API s webhookmi.

-- 1) Mena podujatia. Objednávky menu už majú (orders.currency); odteraz ju
--    berú z podujatia. Len meny, ktoré vedia naše brány (ComGate, GP webpay).
alter table public.events
  add column if not exists currency text not null default 'EUR';
alter table public.events
  drop constraint if exists events_currency_check;
alter table public.events
  add constraint events_currency_check check (currency in ('EUR', 'CZK'));

-- 2) Permanentky: vstupenky podujatia s permanentka = true platia na každé
--    podujatie z tej istej skupiny (events.group_id), na každý termín raz.
alter table public.events
  add column if not exists permanentka boolean not null default false;

-- 3) Burza vstupeniek za nominálnu cenu. Kupujúci platí bežnou objednávkou
--    s channel = 'burza'; po zaplatení dostane novú vstupenku a predávajúcemu
--    sa pôvodná vstupenka zneplatní a vrátia peniaze.
alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders
  add constraint orders_channel_check check (channel = any (array['web'::text, 'pos'::text, 'burza'::text]));

create table if not exists public.burza_ponuky (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  event_date_id uuid not null references public.event_dates(id) on delete cascade,
  ticket_type_id uuid references public.ticket_types(id) on delete set null,
  seat_id text,
  label text not null,
  cena numeric(10, 2) not null check (cena >= 0),
  mena text not null default 'EUR',
  stav text not null default 'offered' check (stav in ('offered', 'reserved', 'sold', 'withdrawn')),
  rezervovane_do timestamptz,
  kupujuca_objednavka uuid references public.orders(id) on delete set null,
  predavajuci_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  sold_at timestamptz,
  refund_chyba text
);
-- Jedna živá ponuka na vstupenku (predaná sa znova ponúknuť nedá — je zneplatnená).
create unique index if not exists burza_ponuky_ticket_aktivna
  on public.burza_ponuky (ticket_id) where stav in ('offered', 'reserved', 'sold');
create index if not exists burza_ponuky_termin on public.burza_ponuky (event_date_id, stav);
create unique index if not exists burza_ponuky_kupujuca
  on public.burza_ponuky (kupujuca_objednavka) where kupujuca_objednavka is not null;
alter table public.burza_ponuky enable row level security;
-- Bez politík: číta a zapisuje len server (service role).

-- 4) Verejné API pre organizátorov: kľúče (v DB len SHA-256) a webhooky.
create table if not exists public.api_kluce (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete cascade,
  nazov text not null,
  prefix text not null,
  hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists api_kluce_organizer on public.api_kluce (organizer_id);
alter table public.api_kluce enable row level security;

create table if not exists public.webhooky (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (url like 'https://%'),
  tajomstvo text not null,
  aktivny boolean not null default true,
  created_at timestamptz not null default now(),
  posledne_odoslanie timestamptz,
  posledny_stav int,
  posledna_chyba text
);
create index if not exists webhooky_organizer on public.webhooky (organizer_id);
alter table public.webhooky enable row level security;

revoke all on public.burza_ponuky, public.api_kluce, public.webhooky from anon, authenticated;

-- 5) Kontrola kapacity nepočíta predaj z burzy.
create or replace function public.assert_order_capacity(p_order_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_order   record;
  v_skupina record;
  v_kapacita int;
  v_obsadene int;
begin
  select o.id, o.event_id, o.event_date_id, o.created_at
    into v_order
    from public.orders o
   where o.id = p_order_id;
  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  -- Zámok, ktorý súbežné kontroly toho istého termínu zoradí za sebou.
  perform 1 from public.event_dates where id = v_order.event_date_id for update;

  for v_skupina in
    select i.ticket_type_id, sum(i.quantity)::int as ziadane
      from public.order_items i
     where i.order_id = p_order_id
       -- Sedadlá bez typu si kapacitu strážia samy (seat_inventory). Sedadlo
       -- s typom (ZŤP, dôchodca…) však míňa aj počet kusov toho typu —
       -- inak by organizátor nevedel obmedziť, koľko zľavnených miest predá.
       and (i.seat_id is null or i.ticket_type_id is not null)
     group by i.ticket_type_id
  loop
    if v_skupina.ticket_type_id is not null then
      select coalesce(tt.quantity, 0) into v_kapacita
        from public.ticket_types tt
       where tt.id = v_skupina.ticket_type_id;
    else
      select coalesce(d.total_tickets, e.total_tickets, 0) into v_kapacita
        from public.event_dates d
        join public.events e on e.id = d.event_id
       where d.id = v_order.event_date_id;
    end if;

    if coalesce(v_kapacita, 0) <= 0 then
      continue;
    end if;

    -- Rátajú sa skoršie objednávky (tie majú prednosť) a k nim neskoršie,
    -- ktoré kontrolu už prešli — tie sa predať smú a nesmú sa prehliadnuť.
    select coalesce(sum(i.quantity), 0)::int into v_obsadene
      from public.order_items i
      join public.orders o on o.id = i.order_id
     where o.event_date_id = v_order.event_date_id
       and o.status in ('pending'::order_status,
                        'awaiting_payment'::order_status,
                        'paid'::order_status)
       and (i.seat_id is null or i.ticket_type_id is not null)
       and i.ticket_type_id is not distinct from v_skupina.ticket_type_id
       -- Predaj z burzy nahrádza už predanú vstupenku, kapacitu nemíňa.
       and o.channel <> 'burza'
       and (o.created_at < v_order.created_at
            or (o.created_at = v_order.created_at and o.id <= v_order.id)
            or o.capacity_confirmed_at is not null);

    if v_obsadene > v_kapacita then
      raise exception 'CAPACITY_EXCEEDED:%',
        greatest(0, v_kapacita - (v_obsadene - v_skupina.ziadane))
        using errcode = 'P0001';
    end if;
  end loop;

  update public.orders set capacity_confirmed_at = now() where id = p_order_id;
end;
$function$;
