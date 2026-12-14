-- Prepínač dvojfázového overenia adminov (14. 12. 2026).
--
-- Dvojfázové overenie (20261208190000_admin_dvojfazove.sql) sa dá dočasne
-- vypnúť, napr. kým admini testujú. Jeden príznak riadi všetky tri miesta:
--   - has_role() v databáze (RLS politiky),
--   - requireSupabaseAuth v server funkciách (číta ho cez service role),
--   - bránu DvojfazoveOverenie v UI (volá admin_2fa_vyzadovane()).
--
-- Predvolene ZAPNUTÉ. Vypnutie / zapnutie je dátová zmena, nie migrácia:
--   update public.platform_settings set admin_2fa_required = false;  -- vypnúť
--   update public.platform_settings set admin_2fa_required = true;   -- zapnúť
-- Server si hodnotu pamätá najviac minútu.

alter table public.platform_settings
  add column if not exists admin_2fa_required boolean not null default true;

-- Chýbajúci riadok = zapnuté (bezpečnejšia strana).
create or replace function public.admin_2fa_vyzadovane()
  returns boolean
  language sql
  stable security definer
  set search_path to 'public'
as $function$
  select coalesce((select admin_2fa_required from public.platform_settings where id), true)
$function$;

revoke all on function public.admin_2fa_vyzadovane() from public;
grant execute on function public.admin_2fa_vyzadovane() to authenticated, service_role;

create or replace function public.has_role(_user_id uuid, _role app_role)
  returns boolean
  language sql
  stable security definer
  set search_path to 'public'
as $function$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
    and (
      _role <> 'admin'
      or auth.jwt() is null
      or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or _user_id is distinct from auth.uid()
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not public.admin_2fa_vyzadovane()
    )
$function$;
