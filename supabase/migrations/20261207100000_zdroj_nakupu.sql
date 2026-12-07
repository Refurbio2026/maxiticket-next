-- Zdroj nákupu — odkiaľ zákazník prišiel (UTM, sociálna sieť, newsletter).
--
-- Nákup, pri ktorom sa zdroj nezapamätal, sa už nikdy nedá dodatočne
-- priradiť kanálu; preto sa ukladá rovno k objednávke. Kanál určuje server
-- (src/lib/zdroj/zdroj.ts) zo surových údajov, klient ho neposiela.
--
-- Pokladňa ani staršie objednávky zdroj nemajú — NULL znamená „nevieme",
-- nie „priamo".

alter table public.orders
  add column if not exists source_channel text,
  add column if not exists source_paid boolean,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text,
  add column if not exists utm_term text,
  add column if not exists referrer_host text,
  add column if not exists click_id_type text,
  -- Identifikátor kliknutia z reklamy; len so súhlasom s marketingovými cookies.
  add column if not exists click_id text;

alter table public.orders
  drop constraint if exists orders_source_channel_check;
alter table public.orders
  add constraint orders_source_channel_check check (
    source_channel is null or source_channel in (
      'facebook', 'instagram', 'tiktok', 'google', 'youtube', 'vyhladavac',
      'newsletter', 'email', 'odkaz', 'ine', 'priamo'
    )
  );

alter table public.orders
  drop constraint if exists orders_click_id_type_check;
alter table public.orders
  add constraint orders_click_id_type_check check (
    click_id_type is null or click_id_type in (
      'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'msclkid'
    )
  );

-- Vyhodnotenie kampaní páruje objednávky podľa utm_campaign.
create index if not exists orders_utm_campaign_idx
  on public.orders (utm_campaign) where utm_campaign is not null;

comment on column public.orders.source_channel is
  'Kanál, z ktorého zákazník prišiel (posledný nepriamy zdroj). NULL = nezistené (pokladňa, staršie objednávky).';
