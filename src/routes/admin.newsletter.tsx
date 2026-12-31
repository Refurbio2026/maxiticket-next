import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Copy,
  Eye,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Send,
  Square,
  Trash2,
  Upload,
  Users,
  ImagePlus,
  Film,
  Youtube,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { giphyGif, vykresliNewsletter, youtubeId } from "@/lib/newsletter/sablona";
import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import { parsujKontakty } from "@/lib/newsletter/import";
import {
  importujOdberatelov,
  kopirujKampan,
  nahladKampane,
  odhlasOdberatela,
  podujatiaPreNewsletter,
  posliTestKampane,
  prehladNewslettera,
  spustiRozosielanie,
  ulozKampan,
  zastavRozosielanie,
  zmazKampan,
  zoznamOdberatelov,
  type KampanRiadok,
} from "@/lib/newsletter/newsletter-admin.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/newsletter")({
  head: () => ({ meta: [{ title: "Newsletter · Admin" }] }),
  component: NewsletterPage,
});

const KLUC = ["newsletter-prehlad"];

const STAVY: Record<
  KampanRiadok["stav"],
  { text: string; v: "default" | "secondary" | "outline" }
> = {
  koncept: { text: "Koncept", v: "outline" },
  odosiela: { text: "Odosiela sa", v: "default" },
  odoslana: { text: "Odoslaná", v: "secondary" },
  zrusena: { text: "Zastavená", v: "secondary" },
};

