// Organizátor si zapína automatickú propagáciu svojich podujatí so slabým
// predajom. Posiela ju platforma (pravidlo „Propagácia slabého predaja“) len
// odberateľom newslettera, ktorí kupovali v rovnakom meste alebo žánri.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Wand2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/hooks/use-i18n";
import { errorMessage } from "@/lib/error-message";
import { getAutoPropagacia, nastavAutoPropagaciu } from "@/lib/marketing-auto/automacie.functions";

export function AutoPropagacia({ organizerId }: { organizerId?: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(getAutoPropagacia);
  const nastav = useServerFn(nastavAutoPropagaciu);
  const q = useQuery({
    queryKey: ["auto-propagacia", organizerId ?? null],
    queryFn: () => nacitaj({ data: { organizer_id: organizerId } }),
  });
  const zmena = useMutation({
    mutationFn: (zapnute: boolean) => nastav({ data: { organizer_id: organizerId, zapnute } }),
    onSuccess: (_r, zapnute) => {
      toast.success(zapnute ? t("autoProp.zapnute") : t("autoProp.vypnute"));
      qc.invalidateQueries({ queryKey: ["auto-propagacia"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const d = q.data;

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-primary" /> {t("autoProp.nadpis")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-2xl">{t("autoProp.popis")}</p>
        </div>
        {q.isLoading ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : (
          <Switch
            checked={!!d?.zapnute}
            disabled={zmena.isPending}
            onCheckedChange={(v) => zmena.mutate(v)}
            aria-label={t("autoProp.nadpis")}
          />
        )}
      </div>
      {d && (
        <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground space-y-1">
          <div>{t("autoProp.odberatelia", { n: d.odberatelov })}</div>
          <div>{t("autoProp.odoslane", { n: d.odoslane30 })}</div>
          {!d.pravidloZapnute && (
            <div className="text-amber-700 dark:text-amber-400">
              {t("autoProp.platformaVypnuta")}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
