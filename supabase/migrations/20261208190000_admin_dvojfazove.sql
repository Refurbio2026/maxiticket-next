-- Dvojfázové overenie (TOTP) pre adminov — vynútené v databáze.
--
-- Všetky RLS politiky s admin prístupom idú cez has_role(…, 'admin'). Keď sa
-- volajúci pýta SÁM NA SEBA (_user_id = auth.uid()) a jeho token nemá úroveň
-- aal2 (heslo + kód z aplikácie), admin práva sa mu neuznajú — ani cez API
-- priamo, nielen cez server funkcie (tie stráži `requireSupabaseAuth`).
--
-- Bez zmeny ostáva:
--   - service role a SQL bez JWT (cron, server, migrácie),
--   - otázka na INÉHO používateľa (napr. či je X admin),
--   - ostatné roly (organizer, user).
-- Rolu si klient číta cez politiku user_roles_self_select (bez has_role),
-- takže admin s aal1 vie, že je admin, a appka mu ukáže zadanie kódu.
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
    )
$function$;
