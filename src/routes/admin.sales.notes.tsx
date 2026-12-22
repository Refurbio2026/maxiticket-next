import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  deleteOrderNote,
  listOrderNotes,
  upsertOrderNote,
  type OrderNote,
} from "@/lib/order-notes.functions";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { plural } from "@/lib/plural";
import { OrderNotesDialog, type OrderNotesTarget } from "@/components/admin/OrderNotesDialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, StickyNote, Pin, PinOff, Trash2 } from "lucide-react";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { vRozsahuDatumov } from "@/lib/hladanie";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/sales/notes")({
  head: () => ({ meta: [{ title: "Poznámky · eticketo.eu Admin" }] }),
  component: Page,
});

const idRiadku = (n: OrderNote) => n.id;

function Page() {
  const { t } = useI18n();
  const fetchNotes = useServerFn(listOrderNotes);
  const zmaz = useServerFn(deleteOrderNote);
  const uloz = useServerFn(upsertOrderNote);
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [target, setTarget] = useState<OrderNotesTarget | null>(null);
  // Autor a dátum filtrujú načítané poznámky; text hľadá server.
  const [autor, setAutor] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");

  const q = useQuery({
    queryKey: ["order-notes", "all", applied],
    queryFn: () => fetchNotes({ data: { search: applied || null } }),
  });

  const nacitane = q.data;
  const vsetky = useMemo(() => nacitane ?? [], [nacitane]);
  const notes = useMemo(
    () =>
      vsetky.filter(
        (n) =>
          (autor === VSETKO || (n.author_name || "—") === autor) &&
          vRozsahuDatumov(n.created_at, od, po),
      ),
    [vsetky, autor, od, po],
  );
  const filtrovane = autor !== VSETKO || !!od || !!po;
  const pinned = notes.filter((n) => n.pinned).length;
  const vyber = useVyber(notes, idRiadku);
  const pripni = (n: OrderNote, pin: boolean) =>
    uloz({ data: { id: n.id, order_id: n.order_id, body: n.body, pinned: pin } }).then(() => {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.poznamky")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.interne_poznamky_k_objednavkam_telefonaty_do")}{" "}
          <Link to="/admin/sales/sales" className="text-primary hover:underline">
            {t("ui.predaji")}
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form
          className="flex flex-1 min-w-[240px] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied(search);
          }}
        >
          <div className="flex-1">
            <PanelHladania
              hladaj={search}
              zmenHladaj={(v) => {
                setSearch(v);
                if (!v) setApplied("");
              }}
              placeholder={t("ui.hladat_v_texte_zakaznikovi_podujati_enter")}
              filtre={[
                {
                  kluc: "autor",
                  nazov: "Autor",
                  hodnota: autor,
                  zmen: setAutor,
                  moznosti: moznostiZ(vsetky, (n) => n.author_name || "—"),
                },
              ]}
              datumy={{ od, po, zmenOd: setOd, zmenPo: setPo }}
            />
          </div>
          <Button type="submit" variant="outline" size="sm">
            {t("ui.hladat")}
          </Button>
        </form>
        {notes.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <VyberVsetky vyber={vyber} /> {t("ui.oznacit_vsetky")}
          </label>
        )}
        <div className="text-sm text-muted-foreground">
          {notes.length}
          {notes.length !== vsetky.length && ` z ${vsetky.length}`}{" "}
          {plural(notes.length, "poznámka", "poznámky", "poznámok")}
          {pinned > 0 && ` · ${pinned} ${plural(pinned, "pripnutá", "pripnuté", "pripnutých")}`}
        </div>
      </div>

      {q.isLoading ? (
        <Card className="p-10 text-center bg-card/60 border-border/50">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : notes.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <StickyNote className="mx-auto size-6 text-muted-foreground mb-2" />
          <div className="font-semibold">
            {applied || filtrovane ? t("ui.nic_sa_nenaslo") : t("ui.zatial_ziadne_poznamky")}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {applied || filtrovane
              ? t("ui.skus_ine_slovo_alebo_zrus_filtre")
              : t("ui.poznamku_pridas_pri_objednavke_v_predaji_tla")}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notes.map((n) => (
            <Card
              key={n.id}
              className={`p-4 cursor-pointer transition-colors hover:border-primary/40 ${
                n.pinned ? "border-primary/40 bg-primary/5" : "bg-card/60 border-border/50"
              }`}
              onClick={() =>
                setTarget({
                  order_id: n.order_id,
                  subtitle: `#${n.order_short} · ${n.customer_name || n.customer_email || "—"} · ${
                    n.event_title ?? "—"
                  }`,
                })
              }
            >
              <div className="flex items-start justify-between gap-4">
                <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                  <VyberRiadok vyber={vyber} id={n.id} />
                </div>
                <p className="text-sm whitespace-pre-line flex-1 min-w-0">{n.body}</p>
                {n.pinned && (
                  <Badge variant="outline" className="text-[10px] gap-1 shrink-0">
                    <Pin className="size-2.5" /> {t("ui.pripnute")}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3 text-xs text-muted-foreground">
                <span className="font-mono">#{n.order_short}</span>
                <span>·</span>
                <span>{n.customer_name || n.customer_email || "—"}</span>
                <span>·</span>
                <span className="truncate max-w-[220px]">{n.event_title ?? "—"}</span>
                <span>·</span>
                <span>{n.author_name || "—"}</span>
                <span>·</span>
                <span>{new Date(n.created_at).toLocaleString("sk-SK")}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="text-right">
        <Button asChild variant="outline">
          <Link to="/admin/sales/sales">{t("ui.prejst_do_predaja")}</Link>
        </Button>
      </div>

      <OrderNotesDialog target={target} onClose={() => setTarget(null)} />

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(n) => `#${n.order_short} ${n.body.slice(0, 40)}`}
        onHotovo={() => q.refetch()}
        export={{
          subor: "poznamky-k-objednavkam",
          stlpce: [
            { nazov: "Objednávka", hodnota: (n) => n.order_short },
            { nazov: "Zákazník", hodnota: (n) => n.customer_name || n.customer_email },
            { nazov: "Podujatie", hodnota: (n) => n.event_title },
            { nazov: "Poznámka", hodnota: (n) => n.body },
            { nazov: "Pripnutá", hodnota: (n) => (n.pinned ? "áno" : "nie") },
            { nazov: "Autor", hodnota: (n) => n.author_name },
            { nazov: "Vytvorená", hodnota: (n) => n.created_at },
          ],
        }}
        akcie={[
          {
            id: "pripnut",
            nazov: "Pripnúť",
            ikona: <Pin className="size-3.5" />,
            spusti: (n) => pripni(n, true),
          },
          {
            id: "odopnut",
            nazov: "Odopnúť",
            ikona: <PinOff className="size-3.5" />,
            spusti: (n) => pripni(n, false),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) => `Zmazať ${n} poznámok? Zmazanie sa nedá vrátiť.`,
            spusti: async (n) => {
              await zmaz({ data: { id: n.id } });
            },
          },
        ]}
      />
    </div>
  );
}
