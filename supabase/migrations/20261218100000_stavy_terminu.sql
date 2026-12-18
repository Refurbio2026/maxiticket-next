-- Stavy termínu: okrem „v predaji“ a „zrušený“ aj „iba na pokladni“,
-- „pripravujeme“ a „vypredané“ (požiadavka Jany, 18. 12. 2026).
--
--   on_sale      predáva web aj pokladňa
--   box_office   predáva len pokladňa, na webe je termín viditeľný
--   coming_soon  viditeľný, nepredáva sa nikde
--   sold_out     viditeľný, nepredáva sa nikde (ručne vypredané)
--   cancelled    zrušený — skener vstupenky odmieta
--
-- Kto čo smie, rozhoduje `src/lib/stav-terminu.ts`; databáza stráži len
-- zoznam hodnôt.
--
-- Rollback (len ak žiadny termín nové stavy nepoužíva):
--   alter table public.event_dates drop constraint event_dates_status_check;
--   alter table public.event_dates add constraint event_dates_status_check
--     check (status in ('on_sale', 'cancelled'));
--   a pôvodná sync_event_primary_date s `d.status = 'on_sale'`.

do $$
declare
  v_nazov text;
begin
  -- Pôvodné obmedzenie má automatické meno; nájdeme ho podľa obsahu.
  select conname into v_nazov
  from pg_constraint
  where conrelid = 'public.event_dates'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%on_sale%';
  if v_nazov is not null then
    execute format('alter table public.event_dates drop constraint %I', v_nazov);
  end if;
end $$;

alter table public.event_dates
  add constraint event_dates_status_check
  check (status in ('on_sale', 'box_office', 'coming_soon', 'sold_out', 'cancelled'));

-- Odtlačok najbližšieho termínu na podujatí: vypredaný či pripravovaný termín
-- je stále skutočné predstavenie, katalóg ho má radiť podľa neho. Zrušený nie.
create or replace function public.sync_event_primary_date(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_date date;
  v_time time;
begin
  select d.event_date, d.event_time into v_date, v_time
  from public.event_dates d
  where d.event_id = p_event_id and d.status <> 'cancelled'
  order by
    -- najprv budúce termíny vzostupne, potom minulé zostupne
    (d.event_date + d.event_time) >= now() desc,
    case when (d.event_date + d.event_time) >= now() then (d.event_date + d.event_time) end asc,
    (d.event_date + d.event_time) desc
  limit 1;

  if v_date is null then
    select d.event_date, d.event_time into v_date, v_time
    from public.event_dates d
    where d.event_id = p_event_id
    order by d.event_date desc, d.event_time desc
    limit 1;
  end if;

  if v_date is not null then
    update public.events
    set event_date = v_date, event_time = v_time
    where id = p_event_id and (event_date <> v_date or event_time <> v_time);
  end if;
end;
$function$;
