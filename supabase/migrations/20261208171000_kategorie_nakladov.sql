-- Kategória nákladu organizátora (pripomienka Lenky, 17. 11. 2026).
-- Zoznam kategórií je v kóde (`kategorie-nakladov.ts`); stĺpec je text bez
-- obmedzenia, aby nová kategória nepotrebovala migráciu a stará nezmizla
-- z už zapísaných nákladov. NULL = nezaradené (staršie položky).
alter table public.organizer_costs add column if not exists category text
  check (category is null or length(category) <= 40);
create index if not exists organizer_costs_category_idx on public.organizer_costs (category);
