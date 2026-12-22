// Marketingová sekcia podujatia — evidencia príspevkov, kampaní, materiálov,
// odkazov, poznámok a plánu. Rovnaká pre admina aj organizátora; prístup
// stráži server (event-marketing.functions.ts).
//
// Nad zoznamom je výsledok: koľko sa predalo z ktorého kanála (podľa zdroja
// nákupu) a reklamné kampane podujatia s meranými nákupmi.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileImage,
  Link2,
  Loader2,
  Megaphone,
  MessageSquareText,
  PenLine,
  Plus,
  StickyNote,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";
import { errorMessage } from "@/lib/error-message";
import {
  BUCKET_MATERIALOV,
  KANALY,
  MAX_MATERIAL_BYTES,
  STAVY,
  TYPY,
  TYPY_MATERIALOV,
} from "@/lib/event-marketing";
import { supabase } from "@/integrations/supabase/client";
import {
  listMarketingPodujatia,
  odkazNaMaterial,
  pripravNahratieMaterialu,
  ulozMarketingPolozku,
  zmazMarketingPolozku,
  type MarketingPolozka,
} from "@/lib/event-marketing.functions";
import { listCampaigns } from "@/lib/marketing.functions";
import { zdrojePodujatia } from "@/lib/event-marketing.functions";
import { PLATFORMY, roas, type Platforma } from "@/lib/zdroj/kampan";
import { popisKanala } from "@/lib/zdroj/zdroj";

type Typ = (typeof TYPY)[number];
type Kanal = (typeof KANALY)[number];
type Stav = (typeof STAVY)[number];

const IKONY: Record<Typ, typeof Megaphone> = {
  prispevok: MessageSquareText,
  kampan: Megaphone,
  material: FileImage,
  odkaz: Link2,
  poznamka: StickyNote,
  plan: CalendarClock,
};

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

type Formular = {
  id?: string;
  typ: Typ;
  kanal: Kanal | "";
  nazov: string;
  url: string;
  datum: string;
  stav: Stav;
  poznamka: string;
};

const PRAZDNY: Formular = {
  typ: "prispevok",
  kanal: "",
  nazov: "",
  url: "",
  datum: new Date().toISOString().slice(0, 10),
  stav: "hotove",
  poznamka: "",
};

