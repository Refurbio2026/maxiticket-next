// Whitelabel tenanti — register organizácií, ktoré predávajú pod vlastnou
// značkou a doménou: domény, vzhľad, fakturačné údaje a správcovia.
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  Building2,
  CheckCircle2,
  Globe,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  IP_SERVERA,
  NAZOV_ROLY_CLENA,
  NAZOV_STAVU_TENANTA,
  ROLY_CLENA,
  SLUG_ETICKETO,
  STAVY_TENANTA,
  chybaDomeny,
  chybaSlugu,
  navrhSlugu,
  normalizujDomenu,
  type RolaClena,
  type StavTenanta,
} from "@/lib/tenanty";
import {
  detailTenanta,
  nastavPrimarnuDomenu,
  odoberClenaTenanta,
  odoberDomenuTenanta,
  overDomenuTenanta,
  pridajClenaTenanta,
  pridajDomenuTenanta,
  ulozNastaveniaTenanta,
  ulozTenanta,
  zoznamTenantov,
} from "@/lib/tenanty.functions";

const Hladanie = z.object({
  ziadost: z.string().uuid().optional(),
  nazov: z.string().max(200).optional(),
  domena: z.string().max(253).optional(),
});

export const Route = createFileRoute("/admin/whitelabel_/tenanti")({
  validateSearch: (s) => Hladanie.parse(s),
  head: () => ({ meta: [{ title: "Whitelabel tenanti · Admin" }] }),
  component: TenantiAdmin,
});

const chyba = (e: unknown) => (e instanceof Error ? e.message : "Nepodarilo sa uložiť.");

