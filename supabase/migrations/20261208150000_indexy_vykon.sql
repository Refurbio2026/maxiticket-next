-- Audit 8. 12. 2026 — chýbajúce indexy.
--   payment_vs           párovanie bankových výpisov podľa variabilného symbolu
--   lower(customer_email) „Moje vstupenky" a limity na e-mail
--   created_at           „práve kupuje" na úvodnej stránke (posledných 15 min)
create index if not exists orders_payment_vs_idx on public.orders (payment_vs) where payment_vs is not null;
create index if not exists orders_customer_email_lower_idx on public.orders (lower(customer_email));
create index if not exists orders_created_at_idx on public.orders (created_at desc);
