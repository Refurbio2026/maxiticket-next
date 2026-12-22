import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, lazy, Suspense } from "react";
import {
  useLayoutsSprava,
  useLayout,
  useUpsertLayout,
  useDeleteLayout,
  useKopirujSalu,
  usePosudSalu,
  toLayoutInput,
} from "@/hooks/use-layouts";
import { emptyLayout, STAV_SALY_TEXT, type HallLayout } from "@/lib/layout-types";
import type { LayoutSpravaSummary } from "@/lib/layouts.functions";
import { VyberSHladanim } from "@/components/common/VyberSHladanim";
import { StavSalyStitok } from "@/components/common/StavSaly";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Check,
  ChevronRight,
  Copy,
  List,
  Loader2,
  Plus,
  Trash2,
  LayoutGrid,
  Undo2,
} from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";

const SeatingEditor = lazy(() =>
  import("@/components/admin/SeatingEditor").then((m) => ({ default: m.SeatingEditor })),
);

export const Route = createFileRoute("/admin/events/venue-layouts")({
  head: () => ({ meta: [{ title: "Editor hál · eticketo.eu Admin" }] }),
  // `?sala=<id>` otvorí rovno konkrétnu sálu (odkaz z Miest konania). Bez
  // neho sa otvárala prvá v zozname a predvolená sála miesta „viedla na zlú".
  validateSearch: (s: Record<string, unknown>): { sala?: string } =>
    typeof s.sala === "string" && /^[0-9a-f-]{36}$/i.test(s.sala) ? { sala: s.sala } : {},
  component: VenueLayoutsPage,
});

const idRiadku = (l: LayoutSpravaSummary) => l.id;

