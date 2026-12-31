// Hero titulky — variant A (predloha 30. 12. 2026).
//
// Všetko na stred: nadpis, podtext, vyhľadávanie (Čo hľadáš / Kde / Kedy),
// filtre žánrov a dve karty „Najbližšie podujatia“. Naklonená koláž vpravo
// je preč.
//
// Hero má stále tmavé pozadie (fotka s tmavým prekrytím), preto je obalený
// triedou `dark` — vnútri platia tmavé farby aj vo svetlej téme a text na
// fotke má kontrast. Spodok plynule prejde do pozadia stránky.
//
// Mestá, dátumy, žánre aj návrhy sú zo zverejnených budúcich podujatí.
// Hľadá sa bez ohľadu na diakritiku a veľké písmená.
import { useEffect, useMemo, useRef, useState } from "react";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEvents, type EventRecord } from "@/hooks/use-events";
import hero from "@/assets/hero-concert.jpg";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { kategoriaKluc, nazovKategorie } from "@/lib/kategorie";
import {
  bezDiakritiky,
  dniSPodujatim,
  isoDen,
  kartyDoHero,
  tentoVikend,
  type HeroKarta,
} from "@/lib/hero-podujatia";
import { useI18n } from "@/hooks/use-i18n";
import { useHeroKarty } from "@/hooks/use-hero-karty";
import { cn } from "@/lib/utils";

type Otvorene = "" | "q" | "mesto" | "datum";
type Kedy =
  { typ: "kedykolvek" } | { typ: "dnes" } | { typ: "vikend" } | { typ: "den"; den: string };

const LOKALIZACIA: Record<string, string> = {
  sk: "sk-SK",
  en: "en-GB",
  de: "de-DE",
  hu: "hu-HU",
  uk: "uk-UA",
  pl: "pl-PL",
  fr: "fr-FR",
};

function dnesIso(): string {
  return isoDen(new Date());
}

