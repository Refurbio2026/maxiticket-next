-- Kupón typu „za každých N vstupeniek je M zdarma" (napr. kúp 3, zaplatíš 2).
-- Požiadavka Tonyho a Stanislavy z Telegram skupiny, 14. 12. 2026.
--
-- discount_type = 'bundle': bundle_size = N, bundle_free = M (M < N).
-- Zadarmo sú vždy NAJLACNEJŠIE vstupenky v objednávke — inak by sa dala
-- k lacnému lístku „zdarma" priradiť drahá VIP vstupenka.
--
-- Zľavu stále počíta jediná funkcia `check_coupon` so zámkom na kupóne.
-- Pribudol jej parameter `p_unit_prices` (ceny jednotlivých vstupeniek,
-- jedna položka = jeden kus); posiela ho server z vlastného ocenenia, nikdy
-- klient. Ostatné typy ho ignorujú.

alter table public.coupons
  add column if not exists bundle_size integer,
  add column if not exists bundle_free integer;

alter table public.coupons drop constraint if exists coupons_discount_type_check;
alter table public.coupons
  add constraint coupons_discount_type_check
    check (discount_type in ('percent', 'amount', 'bundle'));

alter table public.coupons drop constraint if exists coupons_balik_tvar;
alter table public.coupons
  add constraint coupons_balik_tvar check (
    discount_type <> 'bundle'
    or (
      bundle_size between 2 and 50
      and bundle_free between 1 and 49
      and bundle_free < bundle_size
    )
  );

drop function if exists public.check_coupon(text, uuid, numeric, text, boolean);

create or replace function public.check_coupon(
  p_code text, p_event_id uuid, p_amount numeric,
  p_email text default null, p_claim boolean default false,
  p_unit_prices numeric[] default null)
returns table(coupon_id uuid, discount numeric, error_code text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c public.coupons%rowtype;
  v_owner uuid;
  v_used int;
  v_disc numeric;
  v_free int;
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

  if c.event_id is not null then
    if c.event_id is distinct from p_event_id then
      return query select c.id, 0::numeric, 'wrong_event'::text;
      return;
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

  if c.discount_type = 'bundle' then
    -- Za každých bundle_size kusov je bundle_free najlacnejších zdarma.
    v_free := (coalesce(cardinality(p_unit_prices), 0) / c.bundle_size) * c.bundle_free;
    if v_free <= 0 then
      return query select c.id, 0::numeric, 'bundle_min'::text;
      return;
    end if;
    select coalesce(sum(x), 0) into v_disc
      from (
        select x from unnest(p_unit_prices) as u(x)
         where x > 0
         order by x asc
         limit v_free
      ) najlacnejsie;
  elsif c.discount_type = 'percent' then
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

revoke execute on function public.check_coupon(text, uuid, numeric, text, boolean, numeric[])
  from anon, authenticated, public;
grant execute on function public.check_coupon(text, uuid, numeric, text, boolean, numeric[])
  to service_role;
