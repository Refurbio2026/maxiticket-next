-- Súradnice miest konania pre zákaznícku appku („podujatia v okolí“).
--
-- Dopĺňa ich skript scripts/geokoduj-miesta.mjs (OpenStreetMap / Nominatim)
-- z názvu, adresy a mesta. Ručne zadaná poloha má prednosť: `geo_zdroj`
-- 'rucne' skript neprepíše. Zmena adresy súradnice zmaže, aby sa doplnili
-- nanovo — inak by miesto po presťahovaní ukazovalo na starú adresu.
alter table public.venues
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists geo_zdroj text,
  add column if not exists geo_at timestamptz;

alter table public.venues
  add constraint venues_lat_rozsah check (lat is null or lat between -90 and 90),
  add constraint venues_lng_rozsah check (lng is null or lng between -180 and 180),
  add constraint venues_geo_oboje check ((lat is null) = (lng is null)),
  add constraint venues_geo_zdroj check (geo_zdroj is null or geo_zdroj in ('osm', 'mesto', 'rucne'));

create or replace function public.venues_zmaz_suradnice()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.address is distinct from old.address or new.city is distinct from old.city)
     and coalesce(new.geo_zdroj, '') <> 'rucne'
     and new.lat is not distinct from old.lat and new.lng is not distinct from old.lng then
    new.lat := null;
    new.lng := null;
    new.geo_zdroj := null;
    new.geo_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_venues_zmaz_suradnice on public.venues;
create trigger trg_venues_zmaz_suradnice
  before update of address, city on public.venues
  for each row execute function public.venues_zmaz_suradnice();

-- Rollback:
-- drop trigger if exists trg_venues_zmaz_suradnice on public.venues;
-- drop function if exists public.venues_zmaz_suradnice();
-- alter table public.venues drop constraint if exists venues_lat_rozsah, drop constraint if exists venues_lng_rozsah,
--   drop constraint if exists venues_geo_oboje, drop constraint if exists venues_geo_zdroj,
--   drop column if exists lat, drop column if exists lng, drop column if exists geo_zdroj, drop column if exists geo_at;
