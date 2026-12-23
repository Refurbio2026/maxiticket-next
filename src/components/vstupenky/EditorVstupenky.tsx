// Editor dizajnu vstupenky s náhľadom všetkých výstupov naraz: PDF A6 (ide
// zákazníkovi e-mailom) a tri formáty tlače z pokladne (termálna 80 mm,
// Zebra 79 × 152 mm, A4). Tlačové formáty sa kreslia v prehliadači tým istým
// kódom ako skutočná tlač, PDF vyrobí server z neuloženého návrhu.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/hooks/use-i18n";
import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import {
  nacitajDizajnVstupenky,
  nahladPdfVstupenky,
  ulozDizajnVstupenky,
  type NastavenieDizajnu,
} from "@/lib/dizajn-vstupenky.functions";
import { MAX_LOG, MAX_TEXT_DOLE, MAX_TEXT_HORE, zlozDizajn } from "@/lib/dizajn-vstupenky";
import { dokumentTlace, type FormatTlace } from "@/lib/print-tickets";

// jsPDF vloží len PNG a JPEG — iný formát by sa v PDF ticho vynechal.
const TYPY = ["image/png", "image/jpeg"];
const MAX_B = 1_500_000;

type Org = NastavenieDizajnu["organizator"];
type Pod = NonNullable<NastavenieDizajnu["podujatie"]>;

export type UkazkovePodujatie = {
  title: string;
  event_date: string;
  event_time: string;
  venue: string;
  city: string;
};

const UKAZKA: UkazkovePodujatie = {
  title: "Ukážkové podujatie s dlhším názvom na dva riadky",
  event_date: "2027-03-14",
  event_time: "19:00",
  venue: "Veľká sála",
  city: "Bratislava",
};

