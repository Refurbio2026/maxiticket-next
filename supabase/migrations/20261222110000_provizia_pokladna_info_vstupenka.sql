-- 1) Provízia z predaja v pokladni zvlášť od online predaja.
--    `commission_rate` ostáva sadzbou online predaja (a doterajšou sadzbou);
--    `commission_rate_pos` NULL = pokladňa má tú istú sadzbu ako online.
--    Tým sa nič, čo dnes platí, nezmení, kým admin sadzbu pokladne nezadá.
alter table public.profiles
  add column if not exists commission_rate_pos numeric(5,2)
    check (commission_rate_pos is null or (commission_rate_pos >= 0 and commission_rate_pos <= 100));
comment on column public.profiles.commission_rate_pos is
  'Provízia z predaja v pokladni (%). NULL = rovnaká ako commission_rate (online).';

-- 2) Protokol si zmrazí aj sadzbu a základ pokladne — neskoršia zmena sadzby
--    nesmie prepísať, čo bolo odsúhlasené.
alter table public.settlements
  add column if not exists commission_rate_pos numeric(5,2),
  add column if not exists pos_base_amount numeric(12,2);
comment on column public.settlements.commission_rate_pos is 'Zmrazená sadzba provízie z pokladne (%). NULL = protokol pred rozdelením sadzieb.';
comment on column public.settlements.pos_base_amount is 'Základ provízie z pokladne (tržba − vrátené). NULL = protokol pred rozdelením sadzieb.';

-- 3) Údaje o organizátorovi (usporiadateľovi) na vstupenke — nastavuje admin.
--    Len text; obchodné meno, IČO a adresa sa berú z fakturačných údajov.
alter table public.profiles
  add column if not exists ticket_info text
    check (ticket_info is null or char_length(ticket_info) <= 300),
  add column if not exists ticket_show_organizer boolean not null default true;
comment on column public.profiles.ticket_info is 'Doplňujúci text organizátora na vstupenke (kontakt, pokyny), max 300 znakov.';
comment on column public.profiles.ticket_show_organizer is 'Či sa na vstupenke tlačí usporiadateľ (obchodné meno, IČO, adresa).';
