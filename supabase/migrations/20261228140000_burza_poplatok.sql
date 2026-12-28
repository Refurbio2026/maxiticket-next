-- Poplatok burzy vstupeniek (ET-170).
--
-- Kupujúci platí nominálnu cenu, predávajúcemu sa vráti cena mínus poplatok.
-- Poplatok je príjem platformy: pôvodná objednávka ostane čiastočne nevrátená
-- (tú sumu by inak vyúčtovanie pripísalo organizátorovi), preto sa k nej
-- zakladá náklad organizátora (organizer_costs, category 'burza'), ktorý sa
-- odpočíta z výplaty. Organizátor tak dostane rovnako ako pri predaji bez
-- poplatku.

alter table public.platform_settings
  add column if not exists burza_poplatok_pct numeric(5,2) not null default 5,
  add column if not exists burza_poplatok_min numeric(10,2) not null default 0.50;

alter table public.platform_settings
  add constraint platform_settings_burza_poplatok_pct_check
    check (burza_poplatok_pct >= 0 and burza_poplatok_pct <= 50),
  add constraint platform_settings_burza_poplatok_min_check
    check (burza_poplatok_min >= 0 and burza_poplatok_min <= 100);

alter table public.burza_ponuky
  add column if not exists poplatok numeric(10,2),
  add column if not exists vyplata numeric(10,2),
  add column if not exists poplatok_naklad_id uuid references public.organizer_costs(id) on delete set null;

alter table public.burza_ponuky
  add constraint burza_ponuky_poplatok_check check (poplatok is null or poplatok >= 0),
  add constraint burza_ponuky_vyplata_check check (vyplata is null or vyplata >= 0);

create index if not exists burza_ponuky_aktivne_idx
  on public.burza_ponuky (stav, event_date_id)
  where stav in ('offered', 'reserved');
