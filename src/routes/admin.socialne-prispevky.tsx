// Príspevky na sociálne siete (Facebook, Instagram, Google Firemný profil,
// YouTube) a Google pre marketing (pripojenie, Analytics). Zverejní sa len
// príspevok, ktorý schváli človek.
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { ExternalLink, ImagePlus, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import {
  analyticsPrehlad,
  odpojGoogleMarketing,
  prehladPrispevkov,
  pripojGoogleMarketing,
  schvalPrispevok,
  skusZnova,
  ulozPrispevok,
  zrusPrispevok,
} from "@/lib/socialne/socialne.functions";
import {
  LIMITY_TEXTU,
  NAZVY_PLATFORIEM,
  NAZVY_STAVOV,
  PLATFORMY,
  chybyPrispevku,
  type Platforma,
  type Prispevok,
} from "@/lib/socialne/prispevky";

export const Route = createFileRoute("/admin/socialne-prispevky")({
  head: () => ({ meta: [{ title: "Príspevky a Google · eticketo.eu Admin" }] }),
  validateSearch: z.object({
    pripojene: z.string().optional(),
    chyba: z.string().max(300).optional(),
  }),
  component: Page,
});

const chybaText = (e: unknown) => (e instanceof Error ? e.message : "Nepodarilo sa.");
const cas = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" }) : "—";

function Page() {
  const qc = useQueryClient();
  const navigate = useNavigate({ from: "/admin/socialne-prispevky" });
  const search = Route.useSearch();
  const nacitaj = useServerFn(prehladPrispevkov);
  const q = useQuery({ queryKey: ["socialne-prispevky"], queryFn: () => nacitaj() });

  useEffect(() => {
    if (search.pripojene) toast.success("Google je pripojený.");
    if (search.chyba) toast.error(search.chyba);
    if (search.pripojene || search.chyba) {
      qc.invalidateQueries({ queryKey: ["socialne-prispevky"] });
      navigate({ search: {}, replace: true });
    }
  }, [search.pripojene, search.chyba, navigate, qc]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Príspevky a Google</h1>
        <p className="text-muted-foreground mt-1">
          Príspevky na Facebook, Instagram, do Google Firemného profilu a na YouTube. Zverejní sa
          len príspevok, ktorý schváli človek — v admine alebo odpoveďou „schvaľujem“ v
          marketingovej Telegram skupine.
        </p>
      </div>
      {q.isLoading || !q.data ? (
        <Loader2 className="size-5 animate-spin" />
      ) : (
        <Tabs defaultValue="prispevky">
          <TabsList>
            <TabsTrigger value="prispevky">Príspevky</TabsTrigger>
            <TabsTrigger value="pripojenie">Pripojenie</TabsTrigger>
            <TabsTrigger value="analytics">Google Analytics</TabsTrigger>
          </TabsList>
          <TabsContent value="prispevky" className="space-y-6">
            <Formular siete={q.data.siete} />
            <Zoznam prispevky={q.data.prispevky} />
          </TabsContent>
          <TabsContent value="pripojenie">
            <Pripojenie siete={q.data.siete} />
          </TabsContent>
          <TabsContent value="analytics">
            <Analytics nastavene={q.data.siete.google.analytics} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

type Siete = Awaited<ReturnType<typeof prehladPrispevkov>>["siete"];

function pripravene(s: Siete): Record<Platforma, boolean> {
  return {
    facebook: s.facebook,
    instagram: s.instagram,
    google_profil: s.google.firemnyProfil,
    youtube: s.google.youtube,
  };
}

function Formular({
  siete,
  upravit,
  hotovo,
}: {
  siete: Siete;
  upravit?: Prispevok;
  hotovo?: () => void;
}) {
  const qc = useQueryClient();
  const uloz = useServerFn(ulozPrispevok);
  const priprav = useServerFn(pripravNahratieObrazka);
  const [text, setText] = useState(upravit?.text ?? "");
  const [odkaz, setOdkaz] = useState(upravit?.odkaz ?? "");
  const [obrazok, setObrazok] = useState(upravit?.obrazok_url ?? "");
  const [videoCesta, setVideoCesta] = useState(upravit?.video_cesta ?? "");
  const [videoNazov, setVideoNazov] = useState(upravit?.video_nazov ?? "");
  const [platformy, setPlatformy] = useState<Platforma[]>(upravit?.platformy ?? ["facebook"]);
  const [nahrava, setNahrava] = useState(false);
  const ok = pripravene(siete);

  const chyby = useMemo(
    () =>
      chybyPrispevku({
        text,
        odkaz: odkaz || null,
        obrazok_url: obrazok || null,
        video_cesta: videoCesta || null,
        video_nazov: videoNazov || null,
        platformy,
      }),
    [text, odkaz, obrazok, videoCesta, videoNazov, platformy],
  );

  const ulozenie = useMutation({
    mutationFn: () =>
      uloz({
        data: {
          id: upravit?.id,
          text,
          odkaz: odkaz || null,
          obrazok_url: obrazok || null,
          video_cesta: videoCesta || null,
          video_nazov: videoNazov || null,
          platformy,
        },
      }),
    onSuccess: () => {
      toast.success(upravit ? "Návrh je upravený. Treba ho znova schváliť." : "Návrh je uložený.");
      if (!upravit) {
        setText("");
        setOdkaz("");
        setObrazok("");
        setVideoCesta("");
        setVideoNazov("");
      }
      qc.invalidateQueries({ queryKey: ["socialne-prispevky"] });
      hotovo?.();
    },
    onError: (e) => toast.error(chybaText(e)),
  });

  async function vyberObrazok(subor: File | undefined) {
    if (!subor) return;
    setNahrava(true);
    try {
      setObrazok(await nahrajObrazok(priprav, subor));
    } catch (e) {
      toast.error(chybaText(e));
    } finally {
      setNahrava(false);
    }
  }

  return (
    <Card className="p-6 space-y-4">
      <h2 className="font-display text-xl font-semibold">
        {upravit ? "Upraviť návrh" : "Nový návrh"}
      </h2>
      <div className="flex flex-wrap gap-4">
        {PLATFORMY.map((p) => (
          <label key={p} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={platformy.includes(p)}
              onCheckedChange={(v) =>
                setPlatformy((x) => (v ? [...new Set([...x, p])] : x.filter((y) => y !== p)))
              }
            />
            {NAZVY_PLATFORIEM[p]}
            {!ok[p] ? <span className="text-xs text-muted-foreground">(nepripojené)</span> : null}
          </label>
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor="sp-text">Text</Label>
        <Textarea id="sp-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-xs text-muted-foreground">
          {text.trim().length} znakov
          {platformy.length ? ` · limit ${Math.min(...platformy.map((p) => LIMITY_TEXTU[p]))}` : ""}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="sp-odkaz">Odkaz (https://…)</Label>
          <Input
            id="sp-odkaz"
            value={odkaz}
            onChange={(e) => setOdkaz(e.target.value)}
            placeholder="https://eticketo.eu/podujatia/…"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="sp-obr">Obrázok (JPG, PNG, do 5 MB)</Label>
          <div className="flex items-center gap-2">
            <Input
              id="sp-obr"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => vyberObrazok(e.target.files?.[0])}
            />
            {nahrava ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-4 text-muted-foreground" />
            )}
          </div>
          {obrazok ? (
            <div className="flex items-center gap-2 pt-1">
              <img src={obrazok} alt="" className="h-16 w-16 rounded object-cover" />
              <Button variant="ghost" size="sm" onClick={() => setObrazok("")}>
                Odstrániť
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {platformy.includes("youtube") ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="sp-vc">Video — cesta v Marketing materiáloch</Label>
            <Input
              id="sp-vc"
              value={videoCesta}
              onChange={(e) => setVideoCesta(e.target.value)}
              placeholder="<id podujatia>/<súbor>.mp4"
            />
            <p className="text-xs text-muted-foreground">
              Video nahrajte v{" "}
              <Link to="/admin/events/marketing" className="underline">
                Marketing podujatí
              </Link>{" "}
              (do 100 MB).
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="sp-vn">Názov videa</Label>
            <Input
              id="sp-vn"
              value={videoNazov}
              maxLength={100}
              onChange={(e) => setVideoNazov(e.target.value)}
            />
          </div>
        </div>
      ) : null}
      {chyby.length ? (
        <ul className="text-sm text-amber-700 dark:text-amber-400 list-disc pl-5">
          {chyby.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Button
          disabled={!!chyby.length || ulozenie.isPending || nahrava}
          onClick={() => ulozenie.mutate()}
        >
          {ulozenie.isPending ? <Loader2 className="size-4 animate-spin mr-2" /> : null}
          Uložiť návrh
        </Button>
        {hotovo ? (
          <Button variant="ghost" onClick={hotovo}>
            Zrušiť úpravu
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function farbaStavu(s: Prispevok["stav"]): "default" | "secondary" | "destructive" | "outline" {
  if (s === "zverejneny") return "default";
  if (s === "chyba") return "destructive";
  if (s === "zruseny") return "outline";
  return "secondary";
}

function Zoznam({ prispevky }: { prispevky: Prispevok[] }) {
  const qc = useQueryClient();
  const nacitaj = useServerFn(prehladPrispevkov);
  const siete = useQuery({ queryKey: ["socialne-prispevky"], queryFn: () => nacitaj() }).data
    ?.siete;
  const schval = useServerFn(schvalPrispevok);
  const znova = useServerFn(skusZnova);
  const zrus = useServerFn(zrusPrispevok);
  const [upravuje, setUpravuje] = useState<string | null>(null);
  const [kedy, setKedy] = useState<Record<string, string>>({});
  const obnov = () => qc.invalidateQueries({ queryKey: ["socialne-prispevky"] });

  const akcia = useMutation({
    mutationFn: async (a: { typ: "hned" | "naplanuj" | "znova" | "zrus"; id: string }) => {
      if (a.typ === "zrus") return zrus({ data: { id: a.id } });
      if (a.typ === "znova") return znova({ data: { id: a.id } });
      if (a.typ === "hned") return schval({ data: { id: a.id, hned: true } });
      const v = kedy[a.id];
      if (!v) throw new Error("Zadajte dátum a čas zverejnenia.");
      return schval({ data: { id: a.id, naplanovane_na: new Date(v).toISOString() } });
    },
    onSuccess: (r) => {
      const stav = r && "stav" in r ? r.stav : null;
      if (stav === "zverejneny") toast.success("Príspevok je zverejnený.");
      else if (stav === "chyba") toast.error("Zverejnenie zlyhalo, detail je pri príspevku.");
      else if (stav === "schvaleny") toast.success("Príspevok je schválený a čaká na zverejnenie.");
      else toast.success("Hotovo.");
      obnov();
    },
    onError: (e) => {
      toast.error(chybaText(e));
      obnov();
    },
  });

  if (!prispevky.length)
    return <p className="text-sm text-muted-foreground">Zatiaľ tu nie je žiadny príspevok.</p>;

  return (
    <div className="space-y-3">
      {prispevky.map((p) => (
        <Card key={p.id} className="p-4 space-y-3">
          {upravuje === p.id && siete ? (
            <Formular siete={siete} upravit={p} hotovo={() => setUpravuje(null)} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={farbaStavu(p.stav)}>{NAZVY_STAVOV[p.stav]}</Badge>
                {p.platformy.map((pl) => (
                  <Badge key={pl} variant="outline">
                    {NAZVY_PLATFORIEM[pl]}
                  </Badge>
                ))}
                <span className="text-xs text-muted-foreground">
                  {p.zdroj === "telegram" ? "z Telegramu" : "z adminu"}
                  {p.vytvoril ? ` · ${p.vytvoril}` : ""} · {cas(p.created_at)}
                </span>
              </div>
              <div className="flex gap-3">
                {p.obrazok_url ? (
                  <img
                    src={p.obrazok_url}
                    alt=""
                    className="h-20 w-20 rounded object-cover shrink-0"
                  />
                ) : null}
                <p className="text-sm whitespace-pre-wrap break-words">
                  {p.text || <em>(bez textu)</em>}
                </p>
              </div>
              {p.odkaz ? (
                <p className="text-xs text-muted-foreground break-all">Odkaz: {p.odkaz}</p>
              ) : null}
              {p.schvalil ? (
                <p className="text-xs text-muted-foreground">
                  Schválil {p.schvalil} · {cas(p.schvalene_at)}
                  {p.naplanovane_na ? ` · naplánované na ${cas(p.naplanovane_na)}` : ""}
                </p>
              ) : null}
              {Object.entries(p.vysledky ?? {}).length ? (
                <ul className="text-xs space-y-0.5">
                  {Object.entries(p.vysledky).map(([pl, v]) => (
                    <li key={pl}>
                      {NAZVY_PLATFORIEM[pl as Platforma] ?? pl}:{" "}
                      {v?.ok ? (
                        v.url ? (
                          <a
                            href={v.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline inline-flex items-center gap-1"
                          >
                            zverejnené <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          "zverejnené"
                        )
                      ) : (
                        <span className="text-destructive">{v?.chyba}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
              {p.chyba && p.stav === "chyba" ? (
                <p className="text-xs text-destructive">{p.chyba}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {p.stav === "navrh" ? (
                  <>
                    <Button
                      size="sm"
                      disabled={akcia.isPending}
                      onClick={() => akcia.mutate({ typ: "hned", id: p.id })}
                    >
                      Schváliť a zverejniť hneď
                    </Button>
                    <Input
                      type="datetime-local"
                      className="h-8 w-auto"
                      value={kedy[p.id] ?? ""}
                      onChange={(e) => setKedy((k) => ({ ...k, [p.id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={akcia.isPending}
                      onClick={() => akcia.mutate({ typ: "naplanuj", id: p.id })}
                    >
                      Schváliť na tento čas
                    </Button>
                  </>
                ) : null}
                {p.stav === "chyba" && p.schvalil ? (
                  <Button
                    size="sm"
                    disabled={akcia.isPending}
                    onClick={() => akcia.mutate({ typ: "znova", id: p.id })}
                  >
                    Skúsiť znova
                  </Button>
                ) : null}
                {p.stav === "navrh" || p.stav === "chyba" ? (
                  <Button size="sm" variant="outline" onClick={() => setUpravuje(p.id)}>
                    Upraviť
                  </Button>
                ) : null}
                {["navrh", "schvaleny", "chyba"].includes(p.stav) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={akcia.isPending}
                    onClick={() => akcia.mutate({ typ: "zrus", id: p.id })}
                  >
                    Zrušiť
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

function Pripojenie({ siete }: { siete: Siete }) {
  const qc = useQueryClient();
  const pripoj = useServerFn(pripojGoogleMarketing);
  const odpoj = useServerFn(odpojGoogleMarketing);
  const g = siete.google;
  const pripojenie = useMutation({
    mutationFn: () => pripoj(),
    onSuccess: (r) => {
      window.location.href = r.url;
    },
    onError: (e) => toast.error(chybaText(e)),
  });
  const odpojenie = useMutation({
    mutationFn: () => odpoj(),
    onSuccess: () => {
      toast.success("Google je odpojený.");
      qc.invalidateQueries({ queryKey: ["socialne-prispevky"] });
    },
    onError: (e) => toast.error(chybaText(e)),
  });
  const riadok = (nazov: string, ok: boolean, detail?: string) => (
    <div className="flex items-center justify-between gap-4 py-2 border-b last:border-0">
      <span>{nazov}</span>
      <span className="text-sm text-right">
        <Badge variant={ok ? "default" : "outline"}>{ok ? "Pripravené" : "Nenastavené"}</Badge>
        {detail ? <span className="block text-xs text-muted-foreground mt-1">{detail}</span> : null}
      </span>
    </div>
  );
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="p-6 space-y-2">
        <h2 className="font-display text-xl font-semibold">Meta</h2>
        {riadok("Facebook stránka", siete.facebook, siete.metaDetail)}
        {riadok("Instagram", siete.instagram)}
        <p className="text-sm text-muted-foreground pt-2">
          Token a ID stránky sa zadávajú v{" "}
          <Link to="/admin/system/payments" className="underline">
            Systém → Integrácie
          </Link>{" "}
          v karte „Meta — zverejňovanie príspevkov“. Výsledky reklám sú v{" "}
          <Link to="/admin/meta-ads" className="underline">
            Meta Ads
          </Link>
          .
        </p>
      </Card>
      <Card className="p-6 space-y-2">
        <h2 className="font-display text-xl font-semibold">Google</h2>
        {riadok("Účet Google", g.pripojeny, g.ucet ?? undefined)}
        {riadok("Firemný profil", g.firemnyProfil)}
        {riadok("YouTube", g.youtube)}
        {riadok("Google Analytics 4", g.analytics)}
        <div className="flex gap-2 pt-2">
          <Button
            disabled={!g.klientNastaveny || pripojenie.isPending}
            onClick={() => pripojenie.mutate()}
          >
            {g.pripojeny ? "Pripojiť znova" : "Pripojiť Google"}
          </Button>
          {g.pripojeny ? (
            <Button
              variant="outline"
              disabled={odpojenie.isPending}
              onClick={() => odpojenie.mutate()}
            >
              Odpojiť
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {g.klientNastaveny
            ? "Prihláste sa firemným účtom, ktorý spravuje Firemný profil, YouTube kanál a Analytics eTicketa."
            : "Najprv zadajte OAuth klienta v Systém → Integrácie, karta „Google — marketing“."}{" "}
          Adresa presmerovania pre OAuth klienta: <code className="text-xs">{g.presmerovanie}</code>
          . Výsledky reklám sú v{" "}
          <Link to="/admin/google-ads" className="underline">
            Google Ads
          </Link>
          .
        </p>
        <p className="text-xs text-muted-foreground">
          YouTube: kým Google neoverí appku (audit API), videá nahrané cez API ostávajú súkromné.
        </p>
      </Card>
    </div>
  );
}

function Analytics({ nastavene }: { nastavene: boolean }) {
  const [dni, setDni] = useState(30);
  const nacitaj = useServerFn(analyticsPrehlad);
  const q = useQuery({
    queryKey: ["ga4", dni],
    queryFn: () => nacitaj({ data: { dni } }),
    enabled: nastavene,
  });
  if (!nastavene)
    return (
      <p className="text-sm text-muted-foreground">
        Google Analytics nie je nastavené: pripojte Google a zadajte ID vlastníctva GA4 v Systém →
        Integrácie.
      </p>
    );
  const d = q.data;
  const cislo = (n: number) => n.toLocaleString("sk-SK");
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[7, 30, 90].map((n) => (
          <Button
            key={n}
            size="sm"
            variant={dni === n ? "default" : "outline"}
            onClick={() => setDni(n)}
          >
            {n} dní
          </Button>
        ))}
      </div>
      {q.isLoading || !d ? (
        <Loader2 className="size-5 animate-spin" />
      ) : d.chyba ? (
        <p className="text-sm text-destructive">{d.chyba}</p>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[
              ["Návštevy", d.sucet.navstevy],
              ["Zobrazenia stránok", d.sucet.zobrazenia],
              ["Kľúčové udalosti", d.sucet.udalosti],
              ["Aktívni používatelia (súčet za dni)", d.sucet.pouzivatelia],
            ].map(([n, v]) => (
              <Card key={n as string} className="p-4">
                <div className="text-xs text-muted-foreground">{n}</div>
                <div className="font-display text-2xl font-semibold">{cislo(v as number)}</div>
              </Card>
            ))}
          </div>
          <Card className="p-4">
            <h3 className="font-semibold mb-2">Zdroje návštev</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1">Kanál</th>
                  <th className="py-1 text-right">Návštevy</th>
                  <th className="py-1 text-right">Používatelia</th>
                </tr>
              </thead>
              <tbody>
                {d.zdroje.map((z) => (
                  <tr key={z.kanal} className="border-t">
                    <td className="py-1">{z.kanal}</td>
                    <td className="py-1 text-right tabular-nums">{cislo(z.navstevy)}</td>
                    <td className="py-1 text-right tabular-nums">{cislo(z.pouzivatelia)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-4">
            <h3 className="font-semibold mb-2">Po dňoch</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1">Deň</th>
                  <th className="py-1 text-right">Návštevy</th>
                  <th className="py-1 text-right">Zobrazenia</th>
                  <th className="py-1 text-right">Kľúčové udalosti</th>
                </tr>
              </thead>
              <tbody>
                {d.dni.map((r) => (
                  <tr key={r.den} className="border-t">
                    <td className="py-1">{r.den}</td>
                    <td className="py-1 text-right tabular-nums">{cislo(r.navstevy)}</td>
                    <td className="py-1 text-right tabular-nums">{cislo(r.zobrazenia)}</td>
                    <td className="py-1 text-right tabular-nums">{cislo(r.udalosti)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
