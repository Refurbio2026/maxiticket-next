import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import {
  listSitePages,
  upsertSitePage,
  deleteSitePage,
  type SitePage,
} from "@/lib/site-pages.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Loader2, FileCode, ExternalLink, Eye, EyeOff } from "lucide-react";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/data/content")({
  head: () => ({ meta: [{ title: "Obsah / stránky · eticketo.eu Admin" }] }),
  component: Page,
});

type Form = {
  id?: string;
  slug: string;
  title: string;
  body: string;
  meta_description: string;
  published: boolean;
  show_in_footer: boolean;
  sort_order: string;
};

const emptyForm: Form = {
  slug: "",
  title: "",
  body: "",
  meta_description: "",
  published: false,
  show_in_footer: true,
  sort_order: "100",
};

const idRiadku = (p: SitePage) => p.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchPages = useServerFn(listSitePages);
  const savePage = useServerFn(upsertSitePage);
  const removePage = useServerFn(deleteSitePage);

  const [editing, setEditing] = useState<Form | null>(null);

  const pages = useQuery({
    queryKey: ["site-pages"],
    queryFn: () => fetchPages({ data: undefined as never }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["site-pages"] });
    // Pätička webu vypisuje publikované stránky.
    qc.invalidateQueries({ queryKey: ["footer-pages"] });
    qc.invalidateQueries({ queryKey: ["site-page"] });
  };

  const save = useMutation({
    mutationFn: (f: Form) =>
      savePage({
        data: {
          id: f.id,
          slug: f.slug,
          title: f.title,
          body: f.body,
          meta_description: f.meta_description || null,
          published: f.published,
          show_in_footer: f.show_in_footer,
          sort_order: Number(f.sort_order) || 100,
        },
      }),
    onSuccess: (_r, f) => {
      invalidate();
      toast.success(f.id ? t("ui.stranka_ulozena") : t("ui.stranka_vytvorena"));
      setEditing(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removePage({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success(t("ui.zmazane"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const vsetky = useMemo(() => pages.data ?? [], [pages.data]);
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState(VSETKO);
  const rows = useMemo(
    () =>
      vsetky.filter(
        (c) =>
          (stav === VSETKO || (stav === "aktivne") === c.published) &&
          sedi(hladaj, [c.title, c.slug, c.meta_description]),
      ),
    [vsetky, stav, hladaj],
  );
  const vyber = useVyber(rows, idRiadku);
  // Zverejnenie / skrytie: pošle sa celá stránka, mení sa len `published`.
  // Prázdnu stránku server zverejniť odmietne.
  const nastavZverejnenie = async (p: SitePage, published: boolean) => {
    await savePage({
      data: {
        id: p.id,
        slug: p.slug,
        title: p.title,
        body: p.body,
        meta_description: p.meta_description,
        published,
        show_in_footer: p.show_in_footer,
        sort_order: p.sort_order,
      },
    });
  };
  const empty = vsetky.filter((p) => !p.body.trim()).length;

  const toForm = (p: SitePage): Form => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    body: p.body,
    meta_description: p.meta_description ?? "",
    published: p.published,
    show_in_footer: p.show_in_footer,
    sort_order: String(p.sort_order),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {t("ui.obsah_stranky")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.textove_stranky_verejneho_webu_o_nas_obchodn")}{" "}
            <code className="text-xs">/p/adresa</code> {t("ui.a_objavi_sa_v_paticke")}
          </p>
        </div>
        <Button
          className="bg-gradient-flame text-primary-foreground shadow-glow"
          onClick={() => setEditing({ ...emptyForm })}
        >
          <Plus className="size-4 mr-1.5" /> {t("ui.pridat_stranku")}
        </Button>
      </div>

      {empty > 0 && (
        <Card className="p-4 bg-amber-500/10 border-amber-500/40 text-sm">
          <div className="font-semibold">
            {empty}{" "}
            {empty === 1
              ? t("ui.stranka_caka")
              : empty < 5
                ? t("ui.stranky_cakaju")
                : t("ui.stranok_caka")}{" "}
            {t("ui.na_text")}
          </div>
          <p className="text-muted-foreground">
            {t("ui.obchodne_podmienky_ani_ochranu_osobnych_udaj")}
          </p>
        </Card>
      )}

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_nazov_adresu")}
        filtre={[
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: stav,
            zmen: setStav,
            moznosti: [
              { value: "aktivne", label: t("ui.zverejnene") },
              { value: "skryte", label: t("ui.nezverejnene") },
            ],
          },
        ]}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      {pages.isLoading ? (
        <Card className="p-10 text-center bg-card/60 border-border/50">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : rows.length === 0 && vsetky.length > 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed text-muted-foreground">
          {t("ui.nic_sa_nenaslo")}
        </Card>
      ) : rows.length === 0 ? (
        <Card className="p-12 text-center bg-card/60 border-dashed">
          <FileCode className="mx-auto size-6 text-muted-foreground mb-2" />
          <div className="font-semibold">{t("ui.ziadne_stranky")}</div>
        </Card>
      ) : (
        <Card className="bg-card/60 border-border/50 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border/40">
                <th className="w-8 p-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="text-left p-3">{t("ui.nazov")}</th>
                <th className="text-left p-3">{t("ui.adresa")}</th>
                <th className="text-left p-3">{t("ui.stav")}</th>
                <th className="text-right p-3">{t("ui.poradie")}</th>
                <th className="text-left p-3">{t("ui.upravene")}</th>
                <th className="text-right p-3">{t("ui.akcie")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-b border-border/20 hover:bg-muted/10">
                  <td className="p-3">
                    <VyberRiadok vyber={vyber} id={p.id} />
                  </td>
                  <td className="p-3 font-medium">{p.title}</td>
                  <td className="p-3 font-mono text-xs text-muted-foreground">/p/{p.slug}</td>
                  <td className="p-3 space-x-1 whitespace-nowrap">
                    {p.published ? (
                      <Badge className="bg-emerald-500/15 text-emerald-500 text-[10px]">
                        {t("ui.na_webe")}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        {t("ui.rozpracovane")}
                      </Badge>
                    )}
                    {!p.body.trim() && (
                      <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]">
                        {t("ui.bez_textu")}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {p.sort_order}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(p.updated_at).toLocaleDateString("sk-SK")}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap space-x-1">
                    {p.published && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3.5 mr-1" /> {t("ui.nahlad")}
                        </a>
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setEditing(toForm(p))}>
                      <Pencil className="size-3.5 mr-1" /> {t("ui.upravit")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm(t("ui.zmazat_stranku_x", { title: p.title })))
                          remove.mutate(p.id);
                      }}
                    >
                      <Trash2 className="size-3.5 mr-1" /> {t("ui.zmazat")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(p) => p.title}
        onHotovo={invalidate}
        export={{
          subor: "obsahove-stranky",
          stlpce: [
            { nazov: "Názov", hodnota: (p) => p.title },
            { nazov: "Adresa", hodnota: (p) => `/p/${p.slug}` },
            { nazov: "Na webe", hodnota: (p) => (p.published ? "áno" : "nie") },
            { nazov: "V pätičke", hodnota: (p) => (p.show_in_footer ? "áno" : "nie") },
            { nazov: "Poradie", hodnota: (p) => p.sort_order },
            { nazov: "Bez textu", hodnota: (p) => (p.body.trim() ? "" : "áno") },
            { nazov: "Upravené", hodnota: (p) => p.updated_at },
          ],
        }}
        akcie={[
          {
            id: "zverejnit",
            nazov: "Zverejniť",
            ikona: <Eye className="size-3.5" />,
            spusti: (p) => nastavZverejnenie(p, true),
          },
          {
            id: "skryt",
            nazov: "Skryť z webu",
            ikona: <EyeOff className="size-3.5" />,
            spusti: (p) => nastavZverejnenie(p, false),
          },
          {
            id: "zmazat",
            nazov: "Zmazať",
            ikona: <Trash2 className="size-3.5" />,
            nebezpecna: true,
            potvrdenie: (n) => `Zmazať ${n} obsahových stránok? Odkazy na ne prestanú fungovať.`,
            spusti: async (p) => {
              await removePage({ data: { id: p.id } });
            },
          },
        ]}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? t("ui.upravit_stranku") : t("ui.nova_stranka")}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("ui.nazov")}</Label>
                  <Input
                    autoFocus
                    maxLength={300}
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("ui.adresa")}</Label>
                  <Input
                    maxLength={200}
                    placeholder={t("ui.obchodne_podmienky")}
                    value={editing.slug}
                    onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("ui.stranka_bude_na_p_x_male_pismena_cislice_a_p", {
                      adresa: editing.slug || "adresa",
                    })}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.text")}</Label>
                <Textarea
                  rows={14}
                  maxLength={100000}
                  className="font-mono text-[13px]"
                  value={editing.body}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t("ui.prazdny_riadok_oddeluje_odsek_riadok_zacinaj")} <code>## </code>{" "}
                  {t("ui.je_nadpis_riadok_zacinajuci")} <code>- </code>{" "}
                  {t("ui.je_odrazka_html_sa_nevklada")}
                </p>
              </div>

              <div className="space-y-2">
                <Label>{t("ui.popis_pre_vyhladavace")}</Label>
                <Input
                  maxLength={500}
                  value={editing.meta_description}
                  onChange={(e) => setEditing({ ...editing, meta_description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
                  <Label className="cursor-pointer text-sm">{t("ui.publikovat")}</Label>
                  <Switch
                    checked={editing.published}
                    onCheckedChange={(v) => setEditing({ ...editing, published: v })}
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
                  <Label className="cursor-pointer text-sm">{t("ui.v_paticke")}</Label>
                  <Switch
                    checked={editing.show_in_footer}
                    onCheckedChange={(v) => setEditing({ ...editing, show_in_footer: v })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("ui.poradie")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.sort_order}
                    onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => editing && save.mutate(editing)}
              disabled={save.isPending || !editing?.title.trim() || !editing?.slug.trim()}
              className="bg-gradient-flame text-primary-foreground shadow-glow"
            >
              {save.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
