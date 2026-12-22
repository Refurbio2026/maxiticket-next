-- Akcentová farba organizátora na PDF vstupenke (A6). NULL = farba eTicketa.
-- Len tvar #RRGGBB, nech sa do PDF nedostane nič iné.
alter table public.profiles
  add column if not exists accent_color text
  check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$');

comment on column public.profiles.accent_color is
  'Akcentová farba organizátora na vstupenke (#RRGGBB). NULL = farba eTicketa.';
