-- Travelpayouts: kliky na ubytovanie a výlety k podujatiu.
-- Provider `travelpayouts:ubytovanie|vylety`, väzba na naše podujatie.
alter table public.affiliate_clicks
  add column if not exists event_id uuid references public.events (id) on delete set null;

alter table public.affiliate_clicks drop constraint if exists affiliate_clicks_provider_check;
alter table public.affiliate_clicks add constraint affiliate_clicks_provider_check
  check (provider ~ '^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo|travelpayouts:(ubytovanie|vylety))$');

create index if not exists affiliate_clicks_event_id_idx
  on public.affiliate_clicks (event_id) where event_id is not null;

-- Späť:
--   alter table public.affiliate_clicks drop constraint affiliate_clicks_provider_check;
--   delete from public.affiliate_clicks where provider like 'travelpayouts:%';
--   alter table public.affiliate_clicks add constraint affiliate_clicks_provider_check
--     check (provider ~ '^(ticketmaster|awin:[a-z0-9_]+|stubhub|tiqets|gyg|classictic|tickadoo)$');
--   alter table public.affiliate_clicks drop column event_id;
