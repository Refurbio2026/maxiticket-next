-- Žiadosti o whitelabel (vlastná značka a doména predaja) z verejnej stránky
-- /whitelabel. Zapisuje len server (service role), číta a vybavuje admin
-- cez server funkcie — anon ani authenticated k tabuľke prístup nemajú.
create table if not exists public.whitelabel_ziadosti (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  firma text not null,
  ico text,
  kontakt_meno text not null,
  email text not null,
  telefon text,
  web text,
  pozadovana_domena text,
  typ_organizacie text,
  podujatia_rocne integer,
  vstupenky_rocne integer,
  poznamka text,
  suhlas_text text not null,
  stav text not null default 'nova'
    check (stav in ('nova', 'kontaktovana', 'v_rieseni', 'prijata', 'zamietnuta')),
  admin_poznamka text,
  vybavil uuid references auth.users(id) on delete set null
);

create index if not exists whitelabel_ziadosti_stav_idx
  on public.whitelabel_ziadosti (stav, created_at desc);

alter table public.whitelabel_ziadosti enable row level security;
revoke all on public.whitelabel_ziadosti from anon, authenticated;
grant all on public.whitelabel_ziadosti to service_role;

drop trigger if exists whitelabel_ziadosti_updated_at on public.whitelabel_ziadosti;
create trigger whitelabel_ziadosti_updated_at
  before update on public.whitelabel_ziadosti
  for each row execute function public.update_updated_at_column();
