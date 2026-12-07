-- Vyhodnotenie kampaní z vlastných dát a TikTok ako tretia platforma.
--
-- Doteraz sa nákupy a tržba kampane zapisovali ručne (a v praxi nikto nič
-- nezapísal — všetky čísla boli nuly). Odteraz kampaň nesie `utm_campaign`,
-- ktorý ide do odkazu v reklame; objednávka si ho zapamätá (`orders.
-- utm_campaign`, migrácia `zdroj_nakupu`) a nákupy aj tržbu kampane spočíta
-- server. Ručne ostávajú len výdavky, zobrazenia a kliky — tie poznajú len
-- reklamné systémy a API sa zatiaľ nevolá.

alter table public.ad_campaigns
  add column if not exists utm_campaign text;

alter table public.ad_campaigns
  drop constraint if exists ad_campaigns_utm_campaign_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_utm_campaign_check
  check (utm_campaign is null or utm_campaign ~ '^[a-z0-9][a-z0-9._-]{0,99}$');

-- Dve kampane toho istého organizátora s rovnakým označením by si delili
-- nákupy a každý by sa zarátal dvakrát.
create unique index if not exists ad_campaigns_utm_unique
  on public.ad_campaigns (organizer_id, utm_campaign)
  where utm_campaign is not null;

alter table public.ad_campaigns drop constraint if exists ad_campaigns_platform_check;
alter table public.ad_campaigns
  add constraint ad_campaigns_platform_check check (platform in ('google', 'meta', 'tiktok'));

alter table public.ad_accounts drop constraint if exists ad_accounts_platform_check;
alter table public.ad_accounts
  add constraint ad_accounts_platform_check check (platform in ('google', 'meta', 'tiktok'));

-- Existujúce kampane dostanú označenie z id, aby sa dali hneď používať.
update public.ad_campaigns
  set utm_campaign = 'k-' || left(replace(id::text, '-', ''), 10)
  where utm_campaign is null;
