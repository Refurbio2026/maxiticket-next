alter table public.performers
  drop column if exists wiki_title,
  drop column if exists wiki_lang,
  drop column if exists wiki_url,
  drop column if exists wiki_extract,
  drop column if exists wiki_fetched_at;