function VenueLayoutsPage() {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);
  const { sala } = Route.useSearch();
  const [activeId, setActiveId] = useState<string | null>(sala ?? null);
  useEffect(() => {
    if (sala) setActiveId(sala);
  }, [sala]);

  const { data: vsetkySaly = [], isLoading } = useLayoutsSprava();
  const upsert = useUpsertLayout();
  const del = useDeleteLayout();
  const kopiruj = useKopirujSalu();
  const posud = usePosudSalu();
  const [lenNaSchvalenie, setLenNaSchvalenie] = useState(false);
  const [poznamka, setPoznamka] = useState("");
  const naSchvalenie = vsetkySaly.filter((l) => l.status === "pending");
  const layouts = lenNaSchvalenie ? naSchvalenie : vsetkySaly;
  const aktivnaSprava = vsetkySaly.find((l) => l.id === activeId) ?? null;
  // Zoznam je bez plánu; samotné tvary sa doťahujú až pre otvorenú sálu —
  // po importe zo starého systému majú všetky sály dokopy vyše 45 MB tvarov.
  const { data: activeLayout } = useLayout(activeId ?? undefined);
  const active: HallLayout | null = activeLayout ?? null;

  useEffect(() => setMounted(true), []);

  // Zoznam všetkých rozložení s označovaním — editor ukazuje vždy len jedno.
  const [zoznamOtvoreny, setZoznamOtvoreny] = useState(false);
  const vyber = useVyber(layouts, idRiadku);

  // Prvá sála sa už nezakladá automaticky — v databáze by sa tak tvorili
  // prázdne záznamy pri každom otvorení editora. Používateľ ju vytvorí sám.
  useEffect(() => {
    if (!activeId && layouts.length > 0) setActiveId(layouts[0].id);
  }, [layouts, activeId]);

  const createNew = async () => {
    try {
      const fresh = emptyLayout(`Nová hala ${layouts.length + 1}`);
      const { id } = await upsert.mutateAsync(toLayoutInput(fresh, { id: undefined }));
      setActiveId(id);
      toast.success(t("ui.vytvorene_nove_rozlozenie"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.rozlozenie_sa_nepodarilo_vytvorit"));
    }
  };

  const kopirujAktivnu = async () => {
    if (!active) return;
    try {
      const { id } = await kopiruj.mutateAsync({ id: active.id });
      setLenNaSchvalenie(false);
      setActiveId(id);
      toast.success(t("ui.kopia_saly_je_vytvorena_a_otvorena_v_editore"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.kopiu_sa_nepodarilo_vytvorit"));
    }
  };

  const posudAktivnu = async (schvalit: boolean) => {
    if (!active) return;
    try {
      await posud.mutateAsync({ id: active.id, schvalit, poznamka: poznamka || null });
      setPoznamka("");
      toast.success(schvalit ? t("ui.sala_je_schvalena") : t("ui.sala_je_vratena_organizatorovi"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.ulozenie_zlyhalo"));
    }
  };

  const deleteActive = async () => {
    if (!active) return;
    if (!confirm(t("ui.zmazat_rozlozenie_x", { name: active.name }))) return;
    try {
      await del.mutateAsync(active.id);
      setActiveId(null);
      toast.success(t("ui.rozlozenie_zmazane"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.zmazanie_zlyhalo"));
    }
  };

  return (
    <div className="-m-4 md:-m-6 flex h-[calc(100vh-4rem)] flex-col">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-card/60 px-4 py-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight">{t("ui.editor_hal")}</h1>
            <nav className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Link to="/admin" className="hover:text-foreground">
                {t("ui.admin")}
              </Link>
              <ChevronRight className="h-3 w-3" />
              <span>{t("ui.podujatia")}</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-foreground font-medium">{t("ui.editor_hal")}</span>
            </nav>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {vsetkySaly.length > 0 && (
            <div className="w-64">
              <VyberSHladanim
                value={activeId ?? ""}
                onChange={setActiveId}
                moznosti={layouts.map((l) => ({
                  value: l.id,
                  label: l.name,
                  popis: [
                    l.status !== "approved" ? STAV_SALY_TEXT[l.status] : null,
                    l.owner_name,
                    l.city,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                }))}
                placeholder={t("ui.vyber_rozlozenie")}
                hladajText="Hľadať sálu…"
                prazdne="Žiadna sála"
              />
            </div>
          )}
          {naSchvalenie.length > 0 && (
            <Button
              size="sm"
              variant={lenNaSchvalenie ? "secondary" : "outline"}
              onClick={() => {
                setLenNaSchvalenie((v) => !v);
                setZoznamOtvoreny(true);
              }}
              className="h-8 gap-1.5 border-amber-500/50 text-amber-600 dark:text-amber-400"
            >
              {t("ui.na_schvalenie_x", { length: naSchvalenie.length })}
            </Button>
          )}
          {layouts.length > 0 && (
            <Button
              size="sm"
              variant={zoznamOtvoreny ? "secondary" : "ghost"}
              onClick={() => setZoznamOtvoreny((v) => !v)}
              className="gap-1.5 h-8"
            >
              <List className="h-3.5 w-3.5" />
              {t("ui.zoznam_x", { length: layouts.length })}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={createNew} className="gap-1.5 h-8">
            <Plus className="h-3.5 w-3.5" />
            {t("ui.nove_rozlozenie")}
          </Button>
          {active && (
            <Button
              size="sm"
              variant="outline"
              onClick={kopirujAktivnu}
              disabled={kopiruj.isPending}
              className="gap-1.5 h-8"
              title={t("ui.vytvori_kopiu_saly_napr_vlastnu_salu_pre_jed")}
            >
              <Copy className="h-3.5 w-3.5" />
              {t("ui.kopirovat")}
            </Button>
          )}
          {active && (
            <Button
              size="sm"
              variant="ghost"
              onClick={deleteActive}
              className="gap-1.5 h-8 text-destructive hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </header>

      {aktivnaSprava && aktivnaSprava.status !== "approved" && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-500/30 bg-amber-500/5 px-4 py-2 text-sm">
          <StavSalyStitok stav={aktivnaSprava.status} />
          <span className="text-muted-foreground">
            {aktivnaSprava.owner_name
              ? t("ui.organizator_x", { owner_name: aktivnaSprava.owner_name })
              : null}
            {aktivnaSprava.submitted_at
              ? t("ui.odoslana_x", {
                  SK: new Date(aktivnaSprava.submitted_at).toLocaleString("sk-SK"),
                })
              : null}
          </span>
          {aktivnaSprava.review_note && aktivnaSprava.status === "rejected" && (
            <span className="text-xs text-muted-foreground">
              {t("ui.poznamka_x", { review_note: aktivnaSprava.review_note })}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Input
              value={poznamka}
              onChange={(e) => setPoznamka(e.target.value)}
              placeholder={t("ui.poznamka_pre_organizatora_pri_vrateni_povinn")}
              className="h-8 w-72 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5"
              disabled={posud.isPending || !poznamka.trim()}
              onClick={() => posudAktivnu(false)}
            >
              <Undo2 className="h-3.5 w-3.5" />
              {t("ui.vratit_na_opravu")}
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5"
              disabled={posud.isPending}
              onClick={() => posudAktivnu(true)}
            >
              <Check className="h-3.5 w-3.5" />
              {t("ui.schvalit")}
            </Button>
          </div>
        </div>
      )}

      {zoznamOtvoreny && (
        <div className="max-h-[45vh] shrink-0 overflow-auto border-b border-border/40 bg-card/40">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-2">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-2 font-medium">{t("ui.rozlozenie")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.stav")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.vlastnik")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.mesto_3eab")}</th>
                <th className="px-4 py-2 font-medium text-right">{t("ui.kapacita")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.upravene")}</th>
              </tr>
            </thead>
            <tbody>
              {layouts.map((l) => (
                <tr
                  key={l.id}
                  className={`cursor-pointer border-b border-border/20 hover:bg-muted/20 ${
                    l.id === activeId ? "bg-primary/5" : ""
                  }`}
                  onClick={() => setActiveId(l.id)}
                >
                  <td className="px-4 py-2">
                    <VyberRiadok vyber={vyber} id={l.id} />
                  </td>
                  <td className="px-4 py-2 font-medium">{l.name}</td>
                  <td className="px-4 py-2">
                    <StavSalyStitok stav={l.status} />
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{l.owner_name || "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{l.city || "—"}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{l.capacity ?? "—"}</td>
                  <td className="px-4 py-2 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(l.updated_at).toLocaleDateString("sk-SK")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(l) => l.name}
        onHotovo={() => {
          // Otvorená sála mohla byť zmazaná — editor si vyberie prvú zostávajúcu.
          if (activeId && vyber.oznacene.has(activeId)) setActiveId(null);
        }}
        export={{
          subor: "rozlozenia-sal",
          stlpce: [
            { nazov: "Rozloženie", hodnota: (l) => l.name },
            { nazov: "Typ", hodnota: (l) => l.type },
            { nazov: "Stav", hodnota: (l) => STAV_SALY_TEXT[l.status] },
            { nazov: "Vlastník", hodnota: (l) => l.owner_name },
            { nazov: "Mesto", hodnota: (l) => l.city },
            { nazov: "Kapacita", hodnota: (l) => l.capacity },
            { nazov: "Upravené", hodnota: (l) => l.updated_at },
          ],
        }}
        akcie={[
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) =>
              `Zmazať ${n} rozložení sál? Podujatia, ktoré ich používajú, prídu o mapu sedadiel.`,
            spusti: async (l) => {
              await del.mutateAsync(l.id);
            },
          },
        ]}
      />

      {/* Editor canvas */}
      <div className="flex-1 min-h-0">
        {mounted && active ? (
          <Suspense fallback={<EditorLoader />}>
            <SeatingEditor
              key={active.id}
              initial={active}
              // Editor ukladá cez `useUpsertLayout`, ktorý invaliduje cache —
              // zoznam sa obnoví sám.
              onChange={() => {}}
            />
          </Suspense>
        ) : (
          <EditorLoader />
        )}
      </div>
    </div>
  );
}

function EditorLoader() {
  return (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  );
}
