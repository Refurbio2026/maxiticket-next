import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, lazy, Suspense } from "react";
import {
  useLayouts,
  useLayout,
  useUpsertLayout,
  useDeleteLayout,
  toLayoutInput,
} from "@/hooks/use-layouts";
import { emptyLayout, type HallLayout } from "@/lib/layout-types";
import type { LayoutSummary } from "@/lib/layouts.functions";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronRight, List, Loader2, Plus, Trash2, LayoutGrid } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";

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

const idRiadku = (l: LayoutSummary) => l.id;

function VenueLayoutsPage() {
  const [mounted, setMounted] = useState(false);
  const { sala } = Route.useSearch();
  const [activeId, setActiveId] = useState<string | null>(sala ?? null);
  useEffect(() => {
    if (sala) setActiveId(sala);
  }, [sala]);

  const { data: layouts = [], isLoading } = useLayouts();
  const upsert = useUpsertLayout();
  const del = useDeleteLayout();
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
      toast.success("Vytvorené nové rozloženie");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rozloženie sa nepodarilo vytvoriť");
    }
  };

  const deleteActive = async () => {
    if (!active) return;
    if (!confirm(`Zmazať rozloženie „${active.name}"?`)) return;
    try {
      await del.mutateAsync(active.id);
      setActiveId(null);
      toast.success("Rozloženie zmazané");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Zmazanie zlyhalo");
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
            <h1 className="text-sm font-bold leading-tight">Editor hál</h1>
            <nav className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Link to="/admin" className="hover:text-foreground">
                Admin
              </Link>
              <ChevronRight className="h-3 w-3" />
              <span>Podujatia</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-foreground font-medium">Editor hál</span>
            </nav>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {layouts.length > 0 && activeId && (
            <Select value={activeId} onValueChange={setActiveId}>
              <SelectTrigger className="h-8 w-56 text-xs">
                <SelectValue placeholder="Vyber rozloženie" />
              </SelectTrigger>
              <SelectContent>
                {layouts.map((l) => (
                  <SelectItem key={l.id} value={l.id} className="text-xs">
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {layouts.length > 0 && (
            <Button
              size="sm"
              variant={zoznamOtvoreny ? "secondary" : "ghost"}
              onClick={() => setZoznamOtvoreny((v) => !v)}
              className="gap-1.5 h-8"
            >
              <List className="h-3.5 w-3.5" />
              Zoznam ({layouts.length})
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={createNew} className="gap-1.5 h-8">
            <Plus className="h-3.5 w-3.5" />
            Nové rozloženie
          </Button>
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

      {zoznamOtvoreny && (
        <div className="max-h-[45vh] shrink-0 overflow-auto border-b border-border/40 bg-card/40">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-2">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-2 font-medium">Rozloženie</th>
                <th className="px-4 py-2 font-medium">Mesto</th>
                <th className="px-4 py-2 font-medium text-right">Kapacita</th>
                <th className="px-4 py-2 font-medium">Upravené</th>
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
