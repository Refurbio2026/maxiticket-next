import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarCheck, Clock, Download, Loader2, LogOut, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KLUC_DOCHADZKY, OknoOdchodu, useMojaDochadzka } from "@/components/admin/DochadzkaOkna";
import { useAdminSekcie } from "@/hooks/use-admin-sekcie";
import { useAuth } from "@/hooks/use-auth";
import { nastavZamestnanca } from "@/lib/users.functions";
import { smieDoSekcie } from "@/lib/admin-sekcie";
import { casBa, denBa, hodiny, popisHodin, type ZaznamDochadzky } from "@/lib/dochadzka";
import {
  mojaDochadzka,
  prehladDochadzky,
  upravZaznamDochadzky,
  zaznamenajPrichod,
  type RiadokPrehladu,
} from "@/lib/dochadzka.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/dochadzka")({
  head: () => ({ meta: [{ title: "Dochádzka · Admin" }] }),
  component: DochadzkaPage,
});

function datumSk(den: string) {
  const [y, m, d] = den.split("-");
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return dt.toLocaleDateString("sk-SK", {
    weekday: "short",
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  });
}

function nazovMesiaca(mesiac: string) {
  const [y, m] = mesiac.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("sk-SK", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function DochadzkaPage() {
  const { t } = useI18n();
  const { sekcie } = useAdminSekcie();
  const smiePrehlad = smieDoSekcie(sekcie, "system");
  const { data, isLoading } = useMojaDochadzka();
  const [mesiac, setMesiac] = useState(() => denBa().slice(0, 7));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("ui.dochadzka")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("ui.prichod_sa_zapisuje_pri_vstupe_do_administra")}
        </p>
      </div>

      {isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : data?.zamestnanec ? (
        <>
          <MojDen />
          <MojMesiac mesiac={mesiac} setMesiac={setMesiac} />
        </>
      ) : (
        <NieSomZamestnanec />
      )}

      {/* Zamestnanci medzi sebou dochádzku nevidia — prehľad len pre vedúceho. */}
      {smiePrehlad && data?.vidiVsetkych && (
        <PrehladZamestnancov mesiac={mesiac} setMesiac={setMesiac} />
      )}
    </div>
  );
}

function MojDen() {
  const { t } = useI18n();
  const { data } = useMojaDochadzka();
  const qc = useQueryClient();
  const prichod = useServerFn(zaznamenajPrichod);
  const [okno, setOkno] = useState(false);
  const zapis = useMutation({
    mutationFn: () => prichod(),
    onSuccess: () => {
      toast.success(t("ui.prichod_zaznamenany"));
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_zapisat")),
  });
  const d = data?.dnes;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm text-muted-foreground">
            {t("ui.dnes")} {data ? datumSk(data.den) : ""}
            {data?.pozicia ? ` · ${data.pozicia}` : ""}
          </div>
          <div className="flex flex-wrap gap-6 text-lg">
            <span>
              {t("ui.prichod")} <b>{casBa(d?.prichod_at) || "—"}</b>
            </span>
            <span>
              {t("ui.odchod")} <b>{casBa(d?.odchod_at) || "—"}</b>
            </span>
            <span className="text-muted-foreground">
              {popisHodin(hodiny(d?.prichod_at ?? null, d?.odchod_at ?? null))}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {!d?.prichod_at && (
            <Button onClick={() => zapis.mutate()} disabled={zapis.isPending}>
              {zapis.isPending ? (
                <Loader2 className="mr-1 size-4 animate-spin" />
              ) : (
                <Clock className="mr-1 size-4" />
              )}
              {t("ui.zaznamenat_prichod")}
            </Button>
          )}
          <Button variant="outline" onClick={() => setOkno(true)}>
            <LogOut className="mr-1 size-4" />
            {d?.odchod_at ? t("ui.upravit_suhrn_a_odchod") : t("ui.zaznamenat_odchod")}
          </Button>
        </div>
      </div>
      {d?.suhrn && (
        <p className="mt-3 whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">{d.suhrn}</p>
      )}
      <OknoOdchodu
        otvorene={okno}
        onOpenChange={setOkno}
        poUlozeni={() => undefined}
        tlacidlo="Uložiť odchod"
      />
    </Card>
  );
}

