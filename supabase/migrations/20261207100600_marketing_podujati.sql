-- Marketingová evidencia pri podujatí: príspevky, kampane, kanály,
-- materiály od organizátora (plagáty, videá), odkazy na sociálne siete
-- a Facebook udalosti, poznámky a plánované aktivity.
--
-- Je to pracovný denník marketingu, nie integrácia — nič sa nikam
-- nepublikuje. Materiály sú ODKAZY (Drive, WeTransfer, Dropbox…): súbory
-- organizátora sem neukladáme, ostávajú tam, kde ich spravuje.
--
-- Prístup: admin a organizátor podujatia, cez serverové funkcie.

create table if not exists public.event_marketing_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  typ text not null check (typ in ('prispevok', 'kampan', 'material', 'odkaz', 'poznamka', 'plan')),
  kanal text check (
    kanal is null or kanal in (
      'facebook', 'instagram', 'tiktok', 'youtube', 'google', 'newsletter',
      'web', 'tlac', 'radio', 'vonkajsia', 'ine'
    )
  ),
  nazov text not null check (char_length(nazov) between 1 and 300),
  url text check (url is null or url ~* '^https?://'),
  datum date,
  stav text not null default 'hotove' check (stav in ('planovane', 'hotove', 'zrusene')),
  poznamka text check (poznamka is null or char_length(poznamka) <= 4000),
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists event_marketing_items_event_idx
  on public.event_marketing_items (event_id, datum);

drop trigger if exists trg_event_marketing_items_updated_at on public.event_marketing_items;
create trigger trg_event_marketing_items_updated_at
  before update on public.event_marketing_items
  for each row execute function public.update_updated_at_column();

alter table public.event_marketing_items enable row level security;
revoke all on public.event_marketing_items from anon, authenticated;
