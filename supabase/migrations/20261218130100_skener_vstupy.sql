-- Mobilný skener: vstup a výstup (opakovaný vstup), offline synchronizácia
-- a živý prehľad vstupov pre organizátora.
--
-- Stav „vnútri / vonku“ sa drží pre každú vstupenku v jednej tabuľke, pre
-- naše aj staré (OM) vstupenky rovnako. Kľúč je `T:<uuid vstupenky>` alebo
-- `OM:<id_seat>`. O vstupe aj výstupe rozhoduje výhradne funkcia
-- `skener_zapis`, ktorá si riadok uzamkne — dva súbežné skeny tej istej
-- vstupenky (dve dvere, offline zariadenie po pripojení) tak nemôžu obidva
-- pustiť človeka dnu.
--
-- Rollback:
--   drop function if exists public.skener_zapis(text, uuid, uuid, text, boolean, timestamptz);
--   drop table if exists public.skener_stav;
--   alter table public.ticket_scans drop column if exists direction, drop column if exists event_date_id,
--     drop column if exists device_id, drop column if exists client_scan_id, drop column if exists scanned_at_client,
--     drop column if exists offline, drop column if exists source, drop column if exists ticket_key,
--     drop column if exists seat_label, drop column if exists message;
--   (hodnoty enumu 'exit' a 'not_inside' ostanú — nikomu neprekážajú)

create table if not exists public.skener_stav (
  ticket_key text primary key,
  event_id uuid references public.events (id) on delete cascade,
  event_date_id uuid references public.event_dates (id) on delete cascade,
  vnutri boolean not null default false,
  prvy_vstup_at timestamptz,
  posledny_sken_at timestamptz,
  vstupov integer not null default 0,
  vystupov integer not null default 0
);

comment on table public.skener_stav is
  'Či je držiteľ vstupenky práve vnútri. Mení ho len funkcia skener_zapis.';

create index if not exists skener_stav_termin_idx on public.skener_stav (event_date_id) where vnutri;

alter table public.skener_stav enable row level security;
revoke all on table public.skener_stav from anon, authenticated;
grant all on table public.skener_stav to service_role;

-- Záznam skenu: smer, termín, zariadenie, čas zo zariadenia a id skenu, ktoré
-- vytvorí zariadenie — vďaka nemu sa offline sken pri opakovanej
-- synchronizácii nezapíše dvakrát.
alter table public.ticket_scans
  add column if not exists direction text check (direction in ('in', 'out')),
  add column if not exists event_date_id uuid references public.event_dates (id) on delete set null,
  add column if not exists device_id uuid references public.scanner_devices (id) on delete set null,
  add column if not exists client_scan_id uuid,
  add column if not exists scanned_at_client timestamptz,
  add column if not exists offline boolean not null default false,
  add column if not exists source text not null default 'eticketo' check (source in ('eticketo', 'om')),
  add column if not exists ticket_key text,
  add column if not exists seat_label text,
  add column if not exists message text;

create unique index if not exists ticket_scans_client_scan_id_key
  on public.ticket_scans (client_scan_id) where client_scan_id is not null;
create index if not exists ticket_scans_termin_idx
  on public.ticket_scans (event_date_id, created_at desc);

