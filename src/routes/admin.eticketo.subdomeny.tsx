import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Globe, Loader2, Pencil, Plus, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import {
  checkSubdomain,
  listSubdomeny,
  setOrganizerSubdomain,
  type RiadokSubdomeny,
  type StavSubdomeny,
} from "@/lib/organizers.functions";
import { chybaSubdomeny, navrhSubdomeny } from "@/lib/subdomena";

export const Route = createFileRoute("/admin/eticketo/subdomeny")({
  head: () => ({ meta: [{ title: "Subdomény organizátorov" }] }),
  component: SubdomenyPage,
});

type Filter = "vsetci" | "s" | "bez";

function SubdomenyPage() {
  const { t } = useI18n();
  const nacitaj = useServerFn(listSubdomeny);
  const zoznam = useQuery({ queryKey: ["admin-subdomeny"], queryFn: () => nacitaj() });
  const [hladaj, setHladaj] = useState("");
  const [filter, setFilter] = useState<Filter>("vsetci");

  const riadky = zoznam.data ?? [];
  const sPoctom = riadky.filter((r) => r.subdomena).length;
  const viditelne = useMemo(() => {
    const q = hladaj.trim().toLowerCase();
    return riadky.filter((r) => {
      if (filter === "s" && !r.subdomena) return false;
      if (filter === "bez" && r.subdomena) return false;
      if (!q) return true;
      return [r.nazov, r.email, r.subdomena].some((x) => x?.toLowerCase().includes(q));
    });
  }, [riadky, hladaj, filter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          <Globe className="size-6 text-primary" /> {t("ui.sub_nadpis")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("ui.sub_popis")}</p>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:max-w-xl">
        <Pocet nazov={t("ui.sub_organizatorov")} hodnota={riadky.length} />
        <Pocet nazov={t("ui.sub_so_subdomenou")} hodnota={sPoctom} />
        <Pocet nazov={t("ui.sub_bez_subdomeny")} hodnota={riadky.length - sPoctom} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={hladaj}
            onChange={(e) => setHladaj(e.target.value)}
            placeholder={t("ui.sub_hladat")}
            className="pl-9"
          />
        </div>
        {(["vsetci", "s", "bez"] as const).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
          >
            {f === "vsetci"
              ? t("ui.sub_vsetci")
              : f === "s"
                ? t("ui.sub_so_subdomenou")
                : t("ui.sub_bez_subdomeny")}
          </Button>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        {zoznam.isPending ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("ui.sub_nacitavam")}
          </div>
        ) : zoznam.isError ? (
          <p className="p-6 text-sm text-destructive">{String(zoznam.error.message)}</p>
        ) : viditelne.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{t("ui.sub_nic")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t("ui.sub_organizator")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("ui.sub_subdomena")}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t("ui.sub_podujati")}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {viditelne.map((r) => (
                  <Riadok key={r.id} r={r} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Pocet({ nazov, hodnota }: { nazov: string; hodnota: number }) {
  return (
    <Card className="p-3">
      <div className="text-xs text-muted-foreground">{nazov}</div>
      <div className="font-display text-2xl font-bold tabular-nums">{hodnota}</div>
    </Card>
  );
}

function Riadok({ r }: { r: RiadokSubdomeny }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const over = useServerFn(checkSubdomain);
  const uloz = useServerFn(setOrganizerSubdomain);
  const [uprava, setUprava] = useState(false);
  const [hodnota, setHodnota] = useState("");
  const [stav, setStav] = useState<StavSubdomeny | null>(null);

  const zacni = () => {
    setHodnota(r.subdomena ?? navrhSubdomeny(r.nazov));
    setStav(null);
    setUprava(true);
  };

  const kontrola = useMutation({
    mutationFn: (s: string) => over({ data: { subdomain: s, okrem_id: r.id } }),
    onSuccess: setStav,
    onError: (e: Error) => toast.error(e.message),
  });

  const ulozenie = useMutation({
    mutationFn: (s: string) => uloz({ data: { id: r.id, subdomain: s } }),
    onSuccess: () => {
      toast.success(t("ui.sub_ulozene"));
      setUprava(false);
      void qc.invalidateQueries({ queryKey: ["admin-subdomeny"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cista = hodnota.trim().toLowerCase();
  const chyba = cista ? chybaSubdomeny(cista) : null;

  return (
    <tr className="border-b border-border/60 last:border-0 align-top">
      <td className="px-4 py-3">
        <div className="font-medium">{r.nazov}</div>
        {r.email && <div className="text-xs text-muted-foreground">{r.email}</div>}
        {r.stav && r.stav !== "approved" && (
          <Badge variant="outline" className="mt-1 text-[10px]">
            {r.stav}
          </Badge>
        )}
      </td>
      <td className="px-4 py-3">
        {uprava ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Input
                autoFocus
                value={hodnota}
                onChange={(e) => {
                  setHodnota(e.target.value);
                  setStav(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && cista && !chyba) kontrola.mutate(cista);
                  if (e.key === "Escape") setUprava(false);
                }}
                className="h-8 w-48 font-mono text-[13px]"
              />
              <span className="whitespace-nowrap text-xs text-muted-foreground">.eticketo.eu</span>
            </div>
            {chyba ? (
              <p className="text-xs text-destructive">{chyba}</p>
            ) : stav ? (
              <p
                className={`text-xs ${stav.volna ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}
              >
                {stav.hlaska}
              </p>
            ) : null}
          </div>
        ) : r.subdomena ? (
          <a
            href={`https://${r.subdomena}.eticketo.eu`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[13px] text-primary hover:underline"
          >
            {r.subdomena}.eticketo.eu <ExternalLink className="size-3" />
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">{t("ui.sub_nema")}</span>
        )}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{r.podujati}</td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1.5">
          {uprava ? (
            <>
              {stav?.volna && stav.subdomena === cista ? (
                <Button
                  size="sm"
                  onClick={() => ulozenie.mutate(cista)}
                  disabled={ulozenie.isPending}
                >
                  {ulozenie.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                  {t("ui.sub_ulozit")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => kontrola.mutate(cista)}
                  disabled={!cista || !!chyba || kontrola.isPending}
                >
                  {kontrola.isPending && <Loader2 className="size-4 animate-spin" />}
                  {t("ui.sub_overit")}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setUprava(false)}
                aria-label={t("ui.zavriet")}
              >
                <X className="size-4" />
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant={r.subdomena ? "outline" : "default"} onClick={zacni}>
                {r.subdomena ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
                {r.subdomena ? t("ui.sub_zmenit") : t("ui.sub_vytvorit")}
              </Button>
              <Button size="sm" variant="ghost" asChild>
                <Link to="/admin/eticketo/organizers">{t("ui.sub_profil")}</Link>
              </Button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
