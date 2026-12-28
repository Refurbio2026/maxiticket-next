-- Vrátenie 20261228130000_zlava_o_sumu. Typy so zľavou o sumu by po vrátení
-- predávali za `price` (0) — pred vrátením ich prepnite na inú cenu.
alter table public.ticket_types drop constraint if exists ticket_types_jedna_zlava;
alter table public.ticket_types drop constraint if exists ticket_types_discount_amount_kladna;
alter table public.ticket_types drop column if exists discount_amount;
