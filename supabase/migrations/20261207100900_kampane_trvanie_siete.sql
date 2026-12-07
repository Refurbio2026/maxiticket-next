-- Kampane: trvanie, druh rozpočtu a odkazy. Profily eticketo.eu na sieťach.
--
-- Kampaň sa zakladá v reklamnom systéme (Ads Manager, Google Ads, TikTok),
-- eticketo ju eviduje a meria. Aby sa dalo sledovať čerpanie, potrebuje
-- vedieť, odkedy dokedy beží a či je rozpočet denný alebo celkový; odkaz
-- do Ads Managera a na samotný príspevok šetrí hľadanie.

alter table public.ad_campaigns
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists budget_type text not null default 'total',
  add column if not exists ads_manager_url text,
  add column if not exists post_url text,
  add column if not exists audience_note text;

alter table public.ad_campaigns drop constraint if exists ad_campaigns_budget_type_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_budget_type_check check (budget_type in ('daily', 'total'));

alter table public.ad_campaigns drop constraint if exists ad_campaigns_trvanie_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_trvanie_check
  check (starts_on is null or ends_on is null or ends_on >= starts_on);

alter table public.ad_campaigns drop constraint if exists ad_campaigns_odkazy_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_odkazy_check check (
    (ads_manager_url is null or ads_manager_url ~* '^https://')
    and (post_url is null or post_url ~* '^https://')
  );

-- Profily eticketo.eu na sociálnych sieťach — {facebook: url, instagram: url…}.
-- Zobrazujú sa v pätke webu; pri prechode z MaxiTicketu sa menia na jednom
-- mieste. Tvar URL overuje server (socialne-siete.ts).
alter table public.platform_settings
  add column if not exists social_links jsonb not null default '{}'::jsonb;