function TenantiAdmin() {
  const hladanie = Route.useSearch();
  const navigate = useNavigate();
  const nacitaj = useServerFn(zoznamTenantov);
  const q = useQuery({ queryKey: ["tenanti"], queryFn: () => nacitaj() });
  const [vybrany, setVybrany] = useState<string | null>(null);
  const [novy, setNovy] = useState(false);
  const [hladaj, setHladaj] = useState("");

  // Príchod zo žiadosti o whitelabel: otvoriť formulár s predvyplnenými údajmi.
  useEffect(() => {
    if (hladanie.ziadost) setNovy(true);
  }, [hladanie.ziadost]);

  const zoznam = useMemo(() => {
    const h = hladaj.trim().toLowerCase();
    return (q.data ?? []).filter(
      (t) =>
        !h ||
        [t.nazov, t.slug, ...t.domeny.map((d) => d.domena)].some((v) =>
          v.toLowerCase().includes(h),
        ),
    );
  }, [q.data, hladaj]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Building2 className="size-6" /> Whitelabel tenanti
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Organizácie, ktoré predávajú vstupenky pod vlastnou značkou a doménou. Tu im založíte
            tenanta, priradíte domény, nastavíte vzhľad a fakturačné údaje a pridáte správcov.
          </p>
        </div>
        <Button onClick={() => setNovy(true)}>
          <Plus className="mr-1 size-4" /> Nový tenant
        </Button>
      </div>

      <Card className="flex gap-3 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" />
        <div>
          Tenant je zatiaľ <strong>register</strong>: jeho doména sa začne obsluhovať až po ďalšej
          fáze whitelabelu (rozpoznanie tenanta podľa domény, oddelenie podujatí a objednávok).
          Prístupy k platobnej bráne a fakturácii sa tu nezadávajú — prídu šifrované v neskoršej
          fáze. Doména musí mať A záznam na {IP_SERVERA}.
        </div>
      </Card>

      <Input
        className="max-w-sm"
        placeholder="Hľadať názov, slug, doménu…"
        value={hladaj}
        onChange={(e) => setHladaj(e.target.value)}
      />

      {q.isLoading && <p className="text-sm text-muted-foreground">Načítavam…</p>}
      {q.error && <p className="text-sm text-destructive">{chyba(q.error)}</p>}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {zoznam.map((t) => (
          <Card
            key={t.id}
            role="button"
            tabIndex={0}
            onClick={() => setVybrany(t.id)}
            onKeyDown={(e) => e.key === "Enter" && setVybrany(t.id)}
            className={`cursor-pointer space-y-2 p-4 transition hover:border-primary ${
              vybrany === t.id ? "border-primary ring-1 ring-primary" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{t.nazov}</div>
                <div className="font-mono text-xs text-muted-foreground">{t.slug}</div>
              </div>
              <Badge variant={t.stav === "aktivny" ? "default" : "secondary"}>
                {NAZOV_STAVU_TENANTA[t.stav]}
              </Badge>
            </div>
            <div className="text-sm text-muted-foreground">
              {t.domeny.length === 0
                ? "Bez domény"
                : t.domeny
                    .slice()
                    .sort((a, b) => Number(b.primarna) - Number(a.primarna))
                    .map((d) => d.domena)
                    .join(", ")}
            </div>
            <div className="text-xs text-muted-foreground">Správcovia: {t.pocet_clenov}</div>
          </Card>
        ))}
      </div>

      {vybrany && <DetailTenanta key={vybrany} id={vybrany} onZatvor={() => setVybrany(null)} />}

      <NovyTenant
        open={novy}
        predvyplnene={hladanie}
        onClose={() => {
          setNovy(false);
          if (hladanie.ziadost) navigate({ to: "/admin/whitelabel/tenanti", search: {} });
        }}
        onZalozeny={(id) => {
          setNovy(false);
          setVybrany(id);
          if (hladanie.ziadost) navigate({ to: "/admin/whitelabel/tenanti", search: {} });
        }}
      />
    </div>
  );
}

function NovyTenant({
  open,
  predvyplnene,
  onClose,
  onZalozeny,
}: {
  open: boolean;
  predvyplnene: z.infer<typeof Hladanie>;
  onClose: () => void;
  onZalozeny: (id: string) => void;
}) {
  const qc = useQueryClient();
  const uloz = useServerFn(ulozTenanta);
  const [nazov, setNazov] = useState("");
  const [slug, setSlug] = useState("");
  const [slugRucne, setSlugRucne] = useState(false);
  const [domena, setDomena] = useState("");
  const [poznamka, setPoznamka] = useState("");

  useEffect(() => {
    if (!open) return;
    setNazov(predvyplnene.nazov ?? "");
    setSlug(predvyplnene.nazov ? navrhSlugu(predvyplnene.nazov) : "");
    setSlugRucne(false);
    setDomena(predvyplnene.domena ? normalizujDomenu(predvyplnene.domena) : "");
    setPoznamka("");
  }, [open, predvyplnene.nazov, predvyplnene.domena]);

  const chybaS = slug ? chybaSlugu(slug) : null;
  const dom = normalizujDomenu(domena);
  const chybaD = dom ? chybaDomeny(dom, slug) : null;

  const m = useMutation({
    mutationFn: () =>
      uloz({
        data: {
          slug,
          nazov,
          stav: "navrh",
          poznamka: poznamka || null,
          domena: dom || null,
          whitelabel_ziadost_id: predvyplnene.ziadost ?? null,
        },
      }),
    onSuccess: (r) => {
      toast.success("Tenant je založený.");
      if ("chybaDomeny" in r && r.chybaDomeny) toast.warning(r.chybaDomeny);
      qc.invalidateQueries({ queryKey: ["tenanti"] });
      qc.invalidateQueries({ queryKey: ["whitelabel-ziadosti"] });
      onZalozeny(r.id);
    },
    onError: (e) => toast.error(chyba(e)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nový tenant</DialogTitle>
          <DialogDescription>
            {predvyplnene.ziadost
              ? "Údaje sú predvyplnené zo žiadosti o whitelabel. Žiadosť sa po založení označí ako prijatá."
              : "Tenant sa založí v stave Návrh. Domény, vzhľad a správcov doplníte v detaile."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="t-nazov">Názov organizácie</Label>
            <Input
              id="t-nazov"
              value={nazov}
              onChange={(e) => {
                setNazov(e.target.value);
                if (!slugRucne) setSlug(navrhSlugu(e.target.value));
              }}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-slug">Slug (interný identifikátor)</Label>
            <Input
              id="t-slug"
              className="font-mono"
              value={slug}
              onChange={(e) => {
                setSlugRucne(true);
                setSlug(e.target.value.toLowerCase());
              }}
            />
            {chybaS && <p className="text-xs text-destructive">{chybaS}</p>}
            <p className="text-xs text-muted-foreground">
              Nesmie sa zhodovať so subdoménou žiadneho organizátora.
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-domena">Doména predaja (nepovinné)</Label>
            <Input
              id="t-domena"
              placeholder="vstupenky.divadlo.sk"
              value={domena}
              onChange={(e) => setDomena(e.target.value)}
            />
            {chybaD && <p className="text-xs text-destructive">{chybaD}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-pozn">Interná poznámka</Label>
            <Textarea
              id="t-pozn"
              rows={2}
              value={poznamka}
              onChange={(e) => setPoznamka(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Zrušiť
          </Button>
          <Button
            disabled={m.isPending || nazov.trim().length < 2 || !slug || !!chybaS || !!chybaD}
            onClick={() => m.mutate()}
          >
            Založiť tenanta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailTenanta({ id, onZatvor }: { id: string; onZatvor: () => void }) {
  const nacitaj = useServerFn(detailTenanta);
  const q = useQuery({ queryKey: ["tenant", id], queryFn: () => nacitaj({ data: { id } }) });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Načítavam detail…</p>;
  if (q.error || !q.data) return <p className="text-sm text-destructive">{chyba(q.error)}</p>;
  const { tenant } = q.data;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {tenant.nazov}{" "}
          <span className="font-mono text-sm text-muted-foreground">({tenant.slug})</span>
        </h2>
        <Button variant="ghost" size="sm" onClick={onZatvor}>
          Zavrieť
        </Button>
      </div>
      <Tabs defaultValue="zaklad">
        <TabsList className="flex-wrap">
          <TabsTrigger value="zaklad">Základ</TabsTrigger>
          <TabsTrigger value="domeny">Domény ({q.data.domeny.length})</TabsTrigger>
          <TabsTrigger value="vzhlad">Vzhľad a údaje</TabsTrigger>
          <TabsTrigger value="spravcovia">Správcovia ({q.data.clenovia.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="zaklad">
          <ZakladTenanta data={q.data} />
        </TabsContent>
        <TabsContent value="domeny">
          <DomenyTenanta data={q.data} />
        </TabsContent>
        <TabsContent value="vzhlad">
          <VzhladTenanta data={q.data} />
        </TabsContent>
        <TabsContent value="spravcovia">
          <SpravcoviaTenanta data={q.data} />
        </TabsContent>
      </Tabs>
    </Card>
  );
}

type Detail = Awaited<ReturnType<typeof detailTenanta>>;

function useObnov(id: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["tenant", id] });
    qc.invalidateQueries({ queryKey: ["tenanti"] });
  };
}

function ZakladTenanta({ data }: { data: Detail }) {
  const t = data.tenant;
  const obnov = useObnov(t.id);
  const uloz = useServerFn(ulozTenanta);
  const jeEticketo = t.slug === SLUG_ETICKETO;
  const [nazov, setNazov] = useState(t.nazov);
  const [slug, setSlug] = useState(t.slug);
  const [stav, setStav] = useState<StavTenanta>(t.stav);
  const [poznamka, setPoznamka] = useState(t.poznamka ?? "");
  const chybaS = chybaSlugu(slug);
  const m = useMutation({
    mutationFn: () => uloz({ data: { id: t.id, nazov, slug, stav, poznamka: poznamka || null } }),
    onSuccess: () => {
      toast.success("Uložené.");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });
  return (
    <div className="grid max-w-2xl gap-3 pt-3">
      <div className="space-y-1">
        <Label>Názov</Label>
        <Input value={nazov} onChange={(e) => setNazov(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Slug</Label>
        <Input
          className="font-mono"
          value={slug}
          disabled={jeEticketo}
          onChange={(e) => setSlug(e.target.value.toLowerCase())}
        />
        {chybaS && <p className="text-xs text-destructive">{chybaS}</p>}
      </div>
      <div className="space-y-1">
        <Label>Stav</Label>
        <Select value={stav} onValueChange={(v) => setStav(v as StavTenanta)} disabled={jeEticketo}>
          <SelectTrigger className="max-w-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STAVY_TENANTA.map((s) => (
              <SelectItem key={s} value={s}>
                {NAZOV_STAVU_TENANTA[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label>Interná poznámka</Label>
        <Textarea rows={3} value={poznamka} onChange={(e) => setPoznamka(e.target.value)} />
      </div>
      <div className="text-xs text-muted-foreground">
        Založený {new Date(t.created_at).toLocaleString("sk-SK")}
        {t.whitelabel_ziadost_id && " · zo žiadosti o whitelabel"}
      </div>
      <div>
        <Button
          disabled={m.isPending || !!chybaS || nazov.trim().length < 2}
          onClick={() => m.mutate()}
        >
          Uložiť
        </Button>
      </div>
    </div>
  );
}

function DomenyTenanta({ data }: { data: Detail }) {
  const t = data.tenant;
  const obnov = useObnov(t.id);
  const pridaj = useServerFn(pridajDomenuTenanta);
  const odober = useServerFn(odoberDomenuTenanta);
  const primarna = useServerFn(nastavPrimarnuDomenu);
  const over = useServerFn(overDomenuTenanta);
  const [nova, setNova] = useState("");
  const dom = normalizujDomenu(nova);
  const chybaD = dom ? chybaDomeny(dom, t.slug) : null;

  const mPridaj = useMutation({
    mutationFn: () => pridaj({ data: { tenant_id: t.id, domena: dom } }),
    onSuccess: () => {
      toast.success("Doména je pridaná.");
      setNova("");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });
  const mAkcia = useMutation({
    mutationFn: async (a: { typ: "odober" | "primarna" | "over"; id: string }) => {
      if (a.typ === "odober") return odober({ data: { id: a.id } });
      if (a.typ === "primarna") return primarna({ data: { id: a.id } });
      return over({ data: { id: a.id } });
    },
    onSuccess: (r) => {
      if (r && "hlaska" in r) (r.ok ? toast.success : toast.warning)(r.hlaska as string);
      else toast.success("Uložené.");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });

  return (
    <div className="space-y-4 pt-3">
      <div className="space-y-2">
        {data.domeny.length === 0 && (
          <p className="text-sm text-muted-foreground">Tenant zatiaľ nemá doménu.</p>
        )}
        {data.domeny.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
            <Globe className="size-4 text-muted-foreground" />
            <span className="font-mono text-sm">{d.domena}</span>
            {d.primarna && <Badge>Primárna</Badge>}
            {d.overena_at ? (
              <Badge variant="secondary" className="gap-1">
                <CheckCircle2 className="size-3" /> DNS overené
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1">
                <XCircle className="size-3" /> DNS neoverené
              </Badge>
            )}
            <div className="ml-auto flex gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => mAkcia.mutate({ typ: "over", id: d.id })}
              >
                Overiť DNS
              </Button>
              {!d.primarna && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Nastaviť ako primárnu"
                  onClick={() => mAkcia.mutate({ typ: "primarna", id: d.id })}
                >
                  <Star className="size-4" />
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                title="Odobrať doménu"
                onClick={() => {
                  if (confirm(`Odobrať doménu ${d.domena}?`))
                    mAkcia.mutate({ typ: "odober", id: d.id });
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex max-w-xl gap-2">
        <Input
          placeholder="vstupenky.divadlo.sk"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
        />
        <Button disabled={!dom || !!chybaD || mPridaj.isPending} onClick={() => mPridaj.mutate()}>
          Pridať
        </Button>
      </div>
      {chybaD && <p className="text-xs text-destructive">{chybaD}</p>}
      <p className="text-xs text-muted-foreground">
        Tenant si u svojho registrátora nastaví A záznam domény na {IP_SERVERA} (a zmaže AAAA, ak
        neukazuje na nás). Certifikát a bránu pre doménu potom pripraví eTicketo.
      </p>
    </div>
  );
}

function VzhladTenanta({ data }: { data: Detail }) {
  const t = data.tenant;
  const n = data.nastavenia;
  const obnov = useObnov(t.id);
  const uloz = useServerFn(ulozNastaveniaTenanta);
  const jeEticketo = t.slug === SLUG_ETICKETO;
  const [f, setF] = useState({
    nazov_znacky: n?.nazov_znacky ?? t.nazov,
    logo_url: n?.logo_url ?? "",
    logo_tmave_url: n?.logo_tmave_url ?? "",
    favicon_url: n?.favicon_url ?? "",
    pata_text: n?.pata_text ?? "",
    pata_loga: (n?.pata_loga ?? []).map((l) => `${l.src} | ${l.alt}`).join("\n"),
    farba_primarna: n?.farba_primarna ?? "",
    farba_akcent: n?.farba_akcent ?? "",
    email_odosielatel: n?.email_odosielatel ?? "",
    email_podpora: n?.email_podpora ?? "",
    predvoleny_jazyk: n?.predvoleny_jazyk ?? "sk",
    mena: n?.mena ?? "EUR",
    affiliate: !!n?.funkcie?.affiliate,
    firma: n?.fakturacne_udaje?.firma ?? "",
    ico: n?.fakturacne_udaje?.ico ?? "",
    dic: n?.fakturacne_udaje?.dic ?? "",
    ic_dph: n?.fakturacne_udaje?.ic_dph ?? "",
    adresa: n?.fakturacne_udaje?.adresa ?? "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  const m = useMutation({
    mutationFn: () =>
      uloz({
        data: {
          tenant_id: t.id,
          nazov_znacky: f.nazov_znacky || null,
          logo_url: f.logo_url || null,
          logo_tmave_url: f.logo_tmave_url || null,
          favicon_url: f.favicon_url || null,
          pata_text: f.pata_text || null,
          pata_loga: f.pata_loga
            .split("\n")
            .map((r) => r.trim())
            .filter(Boolean)
            .map((r) => {
              const [src, ...alt] = r.split("|");
              return { src: src.trim(), alt: alt.join("|").trim() };
            }),
          farba_primarna: f.farba_primarna || null,
          farba_akcent: f.farba_akcent || null,
          email_odosielatel: f.email_odosielatel || null,
          email_podpora: f.email_podpora || null,
          predvoleny_jazyk: f.predvoleny_jazyk as "sk" | "en" | "de" | "hu",
          mena: f.mena,
          affiliate: f.affiliate,
          fakturacne_udaje: {
            firma: f.firma,
            ico: f.ico,
            dic: f.dic,
            ic_dph: f.ic_dph,
            adresa: f.adresa,
          },
        },
      }),
    onSuccess: () => {
      toast.success("Uložené.");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });

  const farba = (k: "farba_primarna" | "farba_akcent", label: string) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={label}
          className="h-9 w-12 cursor-pointer rounded border"
          value={/^#[0-9a-f]{6}$/i.test(f[k]) ? f[k] : "#000000"}
          onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))}
        />
        <Input className="font-mono" placeholder="#RRGGBB" value={f[k]} onChange={set(k)} />
      </div>
    </div>
  );

  return (
    <div className="grid gap-6 pt-3 lg:grid-cols-2">
      <div className="space-y-3">
        <h3 className="font-semibold">Značka</h3>
        <div className="space-y-1">
          <Label>Názov značky</Label>
          <Input value={f.nazov_znacky} onChange={set("nazov_znacky")} />
        </div>
        <div className="space-y-1">
          <Label>Logo na svetlé pozadie (adresa https://)</Label>
          <Input placeholder="https://…/logo.svg" value={f.logo_url} onChange={set("logo_url")} />
        </div>
        <div className="space-y-1">
          <Label>Logo na tmavé pozadie (adresa https://)</Label>
          <Input
            placeholder="https://…/logo-tmave.svg"
            value={f.logo_tmave_url}
            onChange={set("logo_tmave_url")}
          />
        </div>
        <div className="space-y-1">
          <Label>Ikona v karte prehliadača (adresa https://)</Label>
          <Input
            placeholder="https://…/favicon.svg"
            value={f.favicon_url}
            onChange={set("favicon_url")}
          />
        </div>
        <div className="space-y-1">
          <Label>Text práv v pätke ({"{rok}"} = aktuálny rok)</Label>
          <Input
            placeholder="©2004–{rok} Firma s.r.o. | Všetky práva vyhradené"
            value={f.pata_text}
            onChange={set("pata_text")}
          />
          <p className="text-xs text-muted-foreground">
            Vedľa neho sa vždy zobrazí „{f.nazov_znacky || t.nazov} powered by eTicketo“.
          </p>
        </div>
        <div className="space-y-1">
          <Label>Logá v pätke (jedno na riadok: adresa https:// | popis)</Label>
          <Textarea
            rows={3}
            placeholder="https://…/eu.jpeg | Financované Európskou úniou"
            value={f.pata_loga}
            onChange={(e) => setF((x) => ({ ...x, pata_loga: e.target.value }))}
          />
          <p className="text-xs text-muted-foreground">
            Zobrazia sa len na doméne tohto tenanta, napr. povinné logá financovania z EÚ.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {farba("farba_primarna", "Hlavná farba")}
          {farba("farba_akcent", "Akcentová farba")}
        </div>
        <div
          className="flex items-center gap-3 rounded border p-3"
          style={{ borderColor: f.farba_primarna || undefined }}
        >
          {f.logo_url && /^https:\/\//.test(f.logo_url) ? (
            <img src={f.logo_url} alt="" className="h-8 max-w-32 object-contain" />
          ) : null}
          <span className="font-semibold" style={{ color: f.farba_primarna || undefined }}>
            {f.nazov_znacky || t.nazov}
          </span>
          <span
            className="ml-auto rounded px-3 py-1 text-sm text-white"
            style={{ background: f.farba_akcent || f.farba_primarna || "#555" }}
          >
            Kúpiť vstupenky
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Predvolený jazyk</Label>
            <Select
              value={f.predvoleny_jazyk}
              onValueChange={(v) => setF((x) => ({ ...x, predvoleny_jazyk: v as "sk" }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sk">Slovenčina</SelectItem>
                <SelectItem value="en">Angličtina</SelectItem>
                <SelectItem value="de">Nemčina</SelectItem>
                <SelectItem value="hu">Maďarčina</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Mena</Label>
            <Input
              className="font-mono"
              value={f.mena}
              onChange={(e) => setF((x) => ({ ...x, mena: e.target.value.toUpperCase() }))}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label>E-mail odosielateľa (vstupenky)</Label>
          <Input
            placeholder="vstupenky@divadlo.sk"
            value={f.email_odosielatel}
            onChange={set("email_odosielatel")}
          />
        </div>
        <div className="space-y-1">
          <Label>E-mail podpory pre zákazníkov</Label>
          <Input
            placeholder="podpora@divadlo.sk"
            value={f.email_podpora}
            onChange={set("email_podpora")}
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="t-aff"
            checked={f.affiliate}
            disabled={!jeEticketo}
            onCheckedChange={(v) => setF((x) => ({ ...x, affiliate: v }))}
          />
          <Label htmlFor="t-aff">Affiliate (cestovanie, partneri)</Label>
          {!jeEticketo && <span className="text-xs text-muted-foreground">len pre eTicketo</span>}
        </div>
      </div>
      <div className="space-y-3">
        <h3 className="font-semibold">Fakturačné údaje prevádzkovateľa</h3>
        <p className="text-xs text-muted-foreground">
          Údaje firmy, ktorá predáva a fakturuje. Prístupy k platobnej bráne a fakturačnému systému
          sa sem nezadávajú.
        </p>
        <div className="space-y-1">
          <Label>Firma</Label>
          <Input value={f.firma} onChange={set("firma")} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label>IČO</Label>
            <Input value={f.ico} onChange={set("ico")} />
          </div>
          <div className="space-y-1">
            <Label>DIČ</Label>
            <Input value={f.dic} onChange={set("dic")} />
          </div>
          <div className="space-y-1">
            <Label>IČ DPH</Label>
            <Input value={f.ic_dph} onChange={set("ic_dph")} />
          </div>
        </div>
        <div className="space-y-1">
          <Label>Adresa</Label>
          <Input value={f.adresa} onChange={set("adresa")} />
        </div>
      </div>
      <div className="lg:col-span-2">
        <Button disabled={m.isPending} onClick={() => m.mutate()}>
          Uložiť vzhľad a údaje
        </Button>
      </div>
    </div>
  );
}

function SpravcoviaTenanta({ data }: { data: Detail }) {
  const t = data.tenant;
  const obnov = useObnov(t.id);
  const pridaj = useServerFn(pridajClenaTenanta);
  const odober = useServerFn(odoberClenaTenanta);
  const [email, setEmail] = useState("");
  const [rola, setRola] = useState<RolaClena>("admin");
  const mPridaj = useMutation({
    mutationFn: () => pridaj({ data: { tenant_id: t.id, email, rola } }),
    onSuccess: () => {
      toast.success("Správca je pridaný.");
      setEmail("");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });
  const mOdober = useMutation({
    mutationFn: (userId: string) => odober({ data: { tenant_id: t.id, user_id: userId } }),
    onSuccess: () => {
      toast.success("Správca je odobratý.");
      obnov();
    },
    onError: (e) => toast.error(chyba(e)),
  });
  return (
    <div className="space-y-4 pt-3">
      <div className="space-y-2">
        {data.clenovia.length === 0 && (
          <p className="text-sm text-muted-foreground">Tenant zatiaľ nemá správcov.</p>
        )}
        {data.clenovia.map((c) => (
          <div key={c.user_id} className="flex items-center gap-2 rounded border p-2 text-sm">
            <span>{c.email ?? c.user_id}</span>
            <Badge variant="secondary">{NAZOV_ROLY_CLENA[c.rola]}</Badge>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              onClick={() => {
                if (confirm(`Odobrať ${c.email ?? "správcu"} z tenanta ${t.nazov}?`))
                  mOdober.mutate(c.user_id);
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>
      <div className="flex max-w-xl flex-wrap gap-2">
        <Input
          type="email"
          placeholder="e-mail existujúceho účtu"
          className="min-w-56 flex-1"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Select value={rola} onValueChange={(v) => setRola(v as RolaClena)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLY_CLENA.map((r) => (
              <SelectItem key={r} value={r}>
                {NAZOV_ROLY_CLENA[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          disabled={!email.includes("@") || mPridaj.isPending}
          onClick={() => mPridaj.mutate()}
        >
          <UserPlus className="mr-1 size-4" /> Pridať
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Účet musí existovať (Systém → Používatelia). Správca tenanta dostane prístup k správe svojej
        značky po fáze, v ktorej sa zavedie administrácia tenanta; dovtedy je to len záznam.
      </p>
    </div>
  );
}
