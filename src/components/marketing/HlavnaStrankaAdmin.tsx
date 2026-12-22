// Admin → Marketing → Hlavná stránka: odporúčané podujatia (ručný výber
// a poradie) a zapnutie verejných štatistík na titulke.
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Home, Loader2, Star, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useEvents } from "@/hooks/use-events";
import {
  MAX_ODPORUCANYCH,
  nastavenieHlavnej,
  ulozHlavnuStranku,
} from "@/lib/hlavna-stranka.functions";
import { useI18n } from "@/hooks/use-i18n";

export function HlavnaStrankaAdmin() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(nastavenieHlavnej);
  const uloz = useServerFn(ulozHlavnuStranku);
  const { data: nastavenie } = useQuery({
    queryKey: ["nastavenie-hlavnej"],
    queryFn: () => nacitaj(),
  });
  const { data: podujatia = [] } = useEvents();

  const [vybrane, setVybrane] = useState<string[]>([]);
  const [statistiky, setStatistiky] = useState(false);
  const [pridat, setPridat] = useState("");
  const [ukladam, setUkladam] = useState(false);
  useEffect(() => {
    if (!nastavenie) return;
    setVybrane(nastavenie.odporucane);
    setStatistiky(nastavenie.verejneStatistiky);
  }, [nastavenie]);

  const dnes = new Date().toISOString().slice(0, 10);
  const ponuka = useMemo(
    () =>
      podujatia
        .filter((e) => e.event_date >= dnes && !vybrane.includes(e.id))
        .sort((a, b) => a.event_date.localeCompare(b.event_date)),
    [podujatia, vybrane, dnes],
  );
  const podlaId = useMemo(() => new Map(podujatia.map((e) => [e.id, e])), [podujatia]);

  const posun = (i: number, o: number) =>
    setVybrane((v) => {
      const n = [...v];
      const j = i + o;
      if (j < 0 || j >= n.length) return v;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const ulozit = async () => {
    setUkladam(true);
    try {
      await uloz({ data: { odporucane: vybrane, verejneStatistiky: statistiky } });
      await qc.invalidateQueries({ queryKey: ["nastavenie-hlavnej"] });
      toast.success(t("ui.ulozene"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUkladam(false);
    }
  };

  return (
    <Card className="p-5 bg-card/60 border-border/50">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-1">
        <Home className="size-3.5" /> {t("Hlavná stránka")}
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        {t(
          "Odporúčané podujatia sa na titulke ukážu nad najbližšími, v tomto poradí. Odohrané a nezverejnené sa skryjú samy.",
        )}
      </p>

      <div className="space-y-2">
        {vybrane.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("Zatiaľ nie je vybrané žiadne podujatie.")}
          </p>
        )}
        {vybrane.map((id, i) => {
          const e = podlaId.get(id);
          return (
            <div
              key={id}
              className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm"
            >
              <Star className="size-4 text-accent shrink-0" />
              <span className="min-w-0 flex-1 truncate">
                {e
                  ? `${e.title} · ${e.event_date}${e.city ? ` · ${e.city}` : ""}`
                  : t("Podujatie už nie je zverejnené")}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => posun(i, -1)}
                aria-label="↑"
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => posun(i, 1)}
                aria-label="↓"
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setVybrane((v) => v.filter((x) => x !== id))}
                aria-label={t("Odstrániť")}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          );
        })}
      </div>

      {vybrane.length < MAX_ODPORUCANYCH && (
        <div className="mt-3 flex gap-2">
          <select
            value={pridat}
            onChange={(e) => setPridat(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="">{t("Vyber podujatie na pridanie…")}</option>
            {ponuka.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} · {e.event_date}
                {e.city ? ` · ${e.city}` : ""}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            disabled={!pridat}
            onClick={() => {
              setVybrane((v) => [...v, pridat]);
              setPridat("");
            }}
          >
            {t("ui.pridat")}
          </Button>
        </div>
      )}

      <label className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-border/60 px-3 py-2.5">
        <span className="text-sm">
          {t("Verejné štatistiky na titulke")}
          <span className="block text-xs text-muted-foreground">
            {t("Počet vydaných vstupeniek, podujatí v predaji a miest pod vyhľadávaním.")}
          </span>
        </span>
        <Switch checked={statistiky} onCheckedChange={setStatistiky} />
      </label>

      <div className="mt-4 flex justify-end">
        <Button onClick={() => void ulozit()} disabled={ukladam}>
          {ukladam && <Loader2 className="size-4 mr-1.5 animate-spin" />}
          {t("ui.ulozit")}
        </Button>
      </div>
    </Card>
  );
}