function VyberMesiaca({ mesiac, setMesiac }: { mesiac: string; setMesiac: (m: string) => void }) {
  return (
    <Input
      type="month"
      className="w-44"
      value={mesiac}
      onChange={(e) => e.target.value && setMesiac(e.target.value)}
    />
  );
}

function MojMesiac({ mesiac, setMesiac }: { mesiac: string; setMesiac: (m: string) => void }) {
  const { t } = useI18n();
  const nacitaj = useServerFn(mojaDochadzka);
  const { data } = useQuery({
    queryKey: [...KLUC_DOCHADZKY, mesiac],
    queryFn: () => nacitaj({ data: { mesiac } }),
  });
  const zaznamy = data?.mesiac ?? [];
  const spolu = zaznamy.reduce((s, z) => s + (hodiny(z.prichod_at, z.odchod_at) ?? 0), 0);
  return (
    <Card className="p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          {t("ui.moja_dochadzka_x", { mesiac: nazovMesiaca(mesiac) })}
        </h2>
        <VyberMesiaca mesiac={mesiac} setMesiac={setMesiac} />
      </div>
      <TabulkaZaznamov zaznamy={zaznamy} />
      <p className="text-sm text-muted-foreground">
        {t("ui.spolu")} <b>{zaznamy.length}</b> {t("ui.dni")} <b>{popisHodin(spolu)}</b>
      </p>
    </Card>
  );
}

