-- Odkaz na Facebook udalosť pri podujatí (pripomienka Lenky, 17. 11. 2026).
-- Ukazuje sa na verejnej stránke podujatia, preto ho anon smie čítať —
-- `anon` má na `events` len stĺpcový grant (bez scanner_token), nový stĺpec
-- treba povoliť výslovne.
alter table public.events
  add column if not exists facebook_event_url text
    check (facebook_event_url is null or (
      length(facebook_event_url) <= 500
      and facebook_event_url ~* '^https://(www\.|m\.|web\.)?(facebook\.com|fb\.me)/'
    ));

grant select (facebook_event_url) on public.events to anon;
