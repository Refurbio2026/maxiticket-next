// Okno s podrobnými štatistikami jedného podujatia — otvára ho ikona grafu
// v „Predaj podujatí". Čo kto vidí, rozhoduje server: organizátor dostane
// `nakupy: null`, preto sa mu záložka „Jednotlivé nákupy" ani neukáže.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  Loader2,
  MapPin,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { downloadBase64 } from "@/lib/download";
import { errorMessage } from "@/lib/error-message";
import {
  detailObjednavkyStatistik,
  exportStatistikPodujatia,
  statistikyPodujatia,
  type StatDen,
  type StatistikyPodujatia as Stat,
} from "@/lib/statistiky-podujatia.functions";

type Obdobie = "vsetko" | "7" | "30" | "90" | "vlastne";

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const cislo = (n: number) => n.toLocaleString("sk-SK");
const percento = (x: number) =>
  `${(x * 100).toLocaleString("sk-SK", { maximumFractionDigits: 1 })} %`;

const KANAL: Record<string, string> = { web: "Internet", pos: "Pokladňa" };
const STAV: Record<string, { text: string; cls: string }> = {
  paid: { text: "Zaplatená", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  refunded: { text: "Vrátená", cls: "bg-muted text-muted-foreground" },
  pending: { text: "Čaká na platbu", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  awaiting_payment: {
    text: "Čaká na platbu",
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
  expired: { text: "Vypršaná", cls: "bg-muted text-muted-foreground" },
  cancelled: { text: "Zrušená", cls: "bg-muted text-muted-foreground" },
  failed: { text: "Neúspešná", cls: "bg-destructive/15 text-destructive" },
};

function dnes(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}
function minus(den: string, dni: number): string {
  const d = new Date(`${den}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dni);
  return d.toISOString().slice(0, 10);
}
function datum(d: string): string {
  const [y, m, den] = d.split("-");
  return `${Number(den)}. ${Number(m)}. ${y}`;
}
function cas(iso: string): string {
  return new Date(iso).toLocaleString("sk-SK", {
    timeZone: "Europe/Bratislava",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Stav({ stav }: { stav: string }) {
  const s = STAV[stav] ?? { text: stav, cls: "bg-muted text-muted-foreground" };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>
      {s.text}
    </span>
  );
}

function Dlazdica({
  label,
  hodnota,
  pod,
  hlavna,
}: {
  label: string;
  hodnota: string;
  pod?: string;
  hlavna?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-4 py-3 ${hlavna ? "border-primary/30 bg-primary/5" : "border-border/50 bg-muted/30"}`}
    >
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 font-display text-xl font-semibold tabular-nums">{hodnota}</div>
      {pod && <div className="mt-0.5 text-xs text-muted-foreground">{pod}</div>}
    </div>
  );
}

// ── Grafy (SVG bez knižnice) ───────────────────────────────────────────────

/** Jeden graf = jedna os. Denný predaj ako stĺpce, kumulatívny ako čiara. */
function Graf({ dni, druh }: { dni: StatDen[]; druh: "denne" | "kumulativne" }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 150;
  const pad = { l: 34, r: 8, t: 10, b: 20 };
  const hodnoty = dni.map((d) => (druh === "denne" ? d.v : d.kv));
  const max = Math.max(1, ...hodnoty);
  // Pekné maximum osi, aby mriežka mala okrúhle čísla.
  const krok = Math.pow(10, Math.floor(Math.log10(max)));
  const strop = Math.ceil(max / krok) * krok;
  const sirka = (W - pad.l - pad.r) / Math.max(1, dni.length);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / strop);
  const x = (i: number) => pad.l + i * sirka + sirka / 2;

  if (!dni.length) {
    return (
      <div className="flex h-[150px] items-center justify-center text-sm text-muted-foreground">
        V tomto období sa nepredalo nič.
      </div>
    );
  }
  const popisky = [0, Math.floor((dni.length - 1) / 2), dni.length - 1].filter(
    (v, i, a) => a.indexOf(v) === i,
  );
  const h = hover === null ? null : dni[hover];
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full text-primary"
        role="img"
        aria-label={druh === "denne" ? "Denný predaj vstupeniek" : "Kumulatívny predaj vstupeniek"}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(strop * f)}
              y2={y(strop * f)}
              className="stroke-border"
              strokeWidth={f === 0 ? 1 : 0.5}
            />
            <text
              x={pad.l - 6}
              y={y(strop * f) + 3}
              textAnchor="end"
              className="fill-muted-foreground text-[9px]"
            >
              {cislo(Math.round(strop * f))}
            </text>
          </g>
        ))}
        {druh === "denne" ? (
          dni.map((d, i) => {
            const vyska = H - pad.b - y(d.v);
            const w = Math.max(1, sirka - 2);
            return d.v > 0 ? (
              <path
                key={d.d}
                d={`M${x(i) - w / 2},${H - pad.b} v${-(vyska - Math.min(2, w / 2))} q0,${-Math.min(2, w / 2)} ${Math.min(2, w / 2)},${-Math.min(2, w / 2)} h${w - 2 * Math.min(2, w / 2)} q${Math.min(2, w / 2)},0 ${Math.min(2, w / 2)},${Math.min(2, w / 2)} v${vyska - Math.min(2, w / 2)} z`}
                className={
                  hover === null || hover === i ? "fill-current" : "fill-current opacity-40"
                }
              />
            ) : null;
          })
        ) : (
          <polyline
            points={dni.map((d, i) => `${x(i)},${y(d.kv)}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        {druh === "kumulativne" && h && (
          <>
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={pad.t}
              y2={H - pad.b}
              className="stroke-muted-foreground/50"
              strokeWidth={1}
            />
            <circle
              cx={x(hover!)}
              cy={y(h.kv)}
              r={4}
              className="fill-current stroke-background"
              strokeWidth={2}
            />
          </>
        )}
        {popisky.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 5}
            textAnchor={i === 0 ? "start" : i === dni.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground text-[9px]"
          >
            {datum(dni[i].d)}
          </text>
        ))}
        {/* Zásahové plochy širšie než značka. */}
        {dni.map((d, i) => (
          <rect
            key={`h${d.d}`}
            x={pad.l + i * sirka}
            y={pad.t}
            width={sirka}
            height={H - pad.t - pad.b}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-border/60 bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: `${(x(hover!) / W) * 100}%` }}
        >
          <div className="font-medium">{datum(h.d)}</div>
          {druh === "denne" ? (
            <div className="text-muted-foreground">
              {cislo(h.v)} ks · {eur(h.t)}
            </div>
          ) : (
            <div className="text-muted-foreground">
              spolu {cislo(h.kv)} ks · {eur(h.kt)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Pomer internet / pokladňa ako jeden delený pruh s popismi. */
function Kanaly({ p }: { p: Stat["prehlad"] }) {
  const spolu = p.kanaly.web.vstupenky + p.kanaly.pos.vstupenky;
  const web = spolu ? p.kanaly.web.vstupenky / spolu : 0;
  const riadok = (k: "web" | "pos", farba: string) => (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-sm ${farba}`} />
        {KANAL[k]}
      </span>
      <span className="tabular-nums text-muted-foreground">
        <span className="font-medium text-foreground">{cislo(p.kanaly[k].vstupenky)} ks</span>
        {" · "}
        {eur(p.kanaly[k].trzba)} · {cislo(p.kanaly[k].objednavky)} obj.
      </span>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
        {spolu > 0 && web > 0 && (
          <div className="h-full rounded-l-full bg-primary" style={{ width: `${web * 100}%` }} />
        )}
        {spolu > 0 && web < 1 && (
          <div
            className="h-full rounded-r-full bg-sky-500"
            style={{ width: `${(1 - web) * 100}%` }}
          />
        )}
      </div>
      {riadok("web", "bg-primary")}
      {riadok("pos", "bg-sky-500")}
    </div>
  );
}

// ── Záložky ────────────────────────────────────────────────────────────────

function Prehlad({ s }: { s: Stat }) {
  const p = s.prehlad;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Dlazdica label="Predané vstupenky" hodnota={cislo(p.predane)} hlavna />
        <Dlazdica label="Tržba" hodnota={eur(p.trzba)} hlavna />
        <Dlazdica
          label="Obsadenosť"
          hodnota={p.obsadenost === null ? "—" : percento(p.obsadenost)}
          pod={p.kapacita === null ? "kapacita bez limitu" : `z kapacity ${cislo(p.kapacita)}`}
        />
        <Dlazdica
          label="Voľné vstupenky"
          hodnota={p.volne === null ? "bez limitu" : cislo(p.volne)}
          pod={p.kapacita === null ? undefined : `kapacita ${cislo(p.kapacita)}`}
        />
        <Dlazdica label="Objednávky" hodnota={cislo(p.objednavky)} />
        <Dlazdica
          label="Priemerná objednávka"
          hodnota={p.priemerna_objednavka === null ? "—" : eur(p.priemerna_objednavka)}
        />
        <Dlazdica
          label="Rezervované"
          hodnota={cislo(p.rezervovane)}
          pod="nezaplatené, miesta držané"
        />
        <Dlazdica
          label="Bezplatné / refundované"
          hodnota={`${cislo(p.bezplatne)} / ${cislo(p.refundovane)}`}
        />
      </div>

      {p.obsadenost !== null && (
        <div>
          <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
            <span>Obsadenosť celého podujatia</span>
            <span className="tabular-nums">{percento(p.obsadenost)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${p.obsadenost * 100}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border/50 p-4">
          <div className="mb-2 text-sm font-medium">Denný predaj vstupeniek</div>
          <Graf dni={s.dni} druh="denne" />
        </div>
        <div className="rounded-xl border border-border/50 p-4">
          <div className="mb-2 text-sm font-medium">Kumulatívny predaj vstupeniek</div>
          <Graf dni={s.dni} druh="kumulativne" />
        </div>
      </div>

      <div className="rounded-xl border border-border/50 p-4">
        <div className="mb-3 text-sm font-medium">Internet a pokladňa</div>
        <Kanaly p={p} />
      </div>
      <p className="text-xs text-muted-foreground">
        Kapacita, voľné miesta a obsadenosť sú za celé podujatie; ostatné čísla za zvolené obdobie
        podľa dňa nákupu. Tržba je po odpočítaní refundácií.
      </p>
    </div>
  );
}

function PoDnoch({ s }: { s: Stat }) {
  const [kanal, setKanal] = useState<"" | "web" | "pos">("");
  const riadky = s.po_dnoch.filter((r) => !kanal || r.kanal === kanal);
  // Súčet za deň, aby bolo vidieť celú tržbu dňa aj pri rozpise na kategórie.
  const dennySucet = useMemo(() => {
    const m = new Map<string, { v: number; t: number }>();
    for (const r of riadky) {
      const x = m.get(r.d) ?? { v: 0, t: 0 };
      x.v += r.vstupenky;
      x.t += r.trzba;
      m.set(r.d, x);
    }
    return m;
  }, [riadky]);
  const spoluV = riadky.reduce((a, r) => a + r.vstupenky, 0);
  const spoluT = riadky.reduce((a, r) => a + r.trzba, 0);

  return (
    <div className="space-y-3">
      <div className="flex rounded-md border border-border/50 p-0.5 text-sm w-fit">
        {(
          [
            ["", "Všetko"],
            ["web", "Internet"],
            ["pos", "Pokladňa"],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKanal(k)}
            className={`rounded px-3 py-1 ${kanal === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>
      {riadky.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          V tomto období sa nepredalo nič.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/50">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Deň</th>
                <th className="px-3 py-2 font-medium">Typ predaja</th>
                <th className="px-3 py-2 font-medium">Kategória</th>
                <th className="px-3 py-2 font-medium">Sektor</th>
                <th className="px-3 py-2 font-medium">Typ / zľava</th>
                <th className="px-3 py-2 text-right font-medium">Vstupenky</th>
                <th className="px-3 py-2 text-right font-medium">Tržba</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {riadky.map((r, i) => {
                const prvy = i === 0 || riadky[i - 1].d !== r.d;
                const sucet = dennySucet.get(r.d)!;
                return (
                  <tr key={`${r.d}-${r.kanal}-${r.kategoria}-${r.sektor}-${r.typ}`}>
                    <td className="whitespace-nowrap px-3 py-2 align-top">
                      {prvy && (
                        <>
                          <div className="font-medium">{datum(r.d)}</div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            spolu {cislo(sucet.v)} ks · {eur(sucet.t)}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2">{KANAL[r.kanal]}</td>
                    <td className="px-3 py-2">{r.kategoria}</td>
                    <td className="px-3 py-2 text-muted-foreground">{r.sektor}</td>
                    <td className="px-3 py-2">{r.typ}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{cislo(r.vstupenky)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{eur(r.trzba)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-border/60 bg-muted/30 font-medium">
              <tr>
                <td className="px-3 py-2" colSpan={5}>
                  Spolu
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{cislo(spoluV)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{eur(spoluT)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function Nakupy({ s, onDetail }: { s: Stat; onDetail: (id: string) => void }) {
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState("");
  const zoznam = (s.nakupy ?? []).filter((n) => {
    if (
      stav &&
      !(stav === "pending" ? ["pending", "awaiting_payment"].includes(n.stav) : n.stav === stav)
    )
      return false;
    if (!hladaj) return true;
    const q = hladaj.toLowerCase();
    return n.zakaznik.toLowerCase().includes(q) || n.cislo.toLowerCase().includes(q);
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
            placeholder="Meno alebo číslo objednávky"
            className="h-9 w-64 pl-8"
          />
        </div>
        <select
          value={stav}
          onChange={(e) => setStav(e.target.value)}
          className="h-9 rounded-md border border-border/50 bg-background px-2 text-sm"
          aria-label="Stav platby"
        >
          <option value="">Všetky stavy</option>
          <option value="paid">Zaplatené</option>
          <option value="refunded">Vrátené</option>
          <option value="pending">Čakajú na platbu</option>
          <option value="expired">Vypršané</option>
          <option value="cancelled">Zrušené</option>
        </select>
        <span className="text-xs text-muted-foreground">{cislo(zoznam.length)} nákupov</span>
      </div>
      {zoznam.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Žiadne nákupy v tomto výbere.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/50">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Čas nákupu</th>
                <th className="px-3 py-2 font-medium">Objednávka</th>
                <th className="px-3 py-2 font-medium">Typ predaja</th>
                <th className="px-3 py-2 font-medium">Zákazník</th>
                <th className="px-3 py-2 text-right font-medium">Vstupenky</th>
                <th className="px-3 py-2 text-right font-medium">Suma</th>
                <th className="px-3 py-2 font-medium">Stav</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {zoznam.map((n) => (
                <tr
                  key={n.id}
                  onClick={() => onDetail(n.id)}
                  className="cursor-pointer hover:bg-muted/40"
                >
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{cas(n.cas)}</td>
                  <td className="px-3 py-2 font-mono text-xs">{n.cislo}</td>
                  <td className="px-3 py-2">{KANAL[n.kanal]}</td>
                  <td className="px-3 py-2">{n.zakaznik}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{cislo(n.vstupenky)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {eur(n.suma)}
                    {n.vratene > 0 && (
                      <div className="text-[11px] text-muted-foreground">
                        vrátené {eur(n.vratene)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Stav stav={n.stav} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Detail({
  eventId,
  orderId,
  spat,
}: {
  eventId: string;
  orderId: string;
  spat: () => void;
}) {
  const nacitaj = useServerFn(detailObjednavkyStatistik);
  const q = useQuery({
    queryKey: ["statistiky-detail", eventId, orderId],
    queryFn: () => nacitaj({ data: { event_id: eventId, order_id: orderId } }),
  });
  const o = q.data;
  const pole = (label: string, hodnota: React.ReactNode) => (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm">{hodnota || "—"}</div>
    </div>
  );
  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2 gap-1.5" onClick={spat}>
        <ArrowLeft className="h-4 w-4" /> Späť na nákupy
      </Button>
      {q.isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : q.isError || !o ? (
        <div className="py-6 text-center text-sm text-destructive">{errorMessage(q.error)}</div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-display text-lg font-semibold">Objednávka {o.cislo}</h3>
            <Stav stav={o.stav} />
          </div>
          <div className="grid gap-4 rounded-xl border border-border/50 p-4 sm:grid-cols-3">
            {pole("Zákazník", o.zakaznik.meno)}
            {pole("E-mail", o.zakaznik.email)}
            {pole("Telefón", o.zakaznik.telefon)}
            {pole("Vytvorená", cas(o.vytvorena))}
            {pole("Zaplatená", o.zaplatena ? cas(o.zaplatena) : null)}
            {pole("Termín", o.termin)}
            {pole(
              "Typ predaja",
              `${KANAL[o.kanal]}${o.sposob_platby ? ` · ${o.sposob_platby}` : ""}${o.brana ? ` · ${o.brana}` : ""}`,
            )}
            {pole("Suma", eur(o.suma))}
            {pole(
              "Zľava",
              o.zlava > 0 ? `${eur(o.zlava)}${o.kupon ? ` (kupón ${o.kupon})` : ""}` : null,
            )}
            {o.vratene > 0 &&
              pole(
                "Vrátené",
                `${eur(o.vratene)}${o.dovod_vratenia ? ` — ${o.dovod_vratenia}` : ""}`,
              )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border/50 p-4">
              <div className="mb-2 text-sm font-medium">Položky</div>
              <ul className="divide-y divide-border/30 text-sm">
                {o.polozky.map((p, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span>
                      {p.pocet} × {p.popis}
                    </span>
                    <span className="tabular-nums">{eur(p.cena * p.pocet)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-border/50 p-4">
              <div className="mb-2 text-sm font-medium">Vstupenky ({o.vstupenky.length})</div>
              {o.vstupenky.length === 0 ? (
                <div className="text-sm text-muted-foreground">Vstupenky neboli vydané.</div>
              ) : (
                <ul className="divide-y divide-border/30 text-sm">
                  {o.vstupenky.map((t, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5">
                      <span>{t.miesto}</span>
                      <span className="text-xs text-muted-foreground">
                        {t.vratena
                          ? "refundovaná"
                          : t.pouzita
                            ? `použitá ${cas(t.pouzita)}`
                            : "platná"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-border/50 p-4">
              <div className="mb-2 text-sm font-medium">Platby</div>
              {o.platby.length === 0 ? (
                <div className="text-sm text-muted-foreground">Žiadna platba.</div>
              ) : (
                <ul className="divide-y divide-border/30 text-sm">
                  {o.platby.map((p, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5">
                      <span>
                        {cas(p.cas)} · {p.poskytovatel} · {p.stav}
                      </span>
                      <span className="tabular-nums">{eur(p.suma)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-border/50 p-4">
              <div className="mb-2 text-sm font-medium">Interné poznámky</div>
              {o.poznamky.length === 0 ? (
                <div className="text-sm text-muted-foreground">Bez poznámok.</div>
              ) : (
                <ul className="space-y-2 text-sm">
                  {o.poznamky.map((n, i) => (
                    <li key={i} className={n.pripnuta ? "rounded-md bg-amber-500/10 p-2" : ""}>
                      <div className="text-[11px] text-muted-foreground">{cas(n.cas)}</div>
                      <div className="whitespace-pre-wrap">{n.text}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Okno ───────────────────────────────────────────────────────────────────

export function StatistikyPodujatiaDialog({
  eventId,
  nazov,
  onClose,
}: {
  eventId: string | null;
  nazov?: string;
  onClose: () => void;
}) {
  const nacitaj = useServerFn(statistikyPodujatia);
  const exportuj = useServerFn(exportStatistikPodujatia);
  const [obdobie, setObdobie] = useState<Obdobie>("vsetko");
  const [vlastneOd, setVlastneOd] = useState(() => minus(dnes(), 29));
  const [vlastneDo, setVlastneDo] = useState(() => dnes());
  const [zalozka, setZalozka] = useState("prehlad");
  const [detail, setDetail] = useState<string | null>(null);
  const [exportuje, setExportuje] = useState<"xlsx" | "pdf" | null>(null);

  const doDna = obdobie === "vsetko" ? null : obdobie === "vlastne" ? vlastneDo : dnes();
  const od =
    obdobie === "vsetko"
      ? null
      : obdobie === "vlastne"
        ? vlastneOd
        : minus(dnes(), Number(obdobie) - 1);
  const platne = !od || !doDna || od <= doDna;
  const vstup = { event_id: eventId ?? "", od, do: doDna };

  const q = useQuery({
    queryKey: ["statistiky-podujatia", vstup],
    queryFn: () => nacitaj({ data: vstup }),
    enabled: Boolean(eventId) && platne,
  });
  const s = q.data;

  const stiahni = async (format: "xlsx" | "pdf") => {
    setExportuje(format);
    try {
      const r = await exportuj({ data: { format, vstup } });
      downloadBase64(r.filename, r.base64, r.mime);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExportuje(null);
    }
  };

  const terminy = s?.podujatie.terminy.filter((t) => t.stav !== "cancelled") ?? [];
  const terminText =
    terminy.length === 0
      ? "bez termínu"
      : terminy.length === 1
        ? `${datum(terminy[0].datum)}${terminy[0].cas ? ` · ${terminy[0].cas.slice(0, 5)}` : ""}`
        : `${datum(terminy[0].datum)} – ${datum(terminy[terminy.length - 1].datum)} · ${terminy.length} termínov`;

  return (
    <Dialog
      open={Boolean(eventId)}
      onOpenChange={(o) => {
        if (!o) {
          setDetail(null);
          setZalozka("prehlad");
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden p-0">
        <div className="border-b border-border/50 bg-gradient-to-br from-primary/10 via-transparent to-transparent px-6 pb-4 pt-6">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Štatistiky podujatia
          </div>
          <DialogTitle className="mt-1 pr-8 font-display text-2xl font-semibold">
            {s?.podujatie.title ?? nazov ?? "Podujatie"}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" />
                {s ? terminText : "…"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {s ? [s.podujatie.venue, s.podujatie.city].filter(Boolean).join(", ") || "—" : "…"}
              </span>
            </div>
          </DialogDescription>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <select
              value={obdobie}
              onChange={(e) => setObdobie(e.target.value as Obdobie)}
              className="h-9 rounded-md border border-border/50 bg-background px-2 text-sm"
              aria-label="Obdobie"
            >
              <option value="vsetko">Celé obdobie predaja</option>
              <option value="7">Posledných 7 dní</option>
              <option value="30">Posledných 30 dní</option>
              <option value="90">Posledných 90 dní</option>
              <option value="vlastne">Vlastné obdobie</option>
            </select>
            {obdobie === "vlastne" && (
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={vlastneOd}
                  onChange={(e) => setVlastneOd(e.target.value)}
                  className="h-9 w-auto"
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="date"
                  value={vlastneDo}
                  onChange={(e) => setVlastneDo(e.target.value)}
                  className="h-9 w-auto"
                />
              </div>
            )}
            <div className="ml-auto flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!s || exportuje !== null}
                onClick={() => stiahni("xlsx")}
              >
                {exportuje === "xlsx" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!s || exportuje !== null}
                onClick={() => stiahni("pdf")}
              >
                {exportuje === "pdf" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                PDF
              </Button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {!platne ? (
            <div className="py-10 text-center text-sm text-destructive">
              Začiatok obdobia je po jeho konci.
            </div>
          ) : q.isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : q.isError || !s ? (
            <div className="py-10 text-center text-sm text-destructive">
              {errorMessage(q.error)}
            </div>
          ) : detail && s.nakupy ? (
            <Detail eventId={s.podujatie.id} orderId={detail} spat={() => setDetail(null)} />
          ) : (
            <Tabs value={zalozka} onValueChange={setZalozka}>
              <TabsList className="mb-4 h-auto flex-wrap justify-start">
                <TabsTrigger value="prehlad">Prehľad</TabsTrigger>
                <TabsTrigger value="dni">Predaj po dňoch</TabsTrigger>
                {s.nakupy && <TabsTrigger value="nakupy">Jednotlivé nákupy</TabsTrigger>}
              </TabsList>
              <TabsContent value="prehlad">
                <Prehlad s={s} />
              </TabsContent>
              <TabsContent value="dni">
                <PoDnoch s={s} />
              </TabsContent>
              {s.nakupy && (
                <TabsContent value="nakupy">
                  <Nakupy s={s} onDetail={setDetail} />
                </TabsContent>
              )}
            </Tabs>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
