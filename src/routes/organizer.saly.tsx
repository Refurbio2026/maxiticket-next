// Moje sály — organizátor si kreslí vlastné sály (od nuly alebo z kópie
// existujúcej) a posiela ich adminovi na schválenie. Do podujatia sa dá
// priradiť len schválená sála; stráži to server aj databáza.
import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, LayoutGrid, Loader2, Plus, Send, Undo2 } from "lucide-react";
import {
  useLayouts,
  useLayoutsSprava,
  useLayout,
  useUpsertLayout,
  useKopirujSalu,
  useOdosliSalu,
  toLayoutInput,
} from "@/hooks/use-layouts";
import { emptyLayout } from "@/lib/layout-types";
import { Button } from "@/components/ui/button";
import { VyberSHladanim } from "@/components/common/VyberSHladanim";
import { StavSalyStitok } from "@/components/common/StavSaly";
import { useI18n } from "@/hooks/use-i18n";

const SeatingEditor = lazy(() =>
  import("@/components/admin/SeatingEditor").then((m) => ({ default: m.SeatingEditor })),
);

export const Route = createFileRoute("/organizer/saly")({
  head: () => ({ meta: [{ title: "Moje sály · eticketo.eu" }] }),
  component: MojeSalyPage,
});

function MojeSalyPage() {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { data: moje = [], isLoading } = useLayoutsSprava();
  const { data: katalog = [] } = useLayouts();
  const upsert = useUpsertLayout();
  const kopiruj = useKopirujSalu();
  const odosli = useOdosliSalu();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [zdrojKopie, setZdrojKopie] = useState("");
  const { data: active } = useLayout(activeId ?? undefined);
  const aktivna = moje.find((l) => l.id === activeId) ?? null;
  const upravitelna = aktivna?.status === "draft" || aktivna?.status === "rejected";

  useEffect(() => {
    if (!activeId && moje.length > 0) setActiveId(moje[0].id);
  }, [moje, activeId]);

  const novaSala = async () => {
    try {
      const fresh = emptyLayout(`Moja sála ${moje.length + 1}`);
      const { id } = await upsert.mutateAsync(toLayoutInput(fresh, { id: undefined }));
      setActiveId(id);
      toast.success(t("ui.sala_je_zalozena_mozete_kreslit"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.salu_sa_nepodarilo_zalozit"));
    }
  };

  const skopiruj = async (id: string) => {
    try {
      const { id: nova } = await kopiruj.mutateAsync({ id });
      setZdrojKopie("");
      setActiveId(nova);
      toast.success(t("ui.kopia_je_pripravena_na_upravy"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.kopiu_sa_nepodarilo_vytvorit"));
    }
  };

  const posli = async (spat: boolean) => {
    if (!aktivna) return;
    try {
      await odosli.mutateAsync({ id: aktivna.id, spat });
      toast.success(
        spat ? t("ui.sala_je_spat_v_upravach") : t("ui.sala_je_odoslana_na_schvalenie"),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.nepodarilo_sa"));
    }
  };

  return (
    <div className="-m-4 flex h-[calc(100vh-4rem)] flex-col md:-m-6 lg:-m-8">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-card/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/15 text-primary">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold leading-tight">{t("ui.moje_saly")}</h1>
            <p className="text-xs text-muted-foreground">
              {t("ui.nakreslite_salu_od_nuly_alebo_z_kopie_existu")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-64">
            <VyberSHladanim
              value={zdrojKopie}
              onChange={setZdrojKopie}
              moznosti={katalog.map((l) => ({
                value: l.id,
                label: l.name,
                popis: [l.city, l.capacity ? `${l.capacity} miest` : null]
                  .filter(Boolean)
                  .join(" · "),
              }))}
              placeholder={t("ui.vyberte_salu_na_skopirovanie")}
              hladajText="Hľadať sálu…"
              prazdne="Žiadna sála"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-1.5"
            disabled={!zdrojKopie || kopiruj.isPending}
            onClick={() => skopiruj(zdrojKopie)}
          >
            <Copy className="h-3.5 w-3.5" />
            {t("ui.kopirovat")}
          </Button>
          <Button size="sm" className="h-9 gap-1.5" onClick={novaSala} disabled={upsert.isPending}>
            <Plus className="h-3.5 w-3.5" />
            {t("ui.nova_sala")}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="max-h-48 shrink-0 overflow-auto border-b border-border/40 bg-card/30 md:max-h-none md:w-64 md:border-b-0 md:border-r">
          {isLoading ? (
            <div className="flex justify-center p-6 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : moje.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              {t("ui.zatial_nemate_vlastnu_salu_skopirujte_existu")}
            </p>
          ) : (
            <ul className="p-2">
              {moje.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(l.id)}
                    className={`w-full rounded-md px-3 py-2 text-left transition-colors hover:bg-muted/40 ${
                      l.id === activeId ? "bg-primary/10" : ""
                    }`}
                  >
                    <div className="truncate text-sm font-medium">{l.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <StavSalyStitok stav={l.status} />
                      {l.capacity ? <span>{t("ui.x_miest", { capacity: l.capacity })}</span> : null}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {aktivna && (
            <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border/40 px-4 py-2 text-sm">
              <StavSalyStitok stav={aktivna.status} />
              <span className="text-muted-foreground">
                {aktivna.status === "draft" && t("ui.zmeny_sa_ukladaju_priebezne_ked_je_sala_hoto")}
                {aktivna.status === "rejected" &&
                  t("ui.admin_salu_vratil_x", { mky: aktivna.review_note ?? "bez poznámky" })}
                {aktivna.status === "pending" &&
                  t("ui.salu_kontroluje_admin_kym_caka_neda_sa_menit")}
                {aktivna.status === "approved" &&
                  t("ui.sala_je_schvalena_a_da_sa_vybrat_v_podujati_")}
              </span>
              <div className="ml-auto flex gap-2">
                {upravitelna && (
                  <Button
                    size="sm"
                    className="h-8 gap-1.5"
                    disabled={odosli.isPending}
                    onClick={() => posli(false)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {t("ui.odoslat_na_schvalenie")}
                  </Button>
                )}
                {aktivna.status === "pending" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5"
                    disabled={odosli.isPending}
                    onClick={() => posli(true)}
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    {t("ui.stiahnut_spat_na_upravy")}
                  </Button>
                )}
                {aktivna.status === "approved" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5"
                    disabled={kopiruj.isPending}
                    onClick={() => skopiruj(aktivna.id)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("ui.vytvorit_kopiu")}
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1">
            {!aktivna ? (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                {t("ui.vyberte_salu_vlavo_alebo_zalozte_novu")}
              </div>
            ) : upravitelna ? (
              mounted && active ? (
                <Suspense fallback={<Nacitava />}>
                  <SeatingEditor key={active.id} initial={active} />
                </Suspense>
              ) : (
                <Nacitava />
              )
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                <LayoutGrid className="h-8 w-8 opacity-40" />
                <p className="font-medium text-foreground">{aktivna.name}</p>
                <p>
                  {aktivna.capacity ? t("ui.x_miest_4bae", { capacity: aktivna.capacity }) : ""}
                  {aktivna.status === "pending"
                    ? t("ui.editor_sa_otvori_ked_salu_stiahnete_spat_na_")
                    : t("ui.schvalena_sala_sa_nemeni_podujatia_na_nej_mo")}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Nacitava() {
  return (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  );
}
