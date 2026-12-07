-- Prehľad predaja podujatí — súčty za podujatie a priebeh po dňoch.
--
-- Prečo v databáze a nie v Node: PostgREST vracia najviac 1000 riadkov, takže
-- načítať objednávky a vstupenky a sčítať ich v aplikácii by pri väčšom
-- podujatí potichu vrátilo menšie čísla. Tu ide z databázy jeden riadok na
-- podujatie.
--
-- Tržba = total_amount − refunded_amount, vstupenky bez refundovaných, deň je
-- deň zaplatenia v slovenskom čase.
--
-- ROZDIEL OPROTI REPORTU PREDAJOV: ten berie objednávky s `paid_at`. Tu sa
-- berie aj stav `paid`/`refunded` bez `paid_at` (deň = `created_at`), lebo
-- 84 objednávok z pokladne prenesených hromadne 1. 9. 2026 má `paid_at`
-- prázdne — 1004 vstupeniek a 24 260 €, ktoré by inak v prehľade chýbali.
--
-- `dni` obsahuje len dni v zadanom období, aby graf aj export dostali to,
-- čo si človek vybral; súčty `*_spolu` sú za celý čas.

create or replace function public.predaj_podujati(
  p_event_ids uuid[],
  p_od date,
  p_do date
)
returns table (
  event_id uuid,
  vstupenky_spolu integer,
  objednavky_spolu integer,
  trzba_spolu numeric,
  vstupenky_obdobie integer,
  objednavky_obdobie integer,
  trzba_obdobie numeric,
  dni jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with obj as (
    select
      o.event_id,
      (coalesce(o.paid_at, o.created_at) at time zone 'Europe/Bratislava')::date as den,
      o.status,
      o.total_amount - coalesce(o.refunded_amount, 0) as netto,
      (
        select count(*)
        from public.tickets t
        where t.order_id = o.id and t.refunded_at is null
      )::integer as vst
    from public.orders o
    where o.event_id = any (p_event_ids)
      and (o.paid_at is not null or o.status in ('paid', 'refunded'))
  ),
  po_dnoch as (
    select
      obj.event_id,
      obj.den,
      sum(obj.vst)::integer as v,
      -- Celá vrátená objednávka sa za nákup nepočíta.
      (count(*) filter (where obj.status <> 'refunded'))::integer as n,
      sum(obj.netto) as t
    from obj
    group by obj.event_id, obj.den
  )
  select
    e.id,
    coalesce(sum(d.v), 0)::integer,
    coalesce(sum(d.n), 0)::integer,
    coalesce(sum(d.t), 0),
    coalesce(sum(d.v) filter (where d.den between p_od and p_do), 0)::integer,
    coalesce(sum(d.n) filter (where d.den between p_od and p_do), 0)::integer,
    coalesce(sum(d.t) filter (where d.den between p_od and p_do), 0),
    coalesce(
      jsonb_agg(
        jsonb_build_object('d', d.den, 'v', d.v, 'n', d.n, 't', d.t)
        order by d.den
      ) filter (where d.den between p_od and p_do),
      '[]'::jsonb
    )
  from unnest(p_event_ids) as e (id)
  left join po_dnoch d on d.event_id = e.id
  group by e.id;
$$;

-- Volá ju len server (supabaseAdmin) po overení, že podujatia patria
-- volajúcemu. Priamo cez API by sa dali čítať tržby cudzích podujatí.
revoke all on function public.predaj_podujati(uuid[], date, date) from public, anon, authenticated;
grant execute on function public.predaj_podujati(uuid[], date, date) to service_role;
