// Detail účtu v Systém → Používatelia: údaje, nové heslo, blokovanie.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Ban,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  Unlock,
  Wand2,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { SEKCIE } from "@/lib/admin-sekcie";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  blokujPouzivatela,
  nastavAdminSekcie,
  nastavZamestnanca,
  zmazPouzivatela,
  detailPouzivatela,
  nastavHesloPouzivatela,
  type AppRole,
} from "@/lib/users.functions";
import { errorMessage } from "@/lib/error-message";
import { useI18n } from "@/hooks/use-i18n";

const ROLA: Record<AppRole, string> = {
  user: "Používateľ",
  organizer: "Organizátor",
  admin: "Admin",
};

const datum = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("sk-SK", {
        day: "numeric",
        month: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const eur = (n: number) => n.toLocaleString("sk-SK", { style: "currency", currency: "EUR" });

/** Náhodné heslo bez zameniteľných znakov (0/O, 1/l/I). */
function vygenerujHeslo(dlzka = 14): string {
  const znaky = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pole = new Uint32Array(dlzka);
  crypto.getRandomValues(pole);
  return Array.from(pole, (x) => znaky[x % znaky.length]).join("");
}

export function DetailUctu({
  userId,
  jaSom,
  onClose,
}: {
  userId: string | null;
  /** Id prihláseného admina — sám sebe heslo ani blokovanie nemení. */
  jaSom: string | undefined;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(detailPouzivatela);
  const heslo = useServerFn(nastavHesloPouzivatela);
  const blokuj = useServerFn(blokujPouzivatela);
  const ulozSekcie = useServerFn(nastavAdminSekcie);
  const ulozZamestnanca = useServerFn(nastavZamestnanca);
  const [pozicia, setPozicia] = useState<string | undefined>(undefined);
  const zmaz = useServerFn(zmazPouzivatela);
  const [vybraneSekcie, setVybraneSekcie] = useState<string[] | null | undefined>(undefined);
  const [potvrdenie, setPotvrdenie] = useState("");
  const q = useQuery({
    queryKey: ["admin-user-detail", userId],
    queryFn: () => nacitaj({ data: { user_id: userId! } }),
    enabled: !!userId,
  });
  const [noveHeslo, setNoveHeslo] = useState("");
  const [ukazat, setUkazat] = useState(false);

  const zmenaHesla = useMutation({
    mutationFn: () => heslo({ data: { user_id: userId!, heslo: noveHeslo } }),
    onSuccess: () => {
      toast.success(t("ui.heslo_zmenene_odovzdaj_ho_cloveku_bezpecnou_"));
      setNoveHeslo("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const blokovanie = useMutation({
    mutationFn: (blokovat: boolean) => blokuj({ data: { user_id: userId!, blokovat } }),
    onSuccess: (_r, blokovat) => {
      toast.success(blokovat ? t("ui.ucet_zablokovany") : t("ui.ucet_odblokovany"));
      qc.invalidateQueries({ queryKey: ["admin-user-detail", userId] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const zamestnanecMut = useMutation({
    mutationFn: (v: { zamestnanec: boolean; pozicia: string | null }) =>
      ulozZamestnanca({ data: { user_id: userId!, ...v } }),
    onSuccess: (_r, v) => {
      toast.success(
        v.zamestnanec ? t("ui.ucet_je_zamestnanec") : t("ui.znacka_zamestnanca_zrusena"),
      );
      setPozicia(undefined);
      qc.invalidateQueries({ queryKey: ["admin-user-detail", userId] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_ulozit")),
  });
  const sekcieMut = useMutation({
    mutationFn: (sekcie: string[] | null) => ulozSekcie({ data: { user_id: userId!, sekcie } }),
    onSuccess: () => {
      toast.success(t("ui.opravnenia_ulozene_prejavia_sa_najneskor_o_m"));
      setVybraneSekcie(undefined);
      qc.invalidateQueries({ queryKey: ["admin-user-detail", userId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const zmazanie = useMutation({
    mutationFn: () => zmaz({ data: { user_id: userId!, potvrdenie } }),
    onSuccess: () => {
      toast.success(t("ui.ucet_zmazany"));
      setPotvrdenie("");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const d = q.data;
  const ja = !!d && d.id === jaSom;
  const jeAdminUcet = !!d && d.roly.includes("admin");
  // Rozpracovaný výber, inak uložený stav (`null` = plný prístup).
  const sekcieTeraz = vybraneSekcie === undefined ? (d?.sekcie ?? null) : vybraneSekcie;

  return (
    <Dialog
      open={!!userId}
      onOpenChange={(o) => {
        if (!o) {
          setNoveHeslo("");
          setUkazat(false);
          setVybraneSekcie(undefined);
          setPotvrdenie("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{d?.meno || d?.email || t("ui.ucet")}</DialogTitle>
          <DialogDescription>{d?.meno ? d.email : t("ui.detail_uctu")}</DialogDescription>
        </DialogHeader>

        {q.isLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : q.isError ? (
          <p className="text-destructive text-sm">{errorMessage(q.error)}</p>
        ) : d ? (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap gap-1.5">
              {d.roly.map((r) => (
                <Badge key={r} variant="secondary">
                  {ROLA[r]}
                </Badge>
              ))}
              {d.mfa && (
                <Badge variant="outline" className="gap-1">
                  <ShieldCheck className="size-3" /> {t("ui.2fa")}
                </Badge>
              )}
              {d.blokovanyDo && <Badge variant="destructive">{t("ui.zablokovany_3075")}</Badge>}
              {!d.emailPotvrdeny && <Badge variant="outline">{t("ui.e_mail_nepotvrdeny")}</Badge>}
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-muted-foreground">{t("ui.telefon")}</dt>
              <dd>{d.telefon || "—"}</dd>
              <dt className="text-muted-foreground">{t("ui.zalozeny")}</dt>
              <dd>{datum(d.zalozeny)}</dd>
              <dt className="text-muted-foreground">{t("ui.posledne_prihlasenie")}</dt>
              <dd>{datum(d.poslednePrihlasenie)}</dd>
              <dt className="text-muted-foreground">{t("ui.nakupy")}</dt>
              <dd>
                {t("ui.x_zaplatenych_z_x_x", {
                  zaplatene: d.objednavky.zaplatene,
                  pocet: d.objednavky.pocet,
                  suma: eur(d.objednavky.suma),
                })}
              </dd>
              {d.podujatia > 0 && (
                <>
                  <dt className="text-muted-foreground">{t("ui.podujatia")}</dt>
                  <dd>{d.podujatia}</dd>
                </>
              )}
              {d.profil?.firma && (
                <>
                  <dt className="text-muted-foreground">{t("ui.firma")}</dt>
                  <dd>
                    {d.profil.firma}
                    {d.profil.ico ? t("ui.ico_x_6a45", { ico: d.profil.ico }) : ""}
                    {d.profil.dic ? t("ui.dic_x", { dic: d.profil.dic }) : ""}
                  </dd>
                </>
              )}
              {d.profil?.mesto && (
                <>
                  <dt className="text-muted-foreground">{t("ui.mesto_3eab")}</dt>
                  <dd>{d.profil.mesto}</dd>
                </>
              )}
              {d.profil?.web && (
                <>
                  <dt className="text-muted-foreground">{t("ui.web")}</dt>
                  <dd className="break-all">{d.profil.web}</dd>
                </>
              )}
              {d.profil?.subdomena && (
                <>
                  <dt className="text-muted-foreground">{t("ui.subdomena")}</dt>
                  <dd>{t("ui.x_eticketo_eu_1164", { subdomena: d.profil.subdomena })}</dd>
                </>
              )}
              {d.profil?.stavOrganizatora && (
                <>
                  <dt className="text-muted-foreground">{t("ui.stav_organizatora")}</dt>
                  <dd>{d.profil.stavOrganizatora}</dd>
                </>
              )}
              {d.profil?.provizia != null && (
                <>
                  <dt className="text-muted-foreground">{t("ui.provizia")}</dt>
                  <dd>{d.profil.provizia} %</dd>
                </>
              )}
              {d.profil?.iban && (
                <>
                  <dt className="text-muted-foreground">{t("ui.iban_vyplat")}</dt>
                  <dd>{d.profil.iban}</dd>
                </>
              )}
            </dl>

            {ja ? (
              <p className="rounded-lg bg-muted/50 p-3 text-muted-foreground">
                {t("ui.toto_je_tvoj_ucet_heslo_si_zmenis_v_moj_ucet")}
              </p>
            ) : (
              <>
                <section className="space-y-2 border-t border-border/50 pt-4">
                  <Label className="flex items-center gap-2">
                    <KeyRound className="size-4" /> {t("ui.nove_heslo")}
                  </Label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={ukazat ? "text" : "password"}
                        value={noveHeslo}
                        onChange={(e) => setNoveHeslo(e.target.value)}
                        placeholder={t("ui.aspon_8_znakov")}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                        onClick={() => setUkazat((x) => !x)}
                        aria-label={ukazat ? t("ui.skryt_heslo") : t("ui.ukazat_heslo")}
                      >
                        {ukazat ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setNoveHeslo(vygenerujHeslo());
                        setUkazat(true);
                      }}
                    >
                      <Wand2 className="size-4 mr-1" /> {t("ui.vygenerovat")}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      {t("ui.e_mail_sa_neposiela_heslo_odovzdaj_cloveku_s")}
                    </p>
                    <Button
                      size="sm"
                      disabled={noveHeslo.length < 8 || zmenaHesla.isPending}
                      onClick={() => {
                        if (confirm(t("ui.nastavit_nove_heslo_pre_x", { email: d.email })))
                          zmenaHesla.mutate();
                      }}
                    >
                      {zmenaHesla.isPending && <Loader2 className="size-4 mr-1 animate-spin" />}
                      {t("ui.nastavit_heslo")}
                    </Button>
                  </div>
                </section>

                <section className="space-y-2 border-t border-border/50 pt-4">
                  {d.blokovanyDo ? (
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-muted-foreground">
                        {t("ui.ucet_je_zablokovany_neprihlasi_sa_objednavky")}
                      </p>
                      <Button
                        variant="outline"
                        disabled={blokovanie.isPending}
                        onClick={() => blokovanie.mutate(false)}
                      >
                        <Unlock className="size-4 mr-1" /> {t("ui.odblokovat")}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-muted-foreground">
                        {t("ui.zablokovany_sa_neprihlasi_uz_otvorene_prihla")}
                      </p>
                      <Button
                        variant="destructive"
                        disabled={blokovanie.isPending}
                        onClick={() => {
                          if (confirm(t("ui.zablokovat_ucet_x", { email: d.email })))
                            blokovanie.mutate(true);
                        }}
                      >
                        <Ban className="size-4 mr-1" /> {t("ui.zablokovat")}
                      </Button>
                    </div>
                  )}
                </section>

                {jeAdminUcet && (
                  <section className="space-y-2 border-t border-border/50 pt-4">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox
                        checked={!!d.zamestnanec?.aktivny}
                        disabled={zamestnanecMut.isPending}
                        onCheckedChange={(v) =>
                          zamestnanecMut.mutate({
                            zamestnanec: !!v,
                            pozicia: pozicia ?? d.zamestnanec?.pozicia ?? null,
                          })
                        }
                      />
                      {t("ui.zamestnanec_eviduje_dochadzku")}
                    </label>
                    <p className="text-xs text-muted-foreground">
                      {t("ui.rola_admin_ostava_zamestnancovi_sa_raz_denne")}
                    </p>
                    {d.zamestnanec?.aktivny && (
                      <div className="flex gap-2">
                        <Input
                          className="h-8"
                          maxLength={80}
                          placeholder={t("ui.pozicia_napr_podpora_obchod")}
                          value={pozicia ?? d.zamestnanec.pozicia ?? ""}
                          onChange={(e) => setPozicia(e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pozicia === undefined || zamestnanecMut.isPending}
                          onClick={() =>
                            zamestnanecMut.mutate({ zamestnanec: true, pozicia: pozicia ?? null })
                          }
                        >
                          {t("ui.ulozit")}
                        </Button>
                      </div>
                    )}
                  </section>
                )}

                {jeAdminUcet && (
                  <section className="space-y-3 border-t border-border/50 pt-4">
                    <div className="flex items-center justify-between gap-3">
                      <Label className="flex items-center gap-2">
                        <ShieldCheck className="size-4" /> {t("ui.opravnenia_admina")}
                      </Label>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={sekcieTeraz === null}
                          onCheckedChange={(v) =>
                            setVybraneSekcie(v ? null : SEKCIE.map((x) => x.kluc))
                          }
                        />
                        {t("ui.plny_pristup")}
                      </label>
                    </div>
                    {sekcieTeraz !== null && (
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {SEKCIE.map((x) => (
                          <label key={x.kluc} className="flex items-start gap-2 text-sm">
                            <Checkbox
                              className="mt-0.5"
                              checked={sekcieTeraz.includes(x.kluc)}
                              onCheckedChange={(v) =>
                                setVybraneSekcie(
                                  v
                                    ? [...sekcieTeraz, x.kluc]
                                    : sekcieTeraz.filter((k) => k !== x.kluc),
                                )
                              }
                            />
                            {x.nazov}
                          </label>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs text-muted-foreground">
                        {t("ui.server_odmietne_akcie_mimo_vybranych_sekcii_")}
                      </p>
                      <Button
                        size="sm"
                        disabled={vybraneSekcie === undefined || sekcieMut.isPending}
                        onClick={() => sekcieMut.mutate(sekcieTeraz)}
                      >
                        {sekcieMut.isPending && <Loader2 className="size-4 mr-1 animate-spin" />}
                        {t("ui.ulozit_opravnenia")}
                      </Button>
                    </div>
                  </section>
                )}

                <section className="space-y-2 border-t border-destructive/30 pt-4">
                  <Label className="flex items-center gap-2 text-destructive">
                    <Trash2 className="size-4" /> {t("ui.zmazat_ucet")}
                  </Label>
                  {jeAdminUcet ? (
                    <p className="text-muted-foreground">
                      {t("ui.ucet_ma_rolu_admin_najprv_mu_ju_odober_potom")}
                    </p>
                  ) : d.brániZmazaniu.length ? (
                    <p className="text-muted-foreground">
                      {t("ui.zmazat_sa_neda_ucet_ma_organizatorske_data_x", {
                        join: d.brániZmazaniu.join(", "),
                      })}
                    </p>
                  ) : (
                    <>
                      <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                        <strong>{t("ui.nevratne")}</strong>{" "}
                        {t("ui.ucet_profil_a_roly_sa_natrvalo_zmazu_a_clove")}{" "}
                        <strong>{d.email}</strong>.
                      </p>
                      <div className="flex gap-2">
                        <Input
                          value={potvrdenie}
                          onChange={(e) => setPotvrdenie(e.target.value)}
                          placeholder={d.email}
                          autoComplete="off"
                        />
                        <Button
                          variant="destructive"
                          disabled={
                            potvrdenie.trim().toLowerCase() !== d.email.toLowerCase() ||
                            zmazanie.isPending
                          }
                          onClick={() => {
                            if (confirm(t("ui.naozaj_natrvalo_zmazat_ucet_x", { email: d.email })))
                              zmazanie.mutate();
                          }}
                        >
                          {zmazanie.isPending && <Loader2 className="size-4 mr-1 animate-spin" />}
                          {t("ui.zmazat_natrvalo")}
                        </Button>
                      </div>
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
