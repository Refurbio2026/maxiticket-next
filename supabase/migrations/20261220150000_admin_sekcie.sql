-- Oprávnenia adminov podľa sekcií administrácie.
--
-- Riadok = admin má obmedzený prístup na vymenované sekcie. ŽIADNY riadok =
-- plný prístup (tak ostávajú všetci doterajší admini). Vynucuje to server
-- (requireSupabaseAuth podľa súboru a názvu volanej funkcie), nie RLS.
-- Prístup len service role — RLS zapnutá bez politík.
create table if not exists public.admin_sekcie (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sekcie text[] not null default '{}',
  upravil uuid references auth.users (id) on delete set null,
  upravene_at timestamptz not null default now(),
  constraint admin_sekcie_zname check (
    sekcie <@ array['prehlad','eticketo','podujatia','predaj','pokladna','data','financie','marketing','system','reporty']::text[]
  )
);

alter table public.admin_sekcie enable row level security;
revoke all on public.admin_sekcie from anon, authenticated;

comment on table public.admin_sekcie is
  'Obmedzenie admina na sekcie administrácie; bez riadku = plný prístup.';
