-- Dochádzka zamestnancov a evidencia zmlúv v administrácii.
--
-- Zamestnanec je admin s navyše touto značkou — rola admin sa nemení,
-- značka len určuje, komu sa pri vstupe do adminu ponúkne záznam príchodu
-- a pri odhlásení denný súhrn práce. Zapisuje výhradne server
-- (dochadzka.functions.ts / users.functions.ts); klient tabuľky len číta.

create table if not exists public.zamestnanci (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pozicia text check (pozicia is null or char_length(pozicia) <= 80),
  aktivny boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Jeden záznam na zamestnanca a deň (deň v Europe/Bratislava).
create table if not exists public.dochadzka (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  den date not null,
  prichod_at timestamptz,
  odchod_at timestamptz,
  suhrn text check (suhrn is null or char_length(suhrn) <= 4000),
  poznamka text check (poznamka is null or char_length(poznamka) <= 500),
  upravil uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, den),
  check (odchod_at is null or prichod_at is null or odchod_at >= prichod_at)
);
create index if not exists dochadzka_den_idx on public.dochadzka (den);

-- Zmluvy (s organizátormi, dodávateľmi…). Súbor je v súkromnom buckete
-- `zmluvy`, nahráva a sťahuje sa len cez podpísaný odkaz zo servera.
create table if not exists public.zmluvy (
  id uuid primary key default gen_random_uuid(),
  nazov text not null check (char_length(nazov) between 1 and 200),
  typ text not null default 'zmluva'
    check (typ in ('zmluva', 'dodatok', 'objednavka', 'nda', 'ine')),
  organizer_id uuid references auth.users (id) on delete set null,
  protistrana text check (protistrana is null or char_length(protistrana) <= 200),
  cislo text check (cislo is null or char_length(cislo) <= 60),
  podpisana_dna date,
  platna_od date,
  platna_do date,
  stav text not null default 'platna' check (stav in ('navrh', 'platna', 'ukoncena')),
  poznamka text check (poznamka is null or char_length(poznamka) <= 2000),
  subor_cesta text,
  subor_nazov text check (subor_nazov is null or char_length(subor_nazov) <= 255),
  subor_typ text,
  subor_velkost bigint,
  vytvoril uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (platna_do is null or platna_od is null or platna_do >= platna_od)
);
create index if not exists zmluvy_organizer_idx on public.zmluvy (organizer_id);

drop trigger if exists zamestnanci_updated_at on public.zamestnanci;
create trigger zamestnanci_updated_at before update on public.zamestnanci
  for each row execute function public.update_updated_at_column();
drop trigger if exists dochadzka_updated_at on public.dochadzka;
create trigger dochadzka_updated_at before update on public.dochadzka
  for each row execute function public.update_updated_at_column();
drop trigger if exists zmluvy_updated_at on public.zmluvy;
create trigger zmluvy_updated_at before update on public.zmluvy
  for each row execute function public.update_updated_at_column();

alter table public.zamestnanci enable row level security;
alter table public.dochadzka enable row level security;
alter table public.zmluvy enable row level security;
revoke all on public.zamestnanci, public.dochadzka, public.zmluvy from anon;

drop policy if exists zamestnanci_select on public.zamestnanci;
create policy zamestnanci_select on public.zamestnanci for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists dochadzka_select on public.dochadzka;
create policy dochadzka_select on public.dochadzka for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists zmluvy_select on public.zmluvy;
create policy zmluvy_select on public.zmluvy for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'zmluvy', 'zmluvy', false, 26214400, -- 25 MB
  array[
    'application/pdf', 'image/jpeg', 'image/png',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
