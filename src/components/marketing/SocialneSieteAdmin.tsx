// Profily eticketo.eu na sociálnych sieťach — úprava v admine.
// Zobrazujú sa v pätke webu; pri prechode z MaxiTicketu sa menia tu.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/error-message";
import { SIETE, type Siet } from "@/lib/socialne-siete";
import { ulozSocialneSiete, verejneSocialneSiete } from "@/lib/socialne-siete.functions";
import { useI18n } from "@/hooks/use-i18n";

export function SocialneSieteAdmin() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(verejneSocialneSiete);
  const uloz = useServerFn(ulozSocialneSiete);
  const { data } = useQuery({ queryKey: ["socialne-siete"], queryFn: () => nacitaj() });
  const [f, setF] = useState<Record<string, string>>({});
  const [uklada, setUklada] = useState(false);

  useEffect(() => {
    if (data) setF({ ...data });
  }, [data]);

  const odosli = async () => {
    setUklada(true);
    try {
      await uloz({ data: f });
      toast.success(t("ui.profily_ulozene_v_patke_webu_su_hned"));
      qc.invalidateQueries({ queryKey: ["socialne-siete"] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUklada(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5 bg-card/60 border-border/50">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-1">
        <Share2 className="size-3.5" /> {t("ui.profily_eticketo_eu_na_socialnych_sietach")}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {t("ui.odkazy_sa_zobrazia_ako_ikony_v_patke_celeho_")}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(Object.keys(SIETE) as Siet[]).map((k) => (
          <div key={k}>
            <Label className="text-xs">{SIETE[k].nazov}</Label>
            <Input
              inputMode="url"
              value={f[k] ?? ""}
              onChange={(e) => setF({ ...f, [k]: e.target.value })}
              placeholder={t("ui.https_x", { p0: SIETE[k].domeny[0] })}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={odosli} disabled={uklada}>
          {uklada && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          {t("ui.ulozit_profily")}
        </Button>
      </div>
    </Card>
  );
}