function kedy(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleString("sk-SK", {
        day: "numeric",
        month: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
}

function NewsletterPage() {
  const { t } = useI18n();
  const [zalozka, setZalozka] = useState<"kampane" | "odberatelia">("kampane");
  const nacitaj = useServerFn(prehladNewslettera);
  const { data, isLoading } = useQuery({
    queryKey: KLUC,
    queryFn: () => nacitaj(),
    // Pri bežiacom rozosielaní sa čísla menia — obnovovať každých 15 s.
    refetchInterval: (q) =>
      q.state.data?.kampane.some((k) => k.stav === "odosiela") ? 15_000 : false,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("ui.newsletter")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("ui.vlastne_rozosielanie_odberatelom_s_potvrdeny")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={zalozka === "kampane" ? "default" : "outline"}
            onClick={() => setZalozka("kampane")}
          >
            <Mail className="mr-1 size-4" /> {t("ui.kampane")}
          </Button>
          <Button
            variant={zalozka === "odberatelia" ? "default" : "outline"}
            onClick={() => setZalozka("odberatelia")}
          >
            <Users className="mr-1 size-4" /> {t("ui.odberatelia")}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">{t("ui.aktivni_odberatelia")}</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.aktivni ?? "—"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">{t("ui.cakaju_na_potvrdenie")}</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.nepotvrdeni ?? "—"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">{t("ui.odhlaseni")}</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.odhlaseni ?? "—"}</div>
        </Card>
      </div>

      {data && !data.mailNastaveny && (
        <Card className="border-amber-500/50 p-4 text-sm">
          {t("ui.odosielanie_e_mailov_nie_je_nastavene_chyba_")}
        </Card>
      )}

      {zalozka === "kampane" ? (
        <Kampane
          kampane={data?.kampane ?? []}
          loading={isLoading}
          aktivnych={data?.odberatelia.aktivni ?? 0}
        />
      ) : (
        <Odberatelia />
      )}
    </div>
  );
}

type Form = {
  id?: string;
  nazov: string;
  predmet: string;
  nahlad: string;
  obsah: string;
  podujatia: string[];
  tlacidlo_text: string;
  tlacidlo_url: string;
};

const NOVA: Form = {
  nazov: "",
  predmet: "",
  nahlad: "",
  obsah: "Ahoj {{meno}},\n\n",
  podujatia: [],
  tlacidlo_text: "Celý program",
  tlacidlo_url: "https://eticketo.eu/events",
};

function Kampane({
  kampane,
  loading,
  aktivnych,
}: {
  kampane: KampanRiadok[];
  loading: boolean;
  aktivnych: number;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form | null>(null);
  const [nahlad, setNahlad] = useState<{ predmet: string; html: string } | null>(null);
  const [spustit, setSpustit] = useState<KampanRiadok | null>(null);
  const nahladFn = useServerFn(nahladKampane);
  const zmazFn = useServerFn(zmazKampan);
  const kopirujFn = useServerFn(kopirujKampan);
  const spustiFn = useServerFn(spustiRozosielanie);
  const zastavFn = useServerFn(zastavRozosielanie);
  const obnov = () => qc.invalidateQueries({ queryKey: KLUC });
  const chyba = (e: unknown) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa"));

  const akcia = useMutation({
    mutationFn: async (a: {
      co: "zmaz" | "kopia" | "zastav" | "spusti" | "nahlad";
      k: KampanRiadok;
    }) => {
      if (a.co === "zmaz") return zmazFn({ data: { id: a.k.id } });
      if (a.co === "kopia") return kopirujFn({ data: { id: a.k.id } });
      if (a.co === "zastav") return zastavFn({ data: { id: a.k.id } });
      if (a.co === "nahlad") return setNahlad(await nahladFn({ data: { id: a.k.id } }));
      const r = await spustiFn({ data: { id: a.k.id } });
      toast.success(
        t("ui.rozosielanie_spustene_x_adresatov_prvych_x_u", {
          prijemcov: r.prijemcov,
          odoslanych: r.odoslanych,
        }),
      );
      setSpustit(null);
    },
    onSuccess: obnov,
    onError: chyba,
  });

  return (
    <Card className="p-0">
      <div className="flex items-center justify-between gap-3 border-b p-4">
        <h2 className="font-semibold">{t("ui.kampane")}</h2>
        <Button onClick={() => setForm({ ...NOVA })}>
          <Plus className="mr-1 size-4" /> {t("ui.nova_kampan")}
        </Button>
      </div>
      {loading ? (
        <div className="p-5">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !kampane.length ? (
        <p className="p-5 text-sm text-muted-foreground">{t("ui.zatial_ziadna_kampan")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-2 font-medium">{t("ui.kampan")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.stav")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.odoslane")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.nakupy")}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {kampane.map((k) => (
                <tr key={k.id} className="border-b align-top last:border-0">
                  <td className="px-4 py-2">
                    <div className="font-medium">{k.nazov}</div>
                    <div className="text-xs text-muted-foreground">{k.predmet}</div>
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant={STAVY[k.stav].v}>{t(STAVY[k.stav].text)}</Badge>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {k.stav === "koncept"
                        ? t("ui.upravena_x", { updated_at: kedy(k.updated_at) })
                        : kedy(k.spustene_at)}
                    </div>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {k.stav === "koncept" ? (
                      "—"
                    ) : (
                      <>
                        {k.odoslanych} / {k.prijemcov}
                        {k.chyb > 0 && (
                          <div className="text-xs text-destructive">
                            {t("ui.x_chyb", { chyb: k.chyb })}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {k.stav === "koncept"
                      ? "—"
                      : `${k.nakupy} · ${k.trzba.toLocaleString("sk-SK", { style: "currency", currency: "EUR" })}`}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("ui.nahlad")}
                      onClick={() => akcia.mutate({ co: "nahlad", k })}
                    >
                      <Eye className="size-4" />
                    </Button>
                    {k.stav === "koncept" && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("ui.upravit")}
                          onClick={() =>
                            setForm({
                              id: k.id,
                              nazov: k.nazov,
                              predmet: k.predmet,
                              nahlad: k.nahlad ?? "",
                              obsah: k.obsah,
                              podujatia: k.podujatia,
                              tlacidlo_text: k.tlacidlo_text ?? "",
                              tlacidlo_url: k.tlacidlo_url ?? "",
                            })
                          }
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button size="sm" className="mx-1" onClick={() => setSpustit(k)}>
                          <Send className="mr-1 size-4" /> {t("ui.odoslat")}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("ui.zmazat")}
                          onClick={() => {
                            if (confirm(t("ui.zmazat_koncept_x", { nazov: k.nazov })))
                              akcia.mutate({ co: "zmaz", k });
                          }}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </>
                    )}
                    {k.stav === "odosiela" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (confirm(t("ui.zastavit_rozosielanie_kto_este_e_mail_nedost")))
                            akcia.mutate({ co: "zastav", k });
                        }}
                      >
                        <Square className="mr-1 size-4" /> {t("ui.zastavit")}
                      </Button>
                    )}
                    {k.stav !== "koncept" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("ui.kopirovat_ako_novy_koncept")}
                        onClick={() => akcia.mutate({ co: "kopia", k })}
                      >
                        <Copy className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && <Editor form={form} setForm={setForm} poUlozeni={obnov} />}

      <Dialog open={!!nahlad} onOpenChange={(o) => !o && setNahlad(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("ui.nahlad_x", { predmet: nahlad?.predmet })}</DialogTitle>
            <DialogDescription>
              {t("ui.tak_ako_ho_dostane_odberatel_s_ukazkovym_men")}
            </DialogDescription>
          </DialogHeader>
          {nahlad && (
            <iframe
              title={t("ui.nahlad_newslettera")}
              sandbox=""
              srcDoc={nahlad.html}
              className="h-[65vh] w-full rounded-md border bg-white"
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!spustit} onOpenChange={(o) => !o && !akcia.isPending && setSpustit(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ui.odoslat_x", { nazov: spustit?.nazov })}</DialogTitle>
            <DialogDescription>
              {t("ui.e_mail_dostane")} <b>{aktivnych}</b>{" "}
              {t("ui.odberatelov_s_potvrdenym_suhlasom_prva_davka")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSpustit(null)} disabled={akcia.isPending}>
              {t("ui.zrusit")}
            </Button>
            <Button
              disabled={akcia.isPending || aktivnych === 0}
              onClick={() => spustit && akcia.mutate({ co: "spusti", k: spustit })}
            >
              {akcia.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
              {t("ui.odoslat_x_odberatelom", { aktivnych: aktivnych })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Editor({
  form,
  setForm,
  poUlozeni,
}: {
  form: Form;
  setForm: (f: Form | null) => void;
  poUlozeni: () => void;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const ulozFn = useServerFn(ulozKampan);
  const testFn = useServerFn(posliTestKampane);
  const podujatiaFn = useServerFn(podujatiaPreNewsletter);
  const { data: podujatia = [] } = useQuery({
    queryKey: ["newsletter-podujatia"],
    queryFn: () => podujatiaFn(),
  });
  const [hladaj, setHladaj] = useState("");
  const [testEmail, setTestEmail] = useState(user?.email ?? "");
  const [pracuje, setPracuje] = useState<"" | "uloz" | "test">("");
  const zmen = (p: Partial<Form>) => setForm({ ...form, ...p });

  // Vloženie fotky, GIFu alebo videa — vždy na samostatný riadok na mieste kurzora.
  const poleRef = useRef<HTMLTextAreaElement>(null);
  const pripravFn = useServerFn(pripravNahratieObrazka);
  const [nahrava, setNahrava] = useState(false);
  const [vklad, setVklad] = useState<null | "gif" | "video">(null);
  const [vkladOdkaz, setVkladOdkaz] = useState("");
  const vlozRiadok = (riadok: string) => {
    const el = poleRef.current;
    const text = form.obsah;
    const kde = el ? el.selectionStart : text.length;
    const pred = text.slice(0, kde);
    const po = text.slice(kde);
    const novy = `${pred}${pred && !pred.endsWith("\n") ? "\n" : ""}${riadok}\n${po.startsWith("\n") ? po.slice(1) : po}`;
    zmen({ obsah: novy.slice(0, 20000) });
  };
  const vlozFotku = async (subor: File | undefined) => {
    if (!subor) return;
    setNahrava(true);
    try {
      const url = await nahrajObrazok(pripravFn, subor);
      vlozRiadok(`![${subor.name.replace(/\.[^.]+$/, "").slice(0, 80)}](${url})`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setNahrava(false);
    }
  };
  const vlozOdkaz = () => {
    const u = vkladOdkaz.trim();
    const ok = vklad === "video" ? youtubeId(u) : giphyGif(u);
    if (!ok) return toast.error(t("ui.nl_neplatny_odkaz"));
    vlozRiadok(u);
    setVklad(null);
    setVkladOdkaz("");
  };

  const zvolene = form.podujatia
    .map((id) => podujatia.find((p) => p.id === id))
    .filter((p): p is (typeof podujatia)[number] => !!p);

  // Živý náhľad v prehliadači (bez obrázkov podujatí — tie doplní server).
  const nahladHtml = useMemo(
    () =>
      vykresliNewsletter(
        {
          ...form,
          podujatia: zvolene.map((p) => ({
            nazov: p.nazov,
            kedy: p.datum ? p.datum.split("-").reverse().join(". ") : "",
            kde: p.mesto ?? "",
            url: "https://eticketo.eu/",
            obrazok: null,
          })),
        },
        { meno: "Jana", odhlasitUrl: "https://eticketo.eu/newsletter/odhlasit" },
        { domena: "eticketo.eu", kampan: "nahlad", webUrl: "https://eticketo.eu/" },
      ).html,
    [form, zvolene],
  );

  const uloz = async (): Promise<string | null> => {
    const r = await ulozFn({
      data: {
        id: form.id,
        nazov: form.nazov,
        predmet: form.predmet,
        nahlad: form.nahlad || null,
        obsah: form.obsah,
        podujatia: form.podujatia,
        tlacidlo_text: form.tlacidlo_text || null,
        tlacidlo_url: form.tlacidlo_url || null,
      },
    });
    setForm({ ...form, id: r.id });
    poUlozeni();
    return r.id;
  };

  const run = async (co: "uloz" | "test") => {
    setPracuje(co);
    try {
      const id = await uloz();
      if (co === "test" && id) {
        await testFn({ data: { id, email: testEmail } });
        toast.success(t("ui.skusobny_e_mail_odisiel_na_x", { testEmail: testEmail }));
      } else {
        toast.success(t("ui.koncept_ulozeny"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa"));
    } finally {
      setPracuje("");
    }
  };

  const ponuka = podujatia
    .filter((p) => !form.podujatia.includes(p.id))
    .filter((p) =>
      !hladaj ? true : `${p.nazov} ${p.mesto ?? ""}`.toLowerCase().includes(hladaj.toLowerCase()),
    )
    .slice(0, 8);

  return (
    <Dialog open onOpenChange={(o) => !o && !pracuje && setForm(null)}>
      <DialogContent className="max-w-6xl">
        <DialogHeader>
          <DialogTitle>{form.id ? t("ui.upravit_kampan") : t("ui.nova_kampan")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-3">
            <div className="grid gap-1.5">
              <Label>{t("ui.nazov_kampane_interny")}</Label>
              <Input
                maxLength={200}
                placeholder={t("ui.napr_vianocny_program_2026")}
                value={form.nazov}
                onChange={(e) => zmen({ nazov: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("ui.predmet_e_mailu")}</Label>
              <Input
                maxLength={200}
                placeholder={t("ui.napr_x_to_najlepsie_na_sviatky")}
                value={form.predmet}
                onChange={(e) => zmen({ predmet: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("ui.uvodna_veta_v_schranke_nepovinne")}</Label>
              <Input
                maxLength={200}
                placeholder={t("ui.zobrazi_sa_za_predmetom_v_zozname_e_mailov")}
                value={form.nahlad}
                onChange={(e) => zmen({ nahlad: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("ui.text")}</Label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" asChild disabled={nahrava}>
                  <label className="cursor-pointer">
                    {nahrava ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                    {nahrava ? t("ui.nl_nahravam") : t("ui.nl_vlozit_fotku")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      className="sr-only"
                      disabled={nahrava}
                      onChange={(e) => {
                        void vlozFotku(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={vklad === "gif" ? "secondary" : "outline"}
                  onClick={() => setVklad(vklad === "gif" ? null : "gif")}
                >
                  <Film /> {t("ui.nl_vlozit_gif")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={vklad === "video" ? "secondary" : "outline"}
                  onClick={() => setVklad(vklad === "video" ? null : "video")}
                >
                  <Youtube /> {t("ui.nl_vlozit_video")}
                </Button>
              </div>
              {vklad && (
                <div className="flex gap-2">
                  <Input
                    autoFocus
                    placeholder={
                      vklad === "gif"
                        ? "https://giphy.com/gifs/…"
                        : "https://www.youtube.com/watch?v=…"
                    }
                    aria-label={vklad === "gif" ? t("ui.nl_odkaz_giphy") : t("ui.nl_odkaz_youtube")}
                    value={vkladOdkaz}
                    onChange={(e) => setVkladOdkaz(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        vlozOdkaz();
                      }
                    }}
                  />
                  <Button type="button" size="sm" className="h-9" onClick={vlozOdkaz}>
                    {t("ui.nl_vlozit")}
                  </Button>
                </div>
              )}
              <Textarea
                ref={poleRef}
                rows={9}
                maxLength={20000}
                value={form.obsah}
                onChange={(e) => zmen({ obsah: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {t("ui.prazdny_riadok_novy_odsek")} <code>## Nadpis</code> · <code>- odrážka</code>{" "}
                · <code>**tučné**</code> · <code>[text](https://…)</code> ·{" "}
                <code>{"{{meno}}"}</code> {t("ui.krstne_meno_odberatela")} ·{" "}
                {t("ui.nl_napoveda_media")}
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("ui.podujatia_v_e_maile_x_12", { length: form.podujatia.length })}</Label>
              {zvolene.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-sm"
                >
                  <span className="truncate">
                    {p.nazov}
                    <span className="text-muted-foreground">
                      {" "}
                      · {p.datum} · {p.mesto}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => zmen({ podujatia: form.podujatia.filter((x) => x !== p.id) })}
                  >
                    {t("ui.odobrat")}
                  </Button>
                </div>
              ))}
              {form.podujatia.length < 12 && (
                <>
                  <Input
                    placeholder={t("ui.hladat_podujatie_v_predaji")}
                    value={hladaj}
                    onChange={(e) => setHladaj(e.target.value)}
                  />
                  {hladaj && (
                    <div className="rounded-md border">
                      {ponuka.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="block w-full px-2 py-1.5 text-left text-sm hover:bg-muted"
                          onClick={() => {
                            zmen({ podujatia: [...form.podujatia, p.id] });
                            setHladaj("");
                          }}
                        >
                          {p.nazov}
                          <span className="text-muted-foreground">
                            {" "}
                            · {p.datum} · {p.mesto}
                          </span>
                        </button>
                      ))}
                      {!ponuka.length && (
                        <p className="px-2 py-1.5 text-sm text-muted-foreground">
                          {t("ui.nic_sa_nenaslo")}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>{t("ui.text_tlacidla")}</Label>
                <Input
                  maxLength={60}
                  value={form.tlacidlo_text}
                  onChange={(e) => zmen({ tlacidlo_text: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("ui.adresa_tlacidla")}</Label>
                <Input
                  maxLength={500}
                  value={form.tlacidlo_url}
                  onChange={(e) => zmen({ tlacidlo_url: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div className="grid content-start gap-2">
            <Label>{t("ui.nahlad")}</Label>
            <iframe
              title={t("ui.zivy_nahlad")}
              sandbox=""
              srcDoc={nahladHtml}
              className="h-[60vh] w-full rounded-md border bg-white"
            />
          </div>
        </div>
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Input
              className="w-64"
              type="email"
              placeholder={t("ui.e_mail_na_test")}
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
            <Button
              variant="outline"
              disabled={!!pracuje || !testEmail}
              onClick={() => run("test")}
            >
              {pracuje === "test" && <Loader2 className="mr-1 size-4 animate-spin" />}
              {t("ui.poslat_test")}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" disabled={!!pracuje} onClick={() => setForm(null)}>
              {t("ui.zavriet")}
            </Button>
            <Button disabled={!!pracuje} onClick={() => run("uloz")}>
              {pracuje === "uloz" && <Loader2 className="mr-1 size-4 animate-spin" />}
              {t("ui.ulozit_koncept")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Odberatelia() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState<"aktivni" | "nepotvrdeni" | "odhlaseni" | "vsetci">("aktivni");
  const [importOkno, setImportOkno] = useState(false);
  const zoznamFn = useServerFn(zoznamOdberatelov);
  const odhlasFn = useServerFn(odhlasOdberatela);
  const { data = [], isLoading } = useQuery({
    queryKey: ["newsletter-odberatelia", hladaj, stav],
    queryFn: () => zoznamFn({ data: { hladaj: hladaj || undefined, stav } }),
  });
  const odhlas = useMutation({
    mutationFn: (id: string) => odhlasFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("ui.odhlaseny"));
      qc.invalidateQueries({ queryKey: ["newsletter-odberatelia"] });
      qc.invalidateQueries({ queryKey: KLUC });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa")),
  });

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-64"
            placeholder={t("ui.hladat_e_mail_alebo_meno")}
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
          />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={stav}
            onChange={(e) => setStav(e.target.value as typeof stav)}
          >
            <option value="aktivni">{t("ui.aktivni")}</option>
            <option value="nepotvrdeni">{t("ui.cakaju_na_potvrdenie")}</option>
            <option value="odhlaseni">{t("ui.odhlaseni")}</option>
            <option value="vsetci">{t("ui.vsetci")}</option>
          </select>
        </div>
        <Button variant="outline" onClick={() => setImportOkno(true)}>
          <Upload className="mr-1 size-4" /> {t("ui.importovat_kontakty")}
        </Button>
      </div>
      {isLoading ? (
        <div className="p-5">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !data.length ? (
        <p className="p-5 text-sm text-muted-foreground">{t("ui.ziadni_odberatelia")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-2 font-medium">{t("ui.e_mail")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.meno")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.zdroj")}</th>
                <th className="px-4 py-2 font-medium">{t("ui.stav")}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id} className="border-b last:border-0">
                  <td className="px-4 py-2">{o.email}</td>
                  <td className="px-4 py-2">{o.meno ?? "—"}</td>
                  <td className="px-4 py-2">
                    {{ checkout: "nákup", web: "web", import: "import" }[o.zdroj] ?? o.zdroj}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {o.odhlaseny
                      ? t("ui.odhlaseny_x", { odhlaseny: kedy(o.odhlaseny) })
                      : o.potvrdeny
                        ? t("ui.potvrdeny_x", { potvrdeny: kedy(o.potvrdeny) })
                        : t("ui.caka_na_potvrdenie")}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {!o.odhlaseny && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(t("ui.odhlasit_x_z_noviniek", { email: o.email })))
                            odhlas.mutate(o.id);
                        }}
                      >
                        {t("ui.odhlasit")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 300 && (
            <p className="p-3 text-xs text-muted-foreground">
              {t("ui.zobrazenych_prvych_300_spresni_hladanie")}
            </p>
          )}
        </div>
      )}
      {importOkno && <ImportKontaktov zavri={() => setImportOkno(false)} />}
    </Card>
  );
}

function ImportKontaktov({ zavri }: { zavri: () => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const importFn = useServerFn(importujOdberatelov);
  const [text, setText] = useState("");
  const [suhlas, setSuhlas] = useState("");
  const [potvrdzujem, setPotvrdzujem] = useState(false);
  const kontakty = useMemo(() => parsujKontakty(text), [text]);
  const run = useMutation({
    mutationFn: () =>
      importFn({ data: { riadky: kontakty.riadky, suhlas, potvrdzujem: true as const } }),
    onSuccess: (r) => {
      toast.success(
        t("ui.pridanych_x_uz_existovalo_xx", {
          pridanych: r.pridanych,
          existujucich: r.existujucich,
          neplatnych: r.neplatnych ? `, neplatných ${r.neplatnych}` : "",
        }),
      );
      qc.invalidateQueries({ queryKey: ["newsletter-odberatelia"] });
      qc.invalidateQueries({ queryKey: KLUC });
      zavri();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.import_sa_nepodaril")),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && !run.isPending && zavri()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("ui.importovat_kontakty")}</DialogTitle>
          <DialogDescription>
            {t("ui.vloz_csv_napr_export_kontaktov_z_breva_alebo")}
          </DialogDescription>
        </DialogHeader>
        <Input
          type="file"
          accept=".csv,.txt"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setText(await f.text());
          }}
        />
        <Textarea
          rows={8}
          className="font-mono text-xs"
          placeholder={t("ui.email_firstname_lastname_jana_example_sk_jan")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          {t("ui.rozpoznanych_e_mailov")} <b>{kontakty.riadky.length}</b>
          {kontakty.preskocenych
            ? t("ui.preskocenych_riadkov_x", { preskocenych: kontakty.preskocenych })
            : ""}
        </p>
        <div className="grid gap-1.5">
          <Label>{t("ui.odkial_je_suhlas")}</Label>
          <Input
            maxLength={500}
            placeholder={t("ui.napr_prihlasenie_na_newsletter_cez_brevo_for")}
            value={suhlas}
            onChange={(e) => setSuhlas(e.target.value)}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={potvrdzujem}
            onCheckedChange={(v) => setPotvrdzujem(!!v)}
          />
          {t("ui.potvrdzujem_ze_vsetky_importovane_kontakty_d")}
        </label>
        <DialogFooter>
          <Button variant="ghost" onClick={zavri} disabled={run.isPending}>
            {t("ui.zrusit")}
          </Button>
          <Button
            disabled={
              run.isPending || !potvrdzujem || suhlas.trim().length < 10 || !kontakty.riadky.length
            }
            onClick={() => run.mutate()}
          >
            {run.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {t("ui.importovat_x", { length: kontakty.riadky.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
