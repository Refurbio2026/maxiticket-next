-- Typ vstupenky so zľavou o pevnú sumu (napr. −3 €), ET-165.
--
-- Doteraz mal typ buď pevnú cenu (`price`), alebo zľavu v % (`discount_pct`).
-- Pri sále s viacerými cenovými zónami sa zľavnená vstupenka nedala nastaviť
-- pevnou cenou (každá zóna stojí inak) a percento nesedí, keď je zľava v eurách.
-- `discount_amount` sa odpočíta od ceny zóny sedadla (bez sedadla od základnej
-- ceny podujatia), výsledok nikdy neklesne pod nulu. Výpočet je v `cenaTypu`.

alter table public.ticket_types
  add column if not exists discount_amount numeric(10, 2);

alter table public.ticket_types
  add constraint ticket_types_discount_amount_kladna
    check (discount_amount is null or discount_amount > 0);

-- Typ má najviac jeden druh zľavy.
alter table public.ticket_types
  add constraint ticket_types_jedna_zlava
    check (discount_pct is null or discount_amount is null);

comment on column public.ticket_types.discount_amount is
  'Zľava o pevnú sumu v mene podujatia, odpočíta sa od ceny zóny / základnej ceny (cenaTypu).';
