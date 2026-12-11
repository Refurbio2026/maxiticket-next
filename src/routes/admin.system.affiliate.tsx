// Affiliate partneri — len prehľad. Kľúče sa zadávajú do /opt/maxiticket/.env
// (nie v admine), sync beží z cronu (scripts/sync-external).
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, CheckCircle2, CircleDashed, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getAffiliatePrehlad, type AffiliateProviderStav } from "@/lib/affiliate-admin.functions";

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
  if (!b) return <span className="text-muted-foreground">nebežal</span>;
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
          načítané {s.nacitane ?? 0} · nové {s.nove ?? 0} · aktual. {s.aktualizovane ?? 0} ·
          preskoč. {s.preskocene ?? 0}
        </div>
      ) : (
        <div className="text-xs text-destructive break-all">{b.error}</div>
      )}
    </div>
  );
}

function AffiliatePage() {
  const nacitaj = useServerFn(getAffiliatePrehlad);
  const q = useQuery({
    queryKey: ["affiliate-prehlad"],
    queryFn: () => nacitaj({ data: undefined as never }),
  });

  if (q.isLoading) {
    return (
      <div className="p-8 flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Načítavam…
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
        <h1 className="text-2xl font-bold">Affiliate partneri</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Zahraničné podujatia (/zahranicie) a zážitky (/zazitky) od partnerov. Len prehľad —
          prístupy sa zadávajú do <code>/opt/maxiticket/.env</code>, sync beží z cronu každých 6
          hodín.
        </p>
      </div>

      <Card className="p-4 flex flex-wrap gap-6 text-sm">
        <div>
          Sekcia na webe:{" "}
          {d.sekciaZapnuta ? (
            <Badge className="bg-emerald-600">zapnutá</Badge>
          ) : (
            <Badge variant="secondary">vypnutá (EXTERNAL_EVENTS_ENABLED)</Badge>
          )}
        </div>
        <div>
          Priorita pri duplicitách:{" "}
          <span className="font-mono text-xs">{d.priorita.join(" → ") || "—"}</span>
        </div>
      </Card>

      {d.chybyKonfiguracie.length > 0 && (
        <Card className="p-4 border-destructive/50 text-sm space-y-1">
          <div className="font-medium flex items-center gap-1.5">
            <AlertCircle className="size-4 text-destructive" /> Chyby v konfigurácii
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
              <th className="p-3">Provider</th>
              <th className="p-3">Druh</th>
              <th className="p-3">Odkazy</th>
              <th className="p-3">Import</th>
              <th className="p-3 text-right">Záznamov</th>
              <th className="p-3 text-right">Kliky 7 d</th>
              <th className="p-3 text-right">Kliky 30 d</th>
              <th className="p-3">Posledný sync</th>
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
        Prázdny krúžok = provider nemá vyplnené prístupy a na webe sa neukazuje. AWIN merchanti sa
        pridávajú cez <code>AWIN_MERCHANTS</code>.
      </p>
    </div>
  );
}
