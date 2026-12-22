import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
import { vykresliNewsletter } from "@/lib/newsletter/sablona";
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
          <h1 className="text-2xl font-semibold tracking-tight">Newsletter</h1>
          <p className="text-sm text-muted-foreground">
            Vlastné rozosielanie odberateľom s potvrdeným súhlasom. Každý e-mail má odhlásenie
            jedným klikom; nákupy z odkazov sa počítajú podľa UTM.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={zalozka === "kampane" ? "default" : "outline"}
            onClick={() => setZalozka("kampane")}
          >
            <Mail className="mr-1 size-4" /> Kampane
          </Button>
          <Button
            variant={zalozka === "odberatelia" ? "default" : "outline"}
            onClick={() => setZalozka("odberatelia")}
          >
            <Users className="mr-1 size-4" /> Odberatelia
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Aktívni odberatelia</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.aktivni ?? "—"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Čakajú na potvrdenie</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.nepotvrdeni ?? "—"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-sm text-muted-foreground">Odhlásení</div>
          <div className="text-2xl font-semibold">{data?.odberatelia.odhlaseni ?? "—"}</div>
        </Card>
      </div>

      {data && !data.mailNastaveny && (
        <Card className="border-amber-500/50 p-4 text-sm">
          Odosielanie e-mailov nie je nastavené (chýba RESEND_API_KEY) — kampane sa dajú písať, ale
          neodídu.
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
  const chyba = (e: unknown) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa");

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
        `Rozosielanie spustené: ${r.prijemcov} adresátov, prvých ${r.odoslanych} už odišlo. Zvyšok po dávkach každých 10 minút.`,
      );
      setSpustit(null);
    },
    onSuccess: obnov,
    onError: chyba,
  });

  return (
    <Card className="p-0">
      <div className="flex items-center justify-between gap-3 border-b p-4">
        <h2 className="font-semibold">Kampane</h2>
        <Button onClick={() => setForm({ ...NOVA })}>
          <Plus className="mr-1 size-4" /> Nová kampaň
        </Button>
      </div>
      {loading ? (
        <div className="p-5">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !kampane.length ? (
        <p className="p-5 text-sm text-muted-foreground">Zatiaľ žiadna kampaň.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-2 font-medium">Kampaň</th>
                <th className="px-4 py-2 font-medium">Stav</th>
                <th className="px-4 py-2 font-medium">Odoslané</th>
                <th className="px-4 py-2 font-medium">Nákupy</th>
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
                    <Badge variant={STAVY[k.stav].v}>{STAVY[k.stav].text}</Badge>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {k.stav === "koncept"
                        ? `upravená ${kedy(k.updated_at)}`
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
                          <div className="text-xs text-destructive">{k.chyb} chýb</div>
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
                      aria-label="Náhľad"
                      onClick={() => akcia.mutate({ co: "nahlad", k })}
                    >
                      <Eye className="size-4" />
                    </Button>
                    {k.stav === "koncept" && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Upraviť"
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
                          <Send className="mr-1 size-4" /> Odoslať
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Zmazať"
                          onClick={() => {
                            if (confirm(`Zmazať koncept „${k.nazov}“?`))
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
                          if (
                            confirm(
                              "Zastaviť rozosielanie? Kto ešte e-mail nedostal, už ho nedostane.",
                            )
                          )
                            akcia.mutate({ co: "zastav", k });
                        }}
                      >
                        <Square className="mr-1 size-4" /> Zastaviť
                      </Button>
                    )}
                    {k.stav !== "koncept" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Kopírovať ako nový koncept"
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
            <DialogTitle>Náhľad: {nahlad?.predmet}</DialogTitle>
            <DialogDescription>
              Tak, ako ho dostane odberateľ (s ukážkovým menom Jana).
            </DialogDescription>
          </DialogHeader>
          {nahlad && (
            <iframe
              title="Náhľad newslettera"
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
            <DialogTitle>Odoslať „{spustit?.nazov}“?</DialogTitle>
            <DialogDescription>
              E-mail dostane <b>{aktivnych}</b> odberateľov s potvrdeným súhlasom. Prvá dávka odíde
              hneď, ďalšie každých 10 minút. Odoslanú kampaň už nejde upraviť.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSpustit(null)} disabled={akcia.isPending}>
              Zrušiť
            </Button>
            <Button
              disabled={akcia.isPending || aktivnych === 0}
              onClick={() => spustit && akcia.mutate({ co: "spusti", k: spustit })}
            >
              {akcia.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
              Odoslať {aktivnych} odberateľom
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
        toast.success(`Skúšobný e-mail odišiel na ${testEmail}`);
      } else {
        toast.success("Koncept uložený");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nepodarilo sa");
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
          <DialogTitle>{form.id ? "Upraviť kampaň" : "Nová kampaň"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-3">
            <div className="grid gap-1.5">
              <Label>Názov kampane (interný)</Label>
              <Input
                maxLength={200}
                placeholder="napr. Vianočný program 2026"
                value={form.nazov}
                onChange={(e) => zmen({ nazov: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Predmet e-mailu</Label>
              <Input
                maxLength={200}
                placeholder="napr. {{meno}}, to najlepšie na sviatky"
                value={form.predmet}
                onChange={(e) => zmen({ predmet: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Úvodná veta v schránke (nepovinné)</Label>
              <Input
                maxLength={200}
                placeholder="Zobrazí sa za predmetom v zozname e-mailov"
                value={form.nahlad}
                onChange={(e) => zmen({ nahlad: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Text</Label>
              <Textarea
                rows={9}
                maxLength={20000}
                value={form.obsah}
                onChange={(e) => zmen({ obsah: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Prázdny riadok = nový odsek · <code>## Nadpis</code> · <code>- odrážka</code> ·{" "}
                <code>**tučné**</code> · <code>[text](https://…)</code> · <code>{"{{meno}}"}</code>{" "}
                = krstné meno odberateľa
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label>Podujatia v e-maile ({form.podujatia.length}/12)</Label>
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
                    Odobrať
                  </Button>
                </div>
              ))}
              {form.podujatia.length < 12 && (
                <>
                  <Input
                    placeholder="Hľadať podujatie v predaji…"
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
                        <p className="px-2 py-1.5 text-sm text-muted-foreground">Nič sa nenašlo.</p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Text tlačidla</Label>
                <Input
                  maxLength={60}
                  value={form.tlacidlo_text}
                  onChange={(e) => zmen({ tlacidlo_text: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Adresa tlačidla</Label>
                <Input
                  maxLength={500}
                  value={form.tlacidlo_url}
                  onChange={(e) => zmen({ tlacidlo_url: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div className="grid content-start gap-2">
            <Label>Náhľad</Label>
            <iframe
              title="Živý náhľad"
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
              placeholder="e-mail na test"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
            <Button
              variant="outline"
              disabled={!!pracuje || !testEmail}
              onClick={() => run("test")}
            >
              {pracuje === "test" && <Loader2 className="mr-1 size-4 animate-spin" />}
              Poslať test
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" disabled={!!pracuje} onClick={() => setForm(null)}>
              Zavrieť
            </Button>
            <Button disabled={!!pracuje} onClick={() => run("uloz")}>
              {pracuje === "uloz" && <Loader2 className="mr-1 size-4 animate-spin" />}
              Uložiť koncept
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Odberatelia() {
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
      toast.success("Odhlásený");
      qc.invalidateQueries({ queryKey: ["newsletter-odberatelia"] });
      qc.invalidateQueries({ queryKey: KLUC });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa"),
  });

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-64"
            placeholder="Hľadať e-mail alebo meno…"
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
          />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={stav}
            onChange={(e) => setStav(e.target.value as typeof stav)}
          >
            <option value="aktivni">Aktívni</option>
            <option value="nepotvrdeni">Čakajú na potvrdenie</option>
            <option value="odhlaseni">Odhlásení</option>
            <option value="vsetci">Všetci</option>
          </select>
        </div>
        <Button variant="outline" onClick={() => setImportOkno(true)}>
          <Upload className="mr-1 size-4" /> Importovať kontakty
        </Button>
      </div>
      {isLoading ? (
        <div className="p-5">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !data.length ? (
        <p className="p-5 text-sm text-muted-foreground">Žiadni odberatelia.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-2 font-medium">E-mail</th>
                <th className="px-4 py-2 font-medium">Meno</th>
                <th className="px-4 py-2 font-medium">Zdroj</th>
                <th className="px-4 py-2 font-medium">Stav</th>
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
                      ? `odhlásený ${kedy(o.odhlaseny)}`
                      : o.potvrdeny
                        ? `potvrdený ${kedy(o.potvrdeny)}`
                        : "čaká na potvrdenie"}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {!o.odhlaseny && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(`Odhlásiť ${o.email} z noviniek?`)) odhlas.mutate(o.id);
                        }}
                      >
                        Odhlásiť
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 300 && (
            <p className="p-3 text-xs text-muted-foreground">
              Zobrazených prvých 300 — spresni hľadanie.
            </p>
          )}
        </div>
      )}
      {importOkno && <ImportKontaktov zavri={() => setImportOkno(false)} />}
    </Card>
  );
}

function ImportKontaktov({ zavri }: { zavri: () => void }) {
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
        `Pridaných ${r.pridanych}, už existovalo ${r.existujucich}${r.neplatnych ? `, neplatných ${r.neplatnych}` : ""}.`,
      );
      qc.invalidateQueries({ queryKey: ["newsletter-odberatelia"] });
      qc.invalidateQueries({ queryKey: KLUC });
      zavri();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Import sa nepodaril"),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && !run.isPending && zavri()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importovať kontakty</DialogTitle>
          <DialogDescription>
            Vlož CSV (napr. export kontaktov z Breva) alebo zoznam e-mailov, jeden na riadok. Stĺpce
            EMAIL, FIRSTNAME / MENO, LASTNAME / PRIEZVISKO sa rozpoznajú samy. Kto sa už odhlásil,
            znova prihlásený nebude.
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
          placeholder={"EMAIL;FIRSTNAME;LASTNAME\njana@example.sk;Jana;Nováková"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          Rozpoznaných e-mailov: <b>{kontakty.riadky.length}</b>
          {kontakty.preskocenych ? ` · preskočených riadkov: ${kontakty.preskocenych}` : ""}
        </p>
        <div className="grid gap-1.5">
          <Label>Odkiaľ je súhlas</Label>
          <Input
            maxLength={500}
            placeholder="napr. prihlásenie na newsletter cez Brevo formulár na webe, 2023–2026"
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
          Potvrdzujem, že všetky importované kontakty dali súhlas so zasielaním noviniek a vieme ho
          preukázať.
        </label>
        <DialogFooter>
          <Button variant="ghost" onClick={zavri} disabled={run.isPending}>
            Zrušiť
          </Button>
          <Button
            disabled={
              run.isPending || !potvrdzujem || suhlas.trim().length < 10 || !kontakty.riadky.length
            }
            onClick={() => run.mutate()}
          >
            {run.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            Importovať {kontakty.riadky.length}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
