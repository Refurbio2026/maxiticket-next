// Kroky organizátorského profilu — jeden zdroj polí pre dve miesta:
// sprievodcu na `/onboarding` (kroky za sebou) a stránku „Verejný profil"
// v administrácii organizátora (tie isté karty pod sebou). Keby to boli dva
// formuláre, pri každom novom poli by sa jeden z nich zabudol.
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Globe, ImagePlus, Landmark, Loader2, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import { checkSubdomain } from "@/lib/organizers.functions";
import type { ProfileForm } from "@/lib/organizer-profile-form";
import {
  LINK_PLATFORMS,
  formatujIban,
  platnyIban,
  type LinkPlatform,
} from "@/lib/organizer-profile";
import { chybaSubdomeny, navrhSubdomeny } from "@/lib/subdomena";
import { useI18n } from "@/hooks/use-i18n";

/** Musí sedieť s bucketom `event-images` a s `pripravNahratieObrazka`. */
const POVOLENE_TYPY = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const MAX_BAJTOV = 5 * 1024 * 1024;

type Props = {
  form: ProfileForm;
  setForm: React.Dispatch<React.SetStateAction<ProfileForm>>;
};

function Pole({
  label,
  hint,
  children,
  wide,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`space-y-2 ${wide ? "sm:col-span-2" : ""}`}>
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Nahranie obrázka do úložiska; vracia verejný odkaz. */
function NahratObrazok({
  hodnota,
  onZmena,
  popis,
  vyska,
}: {
  hodnota: string;
  onZmena: (url: string) => void;
  popis: string;
  vyska: string;
}) {
  const { t } = useI18n();
  const [nahravam, setNahravam] = useState(false);
  const vstup = useRef<HTMLInputElement>(null);
  const priprav = useServerFn(pripravNahratieObrazka);

  // Súbor ide priamo do úložiska — cez server by ho nginx nad 1 MB odmietol.
  const vyber = async (file: File | undefined) => {
    if (!file) return;
    if (!POVOLENE_TYPY.includes(file.type))
      return toast.error(t("ui.podporujeme_jpg_png_webp_a_avif"));
    if (file.size > MAX_BAJTOV) return toast.error(t("ui.obrazok_ma_viac_ako_5_mb"));
    setNahravam(true);
    try {
      onZmena(await nahrajObrazok(priprav, file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.nahravanie_zlyhalo"));
    } finally {
      setNahravam(false);
      if (vstup.current) vstup.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div
        className={`relative overflow-hidden rounded-xl border border-dashed border-border/60 bg-muted/20 ${vyska}`}
      >
        {hodnota ? (
          <img src={hodnota} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-xs text-muted-foreground">
            {popis}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          ref={vstup}
          type="file"
          accept={POVOLENE_TYPY.join(",")}
          className="hidden"
          onChange={(e) => vyber(e.target.files?.[0])}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={nahravam}
          onClick={() => vstup.current?.click()}
        >
          {nahravam ? (
            <Loader2 className="size-3.5 mr-1.5 animate-spin" />
          ) : (
            <ImagePlus className="size-3.5 mr-1.5" />
          )}
          {hodnota ? t("ui.vymenit") : t("ui.nahrat")}
        </Button>
        {hodnota && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onZmena("")}>
            <X className="size-3.5 mr-1.5" /> {t("ui.odobrat")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function StepIdentita({ form, setForm }: Props) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <Pole
        label={t("ui.verejny_nazov")}
        hint={t("ui.pod_tymto_ta_uvidia_kupujuci_moze_sa_lisit_o")}
        wide
      >
        <Input
          value={form.display_name}
          placeholder={t("ui.amfiteater_zvolen")}
          onChange={(e) => {
            const display_name = e.target.value;
            setForm((f) => ({
              ...f,
              display_name,
              // Adresu navrhneme z názvu, kým si ju organizátor sám neupravil.
              subdomain:
                f.subdomain === "" || f.subdomain === navrhSubdomeny(f.display_name)
                  ? navrhSubdomeny(display_name)
                  : f.subdomain,
            }));
          }}
        />
      </Pole>

      <Pole label={t("ui.logo")} hint={t("ui.stvorcove_vyjde_najlepsie_zobrazuje_sa_na_pr")}>
        <NahratObrazok
          hodnota={form.logo_url}
          onZmena={(logo_url) => setForm((f) => ({ ...f, logo_url }))}
          popis={t("ui.bez_loga")}
          vyska="h-32 w-32"
        />
      </Pole>

      <Pole
        label={t("ui.farba_na_vstupenkach")}
        hint={t("ui.pas_v_hlavicke_pdf_vstupenky_bez_nej_sa_pouz")}
      >
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={t("ui.farba_na_vstupenkach")}
            className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
            value={form.accent_color || "#F26419"}
            onChange={(e) => setForm((f) => ({ ...f, accent_color: e.target.value.toUpperCase() }))}
          />
          <span className="font-mono text-sm text-muted-foreground">
            {form.accent_color || t("ui.farba_eticketa")}
          </span>
          {form.accent_color ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setForm((f) => ({ ...f, accent_color: "" }))}
            >
              {t("ui.zrusit")}
            </Button>
          ) : null}
        </div>
      </Pole>

      <Pole label={t("ui.titulny_obrazok")} hint={t("ui.siroky_pas_v_hlavicke_profilu_nepovinny")}>
        <NahratObrazok
          hodnota={form.cover_url}
          onZmena={(cover_url) => setForm((f) => ({ ...f, cover_url }))}
          popis={t("ui.bez_titulneho_obrazka")}
          vyska="h-32 w-full"
        />
      </Pole>

      <Pole label={t("ui.mesto_3eab")} hint={t("ui.odkial_organizujes_pomaha_v_katalogu")}>
        <Input
          value={form.city}
          placeholder={t("ui.zvolen")}
          onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
        />
      </Pole>

      <Pole label={t("ui.web")}>
        <Input
          value={form.website}
          placeholder={t("ui.amfiteater_sk")}
          onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
        />
      </Pole>

      <Pole label={t("ui.kratky_popis")} hint={t("ui.dva_tri_riadky_o_tom_co_robis")} wide>
        <Textarea
          rows={4}
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
        />
      </Pole>
    </div>
  );
}

export function StepAdresa({ form, setForm }: Props) {
  const { t } = useI18n();
  const over = useServerFn(checkSubdomain);
  const adresa = form.subdomain.trim().toLowerCase();
  const chybaFormatu = adresa === "" ? null : chybaSubdomeny(adresa);

  // Tá istá kontrola, akú robí asistent v admine — vrátane toho, či adresa už
  // odpovedá naživo. Bez zástupného DNS záznamu a wildcard certifikátu sa
  // subdoména zapísať dá, ale neotvorí sa; nech to človek vie dopredu.
  const kontrola = useQuery({
    queryKey: ["subdomena-check", adresa],
    queryFn: () => over({ data: { subdomain: adresa } }),
    enabled: adresa !== "" && chybaFormatu === null,
    staleTime: 10_000,
  });

  const volna = kontrola.data?.volna === true;

  return (
    <div className="space-y-5">
      <Pole
        label={t("ui.adresa_profilu")}
        hint={t("ui.male_pismena_bez_diakritiky_cislice_a_spojov")}
      >
        <div className="flex items-center gap-0 rounded-xl border border-border/60 bg-muted/20 px-3 py-1">
          <span className="shrink-0 text-sm text-muted-foreground">{t("ui.eticketo_eu_o")}</span>
          <Input
            className="border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
            value={form.subdomain}
            placeholder={t("ui.amfiteater_zvolen_81de")}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                subdomain: e.target.value.toLowerCase().replace(/\s+/g, "-"),
              }))
            }
          />
          <span className="shrink-0 pl-2">
            {adresa === "" ? null : chybaFormatu ? (
              <X className="size-4 text-destructive" />
            ) : kontrola.isFetching ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : volna ? (
              <Check className="size-4 text-emerald-500" />
            ) : (
              <X className="size-4 text-destructive" />
            )}
          </span>
        </div>
      </Pole>

      {(chybaFormatu || kontrola.data?.chyba) && (
        <p className="text-sm text-destructive">{chybaFormatu ?? kontrola.data?.chyba}</p>
      )}

      <div className="rounded-xl border border-border/50 bg-muted/10 p-4 text-sm">
        <div className="flex items-center gap-2 font-medium">
          <Globe className="size-4 text-primary" /> {t("ui.jedna_adresa_dve_cesty")}
        </div>
        <p className="mt-2 text-muted-foreground">
          {t("ui.vsetky_tvoje_podujatia_na_jednej_stranke_kto")}{" "}
          <span className="font-mono text-foreground">
            {t("ui.eticketo_eu_o_x_0d98", { adresa: adresa || "tvoja-adresa" })}
          </span>
          {t("ui.ta_ista_hodnota_posluzi_aj_ako_vlastna_subdo")}{" "}
          <span className="font-mono text-foreground">
            {t("ui.x_eticketo_eu_cd5b", { adresa: adresa || "tvoja-adresa" })}
          </span>
          {t("ui.takze_odkazy_ktore_rozposles_dnes_ostanu_v_p")}
        </p>
        {volna && !kontrola.data?.https_ok && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("ui.subdomena_zatial_neodpoveda_chyba_k_nej_dns_")}{" "}
            <span className="font-mono">/o/{adresa}</span> {t("ui.funguje_bez_nich")}
          </p>
        )}
      </div>

      <div className="flex items-start justify-between gap-4 rounded-xl border border-border/50 p-4">
        <div>
          <div className="text-sm font-medium">{t("ui.zobrazovat_ma_v_katalogu_eticketo")}</div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("ui.ked_vypnes_podujatia_sa_budu_predavat_len_ce")}
          </p>
        </div>
        <Switch
          checked={form.listed_in_catalog}
          onCheckedChange={(v) => setForm((f) => ({ ...f, listed_in_catalog: v }))}
        />
      </div>
    </div>
  );
}

