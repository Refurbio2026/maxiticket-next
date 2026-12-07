-- Materiály od organizátora (plagáty, videá, PDF) priamo pri podujatí.
--
-- Doteraz sa dal uložiť len odkaz na Drive či WeTransfer — ten po týždni
-- expiruje a materiál zmizne. Súkromný bucket: žiadna verejná adresa,
-- žiadne RLS politiky pre klienta. Nahráva sa cez jednorazový podpísaný
-- odkaz, ktorý vydá server až po overení, že volajúci smie k podujatiu
-- (event-marketing.functions.ts); sťahuje sa cez krátkodobý podpísaný odkaz.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketing-materialy',
  'marketing-materialy',
  false,
  104857600, -- 100 MB
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
    'application/pdf',
    'video/mp4', 'video/quicktime', 'video/webm'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.event_marketing_items
  add column if not exists subor_cesta text,
  add column if not exists subor_nazov text,
  add column if not exists subor_typ text,
  add column if not exists subor_velkost bigint;
