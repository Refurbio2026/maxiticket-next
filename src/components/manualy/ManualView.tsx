// Zobrazenie manuálu: hlavička, prehľad kapitol, obsah s vyhľadávaním
// a sledovaním polohy, kapitoly so sekciami. Text prichádza z markdownu
// rozobraného v lib/manual-markdown.ts — žiadne vložené HTML.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Clock,
  Download,
  FileText,
  Hash,
  Info,
  Loader2,
  LayoutGrid,
  LifeBuoy,
  LogIn,
  BarChart3,
  UserRound,
  Megaphone,
  ScanLine,
  Search,
  Settings,
  ShoppingCart,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  blockText,
  calloutKind,
  normalize,
  parseInline,
  type ManualBlock,
  type ManualChapter,
} from "@/lib/manual-markdown";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";

const IKONY: Record<string, LucideIcon> = {
  "uvod-a-prihlasenie": LogIn,
  podujatia: CalendarDays,
  "predaj-refundacie-a-zrusenie-podujatia": ShoppingCart,
  "pokladna-a-skener-na-vstupe": ScanLine,
  "organizatori-a-financie": Wallet,
  "marketing-a-statistiky": Megaphone,
  "obsah-webu-a-e-maily": FileText,
  system: Settings,
  "caste-situacie": LifeBuoy,
  // manuál pre organizátorov
  "uvod-a-registracia": LogIn,
  "profil-organizatora": UserRound,
  saly: LayoutGrid,
  pokladna: ShoppingCart,
  "skener-na-vstupe": ScanLine,
  "predaj-a-statistiky": BarChart3,
  "peniaze-a-vyplaty": Wallet,
  "marketing-a-widget": Megaphone,
};
const ikona = (id: string) => IKONY[id] ?? BookOpen;
const dvojmiestne = (n: number) => String(n).padStart(2, "0");

function scrollNa(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  history.replaceState(null, "", `#${id}`);
}

// ── Text v riadku ────────────────────────────────────────────────────────

