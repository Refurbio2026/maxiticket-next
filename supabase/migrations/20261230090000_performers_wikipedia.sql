-- Účinkujúci: úvod článku z Wikipédie (sk/cs) s uvedením zdroja.
--
-- Text z Wikipédie je pod licenciou CC BY-SA 4.0 — smie sa zobraziť len
-- s odkazom na článok a licenciu. Preto je oddelený od vlastného `bio`
-- (ten píše človek v admine) a nesie si názov článku, jazyk a adresu.
-- Obrázky z Wikipédie sa nepreberajú (každý má vlastnú licenciu a autora).
-- Plní ho skript scripts/wikipedia/umelci-z-wikipedie.mjs.
-- Rollback: supabase/migrations/rollback/20261230090000_performers_wikipedia.down.sql
alter table public.performers
  add column if not exists wiki_title text,
  add column if not exists wiki_lang text check (wiki_lang is null or wiki_lang in ('sk', 'cs', 'en')),
  add column if not exists wiki_url text,
  add column if not exists wiki_extract text,
  add column if not exists wiki_fetched_at timestamptz;
