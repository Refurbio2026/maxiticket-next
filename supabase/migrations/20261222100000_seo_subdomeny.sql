-- SEO subdomény organizátora (<subdoména>.eticketo.eu): vlastný titulok a popis
-- pre vyhľadávače a overovací kód Google Search Console.
--
-- Overovací kód je len hodnota atribútu `content` z meta tagu
-- `google-site-verification` — nikdy celé HTML, nech sa do hlavičky stránky
-- nedá vložiť nič iné.
alter table public.profiles
  add column if not exists seo_title text
    check (seo_title is null or char_length(seo_title) <= 70),
  add column if not exists seo_description text
    check (seo_description is null or char_length(seo_description) <= 160),
  add column if not exists google_site_verification text
    check (google_site_verification is null or google_site_verification ~ '^[A-Za-z0-9_-]{20,100}$');

comment on column public.profiles.seo_title is 'Titulok subdomény organizátora vo vyhľadávači (max 70 znakov).';
comment on column public.profiles.seo_description is 'Popis subdomény organizátora vo vyhľadávači (max 160 znakov).';
comment on column public.profiles.google_site_verification is 'Hodnota content z meta tagu google-site-verification (Google Search Console).';
