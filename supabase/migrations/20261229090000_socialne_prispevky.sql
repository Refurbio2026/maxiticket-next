-- Príspevky na sociálne siete eTicketa (Facebook, Instagram, Google Firemný
-- profil, YouTube). Návrh vzniká v admine alebo od AI asistenta v marketingovej
-- Telegram skupine; zverejní sa až po schválení človekom (schvalil, schvalene_at).
-- Zverejňuje krok cronu `socialne-prispevky` — podmieneným prepnutím stavu
-- `schvaleny` → `zverejnuje_sa`, takže dva behy ten istý príspevok nepošlú dvakrát.

create table if not exists public.socialne_prispevky (
  id uuid primary key default gen_random_uuid(),
  text text not null default '',
  odkaz text,
  obrazok_url text,
  video_cesta text,
  video_nazov text,
  platformy text[] not null default '{}',
  stav text not null default 'navrh'
    check (stav in ('navrh', 'schvaleny', 'zverejnuje_sa', 'zverejneny', 'chyba', 'zruseny')),
  naplanovane_na timestamptz,
  schvalil text,
  schvalene_at timestamptz,
  schvalil_user_id uuid references auth.users(id) on delete set null,
  vysledky jsonb not null default '{}'::jsonb,
  chyba text,
  zdroj text not null default 'admin' check (zdroj in ('admin', 'telegram')),
  telegram_chat_id bigint,
  telegram_message_id bigint,
  event_id uuid references public.events(id) on delete set null,
  vytvoril_user_id uuid references auth.users(id) on delete set null,
  vytvoril text,
  zverejnene_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint socialne_prispevky_platformy_check
    check (platformy <@ array['facebook', 'instagram', 'google_profil', 'youtube']::text[]),
  constraint socialne_prispevky_schvalenie_check
    check (stav in ('navrh', 'zruseny') or (schvalil is not null and schvalene_at is not null)),
  constraint socialne_prispevky_dlzka_check check (char_length(text) <= 63206)
);

create index if not exists socialne_prispevky_na_zverejnenie_idx
  on public.socialne_prispevky (naplanovane_na)
  where stav = 'schvaleny';

create index if not exists socialne_prispevky_created_idx
  on public.socialne_prispevky (created_at desc);

drop trigger if exists trg_socialne_prispevky_updated on public.socialne_prispevky;
create trigger trg_socialne_prispevky_updated
  before update on public.socialne_prispevky
  for each row execute function public.update_updated_at_column();

-- Len service role (server funkcie a cron); priamo cez API ani admin nie.
alter table public.socialne_prispevky enable row level security;
revoke all on public.socialne_prispevky from anon, authenticated;
