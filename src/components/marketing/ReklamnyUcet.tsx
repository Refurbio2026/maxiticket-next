// Reklamný účet organizátora — evidencia, nie prepojenie.
//
// Predtým tlačidlo „Pripojiť" vygenerovalo NÁHODNÉ číslo účtu a tvárilo sa
// ako pripojené, vrátane „kreditu" a „poslednej synchronizácie". eticketo
// do reklamných systémov zatiaľ nepristupuje (API Google Ads, Meta a TikTok
// potrebuje schválený prístup), takže tu organizátor zapíše skutočné ID
// svojho účtu a dostane odkaz priamo doň. Kampane zakladá v Ads Manageri,
// výsledky (nákupy, tržbu) meria eticketo podľa odkazu s UTM.
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { errorMessage } from "@/lib/error-message";
import { deleteAdAccount, upsertAdAccount, type AdAccountRecord } from "@/lib/marketing.functions";
import type { Platforma } from "@/lib/zdroj/kampan";

const NASTAVENIA: Record<
  Platforma,
  { nazov: string; tvar: RegExp; priklad: string; konzola: (id: string) => string }
> = {
  meta: {
    nazov: "Meta Ads (Facebook, Instagram)",
    tvar: /^(act_)?\d{6,20}$/,
    priklad: "act_123456789012345",
    konzola: (id) =>
      `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${id.replace(/^act_/, "")}`,
  },
  google: {
    nazov: "Google Ads",
    tvar: /^\d{3}-\d{3}-\d{4}$/,
    priklad: "123-456-7890",
    konzola: () => "https://ads.google.com/aw/overview",
  },
  tiktok: {
    nazov: "TikTok Ads",
    tvar: /^\d{6,25}$/,
    priklad: "7012345678901234567",
    konzola: (id) => `https://ads.tiktok.com/i18n/dashboard?aadvid=${id}`,
  },
};

export function ReklamnyUcet({
  platforma,
  ucty,
  onChanged,
}: {
  platforma: Platforma;
  ucty: AdAccountRecord[];
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const uloz = useServerFn(upsertAdAccount);
  const zmaz = useServerFn(deleteAdAccount);
  const n = NASTAVENIA[platforma];
  const ucet = ucty.find((a) => a.platform === platforma && a.status === "connected");
  const [id, setId] = useState("");
  const [nazov, setNazov] = useState("");
  const [pracuje, setPracuje] = useState(false);

  const evidovat = async () => {
    const cisty = id.trim();
    if (!n.tvar.test(cisty)) {
      toast.error(t("reklamnyUcet.zlyTvar", { priklad: n.priklad }));
      return;
    }
    setPracuje(true);
    try {
      await uloz({
        data: {
          platform: platforma,
          account_id: cisty,
          account_name: nazov.trim() || null,
          status: "connected",
        },
      });
      setId("");
      setNazov("");
      onChanged();
      toast.success(t("reklamnyUcet.ulozene"));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPracuje(false);
    }
  };

  const odstranit = async () => {
    if (!ucet || !confirm(t("reklamnyUcet.potvrdOdstranenie"))) return;
    try {
      await zmaz({ data: { id: ucet.id } });
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card className="p-6 space-y-4">
      <div>
        <h3 className="text-lg font-semibold">{n.nazov}</h3>
        <p className="text-sm text-muted-foreground">{t("reklamnyUcet.popis")}</p>
      </div>

      {ucet ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/50 p-3">
          <div>
            <div className="font-mono text-sm">{ucet.account_id}</div>
            {ucet.account_name && (
              <div className="text-xs text-muted-foreground">{ucet.account_name}</div>
            )}
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline" className="gap-1">
              <a href={n.konzola(ucet.account_id)} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> {t("reklamnyUcet.otvorit")}
              </a>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={odstranit}
              title={t("reklamnyUcet.odstranit")}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <div>
            <Label className="text-xs">{t("reklamnyUcet.idUctu")}</Label>
            <Input value={id} onChange={(e) => setId(e.target.value)} placeholder={n.priklad} />
          </div>
          <div>
            <Label className="text-xs">{t("reklamnyUcet.nazovUctu")}</Label>
            <Input value={nazov} onChange={(e) => setNazov(e.target.value)} />
          </div>
          <Button onClick={evidovat} disabled={pracuje || !id.trim()}>
            {pracuje && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("reklamnyUcet.ulozit")}
          </Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("reklamnyUcet.akoToFunguje")}</p>
    </Card>
  );
}
