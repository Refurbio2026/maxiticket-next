-- Kupóny a pokladničné doklady: priamy zápis z klienta zavretý.
--
-- NÁLEZ AUDITU (8. 12. 2026), KRITICKÝ: politika `coupons_owner_all` púšťala
-- zápis každému prihlásenému s `organizer_id = auth.uid()` — aj bežnému
-- zákazníkovi — a nekontrolovala, komu patrí `event_id`. `check_coupon` pri
-- kupóne na podujatie overoval len zhodu podujatia. Ktokoľvek s účtom si tak
-- mohol cez verejné PostgREST API vyrobiť 100 % kupón na cudzie podujatie.
-- Overené: z 1503 kupónov žiadny nemá cudzie podujatie, uplatnenie 0.
--
-- Všetky zápisy idú cez serverové funkcie (service role), ktoré vlastníctvo
-- kontrolujú, takže klient priamy zápis nepotrebuje. To isté pre uzávierky
-- a doklady pokladne a fiškálne doklady — sú to zmrazené účtovné záznamy,
-- organizátor ich nemá vedieť prepísať.

revoke insert, update, delete on public.coupons from anon, authenticated;
revoke insert, update, delete on public.pos_closings from anon, authenticated;
revoke insert, update, delete on public.pos_documents from anon, authenticated;
revoke insert, update, delete on public.fiscal_receipts from anon, authenticated;

-- Obrana do hĺbky: aj keby sa zápis niekedy znova otvoril.
CREATE OR REPLACE FUNCTION public.check_coupon(p_code text, p_event_id uuid, p_amount numeric, p_email text DEFAULT NULL::text, p_claim boolean DEFAULT false)
 RETURNS TABLE(coupon_id uuid, discount numeric, error_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.coupons%rowtype;
  v_owner uuid;
  v_used int;
  v_disc numeric;
  v_today date := (now() at time zone 'Europe/Bratislava')::date;
begin
  select * into c from public.coupons
   where upper(code) = upper(btrim(p_code))
   for update;

  if not found then
    return query select null::uuid, 0::numeric, 'not_found'::text;
    return;
  end if;

  if c.status <> 'active' then
    return query select c.id, 0::numeric, 'inactive'::text;
    return;
  end if;

  if c.valid_from is not null and v_today < c.valid_from then
    return query select c.id, 0::numeric, 'not_yet'::text;
    return;
  end if;

  if c.valid_until is not null and v_today > c.valid_until then
    return query select c.id, 0::numeric, 'expired'::text;
    return;
  end if;

  -- Kupón viazaný na podujatie platí len naň; kupón organizátora na všetky
  -- jeho podujatia; kupón bez organizátora (od admina) na čokoľvek.
  if c.event_id is not null then
    if c.event_id is distinct from p_event_id then
      return query select c.id, 0::numeric, 'wrong_event'::text;
      return;
    end if;
    -- Kupón na podujatie smie vystaviť len jeho organizátor alebo admin.
    -- Bez tejto kontroly stačil priamy zápis kupónu s cudzím event_id.
    if c.organizer_id is not null then
      select organizer_id into v_owner from public.events where id = c.event_id;
      if v_owner is distinct from c.organizer_id
         and not public.has_role(c.organizer_id, 'admin'::public.app_role) then
        return query select c.id, 0::numeric, 'wrong_event'::text;
        return;
      end if;
    end if;
  elsif c.organizer_id is not null then
    select organizer_id into v_owner from public.events where id = p_event_id;
    if v_owner is distinct from c.organizer_id then
      return query select c.id, 0::numeric, 'wrong_event'::text;
      return;
    end if;
  end if;

  if c.min_order_amount > 0 and p_amount < c.min_order_amount then
    return query select c.id, 0::numeric, 'min_amount'::text;
    return;
  end if;

  -- Poukaz so zostatkom je vyčerpaný vtedy, keď na ňom nič nezostalo —
  -- počet použití ho neobmedzuje, lebo sa smie míňať po častiach.
  if c.remaining_amount is not null then
    if c.remaining_amount <= 0 then
      return query select c.id, 0::numeric, 'exhausted'::text;
      return;
    end if;
  elsif coalesce(c.max_uses, 0) > 0 and c.used_count >= c.max_uses then
    return query select c.id, 0::numeric, 'exhausted'::text;
    return;
  end if;

  if coalesce(c.max_uses_per_email, 0) > 0 and p_email is not null then
    select count(*) into v_used
      from public.coupon_redemptions r
     where r.coupon_id = c.id and lower(r.email) = lower(p_email);
    if v_used >= c.max_uses_per_email then
      return query select c.id, 0::numeric, 'email_limit'::text;
      return;
    end if;
  end if;

  if c.discount_type = 'percent' then
    v_disc := round(p_amount * c.discount_value / 100, 2);
  elsif c.remaining_amount is not null then
    v_disc := c.remaining_amount;
  else
    v_disc := c.discount_value;
  end if;
  if v_disc > p_amount then v_disc := p_amount; end if;

  if p_claim then
    update public.coupons
       set used_count = used_count + 1,
           remaining_amount = case
             when remaining_amount is not null then remaining_amount - v_disc
             else remaining_amount
           end
     where id = c.id;
  end if;

  return query select c.id, v_disc, null::text;
end;
$function$;
