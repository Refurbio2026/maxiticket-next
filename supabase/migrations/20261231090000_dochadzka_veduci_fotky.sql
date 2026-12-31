-- Dochádzka: vedúci, fotky pri dni, zamestnanci nevidia záznamy ostatných.
--
-- `veduci` = zamestnanec, ktorý vidí dochádzku všetkých (hlavný účet).
-- Ostatní zamestnanci vidia len seba. Admin, ktorý nie je zamestnancom,
-- vidí všetkých ako doteraz.

alter table public.zamestnanci add column if not exists veduci boolean not null default false;

-- Fotky k dňu: cesty v súkromnom buckete `dochadzka-fotky` (<user_id>/<den>/<uuid>.<ext>).
alter table public.dochadzka add column if not exists fotky jsonb not null default '[]'::jsonb;

create or replace function public.vidi_dochadzku_vsetkych(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(p_uid, 'admin')
    and (
      exists (select 1 from public.zamestnanci z where z.user_id = p_uid and z.veduci)
      or not exists (select 1 from public.zamestnanci z where z.user_id = p_uid and z.aktivny)
    );
$$;
revoke all on function public.vidi_dochadzku_vsetkych(uuid) from public, anon;
grant execute on function public.vidi_dochadzku_vsetkych(uuid) to authenticated, service_role;

drop policy if exists zamestnanci_select on public.zamestnanci;
create policy zamestnanci_select on public.zamestnanci for select to authenticated
  using (user_id = auth.uid() or public.vidi_dochadzku_vsetkych(auth.uid()));
drop policy if exists dochadzka_select on public.dochadzka;
create policy dochadzka_select on public.dochadzka for select to authenticated
  using (user_id = auth.uid() or public.vidi_dochadzku_vsetkych(auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dochadzka-fotky', 'dochadzka-fotky', false, 10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;