export function StepSiete({ form, setForm }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t("ui.odkazy_sa_zobrazia_na_tvojom_profile_a_v_pat")}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {LINK_PLATFORMS.map((p) => (
          <Pole key={p.key} label={p.label}>
            <Input
              value={form.links[p.key] ?? ""}
              placeholder={p.hint}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  links: { ...f.links, [p.key as LinkPlatform]: e.target.value },
                }))
              }
            />
          </Pole>
        ))}
      </div>
    </div>
  );
}

export function StepFirma({ form, setForm }: Props) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <Pole label={t("ui.obchodne_meno")} hint={t("ui.presne_ako_v_registri_ide_na_fakturu")} wide>
        <Input
          value={form.company_name}
          placeholder={t("ui.amfiteater_s_r_o")}
          onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
        />
      </Pole>
      <Pole label={t("ui.ico")}>
        <Input
          value={form.ico}
          inputMode="numeric"
          onChange={(e) => setForm((f) => ({ ...f, ico: e.target.value }))}
        />
      </Pole>
      <Pole label={t("ui.dic")}>
        <Input value={form.dic} onChange={(e) => setForm((f) => ({ ...f, dic: e.target.value }))} />
      </Pole>
      <Pole label={t("ui.fakturacna_adresa")} wide>
        <Input
          value={form.billing_address}
          placeholder={t("ui.namestie_1_960_01_zvolen")}
          onChange={(e) => setForm((f) => ({ ...f, billing_address: e.target.value }))}
        />
      </Pole>
      <Pole label={t("ui.telefon")} hint={t("ui.kontakt_pre_nas_aj_pre_kupujuceho_ked_nastan")}>
        <Input
          value={form.phone}
          placeholder="+421 900 000 000"
          onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
        />
      </Pole>
      <div className="space-y-3 sm:col-span-2">
        <div className="flex items-start justify-between gap-4 rounded-xl border border-border/50 p-4">
          <div>
            <div className="text-sm font-medium">{t("ui.som_platca_dph")}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("ui.rozhoduje_o_tom_ako_sa_pocita_cena_vstupenky")}
            </p>
          </div>
          <Switch
            checked={form.vat_payer}
            onCheckedChange={(v) => setForm((f) => ({ ...f, vat_payer: v }))}
          />
        </div>
        {form.vat_payer && (
          <Pole label={t("ui.ic_dph")}>
            <Input
              value={form.ic_dph}
              placeholder={t("ui.sk2020000000")}
              onChange={(e) => setForm((f) => ({ ...f, ic_dph: e.target.value }))}
            />
          </Pole>
        )}
      </div>
    </div>
  );
}

