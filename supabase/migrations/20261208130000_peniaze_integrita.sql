-- Audit 8. 12. 2026 — peniaze a integrita.

-- 1) Zámok refundu. Dva súbežné refundy tej istej objednávky (dvojklik,
--    ručný refund počas hromadného zrušenia) prešli kontrolou zostatku oba.
--    Server si zámok berie podmieneným UPDATE (refunds.server.ts).
alter table public.orders add column if not exists refund_lock_at timestamptz;

-- 2) Kapacita: potvrdená objednávka. assert_order_capacity rátala len
--    skoršie objednávky, a keďže položky sa zapisujú až po objednávke, dve
--    súbežné objednávky sa navzájom nevideli a predalo sa nad kapacitu.
--    Teraz sa rátajú aj neskoršie objednávky, ktoré kontrolou už prešli.
alter table public.orders add column if not exists capacity_confirmed_at timestamptz;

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
       and i.seat_id is null          -- sedadlá si kapacitu strážia samy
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
       and i.seat_id is null
       and i.ticket_type_id is not distinct from v_skupina.ticket_type_id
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

-- 3) Vypršaná objednávka vráti aj zostatok darčekového poukazu (ako
--    release_order_coupon). Predtým ostal poukaz po nezaplatenej objednávke
--    ochudobnený o uplatnenú sumu.
create or replace function public.expire_stale_orders()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ids uuid[];
begin
  with stale as (
    update public.orders
    set status = 'expired'::order_status
    where status in ('pending'::order_status, 'awaiting_payment'::order_status)
      and expires_at is not null
      and expires_at <= now()
    returning id
  )
  select coalesce(array_agg(id), '{}'::uuid[]) into v_ids from stale;

  if array_length(v_ids, 1) is null then
    delete from public.rate_limits where window_start < now() - interval '2 days';
    return 0;
  end if;

  update public.seat_inventory si
  set status = 'available'::seat_status, reserved_until = null, order_id = null
  where si.order_id = any (v_ids) and si.status <> 'sold'::seat_status;

  with removed as (
    delete from public.coupon_redemptions r
    where r.order_id = any (v_ids)
    returning r.coupon_id, r.discount_amount
  ),
  agg as (
    select coupon_id, count(*)::int as n, coalesce(sum(discount_amount), 0) as suma
      from removed group by coupon_id
  )
  update public.coupons c
  set used_count = greatest(0, c.used_count - agg.n),
      remaining_amount = case
        when c.remaining_amount is not null then c.remaining_amount + agg.suma
        else c.remaining_amount
      end
  from agg
  where c.id = agg.coupon_id;

  delete from public.rate_limits where window_start < now() - interval '2 days';

  return array_length(v_ids, 1);
end;
$function$;

-- 4) Unikátny index platieb bez podmienky. Čiastočný index (where
--    provider_payment_id is not null) sa nedá použiť v ON CONFLICT, takže
--    upsert platby z bankového prevodu (dokonciZPrevodu) ticho padal a
--    platba sa nezapísala. NULL hodnoty sú v unikátnom indexe aj tak rôzne.
create unique index if not exists payments_zamer_uq
  on public.payments (order_id, provider, provider_payment_id);
drop index if exists public.payments_zamer_key;

-- 5) Vyúčtovanie organizátorov.
--    a) Hotovosť z pokladne drží organizátor — do protokolu ide zvlášť
--       a z výplaty sa odpočíta (provízia z nej ostáva).
alter table public.settlements
  add column if not exists cash_amount numeric(12, 2) not null default 0;
comment on column public.settlements.cash_amount is
  'Hotovosť z pokladne (po stornách), ktorú organizátor už má. Odpočíta sa z výplaty.';

--    b) Protokoly toho istého organizátora sa nesmú prekrývať: protokol za
--       celé obdobie (event_id null) sa bije s každým, protokol za podujatie
--       s celoobdobovým a s iným protokolom toho istého podujatia.
--    c) Vyplatený protokol sa nevracia do iného stavu a nemaže sa.
create or replace function public.settlements_strazca()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if tg_op = 'DELETE' then
    if old.status = 'paid'::settlement_status then
      raise exception 'Vyplatený protokol sa nedá zmazať.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status = 'paid'::settlement_status
     and new.status <> 'paid'::settlement_status then
    raise exception 'Vyplatený protokol sa nedá vrátiť do stavu %.', new.status;
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft'::settlement_status and (
       new.gross_amount is distinct from old.gross_amount
    or new.net_amount is distinct from old.net_amount
    or new.commission_amount is distinct from old.commission_amount
    or new.refunded_amount is distinct from old.refunded_amount
    or new.cash_amount is distinct from old.cash_amount
    or new.period_from is distinct from old.period_from
    or new.period_to is distinct from old.period_to) then
    raise exception 'Čísla schváleného protokolu sa nemenia.';
  end if;

  if new.period_to < new.period_from then
    raise exception 'Koniec obdobia je pred začiatkom.';
  end if;

  -- Súbežné vytvorenie dvoch protokolov pre toho istého organizátora.
  perform pg_advisory_xact_lock(hashtext('settlement:' || new.organizer_id::text));

  if exists (
    select 1 from public.settlements s
     where s.organizer_id = new.organizer_id
       and s.id <> new.id
       and s.period_from <= new.period_to
       and s.period_to >= new.period_from
       and (s.event_id is null or new.event_id is null or s.event_id = new.event_id)
  ) then
    raise exception 'SETTLEMENT_OVERLAP' using
      detail = 'Na toto obdobie už protokol existuje — vyplatilo by sa dvakrát.';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_settlements_strazca on public.settlements;
create trigger trg_settlements_strazca
  before insert or update or delete on public.settlements
  for each row execute function public.settlements_strazca();
