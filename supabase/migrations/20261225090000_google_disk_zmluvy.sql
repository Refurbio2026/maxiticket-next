-- Google Disk: kópia súboru zmluvy v priečinku eTicketo/Zmluvy.
-- Prístupy (OAuth klient, refresh token) idú do integration_credentials
-- pod provider 'google_drive' — nová tabuľka netreba.
alter table public.zmluvy
  add column if not exists google_drive_id text,
  add column if not exists google_drive_url text;

comment on column public.zmluvy.google_drive_id is 'Id kópie súboru na Google Disku (eTicketo/Zmluvy); NULL = na Disk ešte nenahraté.';
comment on column public.zmluvy.google_drive_url is 'Odkaz na kópiu súboru na Google Disku.';
