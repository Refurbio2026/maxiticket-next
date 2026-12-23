-- Dizajn vstupenky: logá partnerov a text pod názvom podujatia, na organizátora
-- (platí pre všetky jeho podujatia) a doplnkovo na podujatie. Hlavné logo,
-- farba a text nad pätkou ostávajú v existujúcich stĺpcoch profilu
-- (logo_url, accent_color, ticket_info, ticket_show_organizer).
--
-- Logá sú adresy v našom úložisku (bucket event-images); server ich do PDF
-- stiahne len z neho. Najviac 6 na organizátora a 6 na podujatie.
--
-- Rollback:
--   alter table public.profiles drop column if exists ticket_loga, drop column if exists ticket_text_hore;
--   alter table public.events drop column if exists ticket_loga, drop column if exists ticket_text_hore;
alter table public.profiles
  add column if not exists ticket_loga text[] not null default '{}'
    check (cardinality(ticket_loga) <= 6),
  add column if not exists ticket_text_hore text
    check (ticket_text_hore is null or char_length(ticket_text_hore) <= 200);

alter table public.events
  add column if not exists ticket_loga text[] not null default '{}'
    check (cardinality(ticket_loga) <= 6),
  add column if not exists ticket_text_hore text
    check (ticket_text_hore is null or char_length(ticket_text_hore) <= 200);

comment on column public.profiles.ticket_loga is 'Logá partnerov na vstupenke (adresy v úložisku), max 6.';
comment on column public.profiles.ticket_text_hore is 'Text pod názvom podujatia na vstupenke, max 200 znakov.';
comment on column public.events.ticket_loga is 'Logá partnerov tohto podujatia, pridávajú sa k logám organizátora.';
comment on column public.events.ticket_text_hore is 'Text pod názvom pre toto podujatie; prebíja text organizátora.';
