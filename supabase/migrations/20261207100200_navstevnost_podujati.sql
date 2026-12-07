-- Návštevnosť podujatí — koľkokrát sa zobrazil detail podujatia, po dňoch.
--
-- ZÁMERNE BEZ OSOBNÝCH ÚDAJOV A BEZ COOKIES: ukladá sa len súčet za
-- podujatie a deň. Žiadna IP, žiadny identifikátor prehliadača, nič, čím by
-- sa dal rozlíšiť konkrétny človek — preto sa počíta aj bez súhlasu
-- s cookies a čísla nie sú skreslené tými, ktorí lištu odmietli.
-- Daň za to: počítajú sa ZOBRAZENIA, nie unikátni návštevníci. Ten istý
-- človek, ktorý sa vráti zajtra, je dve zobrazenia.
--
-- Konverzný pomer = nákupy / zobrazenia za to isté obdobie.

create table if not exists public.event_views (
  event_id uuid not null references public.events (id) on delete cascade,
  den date not null,
  pocet integer not null default 0 check (pocet >= 0),
  primary key (event_id, den)
);

alter table public.event_views enable row level security;
-- Žiadna politika: číta a zapisuje len server cez service role.
revoke all on public.event_views from anon, authenticated;

comment on table public.event_views is
  'Zobrazenia detailu podujatia po dňoch (slovenský čas). Len súčty, bez osobných údajov.';

-- Atómický prírastok. Dva súbežné zápisy nesmú jeden druhý prepísať.
create or replace function public.zapocitaj_zobrazenie(p_event_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.event_views (event_id, den, pocet)
  select p_event_id, (now() at time zone 'Europe/Bratislava')::date, 1
  -- Len existujúce podujatie — inak by sa dalo zapisovať čokoľvek.
  where exists (select 1 from public.events where id = p_event_id)
  on conflict (event_id, den) do update set pocet = public.event_views.pocet + 1;
$$;

-- Súčty za podujatie: celkom a v období. Jeden riadok na podujatie, aby
-- prehľad nenarazil na limit 1000 riadkov PostgREST-u.
create or replace function public.navstevy_podujati(
  p_event_ids uuid[],
  p_od date,
  p_do date
)
returns table (event_id uuid, spolu integer, obdobie integer, dni jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select
    v.event_id,
    sum(v.pocet)::integer,
    coalesce(sum(v.pocet) filter (where v.den between p_od and p_do), 0)::integer,
    coalesce(
      jsonb_agg(jsonb_build_object('d', v.den, 'z', v.pocet) order by v.den)
        filter (where v.den between p_od and p_do),
      '[]'::jsonb
    )
  from public.event_views v
  where v.event_id = any (p_event_ids)
  group by v.event_id;
$$;

revoke all on function public.zapocitaj_zobrazenie(uuid) from public, anon, authenticated;
revoke all on function public.navstevy_podujati(uuid[], date, date) from public, anon, authenticated;
grant execute on function public.zapocitaj_zobrazenie(uuid) to service_role;
grant execute on function public.navstevy_podujati(uuid[], date, date) to service_role;