export function StepVyplaty({ form, setForm }: Props) {
  const { t } = useI18n();
  const iban = form.payout_iban.replace(/\s/g, "");
  const zlyIban = iban !== "" && !platnyIban(iban);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {t("ui.peniaze_od_kupujucich_prichadzaju_na_ucet_et")}
      </p>
      <Pole label={t("ui.iban_na_vyplatu_trzby")}>
        <div className="relative">
          <Landmark className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 font-mono"
            value={form.payout_iban}
            placeholder={t("ui.sk00_0000_0000_0000_0000_0000")}
            onChange={(e) => setForm((f) => ({ ...f, payout_iban: e.target.value }))}
            onBlur={() =>
              setForm((f) => ({
                ...f,
                payout_iban: f.payout_iban.trim() ? formatujIban(f.payout_iban) : "",
              }))
            }
          />
        </div>
      </Pole>
      {zlyIban && (
        <p className="text-sm text-destructive">
          {t("ui.toto_cislo_nepreslo_kontrolou_skontroluj_ci_")}
        </p>
      )}
      <Pole label={t("ui.ako_casto_chces_vyplatu")}>
        <Select
          value={form.payout_frequency || "per_event"}
          onValueChange={(v) =>
            setForm((f) => ({ ...f, payout_frequency: v as ProfileForm["payout_frequency"] }))
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="per_event">{t("ui.po_kazdom_podujati")}</SelectItem>
            <SelectItem value="monthly">{t("ui.raz_za_mesiac")}</SelectItem>
          </SelectContent>
        </Select>
      </Pole>
    </div>
  );
}