function Zvyraznene({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  // normalize() zachováva dĺžku pri slovenčine (č → c), indexy teda sedia.
  const n = normalize(text);
  const out: ReactNode[] = [];
  let from = 0;
  for (let at = n.indexOf(q); at !== -1; at = n.indexOf(q, at + q.length)) {
    if (at > from) out.push(text.slice(from, at));
    out.push(
      <mark key={at} className="rounded-sm bg-accent/50 px-0.5 text-foreground">
        {text.slice(at, at + q.length)}
      </mark>,
    );
    from = at + q.length;
  }
  out.push(text.slice(from));
  return <>{out}</>;
}

function Riadok({ text, q }: { text: string; q: string }) {
  return (
    <>
      {parseInline(text).map((p, i) =>
        p.t === "bold" ? (
          <strong key={i} className="font-semibold text-foreground">
            <Zvyraznene text={p.text} q={q} />
          </strong>
        ) : p.t === "code" ? (
          <code
            key={i}
            className="rounded-md border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[0.85em]"
          >
            {p.text}
          </code>
        ) : (
          <Zvyraznene key={i} text={p.text} q={q} />
        ),
      )}
    </>
  );
}

// ── Bloky ────────────────────────────────────────────────────────────────

function Blok({ b, q }: { b: ManualBlock; q: string }) {
  switch (b.t) {
    case "p": {
      const druh = calloutKind(b.text);
      if (druh) {
        const Ik = druh === "pozor" ? AlertTriangle : Info;
        return (
          <div
            className={cn(
              "flex gap-3 rounded-xl border px-4 py-3.5 text-[15px] leading-7",
              druh === "pozor"
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-primary/30 bg-primary/5",
            )}
          >
            <Ik
              className={cn(
                "mt-1 size-4 shrink-0",
                druh === "pozor" ? "text-amber-500" : "text-primary",
              )}
            />
            <p className="text-foreground/90">
              <Riadok text={b.text} q={q} />
            </p>
          </div>
        );
      }
      return (
        <p className="text-[15px] leading-7 text-foreground/85">
          <Riadok text={b.text} q={q} />
        </p>
      );
    }
    case "ol":
      return (
        <ol className="space-y-3">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3.5">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 font-display text-xs font-bold text-primary ring-1 ring-primary/30">
                {i + 1}
              </span>
              <span className="text-[15px] leading-7 text-foreground/85">
                <Riadok text={it} q={q} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "ul":
      return (
        <ul className="space-y-2">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-primary" />
              <span className="text-[15px] leading-7 text-foreground/85">
                <Riadok text={it} q={q} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/60">
                {b.head.map((h, i) => (
                  <th
                    key={i}
                    className="whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-t border-border/60 align-top even:bg-muted/20">
                  {r.map((c, j) => (
                    <td
                      key={j}
                      className={cn(
                        "px-4 py-3 leading-6",
                        j === 0 ? "min-w-[9rem] font-medium text-foreground" : "text-foreground/85",
                      )}
                    >
                      <Riadok text={c} q={q} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "code":
      return (
        <pre className="overflow-x-auto rounded-xl border border-border/60 bg-muted/70 px-4 py-3.5 font-mono text-[13px] leading-6 text-foreground/90">
          {b.text}
        </pre>
      );
  }
}

// ── Hlavný komponent ─────────────────────────────────────────────────────

export function ManualView({
  chapters,
  eyebrow,
  title,
  description,
  updated,
  stiahniPdf,
}: {
  chapters: ManualChapter[];
  eyebrow: string;
  title: string;
  description: string;
  updated: string;
  /** Stiahne PDF manuálu; bez neho sa tlačidlo neukáže. */
  stiahniPdf?: () => Promise<void>;
}) {
  const { t: tr } = useI18n();
  const [pdfBezi, setPdfBezi] = useState(false);
  const [hladam, setHladam] = useState("");
  const q = normalize(hladam.trim());
  const [aktivne, setAktivne] = useState<string>(chapters[0]?.id ?? "");
  const [hore, setHore] = useState(false);
  const obsahRef = useRef<HTMLDivElement>(null);

  const stat = useMemo(() => {
    const sekcie = chapters.reduce((n, c) => n + c.sections.length, 0);
    const slov = chapters
      .flatMap((c) => [...c.lead, ...c.sections.flatMap((s) => s.blocks)])
      .map(blockText)
      .join(" ")
      .split(/\s+/).length;
    return { sekcie, minut: Math.max(1, Math.round(slov / 200)) };
  }, [chapters]);

  // Pri hľadaní ostanú len sekcie, ktoré obsahujú hľadaný text (aj bez diakritiky).
  const viditelne = useMemo(() => {
    if (!q) return chapters;
    return chapters
      .map((c) => {
        const kapitolaSedi = normalize(c.title + " " + c.lead.map(blockText).join(" ")).includes(q);
        const sections = c.sections.filter((s) =>
          normalize(s.title + " " + s.blocks.map(blockText).join(" ")).includes(q),
        );
        return kapitolaSedi || sections.length ? { ...c, sections } : null;
      })
      .filter((c): c is ManualChapter => c !== null);
  }, [chapters, q]);
  const pocetNajdenych = viditelne.reduce((n, c) => n + Math.max(c.sections.length, 1), 0);

  // Sledovanie polohy: aktívna je posledná sekcia, ktorej nadpis už prešiel
  // pod hornú lištu adminu (4 rem) s malou rezervou.
  useEffect(() => {
    const root = obsahRef.current;
    if (!root) return;
    let raf = 0;
    const zmeraj = () => {
      raf = 0;
      const nadpisy = root.querySelectorAll<HTMLElement>("[data-spy]");
      let id = nadpisy[0]?.id ?? "";
      for (const n of nadpisy) {
        if (n.getBoundingClientRect().top > 140) break;
        id = n.id;
      }
      setAktivne(id);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(zmeraj);
    };
    zmeraj();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [viditelne]);

  useEffect(() => {
    const onScroll = () => setHore(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    // Odkaz s #kotvou otvorí rovno správnu sekciu.
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash) setTimeout(() => document.getElementById(hash)?.scrollIntoView(), 50);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const aktivnaKapitola =
    chapters.find((c) => c.id === aktivne || c.sections.some((s) => s.id === aktivne))?.id ??
    chapters[0]?.id;

  const hladanie = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={hladam}
        onChange={(e) => setHladam(e.target.value)}
        placeholder={tr("ui.hladat_v_manuali")}
        className="h-10 rounded-xl bg-card pl-9 pr-9"
        aria-label={tr("ui.hladat_v_manuali_91cf")}
      />
      {hladam && (
        <button
          type="button"
          onClick={() => setHladam("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={tr("ui.vymazat_hladanie")}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Hlavička */}
      <header className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-primary/15 via-card to-card p-6 md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight md:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-[15px] leading-7 text-muted-foreground">{description}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
              {stiahniPdf && (
                <Button
                  size="sm"
                  className="mr-1 h-8 gap-1.5 rounded-full px-4"
                  disabled={pdfBezi}
                  onClick={async () => {
                    setPdfBezi(true);
                    try {
                      await stiahniPdf();
                    } finally {
                      setPdfBezi(false);
                    }
                  }}
                >
                  {pdfBezi ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  {pdfBezi ? tr("ui.pripravujem_pdf") : tr("ui.stiahnut_pdf")}
                </Button>
              )}
              {[
                { ik: BookOpen, t: `${chapters.length} kapitol · ${stat.sekcie} sekcií` },
                { ik: Clock, t: `približne ${stat.minut} min čítania` },
                { ik: CalendarDays, t: `aktualizované ${updated}` },
              ].map(({ ik: Ik, t }) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-3 py-1 text-muted-foreground backdrop-blur"
                >
                  <Ik className="size-3.5" /> {t}
                </span>
              ))}
            </div>
          </div>
          <div className="hidden size-24 shrink-0 place-items-center rounded-3xl border border-primary/30 bg-primary/10 md:grid">
            <BookOpen className="size-11 text-primary" />
          </div>
        </div>
      </header>

      {/* Prehľad kapitol */}
      {!q && (
        <nav aria-label={tr("ui.kapitoly")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {chapters.map((c, i) => {
            const Ik = ikona(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => scrollNa(c.id)}
                className="group flex min-w-0 items-start gap-3.5 rounded-xl border border-border/60 bg-card/60 p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card hover:shadow-lg hover:shadow-primary/5"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                  <Ik className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-[11px] font-bold tracking-widest text-muted-foreground">
                    {dvojmiestne(i + 1)}
                  </span>
                  <span className="block font-medium leading-snug">{c.title}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {c.sections.map((s) => s.title).join(" · ")}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      )}

      <div className="grid gap-10 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Obsah vľavo */}
        <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pb-6">
          {hladanie}
          {q && (
            <p className="mt-2 px-1 text-xs text-muted-foreground">
              {viditelne.length
                ? tr("ui.najdene_v_x_sekciach", { pocetNajdenych: pocetNajdenych })
                : tr("ui.nic_sa_nenaslo_2a01")}
            </p>
          )}
          <ol className="mt-5 hidden space-y-0.5 lg:block">
            {viditelne.map((c) => {
              const cislo = chapters.findIndex((x) => x.id === c.id) + 1;
              const otvorena = q || c.id === aktivnaKapitola;
              return (
                <li key={c.id}>
                  <a
                    href={`#${c.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollNa(c.id);
                    }}
                    className={cn(
                      "flex items-baseline gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition",
                      c.id === aktivnaKapitola
                        ? "bg-primary/10 font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <span className="font-display text-[11px] font-bold tabular-nums text-primary">
                      {dvojmiestne(cislo)}
                    </span>
                    {c.title}
                  </a>
                  {otvorena && c.sections.length > 0 && (
                    <ol className="mb-2 ml-[1.15rem] mt-0.5 border-l border-border/70">
                      {c.sections.map((s) => (
                        <li key={s.id}>
                          <a
                            href={`#${s.id}`}
                            onClick={(e) => {
                              e.preventDefault();
                              scrollNa(s.id);
                            }}
                            className={cn(
                              "-ml-px block border-l py-1 pl-3.5 text-[13px] leading-5 transition",
                              s.id === aktivne
                                ? "border-primary font-medium text-primary"
                                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                            )}
                          >
                            {s.title}
                          </a>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Text */}
        <div ref={obsahRef} className="min-w-0 space-y-14">
          {viditelne.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <Search className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-3 font-medium">
                {tr("ui.pre_x_sa_nic_nenaslo", { hladam: hladam })}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {tr("ui.skus_ine_slovo_napriklad_refund_pokladna_ale")}
              </p>
            </div>
          )}
          {viditelne.map((c) => {
            const Ik = ikona(c.id);
            const cislo = chapters.findIndex((x) => x.id === c.id) + 1;
            return (
              <section key={c.id} aria-labelledby={`${c.id}-h`}>
                <div id={c.id} data-spy className="scroll-mt-24" />
                <div className="flex items-center gap-4 border-b border-border/60 pb-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                    <Ik className="size-6" />
                  </span>
                  <div>
                    <div className="font-display text-xs font-bold tracking-widest text-primary">
                      {tr("ui.kapitola_x", { cislo: dvojmiestne(cislo) })}
                    </div>
                    <h2
                      id={`${c.id}-h`}
                      className="font-display text-2xl font-bold tracking-tight md:text-[1.7rem]"
                    >
                      <Zvyraznene text={c.title} q={q} />
                    </h2>
                  </div>
                </div>

                {c.lead.length > 0 && (
                  <div className="mt-5 space-y-4 text-[1.02rem]">
                    {c.lead.map((b, i) => (
                      <Blok key={i} b={b} q={q} />
                    ))}
                  </div>
                )}

                <div className="mt-8 space-y-10">
                  {c.sections.map((s) => (
                    <div key={s.id} id={s.id} data-spy className="group/s scroll-mt-24">
                      <h3 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
                        <Zvyraznene text={s.title} q={q} />
                        <a
                          href={`#${s.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            scrollNa(s.id);
                            void navigator.clipboard?.writeText(window.location.href);
                          }}
                          className="rounded p-0.5 text-muted-foreground opacity-0 transition hover:text-primary group-hover/s:opacity-100"
                          aria-label={tr("ui.odkaz_na_sekciu_x", { title: s.title })}
                          title={tr("ui.skopirovat_odkaz_na_sekciu")}
                        >
                          <Hash className="size-4" />
                        </a>
                      </h3>
                      <div className="mt-3.5 space-y-4">
                        {s.blocks.map((b, i) => (
                          <Blok key={i} b={b} q={q} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {hore && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-6 right-6 z-40 grid size-11 place-items-center rounded-full border border-border/60 bg-card/90 text-foreground shadow-lg backdrop-blur transition hover:border-primary/50 hover:text-primary"
          aria-label={tr("ui.spat_hore")}
        >
          <ArrowUp className="size-5" />
        </button>
      )}
    </div>
  );
}