export function Hero({ pociatocne }: { pociatocne?: EventRecord[] } = {}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const loc = LOKALIZACIA[lang] ?? "sk-SK";
  const { data: podujatia = [] } = useEvents({ pociatocne });
  const karty = useHeroKarty(pociatocne);

  const [q, setQ] = useState("");
  const [mesto, setMesto] = useState("");
  const [kedy, setKedy] = useState<Kedy>({ typ: "kedykolvek" });
  const [otvorene, setOtvorene] = useState<Otvorene>("");
  const [aktivny, setAktivny] = useState(-1);
  const obal = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mestoBtn = useRef<HTMLButtonElement>(null);
  const datumBtn = useRef<HTMLButtonElement>(null);

  const dnes = dnesIso();
  const buduce = useMemo(() => podujatia.filter((e) => e.event_date >= dnes), [podujatia, dnes]);

  const mesta = useMemo(
    () =>
      Array.from(new Set(buduce.map((e) => e.city).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, "sk"),
      ),
    [buduce],
  );

  const zanre = useMemo(() => {
    const k = new Map<string, number>();
    for (const e of buduce) {
      const kl = kategoriaKluc(e.category);
      if (kl) k.set(kl, (k.get(kl) ?? 0) + 1);
    }
    return Array.from(k.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([kl]) => kl);
  }, [buduce]);

  const navrhy = useMemo(() => {
    const hladam = bezDiakritiky(q.trim());
    if (!hladam) return [];
    return buduce
      .filter((e) =>
        bezDiakritiky([e.title, e.city, e.venue, e.category].filter(Boolean).join(" ")).includes(
          hladam,
        ),
      )
      .sort((a, b) => a.event_date.localeCompare(b.event_date))
      .slice(0, 6);
  }, [q, buduce]);

  // Zatvorenie klikom mimo a cez Esc (fokus sa vráti na pole, ktoré okno otvorilo).
  useEffect(() => {
    if (!otvorene) return;
    const mimo = (ev: MouseEvent) => {
      if (obal.current && !obal.current.contains(ev.target as Node)) setOtvorene("");
    };
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      const z = otvorene;
      setOtvorene("");
      (z === "q" ? inputRef : z === "mesto" ? mestoBtn : datumBtn).current?.focus();
    };
    document.addEventListener("mousedown", mimo);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", mimo);
      document.removeEventListener("keydown", esc);
    };
  }, [otvorene]);

  const popisKedy = (k: Kedy) =>
    k.typ === "kedykolvek"
      ? t("ui.kedykolvek")
      : k.typ === "dnes"
        ? t("ui.hero_dnes")
        : k.typ === "vikend"
          ? t("ui.tento_vikend")
          : new Date(`${k.den}T00:00:00`).toLocaleDateString(loc, {
              day: "numeric",
              month: "long",
            });

  const hladaj = () => {
    const search: Record<string, string> = {};
    if (q.trim()) search.q = q.trim();
    if (mesto) search.city = mesto;
    if (kedy.typ === "dnes") search.date = dnes;
    if (kedy.typ === "den") search.date = kedy.den;
    if (kedy.typ === "vikend") {
      const v = tentoVikend(new Date());
      search.date = v.od;
      search.do = v.do;
    }
    setOtvorene("");
    navigate({ to: "/events", search });
  };

  const onKlavesQ = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && navrhy.length) {
      e.preventDefault();
      setOtvorene("q");
      setAktivny((i) => (i + 1) % navrhy.length);
    } else if (e.key === "ArrowUp" && navrhy.length) {
      e.preventDefault();
      setAktivny((i) => (i <= 0 ? navrhy.length - 1 : i - 1));
    } else if (e.key === "Enter" && otvorene === "q" && aktivny >= 0 && navrhy[aktivny]) {
      e.preventDefault();
      navigate(odkazNaPodujatie(navrhy[aktivny]));
    }
  };

  const pole =
    "rounded-2xl px-4 py-2.5 text-left transition-colors hover:bg-white/[0.06] focus-within:bg-white/[0.06] md:px-5 md:py-3";
  const stitokPola = "block text-[13px] font-semibold text-[var(--hero-akcent,#ffb020)]";
  const okno =
    "absolute top-[calc(100%+10px)] z-30 box-border rounded-[var(--frame-radius)] [--frame-radius:20px] [--frame-border:1px] border border-white/15 bg-[#171726] shadow-[0_24px_60px_rgba(0,0,0,.6)]";

  return (
    <>
      <section data-hero className="dark relative z-10 bg-[#05060f] text-white">
        {/* Fotka a prekrytie sú orezané zvlášť, aby otvorený kalendár či zoznam miest mohol presahovať pod hero. */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-[762px] overflow-hidden">
          <img
            src={hero}
            alt=""
            aria-hidden
            width={1920}
            height={1080}
            className="absolute inset-x-0 top-0 h-[760px] w-full object-cover object-[50%_40%]"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[762px] bg-[linear-gradient(180deg,rgba(5,6,15,.62)_0%,rgba(5,6,15,.66)_45%,rgba(5,6,15,.86)_75%,#05060f_100%)]"
          />
        </div>

        <div className="relative mx-auto flex max-w-[1088px] flex-col items-center px-6 pb-14 pt-32 md:pt-[188px]">
          {/* Na jednom riadku len krátke znenie (SK, EN…); dlhšie preklady (DE, HU)
          by na desktope vytlačili stránku do strán — tie sa vyvážene zalomia. */}
          <h1
            className={`text-balance text-center font-display text-[clamp(40px,5.2vw,76px)] font-bold leading-[1.05] tracking-[-0.025em] ${
              `${t("ui.kazdy_zazitok")} ${t("ui.ma_svoj")} ${t("ui.vstup_8af6")}`.length <= 37
                ? "lg:whitespace-nowrap"
                : ""
            }`}
          >
            {t("ui.kazdy_zazitok")} {t("ui.ma_svoj")}{" "}
            <span className="text-[var(--hero-akcent,#ffa01f)]">{t("ui.vstup_8af6")}</span>
          </h1>
          <p className="mt-5 text-balance text-center text-lg leading-normal text-[#e4e0ec] md:text-xl">
            {t("ui.hero_podtext")}
          </p>

          {/* --- vyhľadávanie --- */}
          <div ref={obal} className="relative z-20 mt-11 w-full max-w-[1040px]">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                hladaj();
              }}
              className="ram grid grid-cols-2 [--frame-radius:24px] [--frame-gap:8px] [--frame-border:1px] border border-white/[0.18] bg-[#12121f] shadow-[0_24px_60px_rgba(0,0,0,.45)] md:flex md:flex-wrap md:items-stretch md:gap-1"
            >
              <label
                className={cn(
                  pole,
                  // Mobil: samostatný riadok s čiarou pod ním, Kde/Kedy vedľa seba pod ním.
                  "col-span-2 min-w-0 cursor-text rounded-b-none border-b border-white/[0.14] md:flex-[2_1_280px] md:rounded-b-2xl md:border-b-0",
                )}
              >
                <span className={stitokPola}>{t("ui.hero_co_hladas")}</span>
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setOtvorene("q");
                    setAktivny(-1);
                  }}
                  onFocus={() => q.trim() && setOtvorene("q")}
                  onKeyDown={onKlavesQ}
                  placeholder={t("ui.hero_placeholder")}
                  role="combobox"
                  aria-expanded={otvorene === "q"}
                  aria-controls="hero-navrhy"
                  aria-autocomplete="list"
                  aria-activedescendant={aktivny >= 0 ? `hero-navrh-${aktivny}` : undefined}
                  className="mt-1 w-full bg-transparent text-[17px] leading-6 text-white outline-none placeholder:text-[#b9b4c6]"
                />
              </label>
              <button
                ref={mestoBtn}
                type="button"
                onClick={() => setOtvorene((o) => (o === "mesto" ? "" : "mesto"))}
                aria-expanded={otvorene === "mesto"}
                aria-haspopup="listbox"
                className={cn(
                  pole,
                  "min-w-0 md:flex-[1_1_170px]",
                  otvorene === "mesto" && "bg-white/10",
                )}
              >
                <span className={stitokPola}>{t("ui.hero_kde")}</span>
                <span className="mt-1 block truncate text-[17px] leading-6">
                  {mesto || t("ui.vsetky_mesta")}
                </span>
              </button>
              <button
                ref={datumBtn}
                type="button"
                onClick={() => setOtvorene((o) => (o === "datum" ? "" : "datum"))}
                aria-expanded={otvorene === "datum"}
                aria-haspopup="dialog"
                className={cn(
                  pole,
                  "min-w-0 md:flex-[1_1_170px]",
                  otvorene === "datum" && "bg-white/10",
                )}
              >
                <span className={stitokPola}>{t("ui.hero_kedy")}</span>
                <span className="mt-1 block truncate text-[17px] leading-6">{popisKedy(kedy)}</span>
              </button>
              <button
                type="submit"
                className="ram-tlacidlo col-span-2 mt-2 flex h-[52px] items-center justify-center gap-2.5 bg-[image:var(--hero-tlacidlo,linear-gradient(100deg,#ff6a2b,#ffb612))] px-5 text-base font-semibold md:mt-0 md:h-auto md:min-h-[68px] md:flex-[0_1_150px] md:text-[17px] text-[var(--hero-na-tlacidle,#140a02)] transition-opacity hover:opacity-90"
              >
                <Search className="size-[18px] md:size-5" strokeWidth={2.4} aria-hidden />
                {t("ui.hladat")}
              </button>
            </form>

            {otvorene === "q" && q.trim() && (
              <div
                className={cn(
                  okno,
                  "left-0 w-[min(520px,100%)] p-[var(--frame-gap)] [--frame-gap:10px]",
                )}
              >
                {navrhy.length > 0 ? (
                  <ul id="hero-navrhy" role="listbox">
                    {navrhy.map((e, i) => (
                      <li
                        key={e.id}
                        id={`hero-navrh-${i}`}
                        role="option"
                        aria-selected={i === aktivny}
                      >
                        <Link
                          {...odkazNaPodujatie(e)}
                          className={cn(
                            "ram-tlacidlo flex items-center gap-3.5 p-2.5 text-white hover:bg-white/[0.09]",
                            i === aktivny && "bg-white/[0.09]",
                          )}
                        >
                          {e.image_url ? (
                            <img
                              src={zmensenyObrazok(e.image_url, 480)}
                              alt=""
                              className="size-[52px] shrink-0 rounded-[10px] object-cover"
                            />
                          ) : (
                            <span className="size-[52px] shrink-0 rounded-[10px] bg-gradient-to-br from-primary/30 to-accent/20" />
                          )}
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate text-base font-semibold">{e.title}</span>
                            <span className="truncate text-sm text-[#c3bed0]">
                              {[
                                new Date(`${e.event_date}T00:00:00`).toLocaleDateString(loc, {
                                  day: "numeric",
                                  month: "long",
                                }),
                                e.city,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="p-3.5 text-[15px] text-[#c3bed0]">{t("ui.hero_nic")}</p>
                )}
              </div>
            )}

            {otvorene === "mesto" && (
              <div
                role="listbox"
                aria-label={t("ui.hero_kde")}
                className={cn(
                  okno,
                  "left-0 grid max-h-[340px] w-[380px] max-w-full grid-cols-2 gap-1 overflow-y-auto p-[var(--frame-gap)] [--frame-gap:10px] md:left-[max(0px,min(413px,calc(100%-380px)))]",
                )}
              >
                {["", ...mesta].map((m) => (
                  <button
                    key={m || "vsetky"}
                    type="button"
                    role="option"
                    aria-selected={mesto === m}
                    autoFocus={mesto === m}
                    onClick={() => {
                      setMesto(m);
                      setOtvorene("");
                      mestoBtn.current?.focus();
                    }}
                    className={cn(
                      "ram-tlacidlo min-h-12 truncate px-3.5 text-left text-base",
                      mesto === m
                        ? "bg-[var(--hero-akcent,#ffb020)] text-[var(--hero-na-akcente,#140a02)]"
                        : "text-white hover:bg-white/[0.09]",
                    )}
                  >
                    {m || t("ui.vsetky_mesta")}
                  </button>
                ))}
              </div>
            )}

            {otvorene === "datum" && (
              <Kalendar
                loc={loc}
                kedy={kedy}
                dni={dniSPodujatim(buduce, dnes)}
                className={cn(okno, "right-0 w-[400px] max-w-full p-[18px]")}
                onVyber={(k) => {
                  setKedy(k);
                  setOtvorene("");
                  datumBtn.current?.focus();
                }}
              />
            )}
          </div>

          {/* --- žánre s aktívnymi podujatiami --- */}
          {zanre.length > 0 && (
            <nav
              aria-label={t("ui.hero_zanre")}
              className="mt-5 flex flex-wrap justify-center gap-2.5"
            >
              {zanre.map((kl) => (
                <Link
                  key={kl}
                  to="/events"
                  search={{ category: kl }}
                  className="inline-flex min-h-11 items-center rounded-tlacidlo border border-white/[0.28] bg-[rgba(8,8,18,.6)] px-[18px] text-[15px] font-medium text-white transition-colors hover:border-[var(--hero-akcent,#ffb020)] hover:text-[var(--hero-akcent,#ffb020)]"
                >
                  {t(nazovKategorie(kl))}
                </Link>
              ))}
            </nav>
          )}

          {/* --- najbližšie podujatia --- */}
          {karty.length > 0 && (
            <section className="w-full max-w-[1040px] pt-16 md:pt-[72px]">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="font-display text-[22px] font-semibold">
                  {t("ui.najblizsie_podujatia")}
                </h2>
                <Link
                  to="/events"
                  className="shrink-0 text-[15px] font-medium text-white hover:text-[var(--hero-akcent,#ffb020)]"
                >
                  {t("ui.vsetky_podujatia")}
                </Link>
              </div>
              <div className="flex flex-wrap gap-5">
                {karty.map((k) => (
                  <KartaHero key={k.ids.join(",")} k={k} loc={loc} />
                ))}
              </div>
            </section>
          )}
        </div>
      </section>
      {/* Prechod do pozadia stránky — mimo `dark`, aby vo svetlej téme končil bielou. */}
      <div aria-hidden className="h-16 bg-gradient-to-b from-[#05060f] to-background" />
    </>
  );
}

function KartaHero({ k, loc }: { k: HeroKarta; loc: string }) {
  const { t } = useI18n();
  const cena =
    k.cenaOd == null
      ? null
      : k.cenaOd === 0
        ? t("ui.hero_zdarma")
        : t("ui.hero_od", {
            cena: (Number.isInteger(k.cenaOd) ? String(k.cenaOd) : k.cenaOd.toFixed(2)).replace(
              ".",
              ",",
            ),
          });
  const meta = k.hodnoty.length
    ? [
        k.mesto,
        t("ui.hero_v_hodnote", {
          hodnoty:
            k.hodnoty.length > 1
              ? `${k.hodnoty.slice(0, -1).join(", ")} ${t("ui.hero_alebo")} ${k.hodnoty.at(-1)}`
              : String(k.hodnoty[0]),
        }),
      ]
    : [
        new Date(`${k.datum}T00:00:00`).toLocaleDateString(loc, { day: "numeric", month: "long" }),
        k.mesto,
      ];
  return (
    <Link
      {...odkazNaPodujatie(k.podujatie)}
      className="flex min-w-0 flex-[1_1_400px] items-center gap-[18px] rounded-[20px] border border-white/[0.12] bg-[#12121f] p-3 text-white transition-colors hover:border-white/25"
    >
      {k.podujatie.image_url ? (
        <img
          src={zmensenyObrazok(k.podujatie.image_url, 480)}
          alt={k.nazov}
          loading="lazy"
          className="size-[104px] shrink-0 rounded-xl object-cover"
        />
      ) : (
        <span className="size-[104px] shrink-0 rounded-xl bg-gradient-to-br from-primary/30 to-accent/20" />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="line-clamp-2 text-lg font-semibold leading-[1.3]">{k.nazov}</span>
        <span className="text-[15px] text-[#c3bed0]">{meta.filter(Boolean).join(", ")}</span>
        {cena && (
          <span className="text-base font-semibold text-[var(--hero-akcent,#ffb020)]">{cena}</span>
        )}
      </span>
    </Link>
  );
}

/**
 * Kalendár: otvorí sa na aktuálnom mesiaci (alebo na vybranom dni), dá sa
 * listovať, minulé dni sú vypnuté. Šípky posúvajú fokus po dňoch, Enter vyberie.
 */
function Kalendar({
  loc,
  kedy,
  dni,
  className,
  onVyber,
}: {
  loc: string;
  kedy: Kedy;
  dni: Set<string>;
  className?: string;
  onVyber: (k: Kedy) => void;
}) {
  const { t } = useI18n();
  const dnes = new Date();
  const dnesStr = isoDen(dnes);
  const start = kedy.typ === "den" ? new Date(`${kedy.den}T00:00:00`) : dnes;
  const [mesiac, setMesiac] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const [fokus, setFokus] = useState<string>(kedy.typ === "den" ? kedy.den : dnesStr);
  const mriezka = useRef<HTMLDivElement>(null);

  const jeAktualny =
    mesiac.getFullYear() === dnes.getFullYear() && mesiac.getMonth() === dnes.getMonth();
  const pocetDni = new Date(mesiac.getFullYear(), mesiac.getMonth() + 1, 0).getDate();
  const posun = (new Date(mesiac.getFullYear(), mesiac.getMonth(), 1).getDay() + 6) % 7; // pondelok = 0
  const nazovMesiaca = mesiac.toLocaleDateString(loc, { month: "long", year: "numeric" });
  const dniTyzdna = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: "short" }).replace(".", ""),
  );

  useEffect(() => {
    mriezka.current?.querySelector<HTMLButtonElement>(`[data-den="${fokus}"]`)?.focus();
  }, [fokus, mesiac]);

  const presunFokus = (o: number) => {
    const d = new Date(`${fokus}T00:00:00`);
    d.setDate(d.getDate() + o);
    const nove = isoDen(d);
    if (nove < dnesStr) return;
    if (d.getMonth() !== mesiac.getMonth() || d.getFullYear() !== mesiac.getFullYear())
      setMesiac(new Date(d.getFullYear(), d.getMonth(), 1));
    setFokus(nove);
  };

  const predvolby: { k: Kedy; popis: string }[] = [
    { k: { typ: "kedykolvek" }, popis: t("ui.kedykolvek") },
    { k: { typ: "dnes" }, popis: t("ui.hero_dnes") },
    { k: { typ: "vikend" }, popis: t("ui.tento_vikend") },
  ];

  return (
    <div role="dialog" aria-label={t("ui.hero_kedy")} className={className}>
      <div className="flex flex-wrap gap-2">
        {predvolby.map(({ k, popis }) => {
          const zvolene = kedy.typ === k.typ;
          return (
            <button
              key={k.typ}
              type="button"
              onClick={() => onVyber(k)}
              aria-pressed={zvolene}
              className={cn(
                "min-h-11 rounded-tlacidlo border border-white/[0.22] px-3.5 text-sm font-medium",
                zvolene
                  ? "bg-[var(--hero-akcent,#ffb020)] text-[var(--hero-na-akcente,#140a02)]"
                  : "text-white hover:bg-white/[0.09]",
              )}
            >
              {popis}
            </button>
          );
        })}
      </div>
      <div className="mb-1.5 mt-3.5 flex items-center justify-between">
        <div className="text-base font-semibold first-letter:uppercase">{nazovMesiaca}</div>
        <div className="flex gap-1">
          <button
            type="button"
            disabled={jeAktualny}
            onClick={() => setMesiac(new Date(mesiac.getFullYear(), mesiac.getMonth() - 1, 1))}
            aria-label={t("ui.hero_predosly_mesiac")}
            className="grid size-9 place-items-center rounded-tlacidlo text-white hover:bg-white/[0.09] disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMesiac(new Date(mesiac.getFullYear(), mesiac.getMonth() + 1, 1))}
            aria-label={t("ui.hero_dalsi_mesiac")}
            className="grid size-9 place-items-center rounded-tlacidlo text-white hover:bg-white/[0.09]"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div
        ref={mriezka}
        role="grid"
        className="grid grid-cols-7 gap-0.5 text-center"
        onKeyDown={(e) => {
          const o =
            e.key === "ArrowLeft"
              ? -1
              : e.key === "ArrowRight"
                ? 1
                : e.key === "ArrowUp"
                  ? -7
                  : e.key === "ArrowDown"
                    ? 7
                    : 0;
          if (o) {
            e.preventDefault();
            presunFokus(o);
          }
        }}
      >
        {dniTyzdna.map((w) => (
          <span key={w} className="py-1.5 text-[13px] capitalize text-[#b9b4c6]">
            {w}
          </span>
        ))}
        {Array.from({ length: posun }, (_, i) => (
          <span key={`p${i}`} />
        ))}
        {Array.from({ length: pocetDni }, (_, i) => {
          const d = isoDen(new Date(mesiac.getFullYear(), mesiac.getMonth(), i + 1));
          const minuly = d < dnesStr;
          const zvoleny = kedy.typ === "den" && kedy.den === d;
          const maPodujatie = dni.has(d);
          return (
            <button
              key={d}
              type="button"
              data-den={d}
              disabled={minuly}
              tabIndex={d === fokus ? 0 : -1}
              onClick={() => onVyber({ typ: "den", den: d })}
              aria-pressed={zvoleny}
              aria-label={new Date(`${d}T00:00:00`).toLocaleDateString(loc, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              className={cn(
                "relative h-10 rounded-[10px] text-[15px]",
                zvoleny
                  ? "bg-[var(--hero-akcent,#ffb020)] font-semibold text-[var(--hero-na-akcente,#140a02)]"
                  : minuly
                    ? "cursor-not-allowed text-white/30"
                    : "text-white hover:bg-white/[0.09]",
              )}
            >
              {i + 1}
              {maPodujatie && !minuly && !zvoleny && (
                <span
                  aria-hidden
                  className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-[var(--hero-akcent,#ffb020)]"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
