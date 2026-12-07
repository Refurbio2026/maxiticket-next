-- Nákupy hlásené zo servera do Meta (Conversions API) a TikToku (Events API).
--
-- Pixel v prehliadači stratí čoraz viac nákupov (blokovanie reklám, Safari,
-- zatvorené okno pred stránkou s potvrdením). Server o každom zaplatení vie
-- naisto, preto ho nahlási sám — s TÝM ISTÝM event_id ako pixel (číslo
-- objednávky), takže platforma oba záznamy spojí a nezaráta dvakrát.
--
-- SÚHLAS: hlási sa len objednávka, pri ktorej zákazník v čase nákupu
-- súhlasil s marketingovými cookies (`marketing_consent`). Bez súhlasu
-- neodchádza nič — ani zahašovaný e-mail.

alter table public.orders
  add column if not exists marketing_consent boolean,
  -- Údaje na spárovanie s reklamou (_fbp, _ttp, user-agent). Ukladajú sa len
  -- so súhlasom a po odoslaní sa zmažú — dlhšie ich nepotrebujeme.
  add column if not exists conversion_context jsonb,
  add column if not exists conversions_sent_at timestamptz;

create table if not exists public.conversion_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete cascade,
  platform text not null check (platform in ('meta', 'tiktok')),
  status text not null check (status in ('ok', 'error')),
  detail text,
  created_at timestamptz not null default now()
);

alter table public.conversion_logs enable row level security;
revoke all on public.conversion_logs from anon, authenticated;

create index if not exists conversion_logs_chyby_idx
  on public.conversion_logs (created_at desc) where status = 'error';
create index if not exists conversion_logs_order_idx on public.conversion_logs (order_id);
