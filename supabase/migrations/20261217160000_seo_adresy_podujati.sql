-- SEO adresy podujatí: /podujatia/<nazov>-<mesto>-<rok> namiesto /events/<uuid>.
--
-- Len pridáva — nový stĺpec, nová tabuľka, nové funkcie. Dnešný kód o nich
-- nevie a funguje ďalej, preto sa migrácia nasadzuje PRED kódom.
--
-- Pravidlá (návrh Stanislavy, schválil Tony 17. 12. 2026):
--   * adresa sa vytvorí sama z názvu, mesta a roka (malé písmená, bez diakritiky,
--     pomlčky) a potom sa už nemení — ani pri pridaní termínu, ani pri premenovaní,
--   * dá sa ručne zmeniť v admine; stará adresa sa zapíše do `event_slug_redirects`
--     a web na ňu odpovedá trvalým presmerovaním (301),
--   * adresa je jedinečná; pri zhode dostane príponu -2, -3…
--
-- Vrátenie späť (dnešný kód stĺpec nepoužíva, takže je to bezpečné):
--   drop trigger if exists trg_events_slug on public.events;
--   drop function if exists public.events_slug();
--   drop function if exists public.vygeneruj_slug_podujatia(uuid, text, text, date, timestamptz);
--   drop function if exists public.slug_z_textu(text);
--   drop table if exists public.event_slug_redirects;
--   alter table public.events drop column if exists slug;

-- 1. Text → časť adresy. Slovenčina, čeština, maďarčina, nemčina.
create or replace function public.slug_z_textu(t text)
returns text
language sql
immutable
set search_path = public
as $$
  select trim(both '-' from left(
    trim(both '-' from regexp_replace(
      translate(
        replace(lower(coalesce(t, '')), 'ß', 'ss'),
        'áäàâãåāčćçďđéěèêëēíìîïīĺľłňńñóôöőòõøōŕřšśşťţúůüűùûūýÿžźż',
        'aaaaaaacccddeeeeeeiiiiilllnnnoooooooorrsssttuuuuuuuyyzzz'
      ),
      '[^a-z0-9]+', '-', 'g'
    )),
    90
  ));
$$;

-- 2. Odkiaľ sa stará adresa presmeruje. Len server (service role) — RLS bez politík.
create table if not exists public.event_slug_redirects (
  slug text primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists event_slug_redirects_event_idx
  on public.event_slug_redirects (event_id);
alter table public.event_slug_redirects enable row level security;
revoke all on public.event_slug_redirects from anon, authenticated;

-- 3. Stĺpec na podujatí.
alter table public.events add column if not exists slug text;
alter table public.events drop constraint if exists events_slug_format;
alter table public.events add constraint events_slug_format
  check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100));
create unique index if not exists events_slug_key on public.events (slug);

-- `anon` má na `events` len stĺpcové granty (scanner_token zámerne chýba).
-- Bez tohto by verejný katalóg z prehliadača adresu nevidel.
grant select (slug) on public.events to anon;

-- 4. Návrh adresy pre jedno podujatie, už jedinečný.
create or replace function public.vygeneruj_slug_podujatia(
  p_id uuid, p_title text, p_city text, p_date date, p_created timestamptz
)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v_nazov text := public.slug_z_textu(p_title);
  v_mesto text := public.slug_z_textu(p_city);
  v_rok text := to_char(coalesce(p_date, (coalesce(p_created, now()) at time zone 'Europe/Bratislava')::date), 'YYYY');
  v_zaklad text;
  v_kandidat text;
  v_n int := 1;
begin
  if v_nazov = '' then v_nazov := 'podujatie'; end if;
  v_zaklad := v_nazov;
  -- Mesto a rok len vtedy, keď ich názov ešte neobsahuje
  -- („…-2026-2026" ani „…-trencin-trencin" nechceme).
  if v_mesto <> '' and position(v_mesto in v_nazov) = 0 then
    v_zaklad := v_zaklad || '-' || v_mesto;
  end if;
  if position(v_rok in v_nazov) = 0 then
    v_zaklad := v_zaklad || '-' || v_rok;
  end if;
  v_zaklad := trim(both '-' from left(v_zaklad, 95));

  v_kandidat := v_zaklad;
  loop
    exit when not exists (select 1 from public.events where slug = v_kandidat and id <> p_id)
          and not exists (select 1 from public.event_slug_redirects where slug = v_kandidat and event_id <> p_id);
    v_n := v_n + 1;
    v_kandidat := v_zaklad || '-' || v_n;
  end loop;
  return v_kandidat;
end;
$$;

-- 5. Trigger: doplní chýbajúcu adresu a pri zmene si zapamätá starú.
create or replace function public.events_slug()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug := public.vygeneruj_slug_podujatia(
      new.id, new.title, new.city, new.event_date, new.created_at
    );
  end if;

  if tg_op = 'UPDATE' and old.slug is not null and new.slug is distinct from old.slug then
    insert into public.event_slug_redirects (slug, event_id)
    values (old.slug, new.id)
    on conflict (slug) do update set event_id = excluded.event_id, created_at = now();
  end if;

  -- Živá adresa má prednosť pred presmerovaním na rovnakom texte.
  delete from public.event_slug_redirects where slug = new.slug;
  return new;
end;
$$;

drop trigger if exists trg_events_slug on public.events;
create trigger trg_events_slug
  before insert or update of slug on public.events
  for each row execute function public.events_slug();

-- 6. Doplnenie existujúcich podujatí — po jednom, od najstaršieho, aby čistú
-- adresu dostalo pôvodné podujatie a novšia kópia príponu.
do $$
declare
  r record;
begin
  for r in select id from public.events where slug is null order by created_at, id loop
    update public.events set slug = null where id = r.id;
  end loop;
end;
$$;
