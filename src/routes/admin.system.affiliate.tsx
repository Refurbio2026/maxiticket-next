// Affiliate partneri — len prehľad. Kľúče sa zadávajú do /opt/maxiticket/.env
// (nie v admine), sync beží z cronu (scripts/sync-external).
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, CheckCircle2, CircleDashed, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getAffiliatePrehlad, type AffiliateProviderStav } from "@/lib/affiliate-admin.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/system/affiliate")({
  head: () => ({ meta: [{ title: "Affiliate partneri · Admin · eticketo.eu" }] }),
  component: AffiliatePage,
});

const DRUH: Record<AffiliateProviderStav["kind"], string> = {
  events: "podujatia",
  experiences: "zážitky",
  links: "len odkaz",
};

function cas(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" });
}

function Beh({ b }: { b: AffiliateProviderStav["poslednyBeh"] }) {
  const { t } = useI18n();
  if (!b) return <span className="text-muted-foreground">{t("ui.nebezal")}</span>;
  const s = (b.stats ?? {}) as Record<string, number>;
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1.5">
        {b.status === "ok" ? (
          <CheckCircle2 className="size-3.5 text-emerald-500" />
        ) : (
          <AlertCircle className="size-3.5 text-destructive" />
        )}
        {cas(b.finished_at ?? b.started_at)}
      </div>
      {b.status === "ok" ? (
        <div className="text-xs text-muted-foreground">
          {t("ui.nacitane_x_nove_x_aktual_x_preskoc_x", {
            p1: s.nacitane ?? 0,
            p3: s.nove ?? 0,
            p5: s.aktualizovane ?? 0,
            p7: s.preskocene ?? 0,
          })}
        </div>
      ) : (
        <div className="text-xs text-destructive break-all">{b.error}</div>
      )}
    </div>
  );
}

function AffiliatePage() {
  const { t } = useI18n();
  const nacitaj = useServerFn(getAffiliatePrehlad);
  const q = useQuery({
    queryKey: ["affiliate-prehlad"],
    queryFn: () => nacitaj({ data: undefined as never }),
  });

  if (q.isLoading) {
    return (
      <div className="p-8 flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {t("ui.nacitavam")}
      </div>
    );
  }
  if (q.error || !q.data) {
    return <div className="p-8 text-destructive">{String(q.error ?? "Chyba")}</div>;
  }
  const d = q.data;

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold">{t("ui.affiliate_partneri")}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("ui.zahranicne_podujatia_zahranicie_a_zazitky_za")} <code>/opt/maxiticket/.env</code>
          {t("ui.sync_bezi_z_cronu_kazdych_6_hodin")}
        </p>
      </div>

      <Card className="p-4 flex flex-wrap gap-6 text-sm">
        <div>
          {t("ui.sekcia_na_webe")}{" "}
          {d.sekciaZapnuta ? (
            <Badge className="bg-emerald-600">{t("ui.zapnuta")}</Badge>
          ) : (
            <Badge variant="secondary">{t("ui.vypnuta_external_events_enabled")}</Badge>
          )}
        </div>
        <div>
          {t("ui.priorita_pri_duplicitach")}{" "}
          <span className="font-mono text-xs">{d.priorita.join(" → ") || "—"}</span>
        </div>
      </Card>

      {d.chybyKonfiguracie.length > 0 && (
        <Card className="p-4 border-destructive/50 text-sm space-y-1">
          <div className="font-medium flex items-center gap-1.5">
            <AlertCircle className="size-4 text-destructive" /> {t("ui.chyby_v_konfiguracii")}
          </div>
          {d.chybyKonfiguracie.map((c) => (
            <div key={c} className="text-muted-foreground">
              {c}
            </div>
          ))}
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground border-b">
            <tr>
              <th className="p-3">{t("ui.provider")}</th>
              <th className="p-3">{t("ui.druh")}</th>
              <th className="p-3">{t("ui.odkazy")}</th>
              <th className="p-3">{t("ui.import")}</th>
              <th className="p-3 text-right">{t("ui.zaznamov")}</th>
              <th className="p-3 text-right">{t("ui.kliky_7_d")}</th>
              <th className="p-3 text-right">{t("ui.kliky_30_d")}</th>
              <th className="p-3">{t("ui.posledny_sync")}</th>
            </tr>
          </thead>
          <tbody>
            {d.provideri.map((p) => (
              <tr key={p.id} className="border-b last:border-0 align-top">
                <td className="p-3">
                  <div className="font-medium">{p.label}</div>
                  <div className="font-mono text-xs text-muted-foreground">{p.id}</div>
                </td>
                <td className="p-3">{DRUH[p.kind]}</td>
                <td className="p-3">
                  {p.zapnuty ? (
                    <CheckCircle2 className="size-4 text-emerald-500" />
                  ) : (
                    <CircleDashed className="size-4 text-muted-foreground" />
                  )}
                </td>
                <td className="p-3">
                  {p.kind === "links" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : p.importuje ? (
                    <CheckCircle2 className="size-4 text-emerald-500" />
                  ) : (
                    <CircleDashed className="size-4 text-muted-foreground" />
                  )}
                </td>
                <td className="p-3 text-right tabular-nums">{p.zaznamov}</td>
                <td className="p-3 text-right tabular-nums">{p.kliky7}</td>
                <td className="p-3 text-right tabular-nums">{p.kliky30}</td>
                <td className="p-3">
                  {p.kind === "links" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Beh b={p.poslednyBeh} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-muted-foreground">
        {t("ui.prazdny_kruzok_provider_nema_vyplnene_pristu")} <code>AWIN_MERCHANTS</code>.
      </p>
    </div>
  );
}
