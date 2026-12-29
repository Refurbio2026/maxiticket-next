-- Whitelabel, fáza 2 (vzhľad): tmavé logo a favicon tenanta.
--
-- Doména tenanta sa odteraz obsluhuje: server podľa hlavičky Host nájde
-- tenanta (tenant_domains → tenants v stave 'aktivny') a web ukáže jeho logo,
-- farby a názov. Dáta (podujatia, objednávky) sú spoločné — oddelenie dát
-- podľa tenanta príde v ďalšej fáze.
-- Rollback: supabase/migrations/rollback/20261229170000_tenant_vzhlad.down.sql

alter table public.tenant_settings
  add column if not exists logo_tmave_url text,
  add column if not exists favicon_url text;

comment on column public.tenant_settings.logo_url is
  'Logo na svetlé pozadie (https adresa obrázka).';
comment on column public.tenant_settings.logo_tmave_url is
  'Logo na tmavé pozadie; bez neho sa aj v tmavom režime použije logo_url.';
comment on column public.tenant_settings.favicon_url is
  'Ikona v karte prehliadača (SVG alebo PNG).';
