// Ovládanie kampane, ktoré potrebuje admin aj organizátor:
//  • odkaz do reklamy s UTM — kampaň sa podľa neho vyhodnotí sama,
//  • zápis výdavkov, zobrazení a klikov z reklamného systému.
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, Loader2, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/hooks/use-i18n";
import { errorMessage } from "@/lib/error-message";
import { ulozVysledkyKampane } from "@/lib/marketing.functions";
import { celkovyRozpocet, odkazDoReklamy, stavTrvania, type Platforma } from "@/lib/zdroj/kampan";

type Kampan = {
  id: string;
  name: string;
  event_id: string | null;
  platform: Platforma;
  utm_campaign: string | null;
  spend_eur: number;
  impressions: number;
  clicks: number;
};

export function OdkazDoReklamy({ c }: { c: Kampan }) {
  const { t } = useI18n();
  const [skopirovane, setSkopirovane] = useState(false);
  if (!c.utm_campaign) return null;
  const origin = typeof window === "undefined" ? "https://eticketo.eu" : window.location.origin;
  const odkaz = odkazDoReklamy(origin, c.event_id || null, c.platform, c.utm_campaign);

  const kopiruj = async () => {
    try {
      await navigator.clipboard.writeText(odkaz);
      setSkopirovane(true);
      toast.success(t("kampan.odkazSkopirovany"));
      setTimeout(() => setSkopirovane(false), 2000);
    } catch {
      toast.error(t("kampan.schrankaNedostupna"));
    }
  };

  return (
    <div className="rounded-md border border-border/40 bg-muted/20 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {t("kampan.odkazNadpis")}
        </span>
        <Button size="sm" variant="ghost" className="h-7 gap-1 px-2" onClick={kopiruj}>
          {skopirovane ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {t("kampan.kopirovat")}
        </Button>
      </div>
      <code className="block break-all font-mono text-[11px] text-muted-foreground">{odkaz}</code>
      <p className="mt-1 text-[11px] text-muted-foreground">{t("kampan.odkazNapoveda")}</p>
    </div>
  );
}

export function ZadatVydavky({ c, onSaved }: { c: Kampan; onSaved: () => void }) {
  const { t } = useI18n();
  const uloz = useServerFn(ulozVysledkyKampane);
  const [otvorene, setOtvorene] = useState(false);
  const [vydavky, setVydavky] = useState(String(c.spend_eur));
  const [zobrazenia, setZobrazenia] = useState(String(c.impressions));
  const [kliky, setKliky] = useState(String(c.clicks));
  const [uklada, setUklada] = useState(false);

  const otvor = () => {
    setVydavky(String(c.spend_eur));
    setZobrazenia(String(c.impressions));
    setKliky(String(c.clicks));
    setOtvorene(true);
  };

  const odosli = async () => {
    const s = Number(vydavky.replace(",", "."));
    const z = Number(zobrazenia.replace(/\s/g, ""));
    const k = Number(kliky.replace(/\s/g, ""));
    if (![s, z, k].every((n) => Number.isFinite(n) && n >= 0)) {
      toast.error(t("kampan.zleCislo"));
      return;
    }
    setUklada(true);
    try {
      await uloz({
        data: { id: c.id, spend_eur: s, impressions: Math.round(z), clicks: Math.round(k) },
      });
      toast.success(t("kampan.ulozene"));
      setOtvorene(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUklada(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" className="gap-1" onClick={otvor}>
        <PencilLine className="h-3.5 w-3.5" /> {t("kampan.zadatVydavky")}
      </Button>
      <Dialog open={otvorene} onOpenChange={setOtvorene}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("kampan.zadatVydavky")}</DialogTitle>
            <DialogDescription>{t("kampan.vydavkyPopis", { name: c.name })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">{t("kampan.vydavkyEur")}</Label>
              <Input
                inputMode="decimal"
                value={vydavky}
                onChange={(e) => setVydavky(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t("kampan.zobrazenia")}</Label>
                <Input
                  inputMode="numeric"
                  value={zobrazenia}
                  onChange={(e) => setZobrazenia(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">{t("kampan.kliky")}</Label>
                <Input
                  inputMode="numeric"
                  value={kliky}
                  onChange={(e) => setKliky(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={odosli} disabled={uklada}>
              {uklada && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {t("kampan.ulozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Trvanie, čerpanie rozpočtu a odkazy kampane. */
export function KampanSuhrn({
  c,
}: {
  c: {
    budget_eur: number;
    budget_type: "daily" | "total";
    starts_on: string | null;
    ends_on: string | null;
    spend_eur: number;
    ads_manager_url: string | null;
    post_url: string | null;
    audience_note: string | null;
  };
}) {
  const { t } = useI18n();
  const dnes = new Date().toISOString().slice(0, 10);
  const celkom = celkovyRozpocet(c.budget_type, c.budget_eur, c.starts_on, c.ends_on);
  const stav = stavTrvania(c.starts_on, c.ends_on, dnes);
  const pct = celkom && celkom > 0 ? Math.min(100, Math.round((c.spend_eur / celkom) * 100)) : null;
  const datum = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("sk-SK");
  const eurF = (n: number) =>
    `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

  return (
    <div className="space-y-1.5 text-xs text-muted-foreground">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {c.starts_on && c.ends_on ? (
          <span>
            {datum(c.starts_on)} – {datum(c.ends_on)}
            {stav.faza === "bezi" && ` · ${t("kampanForm.zostava", { n: stav.zostavaDni ?? 0 })}`}
            {stav.faza === "pred" && ` · ${t("kampanForm.zacne")}`}
            {stav.faza === "skoncila" && ` · ${t("kampanForm.skoncila")}`}
          </span>
        ) : (
          <span>{t("kampanForm.bezDatumov")}</span>
        )}
        <span>
          {c.budget_type === "daily"
            ? t("kampanForm.dennyRozpocet", { suma: eurF(c.budget_eur) })
            : t("kampanForm.celkovyRozpocet", { suma: eurF(c.budget_eur) })}
          {c.budget_type === "daily" && celkom !== null && ` (${eurF(celkom)})`}
        </span>
      </div>
      {pct !== null && (
        <div>
          <div className="flex justify-between">
            <span>
              {t("kampanForm.minute", { suma: eurF(c.spend_eur), celkom: eurF(celkom!) })}
            </span>
            <span>{pct} %</span>
          </div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${pct >= 100 ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
      {(c.ads_manager_url || c.post_url) && (
        <div className="flex flex-wrap gap-x-3">
          {c.ads_manager_url && (
            <a
              href={c.ads_manager_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <ExternalLink className="h-3 w-3" /> {t("kampanForm.otvoritAds")}
            </a>
          )}
          {c.post_url && (
            <a
              href={c.post_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <ExternalLink className="h-3 w-3" /> {t("kampanForm.otvoritPrispevok")}
            </a>
          )}
        </div>
      )}
      {c.audience_note && <p className="whitespace-pre-line">{c.audience_note}</p>}
    </div>
  );
}