export function StepPodmienky({ form, setForm, uzOdklikane }: Props & { uzOdklikane: boolean }) {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <Pole
        label={t("ui.storno_podmienky")}
        hint={t("ui.kupujuci_to_musi_vidiet_pred_nakupom_zobrazi")}
      >
        <Textarea
          rows={5}
          value={form.cancellation_policy}
          placeholder={t("ui.vstupenku_je_mozne_vratit_najneskor_7_dni_pr")}
          onChange={(e) => setForm((f) => ({ ...f, cancellation_policy: e.target.value }))}
        />
      </Pole>
      <Pole
        label={t("ui.kontakt_na_reklamacie")}
        hint={t("ui.e_mail_alebo_telefon_kam_sa_kupujuci_obrati")}
      >
        <Input
          value={form.complaint_contact}
          placeholder="reklamacie@amfiteater.sk"
          onChange={(e) => setForm((f) => ({ ...f, complaint_contact: e.target.value }))}
        />
      </Pole>
      <label className="flex items-start gap-3 rounded-xl border border-border/50 p-4">
        <Checkbox
          className="mt-0.5"
          checked={form.accept_terms}
          disabled={uzOdklikane}
          onCheckedChange={(v) => setForm((f) => ({ ...f, accept_terms: v === true }))}
        />
        <span className="text-sm">
          {t("ui.suhlasim_s_podmienkami_pre_organizatorov_a_b")}
          {uzOdklikane && (
            <span className="block text-xs text-muted-foreground mt-1">
              {t("ui.suhlas_je_uz_zaznamenany")}
            </span>
          )}
        </span>
      </label>
    </div>
  );
}
