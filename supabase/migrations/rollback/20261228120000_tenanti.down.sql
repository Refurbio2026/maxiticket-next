-- Rollback migrácie 20261228120000_tenanti.sql. Existujúce tabuľky sa ňou
-- nemenili, preto stačí zmazať nové objekty. Po spustení zmaž aj riadok
-- version = '20261228120000' zo supabase_migrations.schema_migrations.
drop trigger if exists profiles_subdomena_vs_tenant on public.profiles;
drop function if exists public.profil_subdomena_vs_tenant();
drop table if exists public.tenant_members;
drop table if exists public.tenant_settings;
drop table if exists public.tenant_domains;
drop table if exists public.tenants;
drop function if exists public.tenant_slug_strazca();
