// Kampaň — založenie aj úprava. Rovnaký formulár pre admina aj organizátora.
//
// Kampaň sa vytvára a spúšťa v reklamnom systéme (Meta Ads Manager, Google
// Ads, TikTok Ads); tu sa eviduje: podujatie, platforma, rozpočet a trvanie,
// odkazy do Ads Managera a na príspevok. Nákupy a tržbu meria eticketo samo
// podľa odkazu s UTM (KampanNastroje.tsx).
import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";
import { errorMessage } from "@/lib/error-message";
import { upsertCampaign, type CampaignStatus } from "@/lib/marketing.functions";
import { celkovyRozpocet, PLATFORMY, trvanieDni, type Platforma } from "@/lib/zdroj/kampan";

export type KampanNaUpravu = {
  id: string;
  event_id: string | null;
  platform: Platforma;
  name: string;
  status: CampaignStatus;
  budget_eur: number;
  budget_type: "daily" | "total";
  starts_on: string | null;
  ends_on: string | null;
  ads_manager_url: string | null;
  post_url: string | null;
  audience_note: string | null;
  utm_campaign: string | null;
};

type Podujatie = { id: string; title: string; event_date?: string | null };

const eur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function KampanFormular({
  kampan,
  podujatia,
  onSaved,
  tlacidlo,
}: {
  /** Bez kampane = nová. */
  kampan?: KampanNaUpravu;
  /** Ponuka podujatí pri novej kampani. */
  podujatia?: Podujatie[];
  onSaved: () => void;
  tlacidlo: (otvor: () => void) => ReactNode;
}) {
  const { t } = useI18n();
  const uloz = useServerFn(upsertCampaign);
  const [otvorene, setOtvorene] = useState(false);
  const [uklada, setUklada] = useState(false);

  const dnes = new Date().toISOString().slice(0, 10);
  const prazdny = {
    event_id: "",
    platform: "meta" as Platforma,
    name: "",
    status: "active" as CampaignStatus,
    budget_eur: "",
    budget_type: "daily" as "daily" | "total",
    starts_on: dnes,
    ends_on: "",
    ads_manager_url: "",
    post_url: "",
    audience_note: "",
    utm_campaign: "",
  };
  const [f, setF] = useState(prazdny);

  const otvor = () => {
    setF(
      kampan
        ? {
            event_id: kampan.event_id ?? "",
            platform: kampan.platform,
            name: kampan.name,
            status: kampan.status,
            budget_eur: String(kampan.budget_eur || ""),
            budget_type: kampan.budget_type,
            starts_on: kampan.starts_on ?? "",
            ends_on: kampan.ends_on ?? "",
            ads_manager_url: kampan.ads_manager_url ?? "",
            post_url: kampan.post_url ?? "",
            audience_note: kampan.audience_note ?? "",
            utm_campaign: kampan.utm_campaign ?? "",
          }
        : prazdny,
    );
    setOtvorene(true);
  };

  const suma = Number(String(f.budget_eur).replace(",", ".")) || 0;
  const dni = trvanieDni(f.starts_on, f.ends_on);
  const celkom = celkovyRozpocet(f.budget_type, suma, f.starts_on, f.ends_on);

  const odosli = async () => {
    if (!kampan && !f.event_id) return toast.error(t("kampanForm.chybaPodujatie"));
    if (f.starts_on && f.ends_on && f.ends_on < f.starts_on) {
      return toast.error(t("kampanForm.chybaDatumy"));
    }
    const podujatie = podujatia?.find((e) => e.id === f.event_id);
    setUklada(true);
    try {
      await uloz({
        data: {
          ...(kampan ? { id: kampan.id } : { event_id: f.event_id }),
          platform: f.platform,
          name:
            f.name.trim() ||
            `${podujatie?.title ?? kampan?.name ?? "Kampaň"} · ${PLATFORMY[f.platform]}`,
          status: f.status,
          budget_eur: Math.max(0, suma),
          budget_type: f.budget_type,
          starts_on: f.starts_on || null,
          ends_on: f.ends_on || null,
          ads_manager_url: f.ads_manager_url.trim() || null,
          post_url: f.post_url.trim() || null,
          audience_note: f.audience_note.trim() || null,
          ...(!kampan && f.utm_campaign.trim() ? { utm_campaign: f.utm_campaign.trim() } : {}),
        },
      });
      toast.success(kampan ? t("kampanForm.ulozene") : t("kampanForm.zalozene"));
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
      {tlacidlo(otvor)}
      <Dialog open={otvorene} onOpenChange={setOtvorene}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{kampan ? t("kampanForm.upravit") : t("kampanForm.nova")}</DialogTitle>
            <DialogDescription>{t("kampanForm.popis")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {!kampan && (
              <div>
                <Label className="text-xs">{t("kampanForm.podujatie")}</Label>
                <Select value={f.event_id} onValueChange={(v) => setF({ ...f, event_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("kampanForm.vyberPodujatie")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(podujatia ?? []).map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title}
                        {e.event_date ? ` · ${e.event_date}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t("kampanForm.platforma")}</Label>
                <Select
                  value={f.platform}
                  onValueChange={(v) => setF({ ...f, platform: v as Platforma })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PLATFORMY) as Platforma[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {PLATFORMY[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">{t("kampanForm.stav")}</Label>
                <Select
                  value={f.status}
                  onValueChange={(v) => setF({ ...f, status: v as CampaignStatus })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["draft", "active", "paused", "ended"] as CampaignStatus[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`kampanForm.stav.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">{t("kampanForm.nazov")}</Label>
              <Input
                value={f.name}
                maxLength={300}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder={t("kampanForm.nazovPlaceholder")}
              />
            </div>

            <div className="rounded-md border border-border/50 p-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{t("kampanForm.od")}</Label>
                  <Input
                    type="date"
                    value={f.starts_on}
                    onChange={(e) => setF({ ...f, starts_on: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("kampanForm.do")}</Label>
                  <Input
                    type="date"
                    value={f.ends_on}
                    min={f.starts_on || undefined}
                    onChange={(e) => setF({ ...f, ends_on: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{t("kampanForm.druhRozpoctu")}</Label>
                  <Select
                    value={f.budget_type}
                    onValueChange={(v) => setF({ ...f, budget_type: v as "daily" | "total" })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">{t("kampanForm.denny")}</SelectItem>
                      <SelectItem value="total">{t("kampanForm.celkovy")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">{t("kampanForm.suma")}</Label>
                  <Input
                    inputMode="decimal"
                    value={f.budget_eur}
                    onChange={(e) => setF({ ...f, budget_eur: e.target.value })}
                    placeholder="0"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {dni !== null && t("kampanForm.trvanie", { n: dni })}
                {dni !== null && " · "}
                {celkom !== null
                  ? t("kampanForm.celkom", { suma: eur(celkom) })
                  : t("kampanForm.celkomNeznamy")}
              </p>
            </div>

            <div>
              <Label className="text-xs">{t("kampanForm.adsManager")}</Label>
              <Input
                inputMode="url"
                value={f.ads_manager_url}
                onChange={(e) => setF({ ...f, ads_manager_url: e.target.value })}
                placeholder="https://adsmanager.facebook.com/…"
              />
            </div>
            <div>
              <Label className="text-xs">{t("kampanForm.prispevok")}</Label>
              <Input
                inputMode="url"
                value={f.post_url}
                onChange={(e) => setF({ ...f, post_url: e.target.value })}
                placeholder="https://www.instagram.com/p/…"
              />
            </div>
            <div>
              <Label className="text-xs">{t("kampanForm.publikum")}</Label>
              <Textarea
                rows={2}
                maxLength={1000}
                value={f.audience_note}
                onChange={(e) => setF({ ...f, audience_note: e.target.value })}
                placeholder={t("kampanForm.publikumPlaceholder")}
              />
            </div>
            {!kampan && (
              <div>
                <Label className="text-xs">{t("kampanForm.utm")}</Label>
                <Input
                  value={f.utm_campaign}
                  onChange={(e) => setF({ ...f, utm_campaign: e.target.value })}
                  placeholder={t("kampanForm.utmPlaceholder")}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={odosli} disabled={uklada}>
              {uklada && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {kampan ? t("kampanForm.ulozit") : t("kampanForm.zalozit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
