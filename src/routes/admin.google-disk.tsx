import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  HardDrive,
  Loader2,
  Search,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  nastavGoogleDisk,
  obsahGoogleDisku,
  odpojGoogleDisk,
  pripojGoogleDisk,
  stavGoogleDisku,
} from "@/lib/google-disk.functions";
import type { SuborDisku } from "@/lib/google-disk/disk";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/google-disk")({
  head: () => ({ meta: [{ title: "Google Disk · Admin" }] }),
  validateSearch: z.object({
    pripojene: z.string().optional(),
    chyba: z.string().max(300).optional(),
  }),
  component: GoogleDiskPage,
});

function velkost(b: number | null) {
  if (b == null) return "—";
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} kB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

function ikona(s: SuborDisku) {
  if (s.priecinok) return <Folder className="size-4 text-amber-500" />;
  if (/sheet|excel|csv/.test(s.mime))
    return <FileSpreadsheet className="size-4 text-emerald-600" />;
  return <FileText className="size-4 text-muted-foreground" />;
}

function GoogleDiskPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate({ from: "/admin/google-disk" });
  const search = Route.useSearch();
  const nacitajStav = useServerFn(stavGoogleDisku);
  const stav = useQuery({ queryKey: ["google-disk-stav"], queryFn: () => nacitajStav() });

  useEffect(() => {
    if (search.pripojene) toast.success(t("ui.google_disk_je_pripojeny"));
    if (search.chyba) toast.error(search.chyba);
    if (search.pripojene || search.chyba) {
      qc.invalidateQueries({ queryKey: ["google-disk-stav"] });
      navigate({ search: {}, replace: true });
    }
  }, [search.pripojene, search.chyba, navigate, qc, t]);

  const s = stav.data;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <HardDrive className="size-7" /> {t("ui.google_disk")}
        </h1>
        <p className="text-muted-foreground mt-1">
          {t("ui.zmluvy_a_exporty_eticketa_v_priecinku_eticke")}
        </p>
      </div>
      {stav.isLoading || !s ? (
        <Loader2 className="size-5 animate-spin" />
      ) : (
        <>
          <Pripojenie stav={s} />
          {s.pripojeny ? <Prehliadac /> : null}
        </>
      )}
    </div>
  );
}

