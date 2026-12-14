-- Kópie sál a sály od organizátorov so schválením adminom.
-- Požiadavka Tonyho z Telegram skupiny (správa 54), 14. 12. 2026.
--
-- Stav sály:
--   draft    — organizátor ju kreslí (z kópie existujúcej alebo od nuly),
--   pending  — odoslaná na schválenie, organizátor ju už nemení,
--   approved — dá sa priradiť podujatiu a predávať na ňu,
--   rejected — admin ju vrátil s poznámkou, organizátor ju môže opraviť.
-- Admin sály sú hneď schválené. Doterajšie sály sú všetky schválené.
--
-- Podujatie smie dostať len schválenú sálu — stráži to databáza (trigger),
-- nie len server, lebo nesprávne nakreslená sála znamená predané sedadlá,
-- ktoré v skutočnej sále nie sú.

alter table public.venue_layouts
  add column if not exists status text not null default 'approved',
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists source_layout_id uuid references public.venue_layouts (id) on delete set null;

alter table public.venue_layouts drop constraint if exists venue_layouts_status_check;
alter table public.venue_layouts
  add constraint venue_layouts_status_check
    check (status in ('draft', 'pending', 'approved', 'rejected'));

create index if not exists venue_layouts_pending_idx
  on public.venue_layouts (submitted_at) where status = 'pending';

-- Zápisy idú výhradne cez server funkcie (service role). Priamy zápis cez
-- PostgREST by organizátorovi dovolil schváliť si sálu sám.
revoke insert, update, delete on public.venue_layouts from authenticated;
drop policy if exists venue_layouts_owner_insert on public.venue_layouts;
drop policy if exists venue_layouts_owner_update on public.venue_layouts;
drop policy if exists venue_layouts_owner_delete on public.venue_layouts;

create or replace function public.events_len_schvalena_sala()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.venue_layout_id is not null
     and (tg_op = 'INSERT' or new.venue_layout_id is distinct from old.venue_layout_id)
     and not exists (
       select 1 from public.venue_layouts l
        where l.id = new.venue_layout_id and l.status = 'approved'
     ) then
    raise exception 'Sála ešte nie je schválená adminom.' using errcode = 'P0001',
      hint = 'LAYOUT_NOT_APPROVED';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_events_len_schvalena_sala on public.events;
create trigger trg_events_len_schvalena_sala
  before insert or update of venue_layout_id on public.events
  for each row execute function public.events_len_schvalena_sala();
