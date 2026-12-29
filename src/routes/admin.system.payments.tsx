import { createFileRoute } from "@tanstack/react-router";
import { SocialneSieteAdmin } from "@/components/marketing/SocialneSieteAdmin";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getPaymentGatewayOverview,
  type PrehladRegistra,
  savePaymentCredentials,
  testPaymentGateway,
  updatePaymentGatewaySettings,
  getTransferSettings,
  updateTransferSettings,
  type PrehladBrany,
  type PrehladFakturacie,
  type NastaveniePrevoduAdmin,
} from "@/lib/payment-settings.functions";
import type { GatewayId } from "@/lib/payment-gateways/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  KeyRound,
  Loader2,
  Plug,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { POVOLENE_SADZBY, POPIS_SADZIEB } from "@/lib/dph";
import { cn } from "@/lib/utils";
import { sedi } from "@/lib/hladanie";
import { errorMessage } from "@/lib/error-message";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/system/payments")({
  head: () => ({ meta: [{ title: "Integrácie · Admin · eticketo.eu" }] }),
  component: PaymentGatewaysPage,
});

// Zo zoznamu brán, nie ručne — inak sa nová brána nedá zapnúť ani
// nastaviť ako predvolená a prepínač by ju ukazoval ako vypnutú.
type IdBrany = GatewayId;

type IdFakturacie = "superfaktura" | "faktero";

type Oblast =
  "vsetko" | "platby" | "fakturacia" | "registre" | "asistent" | "doprava" | "marketing";
type Karta = {
  id: string;
  label: string;
  hint: string;
  nakonfigurovana: boolean;
  konfiguracia?: { premenna: string; nazov?: string }[];
};

type Form = {
  [K in `${GatewayId}_enabled`]: boolean;
} & {
  default_provider: IdBrany | null;
  invoice_provider: IdFakturacie | null;
  default_vat_rate: number;
};

function PaymentGatewaysPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getPaymentGatewayOverview);
  const save = useServerFn(updatePaymentGatewaySettings);
  const test = useServerFn(testPaymentGateway);
  const saveCreds = useServerFn(savePaymentCredentials);

  const [form, setForm] = useState<Form | null>(null);
  const [testy, setTesty] = useState<Record<string, { ok: boolean; detail: string }>>({});
  const [testuje, setTestuje] = useState<string | null>(null);
  const [hladaj, setHladaj] = useState("");
  const [stav, setStav] = useState<"vsetko" | "nastavene" | "nenastavene">("vsetko");
  const [oblast, setOblast] = useState<Oblast>("vsetko");

  const prehlad = useQuery({
    queryKey: ["payment-gateways"],
    queryFn: () => fetchOverview({ data: undefined as never }),
  });

  useEffect(() => {
    if (!prehlad.data || form) return;
    const najdi = (id: string) => prehlad.data.brany.find((b) => b.id === id)?.zapnuta ?? true;
    setForm({
      gopay_enabled: najdi("gopay"),
      gpwebpay_enabled: najdi("gpwebpay"),
      tatrapayplus_enabled: najdi("tatrapayplus"),
      stripe_enabled: najdi("stripe"),
      comgate_enabled: najdi("comgate"),
      default_provider: (prehlad.data.predvolena as IdBrany | null) ?? null,
      invoice_provider: (prehlad.data.fakturacnySystem as IdFakturacie | null) ?? null,
      default_vat_rate: prehlad.data.sadzbaDph,
    });
  }, [prehlad.data, form]);

  const ulozit = useMutation({
    mutationFn: (f: Form) => save({ data: f }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-gateways"] });
      toast.success(t("ui.nastavenia_ulozene"));
    },
    onError: (e) => toast.error(errorMessage(e) || t("ui.ulozenie_zlyhalo")),
  });

  const otestovat = async (id: string) => {
    setTestuje(id);
    try {
      const r = await test({ data: { provider: id as IdBrany } });
      setTesty((s) => ({ ...s, [id]: r }));
      if (r.ok) toast.success(r.detail);
      else toast.error(r.detail);
    } catch (e) {
      toast.error(errorMessage(e) || t("ui.test_zlyhal"));
    } finally {
      setTestuje(null);
    }
  };

  const ulozPristupy = async (id: string, values: Record<string, string | null>) => {
    await saveCreds({ data: { provider: id as IdBrany, values } });
    // Zoznam si vypýtame znova — hodnoty sa nevracajú, ale zmení sa to, čo
    // je vyplnené a odkiaľ to pochádza.
    await qc.invalidateQueries({ queryKey: ["payment-gateways"] });
    setTesty((s) => ({ ...s, [id]: undefined as never }));
  };

  if (prehlad.isLoading || !form || !prehlad.data) {
    return (
      <div className="p-10 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const data = prehlad.data;
  const kluc = (id: string) => `${id}_enabled` as keyof Form;
  const jeZapnuta = (id: string) => form[kluc(id)] as boolean;
  const vPonukePoUlozeni = data.brany.filter((b) => b.nakonfigurovana && jeZapnuta(b.id));

  // Hľadanie a filter: názov, popis, id aj názvy polí (napr. „token“, „IBAN“).
  const filtrujeSa = hladaj.trim() !== "" || stav !== "vsetko";
  const ukaz = <T extends Karta>(o: Oblast, zoznam: T[]): T[] =>
    oblast !== "vsetko" && oblast !== o
      ? []
      : zoznam.filter(
          (k) =>
            (stav === "vsetko" || (stav === "nastavene") === k.nakonfigurovana) &&
            sedi(hladaj, [
              k.label,
              k.hint,
              k.id,
              ...(k.konfiguracia ?? []).flatMap((x) => [x.premenna, x.nazov]),
            ]),
        );
  const brany = ukaz("platby", data.brany);
  const fakturacia = ukaz("fakturacia", data.fakturacia);
  const registre = ukaz("registre", data.registre);
  const asistent = ukaz("asistent", data.asistent);
  const doprava = ukaz("doprava", data.doprava);
  const merania = ukaz("marketing", data.merania);
  // Karty bez stavu „nastavené“ (prevod, sadzba DPH) len bez filtra stavu.
  const ukazPevnu = (o: Oblast, slova: string[]) =>
    (oblast === "vsetko" || oblast === o) && stav === "vsetko" && sedi(hladaj, slova);
  const ukazPrevod = ukazPevnu("platby", [t("ui.platba_prevodom"), "IBAN prevod banka"]);
  const ukazDph = ukazPevnu("fakturacia", [t("ui.predvolena_sadzba_dph"), "DPH"]);
  const ukazSiete = ukazPevnu("marketing", [
    "Sociálne siete",
    "Facebook Instagram TikTok LinkedIn Telegram YouTube pätka",
  ]);
  const nic =
    !brany.length &&
    !fakturacia.length &&
    !registre.length &&
    !asistent.length &&
    !doprava.length &&
    !merania.length &&
    !ukazPrevod &&
    !ukazDph &&
    !ukazSiete;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
          {t("ui.platobne_brany")}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t("ui.pristupy_sa_daju_zadat_rovno_tu_do_databazy_")}
        </p>
      </div>

      <Card className="bg-card/60 border-border/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={hladaj}
              onChange={(e) => setHladaj(e.target.value)}
              placeholder={t("ui.hladat_integraciu")}
              className="pl-8"
            />
          </div>
          <Select value={oblast} onValueChange={(v) => setOblast(v as Oblast)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vsetko">{t("ui.vsetky_oblasti")}</SelectItem>
              <SelectItem value="platby">{t("ui.platobne_brany")}</SelectItem>
              <SelectItem value="fakturacia">{t("ui.fakturacia")}</SelectItem>
              <SelectItem value="registre">{t("ui.register_firiem")}</SelectItem>
              <SelectItem value="asistent">{t("ui.asistent_na_webe")}</SelectItem>
              <SelectItem value="doprava">{t("ui.dorucenie_postou")}</SelectItem>
              <SelectItem value="marketing">
                {t("ui.marketing_meracie_kody_a_newsletter")}
              </SelectItem>
            </SelectContent>
          </Select>
          <Select value={stav} onValueChange={(v) => setStav(v as typeof stav)}>
            <SelectTrigger className="w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vsetko">{t("ui.kazdy_stav")}</SelectItem>
              <SelectItem value="nastavene">{t("ui.nastavene")}</SelectItem>
              <SelectItem value="nenastavene">{t("ui.nenastavene_stav")}</SelectItem>
            </SelectContent>
          </Select>
          {(filtrujeSa || oblast !== "vsetko") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setHladaj("");
                setStav("vsetko");
                setOblast("vsetko");
              }}
            >
              {t("ui.zrusit_filter")}
            </Button>
          )}
        </div>
      </Card>

      {nic && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t("ui.ziadna_integracia_nezodpoveda_filtru")}
        </p>
      )}

      {data.adresaWebuChyba && (
        <Card className="border-destructive/50 bg-destructive/5 p-4">
          <div className="flex gap-3">
            <AlertTriangle className="size-5 shrink-0 text-destructive" />
            <div className="text-sm">
              <div className="font-medium">{t("ui.nie_je_nastavena_adresa_webu")}</div>
              <p className="text-muted-foreground mt-1">{data.adresaWebuChyba}</p>
            </div>
          </div>
        </Card>
      )}

      {vPonukePoUlozeni.length === 0 && (
        <Card className="border-amber-500/50 bg-amber-500/5 p-4">
          <div className="flex gap-3">
            <AlertTriangle className="size-5 shrink-0 text-amber-500" />
            <div className="text-sm">
              <div className="font-medium">{t("ui.zakaznik_nema_cim_zaplatit")}</div>
              <p className="text-muted-foreground mt-1">
                {t("ui.ziadna_brana_nie_je_zaroven_nastavena_aj_zap")}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="bg-card/60 border-border/50 p-4">
        <div className="flex gap-3 text-sm">
          <Plug className="size-5 shrink-0 text-primary" />
          <div>
            <div className="font-medium">
              {t("ui.gp_webpay_ani_tatrapay_neposielaju_notifikac")}
            </div>
            <p className="text-muted-foreground mt-1">
              {t("ui.vysledok_platby_pride_len_navratom_zakaznika")}
              <code className="text-xs">reconcilePendingPayments</code>
              {t("ui.ktory_patri_do_cronu_pri_prevode_z_uctu_to_n")}
            </p>
            <p className="mt-2">
              {t("ui.momentalne_caka_na_doplatenie")}{" "}
              <span className="font-semibold">{data.cakajuceObjednavky}</span>{" "}
              {data.cakajuceObjednavky === 1 ? t("ui.objednavka_3f62") : t("ui.objednavok")}.
            </p>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {brany.map((b) => (
          <BranaKarta
            key={b.id}
            brana={b}
            zapnuta={jeZapnuta(b.id)}
            predvolena={form.default_provider === b.id}
            test={testy[b.id]}
            testuje={testuje === b.id}
            onZapnut={(v) =>
              setForm((f) =>
                f
                  ? {
                      ...f,
                      [kluc(b.id)]: v,
                      // Vypnutá brána nemôže zostať predvolená.
                      default_provider:
                        !v && f.default_provider === b.id ? null : f.default_provider,
                    }
                  : f,
              )
            }
            onPredvolena={() =>
              setForm((f) => (f ? { ...f, default_provider: b.id as IdBrany } : f))
            }
            onTest={() => otestovat(b.id)}
            onUlozPristupy={(values) => ulozPristupy(b.id, values)}
          />
        ))}
      </div>

      {ukazPrevod && (
        <>
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight mt-6">
              {t("ui.platba_prevodom")}
            </h2>
            <p className="text-muted-foreground text-sm mt-1">
              {t("ui.zakaznik_dostane_variabilny_symbol_a_zaplati")}
            </p>
          </div>

          <TransferCard />
        </>
      )}

      {(ukazDph || fakturacia.length > 0) && (
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight mt-6">
            {t("ui.fakturacia")}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.ktory_system_vystavuje_faktury_k_objednavkam")}
          </p>
        </div>
      )}

      {ukazDph && (
        <Card className="bg-card/60 border-border/50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <Label className="text-sm">{t("ui.predvolena_sadzba_dph")}</Label>
              <p className="text-xs text-muted-foreground mt-1 max-w-xl">
                {t("ui.pouzije_sa_ked_podujatie_nema_vlastnu_sadzbu")}
              </p>
            </div>
            <Select
              value={String(form.default_vat_rate)}
              onValueChange={(v) => setForm((f) => (f ? { ...f, default_vat_rate: Number(v) } : f))}
            >
              <SelectTrigger className="w-[420px] max-w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POVOLENE_SADZBY.map((x) => (
                  <SelectItem key={x} value={String(x)}>
                    {x} % — {POPIS_SADZIEB[x]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Card>
      )}

      <div className="space-y-4">
        {fakturacia.map((f) => (
          <FakturacnaKarta
            key={f.id}
            system={f}
            pouziva={form.invoice_provider ? form.invoice_provider === f.id : f.pouziva}
            test={testy[f.id]}
            testuje={testuje === f.id}
            onPouzivat={() =>
              setForm((x) => (x ? { ...x, invoice_provider: f.id as IdFakturacie } : x))
            }
            onTest={() => otestovat(f.id)}
            onUlozPristupy={(values) => ulozPristupy(f.id, values)}
          />
        ))}
      </div>

      {registre.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight mt-6">
            {t("ui.register_firiem")}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.doplna_udaje_ked_zakaznik_kupuje_na_firmu_be")}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {registre.map((r) => (
          <RegisterKarta key={r.id} register={r} onUlozPristupy={(v) => ulozPristupy(r.id, v)} />
        ))}
      </div>

      {asistent.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight mt-6">
            {t("ui.asistent_na_webe")}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.bublina_s_otazkami_pre_navstevnikov_bez_kluc")}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {asistent.map((a) => (
          <RegisterKarta key={a.id} register={a} onUlozPristupy={(v) => ulozPristupy(a.id, v)} />
        ))}
      </div>

      {doprava.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight mt-6">
            {t("ui.dorucenie_postou")}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.epodaci_harok_slovenskej_posty_zasielky_poda")}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {doprava.map((d) => (
          <RegisterKarta key={d.id} register={d} onUlozPristupy={(v) => ulozPristupy(d.id, v)} />
        ))}
      </div>

      {merania.length > 0 && (
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight mt-6">
            {t("ui.marketing_meracie_kody_a_newsletter")}
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {t("ui.analytics_google_ads_tag_manager_meta_a_tikt")}
          </p>
          <p className="text-muted-foreground text-xs mt-2">
            {t("ui.pole_na_vlastny_uryvok_kodu_tu_zamerne_nie_j")}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {merania.map((m) => (
          <RegisterKarta key={m.id} register={m} onUlozPristupy={(v) => ulozPristupy(m.id, v)} />
        ))}
      </div>

      {/* Odkazy na profily sociálnych sietí — ikony v pätke webu. */}
      {ukazSiete && <SocialneSieteAdmin />}

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          {data.predvolenaZPremennej
            ? t("ui.premenna_payment_provider_je_nastavena_na_x_", {
                predvolenaZPremennej: data.predvolenaZPremennej,
              })
            : t("ui.predvolena_brana_sa_pouzije_ked_si_zakaznik_")}
          {data.updated_at &&
            t("ui.naposledy_ulozene_x", { sk: new Date(data.updated_at).toLocaleString("sk") })}
        </p>
        <Button onClick={() => ulozit.mutate(form)} disabled={ulozit.isPending}>
          {ulozit.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
          {t("ui.ulozit_zapnutie_a_predvolbu")}
        </Button>
      </div>
    </div>
  );
}

function BranaKarta({
  brana,
  zapnuta,
  predvolena,
  test,
  testuje,
  onZapnut,
  onPredvolena,
  onTest,
  onUlozPristupy,
}: {
  brana: PrehladBrany;
  zapnuta: boolean;
  predvolena: boolean;
  test?: { ok: boolean; detail: string };
  testuje: boolean;
  onZapnut: (v: boolean) => void;
  onPredvolena: () => void;
  onTest: () => void;
  onUlozPristupy: (values: Record<string, string | null>) => Promise<void>;
}) {
  const { t } = useI18n();
  // Rozpísané hodnoty. Kľúč, ktorý tu nie je, sa neposiela a teda sa nemení —
  // vďaka tomu netreba heslá opisovať znova pri každom uložení.
  const [zmeny, setZmeny] = useState<Record<string, string | null>>({});
  const [uklada, setUklada] = useState(false);

  // Po načítaní nových údajov zo servera zahodíme rozpísané zmeny, nech sa
  // formulár nerozíde so skutočným stavom.
  useEffect(() => {
    setZmeny({});
  }, [brana]);

  const zmenene = Object.keys(zmeny).length > 0;

  const uloz = async () => {
    setUklada(true);
    try {
      await onUlozPristupy(zmeny);
      setZmeny({});
      toast.success(t("ui.pristupy_k_x_ulozene", { label: brana.label }));
    } catch (e) {
      toast.error(errorMessage(e) || t("ui.ulozenie_pristupov_zlyhalo"));
    } finally {
      setUklada(false);
    }
  };

  return (
    <Card className="bg-card/60 border-border/50 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <CreditCard className="size-5 mt-0.5 text-primary shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-semibold">{brana.label}</h2>
              {brana.nakonfigurovana && zapnuta ? (
                <Badge className="bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/15">
                  {t("ui.v_ponuke_9b42")}
                </Badge>
              ) : !brana.nakonfigurovana ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {t("ui.chybaju_pristupy")}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  {t("ui.vypnuta_5125")}
                </Badge>
              )}
              {brana.rezim === "test" && (
                <Badge className="bg-amber-500/15 text-amber-500 hover:bg-amber-500/15">
                  {t("ui.testovacia_prevadzka")}
                </Badge>
              )}
              {predvolena && (
                <Badge variant="secondary" className="gap-1">
                  <Star className="size-3" /> {t("ui.predvolena_fd01")}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">{brana.hint}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!predvolena && brana.nakonfigurovana && zapnuta && (
            <Button variant="ghost" size="sm" onClick={onPredvolena} className="gap-1.5">
              <Star className="size-3.5" /> {t("ui.nastavit_ako_predvolenu")}
            </Button>
          )}
          <Switch checked={zapnuta} onCheckedChange={onZapnut} />
        </div>
      </div>

      <Separator />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <h3 className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
            <KeyRound className="size-3.5" /> {t("ui.pristupy")}
          </h3>

          {brana.konfiguracia.map((k) => (
            <PolePristupu
              key={k.premenna}
              polozka={k}
              hodnota={zmeny[k.premenna]}
              onZmena={(v) => setZmeny((z) => ({ ...z, [k.premenna]: v }))}
              onVratit={() =>
                setZmeny((z) => {
                  const { [k.premenna]: _, ...zvysok } = z;
                  return zvysok;
                })
              }
            />
          ))}

          <div className="flex items-center gap-3">
            <Button size="sm" onClick={uloz} disabled={!zmenene || uklada}>
              {uklada && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.ulozit_pristupy")}
            </Button>
            {zmenene && (
              <span className="text-xs text-muted-foreground">
                {t("ui.x_neulozenych_zmien", { length: Object.keys(zmeny).length })}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
              {t("ui.adresy")}
            </h3>
            <Adresa
              nazov={
                brana.id === "tatrapayplus"
                  ? "Návratová adresa (zaregistruj v portáli banky)"
                  : "Návratová adresa"
              }
              hodnota={brana.navratovaAdresa}
            />
            {brana.notifikacnaAdresa ? (
              <Adresa nazov="Notifikačná adresa" hodnota={brana.notifikacnaAdresa} />
            ) : (
              <p className="text-xs text-muted-foreground mt-2">
                {t("ui.notifikaciu_na_server_tato_brana_neposiela_s")}
              </p>
            )}
            <p className="text-xs text-muted-foreground mt-2">
              {t("ui.komunikuje_s")} <code className="text-xs">{brana.endpoint}</code>
            </p>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              {t("ui.refund_cez_api")} {brana.vieRefundovat ? t("ui.ano") : t("ui.nie_len_rucne")}
            </span>
            <span>
              {t("ui.dopyt_na_stav")} {brana.vieDopytStavu ? t("ui.ano") : t("ui.nie")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="outline"
              size="sm"
              onClick={onTest}
              disabled={testuje || !brana.nakonfigurovana}
            >
              {testuje ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <Plug className="size-4 mr-2" />
              )}
              {t("ui.otestovat_spojenie")}
            </Button>
            {brana.chybaju.length > 0 && (
              <span className="text-xs text-destructive">
                {t("ui.chyba_x", { join: brana.chybaju.join(", ") })}
              </span>
            )}
          </div>

          {test && (
            <span
              className={cn(
                "flex items-start gap-1.5 text-xs",
                test.ok ? "text-emerald-500" : "text-destructive",
              )}
            >
              {test.ok ? (
                <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="size-3.5 mt-0.5 shrink-0" />
              )}
              {test.detail}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

function PolePristupu({
  polozka,
  hodnota,
  onZmena,
  onVratit,
}: {
  polozka: PrehladBrany["konfiguracia"][number];
  /** `undefined` = nedotknuté, `null` = označené na zmazanie. */
  hodnota: string | null | undefined;
  onZmena: (v: string | null) => void;
  onVratit: () => void;
}) {
  const { t } = useI18n();
  const naZmazanie = hodnota === null;
  const upravene = hodnota !== undefined;

  const zdrojText =
    polozka.zdroj === "admin"
      ? "uložené tu"
      : polozka.zdroj === "server"
        ? "zo servera (.env)"
        : null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-sm">
          {polozka.nazov}
          {polozka.povinna && <span className="text-destructive"> *</span>}
        </Label>
        {polozka.vyplnena ? (
          <Check className="size-3.5 text-emerald-500" />
        ) : (
          <X
            className={cn(
              "size-3.5",
              polozka.povinna ? "text-destructive" : "text-muted-foreground",
            )}
          />
        )}
        {zdrojText && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
            {zdrojText}
          </Badge>
        )}
        {!polozka.povinna && !zdrojText && (
          <span className="text-[10px] text-muted-foreground">{t("ui.volitelne")}</span>
        )}
      </div>

      {polozka.viacriadkova ? (
        <Textarea
          rows={3}
          className="font-mono text-xs"
          value={naZmazanie ? "" : (hodnota ?? (polozka.tajna ? "" : (polozka.hodnota ?? "")))}
          placeholder={
            naZmazanie
              ? t("ui.po_ulozeni_sa_zmaze")
              : polozka.nahlad
                ? t("ui.ulozene_x_nechaj_prazdne_ak_sa_nema_menit", { nahlad: polozka.nahlad })
                : t("ui.begin")
          }
          onChange={(e) => onZmena(e.target.value)}
        />
      ) : (
        <Input
          type={polozka.tajna ? "password" : "text"}
          className={polozka.tajna ? undefined : "font-mono text-xs"}
          value={naZmazanie ? "" : (hodnota ?? (polozka.tajna ? "" : (polozka.hodnota ?? "")))}
          placeholder={
            naZmazanie
              ? t("ui.po_ulozeni_sa_zmaze")
              : polozka.nahlad
                ? t("ui.ulozene_x_nechaj_prazdne_ak_sa_nema_menit", { nahlad: polozka.nahlad })
                : polozka.vyplnena
                  ? t("ui.vyplnene")
                  : t("ui.nevyplnene")
          }
          onChange={(e) => onZmena(e.target.value)}
        />
      )}

      <div className="flex items-center gap-3">
        <span className="text-[10px] text-muted-foreground">
          {polozka.popis} · v <code>.env</code> {t("ui.je_to")} <code>{polozka.premenna}</code>
        </span>
        {polozka.zdroj === "admin" && !naZmazanie && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] gap-1 text-muted-foreground"
            onClick={() => onZmena(null)}
          >
            <Trash2 className="size-3" /> {t("ui.zmazat")}
          </Button>
        )}
        {upravene && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] text-muted-foreground"
            onClick={onVratit}
          >
            {t("ui.vratit_spat")}
          </Button>
        )}
      </div>
    </div>
  );
}

function FakturacnaKarta({
  system,
  pouziva,
  test,
  testuje,
  onPouzivat,
  onTest,
  onUlozPristupy,
}: {
  system: PrehladFakturacie;
  pouziva: boolean;
  test?: { ok: boolean; detail: string };
  testuje: boolean;
  onPouzivat: () => void;
  onTest: () => void;
  onUlozPristupy: (values: Record<string, string | null>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [zmeny, setZmeny] = useState<Record<string, string | null>>({});
  const [uklada, setUklada] = useState(false);

  useEffect(() => {
    setZmeny({});
  }, [system]);

  const uloz = async () => {
    setUklada(true);
    try {
      await onUlozPristupy(zmeny);
      setZmeny({});
      toast.success(t("ui.pristupy_k_x_ulozene", { label: system.label }));
    } catch (e) {
      toast.error(errorMessage(e) || t("ui.ulozenie_pristupov_zlyhalo"));
    } finally {
      setUklada(false);
    }
  };

  return (
    <Card className="bg-card/60 border-border/50 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <FileText className="size-5 mt-0.5 text-primary shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-semibold">{system.label}</h3>
              {pouziva && system.nakonfigurovana ? (
                <Badge className="bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/15">
                  {t("ui.vystavuje_faktury")}
                </Badge>
              ) : !system.nakonfigurovana ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {t("ui.chybaju_pristupy")}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  {t("ui.nepouziva_sa")}
                </Badge>
              )}
              {system.rezim === "test" && (
                <Badge className="bg-amber-500/15 text-amber-500 hover:bg-amber-500/15">
                  {t("ui.testovacia_prevadzka")}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">{system.hint}</p>
          </div>
        </div>
        {!pouziva && system.nakonfigurovana && (
          <Button variant="ghost" size="sm" onClick={onPouzivat} className="gap-1.5">
            <Star className="size-3.5" /> {t("ui.pouzivat_tento")}
          </Button>
        )}
      </div>

      <Separator />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <h4 className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
            <KeyRound className="size-3.5" /> {t("ui.pristupy")}
          </h4>
          {system.konfiguracia.map((k) => (
            <PolePristupu
              key={k.premenna}
              polozka={k}
              hodnota={zmeny[k.premenna]}
              onZmena={(v) => setZmeny((z) => ({ ...z, [k.premenna]: v }))}
              onVratit={() =>
                setZmeny((z) => {
                  const { [k.premenna]: _, ...zvysok } = z;
                  return zvysok;
                })
              }
            />
          ))}
          <Button size="sm" onClick={uloz} disabled={Object.keys(zmeny).length === 0 || uklada}>
            {uklada && <Loader2 className="size-4 mr-2 animate-spin" />}
            {t("ui.ulozit_pristupy")}
          </Button>
        </div>

        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {t("ui.komunikuje_s")} <code className="text-xs">{system.endpoint}</code>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={onTest}
              disabled={testuje || !system.nakonfigurovana}
            >
              {testuje ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <Plug className="size-4 mr-2" />
              )}
              {t("ui.otestovat_spojenie")}
            </Button>
            {system.chybaju.length > 0 && (
              <span className="text-xs text-destructive">
                {t("ui.chyba_x", { join: system.chybaju.join(", ") })}
              </span>
            )}
          </div>
          {test && (
            <span
              className={cn(
                "flex items-start gap-1.5 text-xs",
                test.ok ? "text-emerald-500" : "text-destructive",
              )}
            >
              {test.ok ? (
                <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="size-3.5 mt-0.5 shrink-0" />
              )}
              {test.detail}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

function Adresa({ nazov, hodnota }: { nazov: string; hodnota: string }) {
  const { t } = useI18n();
  if (!hodnota) {
    return (
      <div className="mt-2 text-xs text-muted-foreground">
        {t("ui.x_neda_sa_poskladat_kym_nie_je_nastavena_adr", { nazov: nazov })}
      </div>
    );
  }
  return (
    <div className="mt-2">
      <div className="text-xs text-muted-foreground">{nazov}</div>
      <div className="flex items-center gap-2">
        <code className="text-xs break-all">{hodnota}</code>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 shrink-0"
          onClick={() => {
            navigator.clipboard
              .writeText(hodnota)
              .then(() => toast.success(t("ui.skopirovane")))
              .catch(() => toast.error(t("ui.kopirovanie_zlyhalo")));
          }}
        >
          <Copy className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

/**
 * Nastavenie platby prevodom.
 *
 * Lehoty sú v **pracovných dňoch** a počítajú sa so slovenskými sviatkami —
 * cez Veľkú noc by inak objednávka vypršala skôr, než banka stihla peniaze
 * previesť.
 */
function TransferCard() {
  const { t } = useI18n();
  const nacitaj = useServerFn(getTransferSettings);
  const uloz = useServerFn(updateTransferSettings);
  const qc = useQueryClient();

  const dotaz = useQuery({
    queryKey: ["transfer-settings"],
    queryFn: () => nacitaj({ data: undefined as never }),
  });

  const [form, setForm] = useState<NastaveniePrevoduAdmin | null>(null);
  const aktualne = form ?? dotaz.data ?? null;

  const mutacia = useMutation({
    mutationFn: (v: NastaveniePrevoduAdmin) =>
      uloz({
        data: {
          enabled: v.enabled,
          days_to_reminder: v.days_to_reminder,
          days_to_cancel: v.days_to_cancel,
          seated_allowed: v.seated_allowed,
          iban: v.iban,
          holder: v.holder,
          bank_name: v.bank_name,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transfer-settings"] });
      toast.success(t("ui.nastavenie_ulozene"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });

  if (!aktualne) {
    return (
      <Card className="bg-card/60 border-border/50 p-5 text-sm text-muted-foreground">
        {t("ui.nacitavam")}
      </Card>
    );
  }

  const uprav = (zmena: Partial<NastaveniePrevoduAdmin>) => setForm({ ...aktualne, ...zmena });

  return (
    <Card className="bg-card/60 border-border/50 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Label className="text-sm">{t("ui.ponukat_platbu_prevodom")}</Label>
          <p className="text-xs text-muted-foreground mt-1 max-w-xl">
            {t("ui.bez_vyplneneho_iban_u_sa_kanal_zapnut_neda_z")}
          </p>
        </div>
        <Switch checked={aktualne.enabled} onCheckedChange={(v) => uprav({ enabled: v })} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.iban_uctu")}</Label>
          <Input
            value={aktualne.iban ?? ""}
            onChange={(e) => uprav({ iban: e.target.value })}
            placeholder={t("ui.sk00_0900_0000_0000_1111_2222")}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.majitel_uctu")}</Label>
          <Input
            value={aktualne.holder ?? ""}
            onChange={(e) => uprav({ holder: e.target.value })}
            placeholder={t("ui.eticketo_s_r_o")}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.banka")}</Label>
          <Input
            value={aktualne.bank_name ?? ""}
            onChange={(e) => uprav({ bank_name: e.target.value })}
            placeholder={t("ui.slovenska_sporitelna")}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.pripomienka_po_pracovnych_dnoch")}</Label>
          <Input
            type="number"
            min={1}
            max={30}
            value={aktualne.days_to_reminder}
            onChange={(e) => uprav({ days_to_reminder: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-sm">{t("ui.zrusenie_po_dalsich_pracovnych_dnoch")}</Label>
          <Input
            type="number"
            min={1}
            max={30}
            value={aktualne.days_to_cancel}
            onChange={(e) => uprav({ days_to_cancel: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Label className="text-sm">{t("ui.povolit_aj_pri_vybere_sedadiel")}</Label>
          <p className="text-xs text-muted-foreground mt-1 max-w-xl">
            {t("ui.objednavka_na_prevod_drzi_konkretne_sedadla_")}
          </p>
        </div>
        <Switch
          checked={aktualne.seated_allowed}
          onCheckedChange={(v) => uprav({ seated_allowed: v })}
        />
      </div>

      <div className="flex justify-end">
        <Button onClick={() => mutacia.mutate(aktualne)} disabled={mutacia.isPending || !form}>
          {t("ui.ulozit")}
        </Button>
      </div>
    </Card>
  );
}

/**
 * Karta registra firiem (FinStat).
 *
 * Nie je to brána ani fakturácia, takže nemá prepínač „používať" — register
 * sa použije vtedy, keď má kľúče. Preto je karta jednoduchšia než ostatné.
 */
function RegisterKarta({
  register,
  onUlozPristupy,
}: {
  register: PrehladRegistra;
  onUlozPristupy: (values: Record<string, string | null>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [zmeny, setZmeny] = useState<Record<string, string | null>>({});
  const [uklada, setUklada] = useState(false);
  const zmenene = Object.keys(zmeny).length > 0;

  const uloz = async () => {
    setUklada(true);
    try {
      await onUlozPristupy(zmeny);
      setZmeny({});
    } finally {
      setUklada(false);
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-display font-semibold">{register.label}</div>
          <p className="text-sm text-muted-foreground mt-0.5">{register.hint}</p>
        </div>
        <Badge variant={register.nakonfigurovana ? "default" : "secondary"}>
          {register.nakonfigurovana ? t("ui.napojeny") : t("ui.nenapojeny")}
        </Badge>
      </div>

      <p className="text-xs text-muted-foreground">{register.stav}</p>

      <div className="space-y-3">
        {register.konfiguracia.map((k) => (
          <PolePristupu
            key={k.premenna}
            polozka={k}
            hodnota={zmeny[k.premenna]}
            onZmena={(v) => setZmeny((z) => ({ ...z, [k.premenna]: v }))}
            onVratit={() =>
              setZmeny((z) => {
                const { [k.premenna]: _, ...zvysok } = z;
                return zvysok;
              })
            }
          />
        ))}
        <Button size="sm" onClick={uloz} disabled={!zmenene || uklada}>
          {uklada && <Loader2 className="size-4 mr-2 animate-spin" />}
          {t("ui.ulozit_pristupy")}
        </Button>
      </div>
    </Card>
  );
}
