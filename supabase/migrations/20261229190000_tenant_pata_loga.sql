-- Whitelabel: logá v pätke webu tenanta (napr. „Financované Európskou úniou“
-- a „Plán obnovy“ na maxiticket.sk). Zoznam [{ "src": "https://…", "alt": "…" }],
-- zobrazí sa len na doméne tenanta (a v náhľade), nie na eticketo.eu.
-- Rollback: supabase/migrations/rollback/20261229190000_tenant_pata_loga.down.sql
alter table public.tenant_settings
  add column if not exists pata_loga jsonb not null default '[]'::jsonb;
comment on column public.tenant_settings.pata_loga is
  'Logá v pätke: [{src: https adresa obrázka, alt: popis}].';

-- Spodný riadok pätky tenanta namiesto „© eTicketo…“; {rok} sa nahradí
-- aktuálnym rokom. Vedľa neho sa vždy ukáže „<značka> powered by eTicketo“.
alter table public.tenant_settings
  add column if not exists pata_text text;
comment on column public.tenant_settings.pata_text is
  'Text práv v pätke, napr. ©2004–{rok} MaxiTicket s.r.o. | Všetky práva vyhradené.';
