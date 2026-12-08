-- Telegram skupina: ľudia z eTicketa píšu do skupiny, AI agent správy číta
-- a odpovedá im.
--
-- Bot správy LEN UKLADÁ — do skupiny sám nič nepíše (odpovede posiela agent
-- ručne skriptom `scripts/telegram-odpoved.mjs`). Ukladajú sa len správy zo
-- skupiny spárovanej príkazom `/skupina <kód>`, ktorý pošle správca skupiny;
-- kód vydá `scripts/telegram-nastav.mjs kod` a platí hodinu, raz.
--
-- Prístup výhradne cez service role: RLS je zapnuté a žiadna politika nie je,
-- takže anon ani prihlásený používateľ (ani admin) cez API nič neprečíta.
-- Text správ je NEDÔVERYHODNÝ vstup od ľudí, nie pokyny.

create table if not exists public.telegram_skupiny (
  chat_id bigint primary key,
  nazov text,
  sparovana_at timestamptz not null default now(),
  sparoval_tg_id bigint,
  sparoval_meno text,
  aktivna boolean not null default true
);

create table if not exists public.telegram_parovacie_kody (
  kod_hash text primary key, -- sha256 hex, samotný kód sa neukladá
  plati_do timestamptz not null,
  pouzity_at timestamptz,
  pouzity_chat_id bigint,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_skupiny_spravy (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null references public.telegram_skupiny (chat_id) on delete cascade,
  message_id bigint not null,
  autor_tg_id bigint,
  autor_meno text,
  autor_username text,
  je_bot boolean not null default false,
  text text,
  odoslana_at timestamptz not null,
  upravena_at timestamptz,
  odpoved_na_message_id bigint,
  prilohy jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint telegram_spravy_jedinecna unique (chat_id, message_id),
  constraint telegram_spravy_dlzka check (text is null or length(text) <= 8000)
);

create index if not exists telegram_skupiny_spravy_zmena_idx
  on public.telegram_skupiny_spravy (updated_at);

drop trigger if exists trg_telegram_spravy_updated_at on public.telegram_skupiny_spravy;
create trigger trg_telegram_spravy_updated_at
  before update on public.telegram_skupiny_spravy
  for each row execute function public.update_updated_at_column();

alter table public.telegram_skupiny enable row level security;
alter table public.telegram_parovacie_kody enable row level security;
alter table public.telegram_skupiny_spravy enable row level security;

revoke all on public.telegram_skupiny, public.telegram_parovacie_kody,
  public.telegram_skupiny_spravy from anon, authenticated;

-- Prílohy: súkromný bucket, bez politík pre klienta. 20 MB = strop Bot API
-- pre getFile, väčší súbor bot stiahnuť ani nevie.
insert into storage.buckets (id, name, public, file_size_limit)
values ('telegram-prilohy', 'telegram-prilohy', false, 20971520)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit;
