drop index if exists public.burza_ponuky_aktivne_idx;
alter table public.burza_ponuky
  drop constraint if exists burza_ponuky_vyplata_check,
  drop constraint if exists burza_ponuky_poplatok_check,
  drop column if exists poplatok_naklad_id,
  drop column if exists vyplata,
  drop column if exists poplatok;
alter table public.platform_settings
  drop constraint if exists platform_settings_burza_poplatok_min_check,
  drop constraint if exists platform_settings_burza_poplatok_pct_check,
  drop column if exists burza_poplatok_min,
  drop column if exists burza_poplatok_pct;
