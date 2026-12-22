-- 1) Typ pokladnice „eTicketo“ — vlastná pokladňa eTicketa bez napojenia na
--    finančnú správu (prepojenie na eKasu zatiaľ nefunguje). Doklady sú interné,
--    do `fiscal_receipts` sa nezapisujú. Predvolený typ pre nové nastavenia.
alter table public.fiscal_settings drop constraint if exists fiscal_settings_fiscal_type_check;
alter table public.fiscal_settings
  add constraint fiscal_settings_fiscal_type_check check (fiscal_type in ('eTicketo', 'ORP', 'eKasa'));
alter table public.fiscal_settings alter column fiscal_type set default 'eTicketo';

-- 2) Cenové kategórie organizátora (ZŤP, dieťa, študent, senior…) — vyberajú
--    sa v pokladni pri každej vstupenke na ktorékoľvek jeho podujatie.
--    Zľava v % z ceny sedadla, resp. základnej ceny podujatia; cenu počíta server.
create table if not exists public.pos_cenove_kategorie (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  nazov text not null check (char_length(trim(nazov)) between 1 and 60),
  zlava_pct numeric(5,2) not null check (zlava_pct >= 0 and zlava_pct <= 100),
  poradie integer not null default 0,
  aktivna boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists pos_cenove_kategorie_nazov_uq
  on public.pos_cenove_kategorie (organizer_id, lower(nazov));
create index if not exists pos_cenove_kategorie_org_idx
  on public.pos_cenove_kategorie (organizer_id, poradie);

alter table public.pos_cenove_kategorie enable row level security;
-- Číta a mení sa len cez serverové funkcie (service role); politika pre
-- vlastníka a admina, keby sa čítala priamo.
drop policy if exists pos_cenove_kategorie_vlastnik on public.pos_cenove_kategorie;
create policy pos_cenove_kategorie_vlastnik on public.pos_cenove_kategorie
  for select to authenticated
  using (organizer_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
revoke all on public.pos_cenove_kategorie from anon;

-- Ktorá kategória sa predala (štatistika ZŤP / detí); cena je v unit_price.
alter table public.order_items
  add column if not exists pos_kategoria_id uuid references public.pos_cenove_kategorie(id) on delete set null;
