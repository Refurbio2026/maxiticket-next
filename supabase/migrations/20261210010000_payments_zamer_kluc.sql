-- Refund cez bránu sa nedal zapísať (ET-50, zistené ostrým testom 10. 12. 2026).
--
-- Index payments_zamer_uq (order_id, provider, provider_payment_id) z migrácie
-- 20261208130000 platil aj pre záporné riadky. vratPeniaze() však zapisuje
-- vrátenie s TOU ISTOU referenciou ako pôvodná platba: podľa nej sa refund
-- dopytuje v bráne (skontrolujRefundy) a páruje s výplatou brány (nasaKniha).
-- Index ho odmietol, takže každý refund cez bránu skončil chybou, zákazník
-- nedostal e-mail a vyúčtovanie refund neodpočítalo.
--
-- Unikátnosť zámeru platby (proti dvojitému zápisu z notifikácie, návratu
-- a skenu) potrebujú len nezáporné riadky. Generovaný stĺpec ju preto nesie
-- len pre ne; záporné riadky majú NULL a v unikátnom indexe sa nebijú.
-- Stĺpec závisí od sumy, nie od stavu: riadok platby preklopený z `paid`
-- na `refunded` si kľúč nechá a tá istá platba sa nezapíše druhýkrát.
-- Index je bez podmienky, aby ho vedel použiť upsert cez PostgREST
-- (on_conflict=order_id,provider,zamer_kluc).
alter table public.payments
  add column if not exists zamer_kluc text
  generated always as (case when amount >= 0 then provider_payment_id end) stored;

create unique index if not exists payments_zamer_kluc_uq
  on public.payments (order_id, provider, zamer_kluc);

-- Storno z pokladne a chargeback z banky majú vlastný kľúč udalosti
-- (storno:<objednávka>, chargeback:<pohyb>) a zapisujú sa raz.
-- Čiastočné refundy cez bránu sa môžu opakovať s tou istou referenciou,
-- preto pod tento index nepatria.
create unique index if not exists payments_zaporna_udalost_uq
  on public.payments (order_id, provider, provider_payment_id)
  where amount < 0 and provider_payment_id ~ '^(storno|void|chargeback):';

drop index if exists public.payments_zamer_uq;
