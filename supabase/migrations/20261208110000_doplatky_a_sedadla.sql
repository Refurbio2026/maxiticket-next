-- Audit 8. 12. 2026, kritické nálezy 2 a 3.
--
-- 1) issue_tickets pretypovala seat_id na uuid, hoci tickets.seat_id je text
--    v tvare "<tvar>::r1c2". Prvá zaplatená webová objednávka so sedadlom by
--    skončila bez vstupeniek (pokladňa vkladá inou cestou, preto sa to neukázalo).
--
-- 2) claim_order_paid preklápala na "paid" čokoľvek okrem "paid" — aj
--    vypršanú, zrušenú, neúspešnú a refundovanú objednávku. Neskorý doplatok
--    tak vydal vstupenky na sedadlo predané inému alebo na zrušené podujatie.
--    Teraz preklápa len rozrobenú objednávku; platbu na uzavretú objednávku
--    zapíše volajúci ako "treba vrátiť" (order-settlement.server.ts).

create or replace function public.issue_tickets(p_order_id uuid, p_tickets jsonb)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_pocet int;
begin
  perform 1 from public.orders where id = p_order_id for update;

  if exists (select 1 from public.tickets where order_id = p_order_id) then
    return 0;
  end if;

  insert into public.tickets (id, order_id, event_id, event_date_id, seat_id, seat_label, qr_code, qr_token)
  select (t->>'id')::uuid,
         p_order_id,
         (t->>'event_id')::uuid,
         (t->>'event_date_id')::uuid,
         nullif(t->>'seat_id', ''),
         t->>'seat_label',
         t->>'qr_code',
         t->>'qr_token'
    from jsonb_array_elements(p_tickets) as t;

  get diagnostics v_pocet = row_count;
  return v_pocet;
end $function$;

create or replace function public.claim_order_paid(p_order_id uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_pocet int;
begin
  update public.orders
     set status = 'paid'::order_status,
         paid_at = coalesce(paid_at, now())
   where id = p_order_id
     and status in ('pending'::order_status, 'awaiting_payment'::order_status);
  get diagnostics v_pocet = row_count;
  return v_pocet = 1;
end $function$;