function TabulkaZaznamov({
  zaznamy,
  sMenom,
  onUprav,
}: {
  zaznamy: (ZaznamDochadzky & { meno?: string })[];
  sMenom?: boolean;
  onUprav?: (z: RiadokPrehladu) => void;
}) {
  const { t } = useI18n();
  if (!zaznamy.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("ui.za_tento_mesiac_nie_su_ziadne_zaznamy")}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr className="border-b">
            <th className="py-2 pr-3 font-medium">{t("ui.den")}</th>
            {sMenom && <th className="py-2 pr-3 font-medium">{t("ui.zamestnanec")}</th>}
            <th className="py-2 pr-3 font-medium">{t("ui.prichod_29d1")}</th>
            <th className="py-2 pr-3 font-medium">{t("ui.odchod_8efc")}</th>
            <th className="py-2 pr-3 font-medium">{t("ui.odpracovane")}</th>
            <th className="py-2 pr-3 font-medium">{t("ui.suhrn_prace")}</th>
            {onUprav && <th className="py-2" />}
          </tr>
        </thead>
        <tbody>
          {zaznamy.map((z) => (
            <tr key={z.id} className="border-b align-top last:border-0">
              <td className="py-2 pr-3 whitespace-nowrap">{datumSk(z.den)}</td>
              {sMenom && <td className="py-2 pr-3 whitespace-nowrap">{z.meno}</td>}
              <td className="py-2 pr-3">{casBa(z.prichod_at) || "—"}</td>
              <td className="py-2 pr-3">{casBa(z.odchod_at) || "—"}</td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {popisHodin(hodiny(z.prichod_at, z.odchod_at))}
              </td>
              <td className="py-2 pr-3 min-w-64">
                <div className="whitespace-pre-wrap">{z.suhrn || "—"}</div>
                {(z.fotkyUrl ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(z.fotkyUrl ?? []).map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer">
                        <img
                          src={u}
                          alt=""
                          loading="lazy"
                          className="size-14 rounded-md object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
                {(z.poznamka || z.upravil) && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    {z.upravil ? t("ui.upravil_admin") : ""}
                    {z.poznamka}
                  </div>
                )}
              </td>
              {onUprav && (
                <td className="py-2 text-right">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onUprav(z as RiadokPrehladu)}
                    aria-label={t("ui.upravit_zaznam")}
                  >
                    <Pencil className="size-4" />
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Uprava = {
  user_id: string;
  den: string;
  prichod: string;
  odchod: string;
  suhrn: string;
  poznamka: string;
  novy: boolean;
};

function PrehladZamestnancov({
  mesiac,
  setMesiac,
}: {
  mesiac: string;
  setMesiac: (m: string) => void;
}) {
  const { t } = useI18n();
  const nacitaj = useServerFn(prehladDochadzky);
  const uloz = useServerFn(upravZaznamDochadzky);
  const qc = useQueryClient();
  const [kto, setKto] = useState("");
  const [denFilter, setDenFilter] = useState("");
  const [uprava, setUprava] = useState<Uprava | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["dochadzka-prehlad", mesiac],
    queryFn: () => nacitaj({ data: { mesiac } }),
  });
  const zaznamy = useMemo(
    () =>
      (data?.zaznamy ?? []).filter(
        (z) => (!kto || z.user_id === kto) && (!denFilter || z.den === denFilter),
      ),
    [data, kto, denFilter],
  );
  const suctyPodlaLudi = useMemo(() => {
    const m = new Map<string, { user_id: string; meno: string; dni: number; hodiny: number }>();
    for (const z of data?.zaznamy ?? []) {
      const r = m.get(z.user_id) ?? { user_id: z.user_id, meno: z.meno, dni: 0, hodiny: 0 };
      r.dni += 1;
      r.hodiny += hodiny(z.prichod_at, z.odchod_at) ?? 0;
      m.set(z.user_id, r);
    }
    return [...m.values()].sort((a, b) => a.meno.localeCompare(b.meno, "sk"));
  }, [data]);

  const ulozit = useMutation({
    mutationFn: (u: Uprava & { zmazat?: boolean }) =>
      uloz({
        data: {
          user_id: u.user_id,
          den: u.den,
          prichod: u.prichod || null,
          odchod: u.odchod || null,
          suhrn: u.suhrn || null,
          poznamka: u.poznamka || null,
          zmazat: u.zmazat,
        },
      }),
    onSuccess: () => {
      toast.success(t("ui.ulozene"));
      setUprava(null);
      qc.invalidateQueries({ queryKey: ["dochadzka-prehlad"] });
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_ulozit")),
  });

  const exportCsv = () => {
    const riadky = [
      ["Deň", "Zamestnanec", "Príchod", "Odchod", "Hodiny", "Súhrn práce", "Poznámka"],
      ...zaznamy
        .slice()
        .sort((a, b) => a.den.localeCompare(b.den) || a.meno.localeCompare(b.meno, "sk"))
        .map((z) => [
          z.den,
          z.meno,
          casBa(z.prichod_at),
          casBa(z.odchod_at),
          String(hodiny(z.prichod_at, z.odchod_at) ?? "").replace(".", ","),
          z.suhrn ?? "",
          z.poznamka ?? "",
        ]),
    ];
    const csv = riadky
      .map((r) => r.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dochadzka-${mesiac}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold flex items-center gap-2">
          <CalendarCheck className="size-5" />{" "}
          {t("ui.prehlad_zamestnancov_x", { mesiac: nazovMesiaca(mesiac) })}
        </h2>
        <div className="flex flex-wrap gap-2">
          <VyberMesiaca mesiac={mesiac} setMesiac={setMesiac} />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={kto}
            onChange={(e) => setKto(e.target.value)}
          >
            <option value="">{t("ui.vsetci_zamestnanci")}</option>
            {(data?.zamestnanci ?? []).map((z) => (
              <option key={z.user_id} value={z.user_id}>
                {z.meno}
                {z.aktivny ? "" : t("ui.neaktivny")}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label={t("ui.den")}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={denFilter}
            min={`${mesiac}-01`}
            max={`${mesiac}-31`}
            onChange={(e) => setDenFilter(e.target.value)}
          />
          {(kto || denFilter) && (
            <Button
              variant="ghost"
              onClick={() => {
                setKto("");
                setDenFilter("");
              }}
            >
              {t("ui.zrusit_filter")}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() =>
              setUprava({
                user_id: kto || data?.zamestnanci[0]?.user_id || "",
                den: denBa(),
                prichod: "",
                odchod: "",
                suhrn: "",
                poznamka: "",
                novy: true,
              })
            }
            disabled={!data?.zamestnanci.length}
          >
            {t("ui.doplnit_den")}
          </Button>
          <Button variant="outline" onClick={exportCsv} disabled={!zaznamy.length}>
            <Download className="mr-1 size-4" /> {t("ui.csv")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : !data?.zamestnanci.length ? (
        <p className="text-sm text-muted-foreground">
          {t("ui.zatial_nikto_nie_je_oznaceny_ako_zamestnanec")}
        </p>
      ) : (
        <>
          {suctyPodlaLudi.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {suctyPodlaLudi.map((s) => (
                <button
                  type="button"
                  key={s.user_id}
                  onClick={() => setKto(kto === s.user_id ? "" : s.user_id)}
                  className={`rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/40 ${kto === s.user_id ? "border-primary bg-primary/5" : ""}`}
                >
                  <div className="font-medium">{s.meno}</div>
                  <div className="text-muted-foreground">
                    {t("ui.x_dni_x", { dni: s.dni, hodiny: popisHodin(s.hodiny) })}
                  </div>
                </button>
              ))}
            </div>
          )}
          <TabulkaZaznamov
            zaznamy={zaznamy}
            sMenom
            onUprav={(z) =>
              setUprava({
                user_id: z.user_id,
                den: z.den,
                prichod: casBa(z.prichod_at),
                odchod: casBa(z.odchod_at),
                suhrn: z.suhrn ?? "",
                poznamka: z.poznamka ?? "",
                novy: false,
              })
            }
          />
        </>
      )}

      <Dialog open={!!uprava} onOpenChange={(o) => !o && setUprava(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{uprava?.novy ? t("ui.doplnit_den") : t("ui.upravit_zaznam")}</DialogTitle>
          </DialogHeader>
          {uprava && (
            <div className="grid gap-3">
              {uprava.novy && (
                <div className="grid gap-1.5">
                  <Label>{t("ui.zamestnanec")}</Label>
                  <select
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                    value={uprava.user_id}
                    onChange={(e) => setUprava({ ...uprava, user_id: e.target.value })}
                  >
                    {(data?.zamestnanci ?? []).map((z) => (
                      <option key={z.user_id} value={z.user_id}>
                        {z.meno}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-1.5">
                  <Label>{t("ui.den")}</Label>
                  <Input
                    type="date"
                    value={uprava.den}
                    disabled={!uprava.novy}
                    onChange={(e) => setUprava({ ...uprava, den: e.target.value })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>{t("ui.prichod_29d1")}</Label>
                  <Input
                    type="time"
                    value={uprava.prichod}
                    onChange={(e) => setUprava({ ...uprava, prichod: e.target.value })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>{t("ui.odchod_8efc")}</Label>
                  <Input
                    type="time"
                    value={uprava.odchod}
                    onChange={(e) => setUprava({ ...uprava, odchod: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>{t("ui.suhrn_prace")}</Label>
                <Textarea
                  rows={4}
                  maxLength={4000}
                  value={uprava.suhrn}
                  onChange={(e) => setUprava({ ...uprava, suhrn: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("ui.poznamka_k_uprave")}</Label>
                <Input
                  maxLength={500}
                  placeholder={t("ui.napr_zabudol_sa_odhlasit_doplnene_podla_e_ma")}
                  value={uprava.poznamka}
                  onChange={(e) => setUprava({ ...uprava, poznamka: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            {uprava && !uprava.novy && (
              <Button
                variant="ghost"
                className="text-destructive"
                disabled={ulozit.isPending}
                onClick={() => {
                  if (confirm(t("ui.zmazat_tento_zaznam_dochadzky")))
                    ulozit.mutate({ ...uprava, zmazat: true });
                }}
              >
                {t("ui.zmazat")}
              </Button>
            )}
            <Button
              disabled={!uprava?.user_id || ulozit.isPending}
              onClick={() => uprava && ulozit.mutate(uprava)}
            >
              {ulozit.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
              {t("ui.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function NieSomZamestnanec() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const nastav = useServerFn(nastavZamestnanca);
  const zapni = useMutation({
    mutationFn: () => nastav({ data: { user_id: user!.id, zamestnanec: true } }),
    onSuccess: () => {
      toast.success(t("ui.odteraz_si_zapisujes_dochadzku"));
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
      qc.invalidateQueries({ queryKey: ["dochadzka-prehlad"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa")),
  });
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
      <p className="text-sm text-muted-foreground">
        {t("ui.tvoj_ucet_este_nie_je_zamestnanec_dochadzku_")}
      </p>
      <Button onClick={() => zapni.mutate()} disabled={!user || zapni.isPending}>
        {zapni.isPending ? (
          <Loader2 className="mr-1 size-4 animate-spin" />
        ) : (
          <Clock className="mr-1 size-4" />
        )}
        {t("ui.zapisovat_si_dochadzku")}
      </Button>
    </Card>
  );
}
