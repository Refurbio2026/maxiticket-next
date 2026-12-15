-- Zľava pri sedadle a galéria obrázkov podujatia (15. 12. 2026).
-- Požiadavky Jany zo skupiny (správy 63–68, 71), odsúhlasil Patrik.
--
-- 1) Typ vstupenky môže byť zľava v percentách namiesto pevnej ceny
--    (`discount_pct`). Pri sedadle sa percento počíta z ceny zóny sedadla,
--    bez sedadla zo základnej ceny podujatia.
-- 2) Pri sedadle sa typ ponúkne len vtedy, keď to organizátor výslovne
--    povolí (`for_seats`). Predtým server pri sedadle s typom vzal cenu typu
--    bez kontroly — klient tak mohol k VIP sedadlu poslať najlacnejší typ.
-- 3) Počet kusov typu (`quantity`) platí aj pre sedadlá — napr. ZŤP max. 10.
-- 4) `events.gallery` — obrázky podujatia (https odkazy do úložiska).

alter table public.ticket_types
  add column if not exists discount_pct numeric(5, 2),
  add column if not exists for_seats boolean not null default false;

alter table public.ticket_types drop constraint if exists ticket_types_discount_pct_rozsah;
alter table public.ticket_types
  add constraint ticket_types_discount_pct_rozsah
    check (discount_pct is null or (discount_pct > 0 and discount_pct <= 100));

alter table public.events
  add column if not exists gallery jsonb not null default '[]'::jsonb;

alter table public.events drop constraint if exists events_gallery_tvar;
alter table public.events
  add constraint events_gallery_tvar check (
    jsonb_typeof(gallery) = 'array'
    and jsonb_array_length(gallery) <= 12
    and not jsonb_path_exists(gallery, '$[*] ? (@.type() != "string" || !(@ like_regex "^https://"))')
  );

grant select (gallery) on public.events to anon;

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
