-- Hlavná stránka podľa návrhu Stanislavy (17. 12. 2026):
--  * odporúčané podujatia vyberá admin ručne (poradie = poradie v poli),
--  * verejné štatistiky (vydané vstupenky, podujatia v predaji, mestá) sú
--    predvolene skryté a admin ich môže znova zapnúť.
-- Len pridáva stĺpce s predvolenou hodnotou, nič existujúce nemení.
--
-- Rollback:
--   alter table public.platform_settings drop column if exists odporucane_podujatia;
--   alter table public.platform_settings drop column if exists verejne_statistiky;
alter table public.platform_settings
  add column if not exists odporucane_podujatia uuid[] not null default '{}',
  add column if not exists verejne_statistiky boolean not null default false;
