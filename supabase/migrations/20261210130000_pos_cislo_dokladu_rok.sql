-- Rok v čísle dokladu pokladne podľa slovenského času (ET-53).
-- `now()` beží v databáze v UTC, takže doklady vydané 1. 1. medzi polnocou
-- a 1:00 SEČ dostávali ešte predošlý rok a ich rad sa nezačal od jednotky.
create or replace function public.next_receipt_number(p_organizer_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year int := extract(year from (now() at time zone 'Europe/Bratislava'))::int;
  v_num int;
begin
  insert into public.pos_receipt_counters (organizer_id, year, last_number)
  values (p_organizer_id, v_year, 1)
  on conflict (organizer_id, year)
    do update set last_number = pos_receipt_counters.last_number + 1
  returning last_number into v_num;

  return v_year || '/' || lpad(v_num::text, 6, '0');
end;
$$;

revoke execute on function public.next_receipt_number(uuid) from anon, authenticated, public;
