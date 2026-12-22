import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Wallet, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getApplePassLink, getGoogleWalletSaveLink } from "@/lib/wallet.functions";
import type { IssuedTicket } from "@/lib/ticketing-db";
import { useI18n } from "@/hooks/use-i18n";

// Optional event context so the wallet pass shows title / date / venue.
export type WalletEventInfo = {
  title?: string;
  event_date?: string;
  event_time?: string;
  venue?: string;
  city?: string;
};

type Props = {
  ticket: IssuedTicket;
  /** @deprecated Údaje na pass si server ťahá z databázy; prop sa ignoruje. */
  event?: WalletEventInfo;
  size?: "default" | "sm";
  compact?: boolean;
};

export function AppleWalletButton({ ticket, size = "default", compact }: Props) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const ziadajOdkaz = useServerFn(getApplePassLink);

  const click = async () => {
    setLoading(true);
    try {
      // Posielame len QR kód vstupenky — server si podľa neho dohľadá
      // objednávku aj podujatie a `.pkpass` podpíše sám.
      const res = await ziadajOdkaz({ data: { qrValue: ticket.qr_code } });
      if (res.ok) window.location.href = res.url;
      else toast.info(res.message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.pass_sa_nepodarilo_pripravit"));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button
      onClick={click}
      disabled={loading}
      size={size}
      className="gap-2 bg-black text-white hover:bg-black/90 border border-black/40"
      aria-label={t("ui.pridat_do_apple_wallet")}
    >
      <Smartphone className="size-4" />
      {compact ? t("ui.apple_wallet") : t("ui.pridat_do_apple_wallet")}
    </Button>
  );
}

export function GoogleWalletButton({ ticket, size = "default", compact }: Props) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const buildLink = useServerFn(getGoogleWalletSaveLink);

  const click = async () => {
    setLoading(true);
    try {
      // Posielame len QR kód vstupenky — server si podľa neho dohľadá podujatie,
      // sedadlo aj meno držiteľa v databáze a podpíše pass z overených údajov.
      const res = await buildLink({
        data: {
          qrValue: ticket.qr_code,
          originUrl: typeof window !== "undefined" ? window.location.origin : undefined,
        },
      });
      if (res.ok) {
        window.open(res.url, "_blank", "noopener,noreferrer");
      } else {
        toast.info(res.message);
      }
    } catch {
      toast.error(t("ui.google_wallet_generovanie_zlyhalo_skus_to_zn"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={click}
      disabled={loading}
      size={size}
      variant="outline"
      className="gap-2 border-border/60"
      aria-label={t("ui.pridat_do_google_wallet")}
    >
      <Wallet className="size-4" />
      {compact ? t("ui.google_wallet") : t("ui.pridat_do_google_wallet")}
    </Button>
  );
}