-- Vstup alebo výstup jednej vstupenky. Volá sa až po overení vstupenky
-- (platnosť, refund, termín) — tu sa rozhoduje len o tom, či je vnútri.
--
-- `p_uz_pouzita` = vstupenka prešla už predtým inou cestou (webová čítačka
-- pred zavedením tejto tabuľky, starý systém). Taká vstupenka sa pri prvom
-- zázname berie ako „vnútri“, takže ju nikto nepustí druhýkrát bez výstupu.
create or replace function public.skener_zapis(
  p_ticket_key text,
  p_event_id uuid,
  p_event_date_id uuid,
  p_smer text,
  p_uz_pouzita boolean,
  p_cas timestamptz
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.skener_stav;
  v_cas timestamptz := coalesce(p_cas, now());
begin
  if p_smer not in ('in', 'out') then
    raise exception 'Neznámy smer skenu: %', p_smer;
  end if;

  insert into public.skener_stav (ticket_key, event_id, event_date_id, vnutri, prvy_vstup_at, vstupov)
  values (p_ticket_key, p_event_id, p_event_date_id, coalesce(p_uz_pouzita, false),
          case when p_uz_pouzita then v_cas end, case when p_uz_pouzita then 1 else 0 end)
  on conflict (ticket_key) do nothing;

  select * into s from public.skener_stav where ticket_key = p_ticket_key for update;

  if p_smer = 'in' then
    if s.vnutri then
      return 'duplicate';
    end if;
    update public.skener_stav
       set vnutri = true,
           vstupov = vstupov + 1,
           prvy_vstup_at = coalesce(prvy_vstup_at, v_cas),
           posledny_sken_at = v_cas
     where ticket_key = p_ticket_key;
    return case when s.vstupov = 0 then 'valid' else 'reentry' end;
  end if;

  if not s.vnutri then
    return 'not_inside';
  end if;
  update public.skener_stav
     set vnutri = false,
         vystupov = vystupov + 1,
         posledny_sken_at = v_cas
   where ticket_key = p_ticket_key;
  return 'exit';
end;
$$;

revoke all on function public.skener_zapis(text, uuid, uuid, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.skener_zapis(text, uuid, uuid, text, boolean, timestamptz) to service_role;

-- Zoznam starých (OM) vstupeniek termínu pre offline režim — len cez
-- potvrdenú väzbu, rovnako ako `om_najdi_vstupenku`.
create or replace function public.om_vstupenky_terminu(p_event_date_id uuid)
returns table (
  id_seat bigint,
  barcode bigint,
  platna boolean,
  refundovana boolean,
  uz_pouzita boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select t.id_seat,
         t.barcode,
         (t.vanished_at is null and not t.suspicious and t.category::text in ('sold', 'abo')) as platna,
         exists (
           select 1 from public.om_refunds r
            where r.id_seat_note = t.id_seat_note and r.date_refund is not null
         ) as refundovana,
         (coalesce(sk.scan_type = 0, false)
           or exists (select 1 from public.om_ticket_scans s where s.id_seat = t.id_seat and s.result = 'valid')) as uz_pouzita
    from public.om_event_map m
    join public.om_tickets t on t.id_plan = m.id_plan
    left join public.om_posledny_sken sk on sk.id_plan = t.id_plan and sk.barcode = t.barcode
   where m.event_date_id = p_event_date_id
     and m.status = 'confirmed'
     and t.barcode is not null;
$$;

revoke all on function public.om_vstupenky_terminu(uuid) from public, anon, authenticated;
grant execute on function public.om_vstupenky_terminu(uuid) to service_role;

-- Súhrn termínu pre skener a živý prehľad organizátora. „Vnútri“ berie stav zo
-- `skener_stav`; vstupenka bez riadku tam (prešla webovou čítačkou alebo starým
-- systémom) sa počíta podľa toho, či už bola použitá.
create or replace function public.skener_suhrn(p_event_date_id uuid)
returns table (predane bigint, vnutri bigint, vstupov bigint, vystupov bigint, odmietnute bigint)
language sql
stable
security definer
set search_path = public
as $$
  with vsetky as (
    select 'T:' || t.id::text as k, t.used_at is not null as pouzita
      from public.tickets t
     where t.event_date_id = p_event_date_id and t.refunded_at is null
    union all
    select 'OM:' || o.id_seat::text, o.uz_pouzita
      from public.om_vstupenky_terminu(p_event_date_id) o
     where o.platna and not o.refundovana
  )
  select
    (select count(*) from vsetky),
    (select count(*) from vsetky v left join public.skener_stav s on s.ticket_key = v.k
      where coalesce(s.vnutri, v.pouzita)),
    (select count(*) from public.ticket_scans
      where event_date_id = p_event_date_id and result in ('valid', 'reentry')),
    (select count(*) from public.ticket_scans
      where event_date_id = p_event_date_id and result = 'exit'),
    (select count(*) from public.ticket_scans
      where event_date_id = p_event_date_id and result in ('duplicate', 'invalid', 'refunded', 'not_inside'));
$$;

revoke all on function public.skener_suhrn(uuid) from public, anon, authenticated;
grant execute on function public.skener_suhrn(uuid) to service_role;
