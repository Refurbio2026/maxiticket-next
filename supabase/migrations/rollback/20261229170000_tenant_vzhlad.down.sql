alter table public.tenant_settings
  drop column if exists logo_tmave_url,
  drop column if exists favicon_url;