function Pripojenie({ stav }: { stav: Awaited<ReturnType<typeof stavGoogleDisku>> }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const nastav = useServerFn(nastavGoogleDisk);
  const pripoj = useServerFn(pripojGoogleDisk);
  const odpoj = useServerFn(odpojGoogleDisk);

  const ulozenie = useMutation({
    mutationFn: () => nastav({ data: { clientId, clientSecret: clientSecret || undefined } }),
    onSuccess: () => {
      toast.success(t("ui.ulozene"));
      setClientSecret("");
      qc.invalidateQueries({ queryKey: ["google-disk-stav"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_ulozit")),
  });
  const pripojenie = useMutation({
    mutationFn: () => pripoj(),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  });
  const odpojenie = useMutation({
    mutationFn: () => odpoj(),
    onSuccess: () => {
      toast.success(t("ui.google_disk_je_odpojeny"));
      qc.invalidateQueries({ queryKey: ["google-disk-stav"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t("ui.pripojenie")}</h2>
          {stav.pripojeny ? (
            <p className="text-sm text-muted-foreground">
              {t("ui.pripojeny_ucet")}:{" "}
              <span className="font-medium text-foreground">{stav.ucet || "—"}</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("ui.google_disk_zatial_nie_je_pripojeny")}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {stav.pripojeny ? (
            <>
              <Badge>{t("ui.pripojene")}</Badge>
              <Button
                size="sm"
                variant="outline"
                disabled={odpojenie.isPending}
                onClick={() => {
                  if (confirm(t("ui.naozaj_odpojit_google_disk_subory_na_disku")))
                    odpojenie.mutate();
                }}
              >
                <Unplug className="mr-1 size-4" /> {t("ui.odpojit")}
              </Button>
            </>
          ) : (
            <Button
              disabled={!stav.klientNastaveny || pripojenie.isPending}
              onClick={() => pripojenie.mutate()}
            >
              {pripojenie.isPending ? (
                <Loader2 className="mr-1 size-4 animate-spin" />
              ) : (
                <HardDrive className="mr-1 size-4" />
              )}
              {t("ui.pripojit_google_disk")}
            </Button>
          )}
        </div>
      </div>

      {!stav.pripojeny ? (
        <div className="space-y-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">{t("ui.oauth_klient_google_cloud_navod")}</p>
          {stav.presmerovanie ? (
            <p className="text-sm">
              {t("ui.povolena_adresa_presmerovania")}:{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{stav.presmerovanie}</code>
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="gd-id">{t("ui.client_id")}</Label>
              <Input
                id="gd-id"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder={
                  stav.klientNastaveny
                    ? t("ui.ulozene_zadajte_len_pri_zmene")
                    : "…apps.googleusercontent.com"
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="gd-secret">{t("ui.client_secret")}</Label>
              <Input
                id="gd-secret"
                type="password"
                autoComplete="off"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder={stav.klientNastaveny ? "••••••••" : ""}
              />
            </div>
          </div>
          <Button
            variant="secondary"
            disabled={
              !clientId.trim() ||
              (!stav.klientNastaveny && !clientSecret.trim()) ||
              ulozenie.isPending
            }
            onClick={() => ulozenie.mutate()}
          >
            {t("ui.ulozit_oauth_klienta")}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function Prehliadac() {
  const { t } = useI18n();
  const [cesta, setCesta] = useState<Array<{ id: string | null; nazov: string }>>([
    { id: null, nazov: "eTicketo" },
  ]);
  const [hladaj, setHladaj] = useState("");
  const [hladanyText, setHladanyText] = useState("");
  const aktualny = cesta[cesta.length - 1];
  const nacitaj = useServerFn(obsahGoogleDisku);
  const q = useQuery({
    queryKey: ["google-disk-obsah", aktualny.id, hladanyText],
    queryFn: () => nacitaj({ data: { priecinok: aktualny.id, hladaj: hladanyText || undefined } }),
  });

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          {cesta.map((c, i) => (
            <span key={`${c.id}-${i}`} className="flex items-center gap-1">
              {i > 0 ? <ChevronRight className="size-3.5 text-muted-foreground" /> : null}
              <button
                type="button"
                className={
                  i === cesta.length - 1 ? "font-semibold" : "text-primary hover:underline"
                }
                onClick={() => {
                  setCesta(cesta.slice(0, i + 1));
                  setHladanyText("");
                  setHladaj("");
                }}
              >
                {c.nazov}
              </button>
            </span>
          ))}
        </nav>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setHladanyText(hladaj.trim());
          }}
        >
          <Input
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
            placeholder={t("ui.hladat_v_priecinku")}
            className="h-9 w-56"
          />
          <Button size="sm" variant="outline" type="submit" aria-label={t("ui.hladat")}>
            <Search className="size-4" />
          </Button>
        </form>
      </div>

      {q.isLoading ? (
        <Loader2 className="size-5 animate-spin" />
      ) : q.error ? (
        <p className="text-sm text-destructive">
          {q.error instanceof Error ? q.error.message : String(q.error)}
        </p>
      ) : !q.data?.polozky.length ? (
        <p className="text-sm text-muted-foreground">{t("ui.priecinok_je_prazdny")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-3 font-medium">{t("ui.nazov")}</th>
                <th className="py-2 pr-3 font-medium">{t("ui.upravene")}</th>
                <th className="py-2 pr-3 font-medium text-right">{t("ui.velkost")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {q.data.polozky.map((s) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="py-2 pr-3">
                    {s.priecinok ? (
                      <button
                        type="button"
                        className="flex items-center gap-2 text-left hover:underline"
                        onClick={() => {
                          setCesta([...cesta, { id: s.id, nazov: s.nazov }]);
                          setHladanyText("");
                          setHladaj("");
                        }}
                      >
                        {ikona(s)} {s.nazov}
                      </button>
                    ) : (
                      <span className="flex items-center gap-2">
                        {ikona(s)} {s.nazov}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                    {s.upravene ? new Date(s.upravene).toLocaleString("sk-SK") : "—"}
                  </td>
                  <td className="py-2 pr-3 text-right whitespace-nowrap text-muted-foreground">
                    {s.priecinok ? "" : velkost(s.velkost)}
                  </td>
                  <td className="py-2 text-right">
                    {s.odkaz ? (
                      <a
                        href={s.odkaz}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <ExternalLink className="size-3.5" /> {t("ui.otvorit")}
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
