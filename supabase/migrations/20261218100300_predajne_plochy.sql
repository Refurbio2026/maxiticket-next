-- Importované „voľné sedenie“ → predajná plocha (požiadavka Jany, 18. 12. 2026).
--
-- Import zo starého systému uložil voľné sedenie, státie či stôl ako N
-- samostatných sedadiel na tom istom mieste, jedno na druhom (22 sál,
-- 6 989 sedadiel). V editore vyzerali ako jedno sedadlo — kapacita sa nedala
-- zmeniť inak než mazaním po jednom — a zákazník si z kopy na mape vybral
-- najviac jedno miesto, lebo ostatné ležali pod ním.
--
-- Každá taká kopa (rovnaká poloha, názov aj cenová zóna) sa zmení na plochu
-- `standing` s kapacitou = počet sedadiel a príznakom `predajNaMape`. Plocha
-- sa predáva po miestach `<id plochy>::m<k>` (src/lib/miesta-saly.ts), takže
-- kapacitu stráži tá istá evidencia ako sedadlá. Kapacita sály sa nemení.
--
-- Bezpečnosť: na žiadne z týchto sedadiel sa u nás nepredávalo (overené
-- 18. 12. 2026 — 0 riadkov v seat_inventory) a zverejnené podujatia na týchto
-- sálach sú odohrané. Pôvodné tvary sa odkladajú do zálohy.
--
-- Rollback:
--   update public.venue_layouts l set shapes = z.shapes, capacity = z.capacity
--     from public.venue_layouts_zaloha_plochy z where z.layout_id = l.id;

create table if not exists public.venue_layouts_zaloha_plochy (
  layout_id uuid primary key,
  shapes jsonb not null,
  capacity integer,
  zalozene timestamptz not null default now()
);
alter table public.venue_layouts_zaloha_plochy enable row level security;
revoke all on table public.venue_layouts_zaloha_plochy from anon, authenticated;

do $$
declare
  r record;
  v_nove jsonb;
begin
  for r in
    select distinct l.id
    from public.venue_layouts l,
         lateral (
           select 1
           from jsonb_array_elements(l.shapes) s
           where s ->> 'kind' = 'seats'
             and coalesce((s ->> 'rows')::int, 1) * coalesce((s ->> 'cols')::int, 1) <= 1
           group by s ->> 'x', s ->> 'y', coalesce(s ->> 'label', ''), coalesce(s ->> 'priceCategory', '')
           having count(*) > 1
         ) k
  loop
    insert into public.venue_layouts_zaloha_plochy (layout_id, shapes, capacity)
    select id, shapes, capacity from public.venue_layouts where id = r.id
    on conflict (layout_id) do nothing;

    with e as (
      select t.ord, t.s
      from public.venue_layouts l,
           jsonb_array_elements(l.shapes) with ordinality as t(s, ord)
      where l.id = r.id
    ),
    samostatne as (
      select ord, s from e
      where s ->> 'kind' = 'seats'
        and coalesce((s ->> 'rows')::int, 1) * coalesce((s ->> 'cols')::int, 1) <= 1
    ),
    kopy as (
      select s ->> 'x' as x, s ->> 'y' as y,
             coalesce(s ->> 'label', '') as nazov,
             coalesce(s ->> 'priceCategory', '') as zona,
             count(*) as pocet,
             min(ord) as prve,
             (array_agg(s order by ord))[1] as vzor
      from samostatne
      group by 1, 2, 3, 4
      having count(*) > 1
    ),
    clenovia as (
      select sa.ord
      from samostatne sa
      join kopy k
        on sa.s ->> 'x' = k.x and sa.s ->> 'y' = k.y
       and coalesce(sa.s ->> 'label', '') = k.nazov
       and coalesce(sa.s ->> 'priceCategory', '') = k.zona
    ),
    -- Sála s ďalšími sedadlami dostane menšiu plochu, aby nezakryla susedov.
    ine as (
      select count(*) as c from samostatne where ord not in (select ord from clenovia)
    ),
    mriezky as (
      select count(*) as c from e
      where s ->> 'kind' = 'seats'
        and coalesce((s ->> 'rows')::int, 1) * coalesce((s ->> 'cols')::int, 1) > 1
    ),
    plochy as (
      select k.prve as ord,
             jsonb_strip_nulls(jsonb_build_object(
               'id', 'plocha-' || (k.vzor ->> 'id'),
               'kind', 'standing',
               'x', k.vzor -> 'x',
               'y', k.vzor -> 'y',
               'width', greatest(coalesce((k.vzor ->> 'width')::numeric, 0),
                                 case when (select c from ine) + (select c from mriezky) > 0 then 70 else 180 end),
               'height', greatest(coalesce((k.vzor ->> 'height')::numeric, 0),
                                  case when (select c from ine) + (select c from mriezky) > 0 then 34 else 80 end),
               -- Viac kôp s rovnakým názvom (stoly) rozlíši číslo zo starého systému.
               'label', nullif(k.nazov, '') ||
                        case when (select count(*) from kopy k2 where k2.nazov = k.nazov) > 1
                                  and coalesce((k.vzor ->> 'seatNumber')::int, 0) > 0
                             then ' ' || (k.vzor ->> 'seatNumber') else '' end,
               'color', k.vzor -> 'color',
               'priceCategory', nullif(k.zona, ''),
               'capacity', k.pocet,
               'predajNaMape', true
             )) as s
      from kopy k
    )
    select jsonb_agg(x.s order by x.ord) into v_nove
    from (
      select ord, s from e where ord not in (select ord from clenovia)
      union all
      select ord, s from plochy
    ) x;

    update public.venue_layouts set shapes = v_nove where id = r.id;
  end loop;
end $$;
