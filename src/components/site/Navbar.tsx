// Horná lišta verejného webu — plávajúca kapsula.
//
// Podujatia a Mestá majú rozbaľovaciu ponuku (na počítači pri prejdení
// myšou aj pri focuse z klávesnice), ich názov je zároveň odkaz na katalóg.
// Mestá predtým viedli na `/#cities`, kotvu, ktorá na úvodnej stránke už
// neexistovala — klik nerobil nič. Teraz sa mestá a žánre skladajú z toho,
// čo je naozaj v predaji (rovnaký dotaz ako katalóg, takže sa neťahá dvakrát).
import { useMemo, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Ticket,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/hooks/use-i18n";
import { useEvents } from "@/hooks/use-events";
import { ThemeToggle } from "@/components/theme-toggle";
import { CartButton } from "@/components/site/CartButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Wordmark } from "@/components/site/Wordmark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { kategoriaKluc, nazovKategorie } from "@/lib/kategorie";

/** `nazov` ide do adresy filtra, `stitok` (ak je) sa ukazuje človeku. */
type Polozka = { nazov: string; pocet: number; stitok?: string };

/** Hodnoty s počtom podujatí, zoradené podľa počtu a potom abecedne. */
function spocitaj(hodnoty: (string | null | undefined)[]): Polozka[] {
  const m = new Map<string, number>();
  for (const h of hodnoty) {
    const v = h?.trim();
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([nazov, pocet]) => ({ nazov, pocet }))
    .sort((a, b) => b.pocet - a.pocet || a.nazov.localeCompare(b.nazov, "sk"));
}

const ODKAZ =
  "ram-tlacidlo inline-flex items-center gap-1 whitespace-nowrap px-2 py-2 2xl:px-3 text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground";
const AKTIVNY = "bg-foreground/[0.06] text-foreground";
const KRUH =
  "ram-tlacidlo grid size-9 place-items-center border border-foreground/10 text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground";

export function Navbar() {
  const { user, signOut, isAdmin, isOrganizer } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [mobilMesta, setMobilMesta] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const { data: podujatia = [] } = useEvents();
  const mesta = useMemo(() => spocitaj(podujatia.map((e) => e.city)), [podujatia]);
  // Žánre cez jednotný kľúč, popis z číselníka názvov („divadlo" aj „Divadlo" → Divadlo).
  const zanre = useMemo(
    () =>
      spocitaj(podujatia.map((e) => kategoriaKluc(e.category))).map((p) => ({
        ...p,
        stitok: nazovKategorie(p.nazov),
      })),
    [podujatia],
  );

  const jeAktivny = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const zavri = () => setOpen(false);

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-0 top-2 z-50 px-3 sm:top-3 sm:px-4 print:hidden"
    >
      <div className="mx-auto flex max-w-[1280px] items-center gap-2 rounded-[var(--frame-radius)] [--frame-radius:24px] [--frame-gap:6px] [--frame-border:1px] border border-foreground/[0.09] bg-background/70 py-[var(--frame-gap)] pl-4 pr-[var(--frame-gap)] shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)] backdrop-blur-[14px] supports-[backdrop-filter]:bg-background/55 sm:gap-4 sm:py-2 sm:pl-5 sm:pr-2">
        <Link
          to="/"
          className="flex min-w-0 shrink items-center"
          onClick={zavri}
          aria-label={t("ui.eticketo_eu_eb57")}
        >
          <Wordmark className="h-7 sm:h-8" />
        </Link>

        <nav
          aria-label={t("ui.hlavne_menu")}
          className="hidden flex-1 items-center justify-center gap-0.5 text-sm xl:flex"
        >
          <Rozbalovacie
            nazov={t("nav.events")}
            to="/events"
            aktivny={jeAktivny("/events")}
            prehlad={t("nav2.allEvents")}
            nadpis={t("nav2.byCategory")}
            polozky={zanre}
            prazdne={t("nav2.noEvents")}
            hladanie={(v) => ({ category: v })}
          />
          <Rozbalovacie
            nazov={t("nav.cities")}
            to="/events"
            aktivny={false}
            prehlad={t("nav2.allCities")}
            nadpis={t("nav2.byCity")}
            polozky={mesta}
            prazdne={t("nav2.noEvents")}
            hladanie={(v) => ({ city: v })}
          />
          {(
            [
              ["nav.artists", "/artists"],
              ["nav.exchange", "/burza"],
              ["nav.support", "/support"],
              ["nav.partners", "/partners"],
              ["nav.contact", "/contact"],
            ] as const
          ).map(([k, to]) => (
            <Link key={k} to={to} className={cn(ODKAZ, jeAktivny(to) && AKTIVNY)}>
              {t(k)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 xl:ml-0">
          <LanguageSwitcher pill />
          <ThemeToggle className={cn(KRUH, "hidden sm:grid xl:hidden 2xl:grid")} />
          <CartButton />
          <HladanieVMenu className={cn(KRUH, "hidden sm:grid")} />

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(KRUH, "hidden sm:grid")}
                  aria-label={t("common.account")}
                >
                  <User className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="ram min-w-48 [--frame-radius:16px] [--frame-gap:8px] [--frame-border:1px]"
              >
                {/* Späť do administrácie / portálu — inak sa admin z webu nevie vrátiť. */}
                {isAdmin && (
                  <DropdownMenuItem asChild className="ram-tlacidlo">
                    <Link to="/admin">
                      <LayoutDashboard className="size-4" /> {t("nav2.admin")}
                    </Link>
                  </DropdownMenuItem>
                )}
                {(isOrganizer || isAdmin) && (
                  <DropdownMenuItem asChild className="ram-tlacidlo">
                    <Link to="/organizer">
                      <Building2 className="size-4" /> {t("nav2.organizer")}
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild className="ram-tlacidlo">
                  <Link to="/account">
                    <Ticket className="size-4" /> {t("nav2.myTickets")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="ram-tlacidlo" onClick={() => signOut()}>
                  <LogOut className="size-4" /> {t("common.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              to="/login"
              className="ram-tlacidlo hidden whitespace-nowrap px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground sm:inline-flex"
            >
              {t("common.login")}
            </Link>
          )}

          <Link
            to="/events"
            onClick={zavri}
            className="ram-tlacidlo inline-flex h-9 items-center whitespace-nowrap bg-gradient-flame px-4 text-sm font-semibold text-primary-foreground shadow-glow transition-opacity hover:opacity-90 sm:h-10 sm:px-5"
          >
            <span className="hidden sm:inline">{t("nav2.buyTickets")}</span>
            <span className="sm:hidden">{t("nav2.buyShort")}</span>
          </Link>

          <button
            type="button"
            className={cn(KRUH, "xl:hidden")}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? t("common.closeMenu") : t("common.openMenu")}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="mx-auto mt-2 max-h-[calc(100dvh-5rem)] max-w-[1280px] overflow-y-auto ram [--frame-radius:24px] [--frame-gap:8px] [--frame-border:1px] border border-foreground/[0.09] bg-background/95 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-[14px] xl:hidden"
          >
            <MobilHladanie onHladaj={zavri} />
            <MobilOdkaz to="/events" onClick={zavri}>
              {t("nav.events")}
            </MobilOdkaz>
            <button
              type="button"
              onClick={() => setMobilMesta((v) => !v)}
              aria-expanded={mobilMesta}
              className="ram-tlacidlo flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-foreground/5"
            >
              {t("nav.cities")}
              <ChevronDown
                className={cn("size-4 opacity-60 transition-transform", mobilMesta && "rotate-180")}
              />
            </button>
            {mobilMesta && (
              <div className="mb-1 ml-4 border-l border-border/60 pl-2">
                <MobilOdkaz to="/events" onClick={zavri} maly>
                  {t("nav2.allCities")}
                </MobilOdkaz>
                {mesta.map((m) => (
                  <MobilOdkaz
                    key={m.nazov}
                    to="/events"
                    search={{ city: m.nazov }}
                    onClick={zavri}
                    maly
                    pocet={m.pocet}
                  >
                    {m.nazov}
                  </MobilOdkaz>
                ))}
              </div>
            )}
            <MobilOdkaz to="/artists" onClick={zavri}>
              {t("nav.artists")}
            </MobilOdkaz>
            <MobilOdkaz to="/burza" onClick={zavri}>
              {t("nav.exchange")}
            </MobilOdkaz>
            <MobilOdkaz to="/support" onClick={zavri}>
              {t("nav.support")}
            </MobilOdkaz>
            <MobilOdkaz to="/partners" onClick={zavri}>
              {t("nav.partners")}
            </MobilOdkaz>
            <MobilOdkaz to="/contact" onClick={zavri}>
              {t("nav.contact")}
            </MobilOdkaz>

            <div className="mx-3 my-2 h-px bg-border/60" />

            {user ? (
              <>
                {isAdmin && (
                  <MobilOdkaz to="/admin" onClick={zavri}>
                    <LayoutDashboard className="size-4" /> {t("nav2.admin")}
                  </MobilOdkaz>
                )}
                {(isOrganizer || isAdmin) && (
                  <MobilOdkaz to="/organizer" onClick={zavri}>
                    <Building2 className="size-4" /> {t("nav2.organizer")}
                  </MobilOdkaz>
                )}
                <MobilOdkaz to="/account" onClick={zavri}>
                  <Ticket className="size-4" /> {t("nav2.myTickets")}
                </MobilOdkaz>
                <button
                  type="button"
                  onClick={() => {
                    zavri();
                    signOut();
                  }}
                  className="ram-tlacidlo flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium hover:bg-foreground/5"
                >
                  <LogOut className="size-4" /> {t("common.logout")}
                </button>
              </>
            ) : (
              <MobilOdkaz to="/login" onClick={zavri}>
                <User className="size-4" /> {t("common.login")}
              </MobilOdkaz>
            )}
            <div className="flex items-center gap-2 px-3 py-2 sm:hidden">
              <ThemeToggle className={KRUH} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}

function Rozbalovacie({
  nazov,
  to,
  aktivny,
  prehlad,
  nadpis,
  polozky,
  prazdne,
  hladanie,
}: {
  nazov: string;
  to: "/events";
  aktivny: boolean;
  prehlad: string;
  nadpis: string;
  polozky: Polozka[];
  prazdne: string;
  hladanie: (v: string) => Record<string, string>;
}) {
  return (
    <div className="group relative">
      <Link to={to} className={cn(ODKAZ, aktivny && AKTIVNY)}>
        {nazov}
        <ChevronDown
          className="size-3.5 opacity-60 transition-transform group-focus-within:rotate-180 group-hover:rotate-180"
          aria-hidden
        />
      </Link>
      <div className="invisible absolute left-1/2 top-full z-50 -translate-x-1/2 translate-y-1 pt-2 opacity-0 transition-all group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
        <div className="ram min-w-[250px] [--frame-radius:16px] [--frame-gap:8px] [--frame-border:1px] border border-border/70 bg-popover text-popover-foreground shadow-[0_20px_60px_-15px_rgba(0,0,0,0.45)]">
          <Link
            to={to}
            className="ram-tlacidlo block px-3 py-2 text-sm font-semibold text-primary hover:bg-foreground/5"
          >
            {prehlad}
          </Link>
          <div className="my-1 h-px bg-border/70" />
          <div className="px-3 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {nadpis}
          </div>
          {polozky.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">{prazdne}</div>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto">
              {polozky.map((p) => (
                <Link
                  key={p.nazov}
                  to={to}
                  search={hladanie(p.nazov) as never}
                  className="ram-tlacidlo flex items-center justify-between gap-6 px-3 py-2 text-sm text-foreground/75 hover:bg-foreground/5 hover:text-foreground"
                >
                  <span className="truncate">{p.stitok ?? p.nazov}</span>
                  <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
                    {p.pocet}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MobilOdkaz({
  to,
  search,
  onClick,
  children,
  maly,
  pocet,
}: {
  to:
    | "/events"
    | "/artists"
    | "/burza"
    | "/support"
    | "/partners"
    | "/contact"
    | "/account"
    | "/admin"
    | "/organizer"
    | "/login"
    | "/scanner";
  search?: Record<string, string>;
  onClick: () => void;
  children: React.ReactNode;
  maly?: boolean;
  pocet?: number;
}) {
  return (
    <Link
      to={to}
      search={search as never}
      onClick={onClick}
      className={cn(
        "ram-tlacidlo flex items-center gap-2 px-4 hover:bg-foreground/5",
        maly ? "py-2 text-sm text-foreground/75" : "py-3 text-sm font-medium",
      )}
    >
      <span className="flex flex-1 items-center gap-2 truncate">{children}</span>
      {pocet !== undefined && (
        <span className="text-[11px] tabular-nums text-muted-foreground">{pocet}</span>
      )}
    </Link>
  );
}

/**
 * Vyhľadávanie dostupné z každej podstránky — lupa v menu otvorí pole a Enter
 * prejde na zoznam podujatí s hľadaným textom.
 */
function HladanieVMenu({ className }: { className?: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [otvorene, setOtvorene] = useState(false);
  const hladaj = () => {
    const text = q.trim();
    setOtvorene(false);
    navigate({ to: "/events", search: text ? { q: text } : {} });
  };
  return (
    <Popover open={otvorene} onOpenChange={setOtvorene}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={className}
          aria-label={t("ui.hladaj_koncert_festival_klub")}
          title={t("ui.hladaj_koncert_festival_klub")}
        >
          <Search className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,22rem)] p-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            hladaj();
          }}
          className="flex items-center gap-2"
        >
          <Search className="ml-2 size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("ui.hladaj_koncert_festival_klub")}
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            className="h-9 shrink-0 rounded-tlacidlo bg-gradient-flame px-3 text-sm font-medium text-primary-foreground"
          >
            {t("ui.najst")}
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** Vyhľadávanie v mobilnom menu — na úzkom displeji lupa v lište nie je. */
function MobilHladanie({ onHladaj }: { onHladaj: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const text = q.trim();
        onHladaj();
        navigate({ to: "/events", search: text ? { q: text } : {} });
      }}
      className="mb-1 flex items-center gap-2 rounded-2xl border border-border bg-background px-3 sm:hidden"
    >
      <Search className="size-4 shrink-0 text-muted-foreground" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("ui.hladaj_koncert_festival_klub")}
        aria-label={t("ui.hladaj_koncert_festival_klub")}
        className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </form>
  );
}