export function MarketingPodujatia({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(listMarketingPodujatia);
  const uloz = useServerFn(ulozMarketingPolozku);
  const zmaz = useServerFn(zmazMarketingPolozku);
  const nacitajKampane = useServerFn(listCampaigns);
  const nacitajZdroje = useServerFn(zdrojePodujatia);

  const kluc = ["marketing-podujatia", eventId];
  const polozky = useQuery({
    queryKey: kluc,
    queryFn: () => nacitaj({ data: { event_id: eventId } }),
  });
  const kampane = useQuery({
    queryKey: ["marketing", "campaigns", "event", eventId],
    queryFn: () => nacitajKampane({ data: {} }),
    select: (rows) => rows.filter((c) => c.event_id === eventId),
  });
  const zdroje = useQuery({
    queryKey: ["marketing-zdroje", eventId],
    queryFn: () => nacitajZdroje({ data: { event_id: eventId } }),
  });

  const [form, setForm] = useState<Formular | null>(null);
  const [filter, setFilter] = useState<Typ | "vsetko">("vsetko");
  const [uklada, setUklada] = useState(false);
  const [subor, setSubor] = useState<File | null>(null);
  const pripravNahratie = useServerFn(pripravNahratieMaterialu);
  const odkazNa = useServerFn(odkazNaMaterial);

  const stiahni = async (p: MarketingPolozka) => {
    try {
      const { url } = await odkazNa({ data: { id: p.id, event_id: eventId } });
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const zoznam = useMemo(
    () => (polozky.data ?? []).filter((p) => filter === "vsetko" || p.typ === filter),
    [polozky.data, filter],
  );
  const planovane = (polozky.data ?? []).filter((p) => p.stav === "planovane");

  const odosli = async () => {
    if (!form) return;
    if (!form.nazov.trim()) return toast.error(t("mktEv.chybaNazov"));
    if (subor && !TYPY_MATERIALOV[subor.type]) return toast.error(t("mktEv.zlyTypSuboru"));
    if (subor && subor.size > MAX_MATERIAL_BYTES) return toast.error(t("mktEv.privelkySubor"));
    setUklada(true);
    try {
      // Súbor ide priamo do úložiska cez jednorazový odkaz od servera.
      let nahrany: { cesta: string; nazov: string; typ: string; velkost: number } | null = null;
      if (subor && !form.id) {
        const { cesta, token } = await pripravNahratie({
          data: { event_id: eventId, typ: subor.type, velkost: subor.size },
        });
        const { error } = await supabase.storage
          .from(BUCKET_MATERIALOV)
          .uploadToSignedUrl(cesta, token, subor, { contentType: subor.type });
        if (error) throw new Error(error.message);
        nahrany = { cesta, nazov: subor.name.slice(0, 200), typ: subor.type, velkost: subor.size };
      }
      await uloz({
        data: {
          ...form,
          event_id: eventId,
          kanal: form.kanal || null,
          url: form.url.trim() || null,
          datum: form.datum || null,
          poznamka: form.poznamka.trim() || null,
          subor: nahrany,
        },
      });
      setSubor(null);
      toast.success(t("mktEv.ulozene"));
      setForm(null);
      qc.invalidateQueries({ queryKey: kluc });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUklada(false);
    }
  };

  const odstran = async (p: MarketingPolozka) => {
    if (!confirm(t("mktEv.potvrdZmazanie", { nazov: p.nazov }))) return;
    try {
      await zmaz({ data: { id: p.id, event_id: eventId } });
      qc.invalidateQueries({ queryKey: kluc });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const oznacHotove = async (p: MarketingPolozka) => {
    try {
      await uloz({
        data: {
          id: p.id,
          event_id: eventId,
          typ: p.typ,
          kanal: p.kanal,
          nazov: p.nazov,
          url: p.url,
          datum: p.datum,
          stav: "hotove",
          poznamka: p.poznamka,
        },
      });
      qc.invalidateQueries({ queryKey: kluc });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      {/* Výsledky: odkiaľ prišli nákupy a ako dopadli kampane */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4 bg-card/60 border-border/50">
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
            {t("mktEv.zdrojeNadpis")}
          </div>
          {zdroje.isLoading ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          ) : (zdroje.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("mktEv.zdrojeZiadne")}</p>
          ) : (
            <div className="space-y-1.5">
              {(zdroje.data ?? []).map((z) => (
                <div key={z.kluc} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">
                    {z.kanal === "pos"
                      ? t("mktEv.pokladna")
                      : z.kanal === null
                        ? t("mktEv.nezistene")
                        : popisKanala(z.kanal, z.platene)}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {z.nakupy} · {eur(z.trzba)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 bg-card/60 border-border/50">
          <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
            {t("mktEv.kampaneNadpis")}
          </div>
          {kampane.isLoading ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          ) : (kampane.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("mktEv.kampaneZiadne")}</p>
          ) : (
            <div className="space-y-1.5">
              {(kampane.data ?? []).map((c) => {
                const r = roas(c.revenue_eur, c.spend_eur);
                return (
                  <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">
                      {c.name}{" "}
                      <span className="text-xs text-muted-foreground">
                        · {PLATFORMY[c.platform as Platforma] ?? c.platform}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {eur(c.spend_eur)} → {eur(c.revenue_eur)}
                      {r !== null && ` · ${r.toFixed(1)}×`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {planovane.length > 0 && (
        <Card className="p-3 border-amber-500/30 bg-amber-500/5 text-sm">
          {t("mktEv.planovaneUpozornenie", { n: planovane.length })}
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(["vsetko", ...TYPY] as const).map((x) => (
            <Button
              key={x}
              size="sm"
              variant={filter === x ? "default" : "ghost"}
              className="h-8"
              onClick={() => setFilter(x)}
            >
              {t(`mktEv.typ.${x}`)}
            </Button>
          ))}
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => setForm({ ...PRAZDNY })}>
          <Plus className="size-4" /> {t("mktEv.pridat")}
        </Button>
      </div>

      {form && (
        <Card className="p-4 space-y-3 border-primary/30">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">{t("mktEv.typLabel")}</Label>
              <Select value={form.typ} onValueChange={(v) => setForm({ ...form, typ: v as Typ })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPY.map((x) => (
                    <SelectItem key={x} value={x}>
                      {t(`mktEv.typ.${x}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">{t("mktEv.kanalLabel")}</Label>
              <Select
                value={form.kanal || "_"}
                onValueChange={(v) => setForm({ ...form, kanal: v === "_" ? "" : (v as Kanal) })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">—</SelectItem>
                  {KANALY.map((x) => (
                    <SelectItem key={x} value={x}>
                      {t(`mktEv.kanal.${x}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">{t("mktEv.datumLabel")}</Label>
                <Input
                  type="date"
                  value={form.datum}
                  onChange={(e) => setForm({ ...form, datum: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">{t("mktEv.stavLabel")}</Label>
                <Select
                  value={form.stav}
                  onValueChange={(v) => setForm({ ...form, stav: v as Stav })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAVY.map((x) => (
                      <SelectItem key={x} value={x}>
                        {t(`mktEv.stav.${x}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs">{t("mktEv.nazovLabel")}</Label>
              <Input
                value={form.nazov}
                maxLength={300}
                onChange={(e) => setForm({ ...form, nazov: e.target.value })}
                placeholder={t(`mktEv.placeholder.${form.typ}`)}
              />
            </div>
            <div>
              <Label className="text-xs">{t("mktEv.urlLabel")}</Label>
              <Input
                value={form.url}
                inputMode="url"
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://"
              />
            </div>
          </div>
          {form.typ === "material" && !form.id && (
            <div>
              <Label className="text-xs">{t("mktEv.suborLabel")}</Label>
              <Input
                type="file"
                accept={Object.keys(TYPY_MATERIALOV).join(",")}
                onChange={(e) => setSubor(e.target.files?.[0] ?? null)}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">{t("mktEv.suborNapoveda")}</p>
            </div>
          )}
          <div>
            <Label className="text-xs">{t("mktEv.poznamkaLabel")}</Label>
            <Textarea
              rows={2}
              maxLength={4000}
              value={form.poznamka}
              onChange={(e) => setForm({ ...form, poznamka: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setForm(null);
                setSubor(null);
              }}
            >
              {t("mktEv.zrusit")}
            </Button>
            <Button onClick={odosli} disabled={uklada}>
              {uklada && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t("mktEv.ulozit")}
            </Button>
          </div>
        </Card>
      )}

      {polozky.isLoading ? (
        <div className="py-8 text-center">
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        </div>
      ) : polozky.isError ? (
        <p className="text-sm text-destructive">{errorMessage(polozky.error)}</p>
      ) : zoznam.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground border-dashed">
          {t("mktEv.prazdne")}
        </Card>
      ) : (
        <div className="space-y-2">
          {zoznam.map((p) => {
            const Ikona = IKONY[p.typ];
            return (
              <Card key={p.id} className="p-3 bg-card/60 border-border/50">
                <div className="flex items-start gap-3">
                  <Ikona className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-sm">{p.nazov}</span>
                      {p.kanal && (
                        <Badge variant="outline" className="text-[10px]">
                          {t(`mktEv.kanal.${p.kanal}`)}
                        </Badge>
                      )}
                      {p.stav === "planovane" && (
                        <Badge className="bg-amber-500/15 text-amber-600 text-[10px]">
                          {t("mktEv.stav.planovane")}
                        </Badge>
                      )}
                      {p.stav === "zrusene" && (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          <XCircle className="mr-1 size-3" />
                          {t("mktEv.stav.zrusene")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t(`mktEv.typ.${p.typ}`)}
                      {p.datum &&
                        ` · ${new Date(`${p.datum}T12:00:00`).toLocaleDateString("sk-SK")}`}
                      {p.autor && ` · ${p.autor}`}
                    </div>
                    {p.subor && (
                      <button
                        type="button"
                        onClick={() => stiahni(p)}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <Download className="size-3 shrink-0" />
                        <span className="truncate">{p.subor.nazov}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {t("ui.x_mb", {
                            p1: (p.subor.velkost / 1024 / 1024).toLocaleString("sk-SK", {
                              maximumFractionDigits: 1,
                            }),
                          })}
                        </span>
                      </button>
                    )}
                    {p.url && (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <ExternalLink className="size-3 shrink-0" />
                        <span className="truncate">{p.url}</span>
                      </a>
                    )}
                    {p.poznamka && (
                      <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                        {p.poznamka}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {p.stav === "planovane" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        title={t("mktEv.oznacitHotove")}
                        onClick={() => oznacHotove(p)}
                      >
                        <CheckCircle2 className="size-4" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title={t("mktEv.upravit")}
                      onClick={() =>
                        setForm({
                          id: p.id,
                          typ: p.typ,
                          kanal: p.kanal ?? "",
                          nazov: p.nazov,
                          url: p.url ?? "",
                          datum: p.datum ?? "",
                          stav: p.stav,
                          poznamka: p.poznamka ?? "",
                        })
                      }
                    >
                      <PenLine className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title={t("mktEv.zmazat")}
                      onClick={() => odstran(p)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
