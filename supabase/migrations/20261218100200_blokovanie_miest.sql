-- Blokovanie miest na konkrétny termín (požiadavka Jany, 18. 12. 2026).
--
-- Jedna sála slúži viacerým termínom a na každý sa púšťa do predaja iný
-- počet miest (napr. 330 a 400 z 500). Zablokované miesto je riadok
-- v `seat_inventory` so stavom `blocked`: `reserve_seats` aj `hold_seats`
-- preberajú len voľné alebo vypršané miesta, takže zablokované nepredajú
-- bez akejkoľvek zmeny. Odblokovanie riadok zmaže (= voľné).
--
-- Blokuje sa len voľné miesto alebo vypršané držanie bez objednávky.
-- Predané, rezervované objednávkou ani práve držané miesto sa nezablokuje —
-- volajúci dostane späť len tie, ktoré sa naozaj zablokovali.
--
-- Rollback:
--   drop function if exists public.zablokuj_miesta(uuid, text[], boolean);
--   delete from public.seat_inventory where status = 'blocked';

create or replace function public.zablokuj_miesta(
  p_event_date_id uuid,
  p_seats text[],
  p_blokovat boolean
)
returns table(seat_id text)
language plpgsql
security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_event uuid;
begin
  select d.event_id into v_event from public.event_dates d where d.id = p_event_date_id;
  if v_event is null then
    raise exception 'DATE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if coalesce(array_length(p_seats, 1), 0) = 0 then
    return;
  end if;

  if p_blokovat then
    insert into public.seat_inventory (event_id, event_date_id, seat_id, status, price)
    select v_event, p_event_date_id, s, 'blocked'::seat_status, 0
    from unnest(p_seats) as s
    on conflict (event_date_id, seat_id) do update
      set status = 'blocked'::seat_status,
          price = 0,
          order_id = null,
          hold_session = null,
          reserved_until = null
      where seat_inventory.status = 'available'::seat_status
         or (seat_inventory.status = 'reserved'::seat_status
             and seat_inventory.order_id is null
             and seat_inventory.reserved_until is not null
             and seat_inventory.reserved_until <= now());

    return query
      select si.seat_id
        from public.seat_inventory si
       where si.event_date_id = p_event_date_id
         and si.status = 'blocked'::seat_status
         and si.seat_id = any (p_seats);
  else
    return query
      delete from public.seat_inventory si
       where si.event_date_id = p_event_date_id
         and si.status = 'blocked'::seat_status
         and si.seat_id = any (p_seats)
      returning si.seat_id;
  end if;
end;
$function$;

revoke all on function public.zablokuj_miesta(uuid, text[], boolean) from public, anon, authenticated;
grant execute on function public.zablokuj_miesta(uuid, text[], boolean) to service_role;
