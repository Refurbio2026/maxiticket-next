-- Cenové vlny (early bird, 2. vlna, 3. vlna…): typ vstupenky sa predáva
-- len v okne sale_from – sale_to. Každá vlna je samostatný typ s vlastnou
-- cenou a počtom kusov; keď okno skončí, ponúkne sa ďalšia vlna sama.
-- NULL = bez obmedzenia z tej strany. Požiadavka Tonyho, 14. 12. 2026.
--
-- Okno stráži server pri predaji (web aj pokladňa) — klient ho len zobrazuje.
alter table public.ticket_types
  add column if not exists sale_from timestamptz,
  add column if not exists sale_to timestamptz;

alter table public.ticket_types
  drop constraint if exists ticket_types_okno_predaja;
alter table public.ticket_types
  add constraint ticket_types_okno_predaja
    check (sale_from is null or sale_to is null or sale_from < sale_to);
