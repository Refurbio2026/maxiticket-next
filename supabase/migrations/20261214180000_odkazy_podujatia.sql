-- Odkazy pri podujatí: video (YouTube, Vimeo), sociálne siete (Instagram,
-- TikTok, Facebook, Spotify…) a ľubovoľná stránka. Požiadavka Tonyho
-- z Telegram skupiny, 14. 12. 2026.
--
-- Pole objektov {url, nazov?}. Databáza stráži tvar a len https adresy —
-- odkaz sa vykresľuje na verejnej stránke, `javascript:` by bola diera.
-- Ukazuje sa verejne, preto anon dostane stĺpcový grant (na `events` nemá
-- tabuľkový select, len vymenované stĺpce bez scanner_token).
alter table public.events
  add column if not exists media_links jsonb not null default '[]'::jsonb;

alter table public.events
  drop constraint if exists events_media_links_tvar;
alter table public.events
  add constraint events_media_links_tvar check (
    jsonb_typeof(media_links) = 'array'
    and jsonb_array_length(media_links) <= 12
    and not jsonb_path_exists(
      media_links,
      '$[*] ? (@.type() != "object" || !exists(@.url) || !(@.url like_regex "^https://"))'
    )
  );

grant select (media_links) on public.events to anon;