export function EditorVstupenky({
  organizerId,
  eventId,
  podujatie,
}: {
  organizerId: string;
  eventId: string | null;
  podujatie?: UkazkovePodujatie | null;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(nacitajDizajnVstupenky);
  const uloz = useServerFn(ulozDizajnVstupenky);
  const kluc = ["dizajn-vstupenky", organizerId, eventId];
  const { data, isLoading, error } = useQuery({
    queryKey: kluc,
    queryFn: () => nacitaj({ data: { organizer_id: organizerId, event_id: eventId } }),
  });

  const [org, setOrg] = useState<Org | null>(null);
  const [pod, setPod] = useState<Pod | null>(null);
  const [ukladam, setUkladam] = useState(false);
  useEffect(() => {
    if (!data) return;
    setOrg(data.organizator);
    setPod(data.podujatie);
  }, [data]);

  if (isLoading || !org) {
    return error ? (
      <p className="text-sm text-destructive">{(error as Error).message}</p>
    ) : (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {t("Načítavam…")}
      </div>
    );
  }

  const ulozit = async () => {
    setUkladam(true);
    try {
      await uloz({
        data: {
          organizer_id: organizerId,
          organizator: {
            logo: org.logo,
            farba: org.farba,
            loga: org.loga,
            textHore: org.textHore,
            textDole: org.textDole,
            ukazUsporiadatela: org.ukazUsporiadatela,
          },
          event_id: eventId,
          podujatie: eventId ? pod : null,
        },
      });
      await qc.invalidateQueries({ queryKey: kluc });
      toast.success(t("ui.ulozene"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUkladam(false);
    }
  };

  const ev = podujatie ?? UKAZKA;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold">
            {t("Pre všetky podujatia organizátora")}
          </h2>
          <PoleLoga
            label={t("Hlavné logo (hlavička)")}
            loga={org.logo ? [org.logo] : []}
            max={1}
            onZmena={(l) => setOrg({ ...org, logo: l[0] ?? null })}
          />
          <div className="space-y-1.5">
            <Label>{t("Farba hlavičky")}</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={org.farba ?? "#111111"}
                onChange={(e) => setOrg({ ...org, farba: e.target.value })}
                className="h-9 w-14 cursor-pointer rounded border border-input bg-background"
                aria-label={t("Farba hlavičky")}
              />
              <Input
                value={org.farba ?? ""}
                placeholder="#RRGGBB"
                onChange={(e) => {
                  const v = e.target.value.trim();
                  setOrg({ ...org, farba: /^#[0-9a-fA-F]{6}$/.test(v) ? v : v ? org.farba : null });
                }}
                className="w-32"
              />
              {org.farba && (
                <Button variant="ghost" size="sm" onClick={() => setOrg({ ...org, farba: null })}>
                  {t("Predvolená")}
                </Button>
              )}
            </div>
          </div>
          <PoleLoga
            label={t("Logá partnerov")}
            loga={org.loga}
            max={MAX_LOG - (pod?.loga.length ?? 0)}
            onZmena={(l) => setOrg({ ...org, loga: l })}
          />
          <PoleTextu
            label={t("Text pod názvom podujatia")}
            hodnota={org.textHore}
            max={MAX_TEXT_HORE}
            placeholder={t("napr. Vstup od 18:00 · Šatňa v cene")}
            onZmena={(v) => setOrg({ ...org, textHore: v })}
          />
          <PoleTextu
            label={t("Text nad pätkou")}
            hodnota={org.textDole}
            max={MAX_TEXT_DOLE}
            placeholder={t("napr. kontakt, pokyny pre návštevníkov")}
            onZmena={(v) => setOrg({ ...org, textDole: v })}
          />
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              {t("Uviesť usporiadateľa")}
              {org.usporiadatel && (
                <span className="block text-xs text-muted-foreground">{org.usporiadatel}</span>
              )}
            </span>
            <Switch
              checked={org.ukazUsporiadatela}
              onCheckedChange={(v) => setOrg({ ...org, ukazUsporiadatela: v })}
            />
          </label>
        </Card>

        {eventId && pod && (
          <Card className="space-y-4 p-5">
            <h2 className="font-display text-lg font-semibold">{t("Len pre toto podujatie")}</h2>
            <PoleLoga
              label={t("Logá partnerov podujatia")}
              loga={pod.loga}
              max={MAX_LOG - org.loga.length}
              onZmena={(l) => setPod({ ...pod, loga: l })}
            />
            <PoleTextu
              label={t("Text pod názvom (prebije text organizátora)")}
              hodnota={pod.textHore}
              max={MAX_TEXT_HORE}
              onZmena={(v) => setPod({ ...pod, textHore: v })}
            />
          </Card>
        )}

        <div className="flex justify-end">
          <Button
            onClick={() => void ulozit()}
            disabled={ukladam}
            className="bg-gradient-flame text-primary-foreground shadow-glow"
          >
            {ukladam && <Loader2 className="mr-1.5 size-4 animate-spin" />}
            {t("ui.ulozit")}
          </Button>
        </div>
      </div>

      <Nahlad organizerId={organizerId} org={org} pod={eventId ? pod : null} ev={ev} />
    </div>
  );
}

function PoleTextu({
  label,
  hodnota,
  max,
  placeholder,
  onZmena,
}: {
  label: string;
  hodnota: string | null;
  max: number;
  placeholder?: string;
  onZmena: (v: string | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between">
        <Label>{label}</Label>
        <span className="text-xs text-muted-foreground">
          {(hodnota ?? "").length}/{max}
        </span>
      </div>
      <Textarea
        rows={2}
        maxLength={max}
        value={hodnota ?? ""}
        placeholder={placeholder}
        onChange={(e) => onZmena(e.target.value || null)}
      />
    </div>
  );
}

function PoleLoga({
  label,
  loga,
  max,
  onZmena,
}: {
  label: string;
  loga: string[];
  max: number;
  onZmena: (l: string[]) => void;
}) {
  const { t } = useI18n();
  const priprav = useServerFn(pripravNahratieObrazka);
  const vstup = useRef<HTMLInputElement>(null);
  const [nahravam, setNahravam] = useState(false);

  const pridaj = async (subory: FileList | null) => {
    if (!subory?.length) return;
    const volne = Math.max(0, max - loga.length);
    const vybrane = [...subory].slice(0, volne);
    setNahravam(true);
    try {
      const nove: string[] = [];
      for (const f of vybrane) {
        if (!TYPY.includes(f.type)) {
          toast.error(t("Logo musí byť PNG alebo JPG (PDF iný formát nevie vložiť)."));
          continue;
        }
        if (f.size > MAX_B) {
          toast.error(t("Logo má viac ako 1,5 MB."));
          continue;
        }
        nove.push(await nahrajObrazok(priprav, f));
      }
      if (nove.length) onZmena(max === 1 ? nove.slice(0, 1) : [...loga, ...nove]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setNahravam(false);
      if (vstup.current) vstup.current.value = "";
    }
  };

  const posun = (i: number, o: number) => {
    const n = [...loga];
    const j = i + o;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    onZmena(n);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between">
        <Label>{label}</Label>
        {max > 1 && (
          <span className="text-xs text-muted-foreground">
            {loga.length}/{loga.length + Math.max(0, max - loga.length)}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {loga.map((u, i) => (
          <div
            key={u}
            className="group relative grid h-16 w-24 place-items-center rounded-lg border border-border bg-white p-1.5"
          >
            <img src={u} alt="" className="max-h-full max-w-full object-contain" />
            <div className="absolute inset-x-0 -bottom-3 flex justify-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              {loga.length > 1 && (
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-6"
                  onClick={() => posun(i, -1)}
                  aria-label="←"
                >
                  <ArrowLeft className="size-3" />
                </Button>
              )}
              <Button
                variant="secondary"
                size="icon"
                className="size-6"
                onClick={() => onZmena(loga.filter((x) => x !== u))}
                aria-label={t("Odstrániť")}
              >
                <Trash2 className="size-3" />
              </Button>
              {loga.length > 1 && (
                <Button
                  variant="secondary"
                  size="icon"
                  className="size-6"
                  onClick={() => posun(i, 1)}
                  aria-label="→"
                >
                  <ArrowRight className="size-3" />
                </Button>
              )}
            </div>
          </div>
        ))}
        {(loga.length < max || max === 1) && (
          <button
            type="button"
            onClick={() => vstup.current?.click()}
            disabled={nahravam}
            className="grid h-16 w-24 place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:border-primary hover:text-primary"
          >
            {nahravam ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-5" />
            )}
            <span>{max === 1 && loga.length ? t("Zmeniť") : t("Nahrať")}</span>
          </button>
        )}
      </div>
      <input
        ref={vstup}
        type="file"
        accept="image/png,image/jpeg"
        multiple={max > 1}
        hidden
        onChange={(e) => void pridaj(e.target.files)}
      />
    </div>
  );
}

const FORMATY: { id: "pdf" | FormatTlace; nazov: string; sirkaPx: number }[] = [
  { id: "pdf", nazov: "PDF A6 — e-mail zákazníkovi", sirkaPx: 420 },
  { id: "termo80", nazov: "Termálna 80 mm", sirkaPx: 330 },
  { id: "zebra", nazov: "Zebra 79 × 152 mm", sirkaPx: 330 },
  { id: "a4", nazov: "A4", sirkaPx: 820 },
];

const VZOR_VSTUPENKY = [
  {
    id: "1",
    code: "NAHLAD-NEPLATNA-1",
    ticket_type_name: "Prízemie · Rad 5 · 12",
    price: 18,
    status: "valid",
  },
  {
    id: "2",
    code: "NAHLAD-NEPLATNA-2",
    ticket_type_name: "Vstupenka – základná",
    price: 12,
    status: "valid",
  },
];
const VZOR_PREDAJ = {
  id: "nahlad",
  receipt_number: "2027-000123",
  event_title: "",
  created_at: "2027-03-01T17:30:00Z",
  payment_method: "cash",
  cashier_name: "Pokladník",
  items: [
    { label: "Prízemie · Rad 5 · 12", quantity: 1, unit_price: 18 },
    { label: "Vstupenka – základná", quantity: 1, unit_price: 12 },
  ],
  subtotal: 30,
  total: 30,
};

function Nahlad({
  organizerId,
  org,
  pod,
  ev,
}: {
  organizerId: string;
  org: Org;
  pod: Pod | null;
  ev: UkazkovePodujatie;
}) {
  const { t } = useI18n();
  const dizajn = useMemo(
    () =>
      zlozDizajn(
        {
          nazov: org.nazov,
          logo: org.logo,
          farba: org.farba,
          loga: org.loga,
          textHore: org.textHore,
          textDole: org.textDole,
          usporiadatel: org.ukazUsporiadatela ? org.usporiadatel : null,
        },
        pod,
      ),
    [org, pod],
  );

  // PDF z neuloženého návrhu — s oneskorením, nech sa pri písaní negeneruje stále.
  const nahladPdf = useServerFn(nahladPdfVstupenky);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfChyba, setPdfChyba] = useState<string | null>(null);
  const [pdfNacitavam, setPdfNacitavam] = useState(false);
  useEffect(() => {
    let zruseny = false;
    const casovac = setTimeout(async () => {
      setPdfNacitavam(true);
      try {
        const { base64 } = await nahladPdf({
          data: {
            organizer_id: organizerId,
            organizator: {
              logo: org.logo,
              farba: org.farba,
              loga: org.loga,
              textHore: org.textHore,
              textDole: org.textDole,
              ukazUsporiadatela: org.ukazUsporiadatela,
            },
            podujatie: pod,
            event: ev,
          },
        });
        if (zruseny) return;
        const bajty = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bajty], { type: "application/pdf" }));
        setPdfUrl((stara) => {
          if (stara) URL.revokeObjectURL(stara);
          return url;
        });
        setPdfChyba(null);
      } catch (e) {
        if (!zruseny) setPdfChyba((e as Error).message);
      } finally {
        if (!zruseny) setPdfNacitavam(false);
      }
    }, 700);
    return () => {
      zruseny = true;
      clearTimeout(casovac);
    };
  }, [organizerId, org, pod, ev, nahladPdf]);

  const predaj = { ...VZOR_PREDAJ, event_title: ev.title };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t(
          "Náhľad sa mení hneď pri úprave; na vstupenky sa dizajn použije až po uložení. Tlač z pokladne je čiernobiela.",
        )}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {FORMATY.map((f) => (
          <Card
            key={f.id}
            className={`overflow-hidden p-3 ${f.id === "a4" ? "md:col-span-2" : ""}`}
          >
            <div className="mb-2 flex items-center justify-between text-sm font-medium">
              <span>{t(f.nazov)}</span>
              {f.id === "pdf" && pdfNacitavam && (
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              )}
            </div>
            {f.id === "pdf" ? (
              pdfChyba ? (
                <p className="text-sm text-destructive">{pdfChyba}</p>
              ) : pdfUrl ? (
                <iframe
                  title={t(f.nazov)}
                  src={`${pdfUrl}#view=FitH&toolbar=0`}
                  className="h-[640px] w-full rounded border border-border bg-white"
                />
              ) : (
                <div className="grid h-[640px] place-items-center text-sm text-muted-foreground">
                  <Loader2 className="size-5 animate-spin" />
                </div>
              )
            ) : (
              <ZmensenyRamec
                sirkaPx={f.sirkaPx}
                title={t(f.nazov)}
                html={dokumentTlace(VZOR_VSTUPENKY, predaj, ev, f.id, dizajn, true)}
              />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Iframe v prirodzenej šírke formátu, zmenšený na šírku karty. */
function ZmensenyRamec({ html, sirkaPx, title }: { html: string; sirkaPx: number; title: string }) {
  const obal = useRef<HTMLDivElement>(null);
  const ramec = useRef<HTMLIFrameElement>(null);
  const [mierka, setMierka] = useState(1);
  const [vyska, setVyska] = useState(600);
  useEffect(() => {
    const el = obal.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMierka(Math.min(1, el.clientWidth / sirkaPx)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sirkaPx]);
  const zmeraj = () => {
    const d = ramec.current?.contentDocument;
    if (d) setVyska(Math.min(2400, d.documentElement.scrollHeight + 8));
  };
  useEffect(() => {
    const id = setTimeout(zmeraj, 300);
    return () => clearTimeout(id);
  }, [html]);
  return (
    <div
      ref={obal}
      className="overflow-hidden rounded border border-border bg-[#e9e9ec]"
      style={{ height: vyska * mierka }}
    >
      <iframe
        ref={ramec}
        title={title}
        srcDoc={html}
        onLoad={zmeraj}
        sandbox="allow-same-origin allow-scripts"
        style={{
          width: sirkaPx,
          height: vyska,
          transform: `scale(${mierka})`,
          transformOrigin: "0 0",
          border: 0,
        }}
      />
    </div>
  );
}
