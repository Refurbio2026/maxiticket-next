// Karta „Práve na webe“ na prehľade adminu — obnovuje sa každých 15 s.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, MousePointerClick, ShoppingCart, CreditCard, Radio } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPritomnost } from "@/lib/pritomnost/pritomnost.functions";
import { useI18n } from "@/hooks/use-i18n";

export function PraveNaWebe() {
  const { t } = useI18n();
  const nacitaj = useServerFn(getPritomnost);
  const { data } = useQuery({
    queryKey: ["pritomnost"],
    queryFn: () => nacitaj(),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const dlazdice = [
    { ikona: Radio, nazov: t("ui.prave_na_webe"), hodnota: data?.spolu, zvyraznit: true },
    { ikona: Eye, nazov: t("ui.prezeraju_web"), hodnota: data?.prehliada },
    { ikona: MousePointerClick, nazov: t("ui.vyberaju_podujatie"), hodnota: data?.vyber },
    { ikona: ShoppingCart, nazov: t("ui.v_kosiku_so_sedadlami"), hodnota: data?.kosiky },
    {
      ikona: CreditCard,
      nazov: t("ui.v_pokladni_alebo_pri_platbe"),
      hodnota: (data?.pokladna ?? 0) + (data?.platby ?? 0),
    },
  ];
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          {t("ui.prave_na_webe")}
          <span className="text-xs font-normal text-muted-foreground">
            {t("ui.obnovuje_sa_kazdych_15_s")}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {dlazdice.map((d) => (
            <div
              key={d.nazov}
              className={`rounded-lg border p-3 ${d.zvyraznit ? "border-emerald-500/40 bg-emerald-500/5" : ""}`}
            >
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <d.ikona className="size-3.5" /> {d.nazov}
              </div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{d.hodnota ?? "–"}</div>
            </div>
          ))}
        </div>
        {(data?.podujatia.length ?? 0) > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted-foreground">
              {t("ui.prave_si_prezeraju")}
            </div>
            <ul className="space-y-1 text-sm">
              {data!.podujatia.map((p) => (
                <li key={p.cesta} className="flex items-center justify-between gap-3">
                  <a
                    href={p.cesta}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate hover:underline"
                  >
                    {p.nazov}
                  </a>
                  <span className="tabular-nums text-muted-foreground">{p.pocet}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(data?.podlaDomeny.length ?? 0) > 1 && (
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {data!.podlaDomeny.map((d) => (
              <span key={d.host} className="rounded-full border px-2 py-0.5">
                {d.host}: {d.pocet}
              </span>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
