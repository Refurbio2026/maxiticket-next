-- Prihlásenie na newsletter z webu s potvrdením e-mailom (double opt-in).
--
-- Z formulára v pätke môže ktokoľvek napísať cudziu adresu. Kým majiteľ
-- schránky neklikne na odkaz v potvrdzovacom e-maile, súhlas nie je
-- preukázaný a kontakt do Breva nejde.
--
-- Súhlas daný pri nákupe sa považuje za potvrdený rovno — e-mail
-- objednávky je ten, na ktorý chodia vstupenky.

alter table public.newsletter_subscribers
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirm_sent_at timestamptz;

update public.newsletter_subscribers
  set confirmed_at = consent_at
  where confirmed_at is null and source = 'checkout';
