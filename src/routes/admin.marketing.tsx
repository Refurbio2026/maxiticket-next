import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Check,
  Copy,
  Loader2,
  Megaphone,
  Pause,
  Play,
  Plug,
  Plus,
  Rss,
  Square,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  deleteCampaign,
  listCampaigns,
  listAdAccounts,
  setCampaignStatus,
  type CampaignRecord,
  type CampaignStatus,
} from "@/lib/marketing.functions";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { KampanSuhrn, OdkazDoReklamy, ZadatVydavky } from "@/components/marketing/KampanNastroje";
import { SocialneSieteAdmin } from "@/components/marketing/SocialneSieteAdmin";
import { HlavnaStrankaAdmin } from "@/components/marketing/HlavnaStrankaAdmin";
import { KampanFormular } from "@/components/marketing/KampanFormular";
import { PLATFORMY, roas, type Platforma } from "@/lib/zdroj/kampan";
import { useEvents } from "@/hooks/use-events";
import { sedi } from "@/lib/hladanie";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { useI18n } from "@/hooks/use-i18n";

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

const idRiadku = (c: CampaignRecord) => c.id;

function Page() {
  const { t } = useI18n();
  const fetchCampaigns = useServerFn(listCampaigns);
  const fetchAccounts = useServerFn(listAdAccounts);
  const zmenStav = useServerFn(setCampaignStatus);
  const zmaz = useServerFn(deleteCampaign);
  const [status, setStatus] = useState<CampaignStatus | "all">("all");

  const campaigns = useQuery({
    queryKey: ["campaigns", status],
    queryFn: () => fetchCampaigns({ data: { status } }),
  });
  const accounts = useQuery({
    queryKey: ["ad-accounts"],
    queryFn: () => fetchAccounts({ data: {} }),
  });

  const [hladaj, setHladaj] = useState("");
  const [platforma, setPlatforma] = useState(VSETKO);
  const [organizator, setOrganizator] = useState(VSETKO);
  const nacitane = campaigns.data;
  const vsetkyKampane = useMemo(() => nacitane ?? [], [nacitane]);
  // Súčty v dlaždiciach idú z vyfiltrovaných kampaní — „koľko minula táto
  // organizátorka“ je presne otázka, na ktorú sa filter hodí.
  const rows = useMemo(
    () =>
      vsetkyKampane.filter(
        (c) =>
          sedi(hladaj, [c.name, c.event_title, c.organizer_name, c.utm_campaign]) &&
          (platforma === VSETKO || c.platform === platforma) &&
          (organizator === VSETKO || c.organizer_name === organizator),
      ),
    [vsetkyKampane, hladaj, platforma, organizator],
  );
  const vyber = useVyber(rows, idRiadku);
  const nastavStav = (s: CampaignStatus) => async (c: CampaignRecord) => {
    if (c.status === s) return "Už bola v tomto stave";
    await zmenStav({ data: { id: c.id, status: s } });
  };
  const accountRows = accounts.data ?? [];
  const spend = rows.reduce((s, c) => s + c.spend_eur, 0);
  const revenue = rows.reduce((s, c) => s + c.revenue_eur, 0);
  const nakupy = rows.reduce((s, c) => s + c.conversions, 0);
  const celkovyRoas = roas(revenue, spend);
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["campaigns"] });
  // Kampaň sa zakladá k podujatiu v predaji; patrí jeho organizátorovi.
  const { data: vsetkyPodujatia = [] } = useEvents({ scope: "all" });
  const dnes = new Date().toISOString().slice(0, 10);
  const ponukaPodujati = vsetkyPodujatia
    .filter((e) => e.status === "published" && (e.event_date ?? "") >= dnes)
    .sort((a, b) => (a.event_date ?? "").localeCompare(b.event_date ?? ""));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.reklamne_kampane")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.kampane_vsetkych_organizatorov_nakupy_a_trzb")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <KampanFormular
            podujatia={ponukaPodujati}
            onSaved={refresh}
            tlacidlo={(otvor) => (
              <Button onClick={otvor} className="gap-1.5">
                <Plus className="size-4" /> {t("ui.nova_kampan")}
              </Button>
            )}
          />
          <Select value={status} onValueChange={(v) => setStatus(v as CampaignStatus | "all")}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("ui.vsetky_stavy")}</SelectItem>
              <SelectItem value="active">{t("ui.beziace")}</SelectItem>
              <SelectItem value="paused">{t("ui.pozastavene")}</SelectItem>
              <SelectItem value="draft">{t("ui.koncepty")}</SelectItem>
              <SelectItem value="ended">{t("ui.ukoncene")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label={t("ui.kampani")} value={String(rows.length)} />
        <Stat label={t("ui.vydavky")} value={eur(spend)} />
        <Stat label={t("ui.nakupy_z_kampani")} value={String(nakupy)} />
        <Stat label={t("ui.trzby_z_kampani")} value={eur(revenue)} />
        <Stat
          label={t("ui.navratnost_roas")}
          value={celkovyRoas === null ? "—" : `${celkovyRoas.toFixed(2)}×`}
        />
      </div>

      <HlavnaStrankaAdmin />

      <SocialneSieteAdmin />

      <Feedy />

      <Card className="p-5 bg-card/60 border-border/50">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-3">
          <Plug className="size-3.5" /> {t("ui.pripojene_reklamne_ucty")}
        </div>
        {accounts.isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : accountRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("ui.ziadny_organizator_zatial_nepripojil_reklamn")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                    {a.status === "connected" ? t("ui.pripojeny") : t("ui.odpojeny")}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {a.account_name || a.account_id}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground">{a.account_id}</div>
                <div className="text-xs mt-1">
                  {t("ui.kredit_x", { credit_eur: eur(a.credit_eur) })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.kampan_podujatie_organizator")}
        filtre={[
          {
            kluc: "platforma",
            nazov: "Platforma",
            hodnota: platforma,
            zmen: setPlatforma,
            moznosti: moznostiZ(
              vsetkyKampane,
              (c) => c.platform,
              (v) => PLATFORMY[v as Platforma] ?? v,
            ),
          },
          {
            kluc: "organizator",
            nazov: "Organizátor",
            hodnota: organizator,
            zmen: setOrganizator,
            moznosti: moznostiZ(vsetkyKampane, (c) => c.organizer_name),
          },
        ]}
        pocet={rows.length}
        spolu={vsetkyKampane.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {campaigns.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">
            {vsetkyKampane.length > 0
              ? t("ui.nic_sa_nenaslo")
              : t("ui.ziadne_kampane_v_tomto_vybere")}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-3 font-medium">{t("ui.kampan")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.organizator_c9f9")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.podujatie")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.platforma")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.vydavky")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.nakupy")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.vstupenky")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.trzba")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.roas")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.stav")}</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <Fragment key={c.id}>
                  <tr>
                    <td className="px-4 py-3">
                      <VyberRiadok vyber={vyber} id={c.id} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium">
                        <Megaphone className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate max-w-[240px]">{c.name}</span>
                      </div>
                      {c.auto_generated && (
                        <div className="text-[11px] text-muted-foreground">
                          {t("ui.automaticky_vytvorena")}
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
                      <div className="flex gap-1.5">
                        <KampanFormular
                          kampan={{ ...c, platform: c.platform as Platforma }}
                          onSaved={refresh}
                          tlacidlo={(otvor) => (
                            <Button size="sm" variant="outline" onClick={otvor}>
                              {t("ui.upravit")}
                            </Button>
                          )}
                        />
                        <ZadatVydavky c={c} onSaved={refresh} />
                      </div>
                    </td>
                  </tr>
                  <tr className="border-b border-border/30 last:border-0">
                    <td colSpan={12} className="px-4 pb-3 pt-0">
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        <KampanSuhrn c={c} />
                        <OdkazDoReklamy c={c} />
                      </div>
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(c) => c.name}
        onHotovo={refresh}
        export={{
          subor: "kampane",
          stlpce: [
            { nazov: "Kampaň", hodnota: (c) => c.name },
            { nazov: "Organizátor", hodnota: (c) => c.organizer_name },
            { nazov: "Podujatie", hodnota: (c) => c.event_title },
            {
              nazov: "Platforma",
              hodnota: (c) => PLATFORMY[c.platform as Platforma] ?? c.platform,
            },
            { nazov: "Stav", hodnota: (c) => STATUS_LABEL[c.status] },
            { nazov: "UTM kampaň", hodnota: (c) => c.utm_campaign },
            { nazov: "Začiatok", hodnota: (c) => c.starts_on },
            { nazov: "Koniec", hodnota: (c) => c.ends_on },
            {
              nazov: "Druh rozpočtu",
              hodnota: (c) => (c.budget_type === "daily" ? "denný" : "celkový"),
            },
            { nazov: "Rozpočet €", hodnota: (c) => c.budget_eur },
            { nazov: "Výdavky €", hodnota: (c) => c.spend_eur },
            { nazov: "Zobrazenia", hodnota: (c) => c.impressions },
            { nazov: "Kliky", hodnota: (c) => c.clicks },
            { nazov: "Nákupy (merané)", hodnota: (c) => c.conversions },
            { nazov: "Vstupenky (merané)", hodnota: (c) => c.tickets },
            { nazov: "Tržba € (meraná)", hodnota: (c) => c.revenue_eur },
            {
              nazov: "ROAS",
              hodnota: (c) => {
                const r = roas(c.revenue_eur, c.spend_eur);
                return r === null ? "" : r.toFixed(2);
              },
            },
            { nazov: "Ads Manager", hodnota: (c) => c.ads_manager_url },
            { nazov: "Príspevok", hodnota: (c) => c.post_url },
          ],
        }}
        akcie={[
          {
            id: "spustit",
            nazov: "Spustiť",
            ikona: <Play className="size-3.5" />,
            spusti: nastavStav("active"),
          },
          {
            id: "pozastavit",
            nazov: "Pozastaviť",
            ikona: <Pause className="size-3.5" />,
            spusti: nastavStav("paused"),
          },
          {
            id: "ukoncit",
            nazov: "Ukončiť",
            ikona: <Square className="size-3.5" />,
            potvrdenie: (n) => `Označiť ${n} kampaní ako ukončené?`,
            spusti: nastavStav("ended"),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} kampaní? Objednávky ostanú, ale ich výsledky už nebude kam priradiť.`,
            spusti: async (c) => {
              await zmaz({ data: { id: c.id } });
            },
          },
        ]}
      />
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
  const { t } = useI18n();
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
      toast.success(t("ui.adresa_skopirovana"));
      setTimeout(() => setSkopirovane((s) => (s === adresa ? null : s)), 2000);
    } catch {
      // Prehliadač bez prístupu k schránke (alebo bez HTTPS) — adresa je
      // na obrazovke aj tak, dá sa označiť rukou.
      toast.error(t("ui.schranka_nie_je_dostupna_adresu_oznac_a_skop"));
    }
  };

  return (
    <Card className="p-4 sm:p-5 bg-card/60 border-border/50">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-1">
        <Rss className="size-3.5" /> {t("ui.podujatia_pre_portaly")}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {t("ui.vsetky_zverejnene_podujatia_a_terminy_v_pred")}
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
                  <span className="sm:inline">{t("ui.kopirovat")}</span>
                </Button>
                <Button variant="ghost" size="sm" asChild className="flex-1 sm:flex-initial">
                  <a href={z.cesta} target="_blank" rel="noreferrer">
                    {t("ui.otvorit")}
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
