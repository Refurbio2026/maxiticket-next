import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, Copy, Loader2, Megaphone, Plug, Plus, Rss } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  listCampaigns,
  listAdAccounts,
  upsertCampaign,
  type CampaignStatus,
} from "@/lib/marketing.functions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OdkazDoReklamy, ZadatVydavky } from "@/components/marketing/KampanNastroje";
import { PLATFORMY, roas, type Platforma } from "@/lib/zdroj/kampan";
import { useEvents } from "@/hooks/use-events";
import { errorMessage } from "@/lib/error-message";

export const Route = createFileRoute("/admin/marketing")({
  head: () => ({ meta: [{ title: "Reklamné kampane · eticketo.eu Admin" }] }),
  component: Page,
});

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: "koncept",
  active: "beží",
  paused: "pozastavená",
  ended: "ukončená",
};

function Page() {
  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchAccounts = useServerFn(listAdAccounts);
  const [status, setStatus] = useState<CampaignStatus | "all">("all");

  const campaigns = useQuery({
    queryKey: ["campaigns", status],
    queryFn: () => fetchCampaigns({ data: { status } }),
  });
  const accounts = useQuery({
    queryKey: ["ad-accounts"],
    queryFn: () => fetchAccounts({ data: {} }),
  });

  const rows = campaigns.data ?? [];
  const accountRows = accounts.data ?? [];
  const spend = rows.reduce((s, c) => s + c.spend_eur, 0);
  const revenue = rows.reduce((s, c) => s + c.revenue_eur, 0);
  const nakupy = rows.reduce((s, c) => s + c.conversions, 0);
  const celkovyRoas = roas(revenue, spend);
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["campaigns"] });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Reklamné kampane</h1>
          <p className="text-muted-foreground mt-1">
            Kampane všetkých organizátorov. Nákupy a tržbu meria eticketo samo podľa odkazu v
            reklame (UTM). Výdavky, zobrazenia a kliky sa prepisujú z reklamného systému — API
            Google, Meta ani TikTok sa zatiaľ nevolá.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NovaKampan onSaved={refresh} />
          <Select value={status} onValueChange={(v) => setStatus(v as CampaignStatus | "all")}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Všetky stavy</SelectItem>
              <SelectItem value="active">Bežiace</SelectItem>
              <SelectItem value="paused">Pozastavené</SelectItem>
              <SelectItem value="draft">Koncepty</SelectItem>
              <SelectItem value="ended">Ukončené</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Kampaní" value={String(rows.length)} />
        <Stat label="Výdavky" value={eur(spend)} />
        <Stat label="Nákupy z kampaní" value={String(nakupy)} />
        <Stat label="Tržby z kampaní" value={eur(revenue)} />
        <Stat
          label="Návratnosť (ROAS)"
          value={celkovyRoas === null ? "—" : `${celkovyRoas.toFixed(2)}×`}
        />
      </div>

      <Feedy />

      <Card className="p-5 bg-card/60 border-border/50">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-3">
          <Plug className="size-3.5" /> Pripojené reklamné účty
        </div>
        {accounts.isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : accountRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Žiadny organizátor zatiaľ nepripojil reklamný účet.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {accountRows.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-border/40 bg-muted/20 p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium capitalize">{a.platform}</span>
                  <Badge
                    variant={a.status === "connected" ? "default" : "outline"}
                    className="text-[10px]"
                  >
                    {a.status === "connected" ? "pripojený" : "odpojený"}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {a.account_name || a.account_id}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground">{a.account_id}</div>
                <div className="text-xs mt-1">Kredit {eur(a.credit_eur)}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {campaigns.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">
            Žiadne kampane v tomto výbere.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Kampaň</th>
                <th className="px-4 py-3 font-medium">Organizátor</th>
                <th className="px-4 py-3 font-medium">Podujatie</th>
                <th className="px-4 py-3 font-medium">Platforma</th>
                <th className="px-4 py-3 font-medium text-right">Výdavky</th>
                <th className="px-4 py-3 font-medium text-right">Nákupy</th>
                <th className="px-4 py-3 font-medium text-right">Vstupenky</th>
                <th className="px-4 py-3 font-medium text-right">Tržba</th>
                <th className="px-4 py-3 font-medium text-right">ROAS</th>
                <th className="px-4 py-3 font-medium">Stav</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <Fragment key={c.id}>
                  <tr className={c.utm_campaign ? "" : "border-b border-border/30 last:border-0"}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium">
                        <Megaphone className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate max-w-[240px]">{c.name}</span>
                      </div>
                      {c.auto_generated && (
                        <div className="text-[11px] text-muted-foreground">
                          automaticky vytvorená
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {c.organizer_name || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[200px]">
                      {c.event_title || "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {PLATFORMY[c.platform as Platforma] ?? c.platform}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {eur(c.spend_eur)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.conversions}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.tickets}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{eur(c.revenue_eur)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {(() => {
                        const r = roas(c.revenue_eur, c.spend_eur);
                        return r === null ? "—" : `${r.toFixed(2)}×`;
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          c.status === "active"
                            ? "default"
                            : c.status === "ended"
                              ? "outline"
                              : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {STATUS_LABEL[c.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <ZadatVydavky c={c} onSaved={refresh} />
                    </td>
                  </tr>
                  {c.utm_campaign && (
                    <tr className="border-b border-border/30 last:border-0">
                      <td colSpan={11} className="px-4 pb-3 pt-0">
                        <OdkazDoReklamy c={c} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

/**
 * Adresy, ktorými sa podujatia dostanú na voľnočasové portály.
 *
 * Portály typu kamdomesta alebo citylife nemajú zverejnené rozhranie, do
 * ktorého by sa dalo zapisovať — do katalógu sa podujatia dostanú tak, že im
 * pošleš odkaz na odoberateľný zdroj. Preto je tu adresa na skopírovanie
 * a nie tlačidlo „odoslať na portál", ktoré by nemalo kam volať.
 */
function Feedy() {
  const [skopirovane, setSkopirovane] = useState<string | null>(null);
  const origin = typeof window === "undefined" ? "https://eticketo.eu" : window.location.origin;

  const zdroje = [
    {
      cesta: "/feed/podujatia.xml",
      nazov: "RSS",
      komu: "Pre portály a čítačky. Toto pošli redakcii portálu — väčšina si vie feed odoberať sama.",
    },
    {
      cesta: "/feed/podujatia.ics",
      nazov: "iCalendar",
      komu: "Kalendár na odoberanie. Pridá sa do Google kalendára, Outlooku aj do telefónu.",
    },
    {
      cesta: "/feed/podujatia.json",
      nazov: "JSON",
      komu: "Pre portál, ktorý si čítanie napíše sám. Tvar zodpovedá schema.org/Event.",
    },
  ];

  const kopiruj = async (adresa: string) => {
    try {
      await navigator.clipboard.writeText(adresa);
      setSkopirovane(adresa);
      toast.success("Adresa skopírovaná");
      setTimeout(() => setSkopirovane((s) => (s === adresa ? null : s)), 2000);
    } catch {
      // Prehliadač bez prístupu k schránke (alebo bez HTTPS) — adresa je
      // na obrazovke aj tak, dá sa označiť rukou.
      toast.error("Schránka nie je dostupná, adresu označ a skopíruj ručne.");
    }
  };

  return (
    <Card className="p-4 sm:p-5 bg-card/60 border-border/50">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-1">
        <Rss className="size-3.5" /> Podujatia pre portály
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        Všetky zverejnené podujatia a termíny v predaji, v troch formátoch. Zdroj sa obnovuje sám —
        nové podujatie sa na portáli objaví pri jeho najbližšom načítaní.
      </p>

      <div className="space-y-3">
        {zdroje.map((z) => {
          const adresa = origin + z.cesta;
          return (
            <div
              key={z.cesta}
              className="rounded-lg border border-border/40 p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-normal shrink-0">
                    {z.nazov}
                  </Badge>
                  {/* Na telefóne sa dlhá adresa láme, nie posúva do strany. */}
                  <code className="text-xs font-mono break-all text-muted-foreground">
                    {z.cesta}
                  </code>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">{z.komu}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => kopiruj(adresa)}
                  className="flex-1 sm:flex-initial"
                >
                  {skopirovane === adresa ? (
                    <Check className="size-3.5 sm:mr-2" />
                  ) : (
                    <Copy className="size-3.5 sm:mr-2" />
                  )}
                  <span className="sm:inline">Kopírovať</span>
                </Button>
                <Button variant="ghost" size="sm" asChild className="flex-1 sm:flex-initial">
                  <a href={z.cesta} target="_blank" rel="noreferrer">
                    Otvoriť
                  </a>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4 bg-card/60 border-border/50">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-xl font-bold mt-0.5">{value}</div>
    </Card>
  );
}

/** Nová kampaň k podujatiu. Patrí organizátorovi podujatia, nie adminovi. */
function NovaKampan({ onSaved }: { onSaved: () => void }) {
  const uloz = useServerFn(upsertCampaign);
  const { data: podujatia = [] } = useEvents({ scope: "all" });
  const [otvorene, setOtvorene] = useState(false);
  const [eventId, setEventId] = useState("");
  const [platforma, setPlatforma] = useState<Platforma>("meta");
  const [nazov, setNazov] = useState("");
  const [rozpocet, setRozpocet] = useState("0");
  const [utm, setUtm] = useState("");
  const [uklada, setUklada] = useState(false);

  const dnes = new Date().toISOString().slice(0, 10);
  const ponuka = podujatia
    .filter((e) => e.status === "published" && (e.event_date ?? "") >= dnes)
    .sort((a, b) => (a.event_date ?? "").localeCompare(b.event_date ?? ""));

  const odosli = async () => {
    const e = ponuka.find((x) => x.id === eventId);
    if (!e) return toast.error("Vyber podujatie.");
    setUklada(true);
    try {
      await uloz({
        data: {
          event_id: e.id,
          platform: platforma,
          name: nazov.trim() || `${e.title} · ${PLATFORMY[platforma]}`,
          budget_eur: Math.max(0, Number(rozpocet.replace(",", ".")) || 0),
          status: "active",
          utm_campaign: utm.trim() || null,
        },
      });
      toast.success("Kampaň založená — skopíruj odkaz do reklamy.");
      setOtvorene(false);
      setNazov("");
      setUtm("");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUklada(false);
    }
  };

  return (
    <>
      <Button onClick={() => setOtvorene(true)} className="gap-1.5">
        <Plus className="size-4" /> Nová kampaň
      </Button>
      <Dialog open={otvorene} onOpenChange={setOtvorene}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nová kampaň</DialogTitle>
            <DialogDescription>
              Po uložení dostaneš odkaz s UTM. Ten vlož do reklamy — nákupy z neho sa kampani
              pripíšu samy.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Podujatie</Label>
              <Select value={eventId} onValueChange={setEventId}>
                <SelectTrigger>
                  <SelectValue placeholder="Vyber podujatie v predaji" />
                </SelectTrigger>
                <SelectContent>
                  {ponuka.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.title} · {e.event_date}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Platforma</Label>
              <Select value={platforma} onValueChange={(v) => setPlatforma(v as Platforma)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PLATFORMY) as Platforma[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {PLATFORMY[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Názov (nepovinné)</Label>
              <Input
                value={nazov}
                onChange={(e) => setNazov(e.target.value)}
                placeholder="napr. Predpredaj – Instagram stories"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Rozpočet (€)</Label>
                <Input
                  inputMode="decimal"
                  value={rozpocet}
                  onChange={(e) => setRozpocet(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Označenie UTM (nepovinné)</Label>
                <Input
                  value={utm}
                  onChange={(e) => setUtm(e.target.value)}
                  placeholder="vygeneruje sa"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={odosli} disabled={uklada || !eventId}>
              {uklada && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              Založiť kampaň
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
