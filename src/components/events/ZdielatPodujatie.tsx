// Zdieľanie podujatia (návrh 17. 12.). Na mobile otvorí systémové zdieľanie,
// inak ponuku Facebook / WhatsApp / e-mail / skopírovať odkaz. Zdieľa sa
// kanonická adresa bez UTM a filtrov, aby sa návštevnosť nerozdelila.
import { useState } from "react";
import { Share2, Link2, Mail, Facebook, MessageCircle, Check } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/hooks/use-i18n";

export function ZdielatPodujatie({ nazov }: { nazov: string }) {
  const { t } = useI18n();
  const [otvorene, setOtvorene] = useState(false);
  const [skopirovane, setSkopirovane] = useState(false);

  const adresa = () =>
    typeof window === "undefined" ? "" : `${window.location.origin}${window.location.pathname}`;

  const klik = async () => {
    const url = adresa();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: nazov, url });
        return;
      } catch (e) {
        // Zrušené zdieľanie nie je chyba; pri inej chybe ukážeme ponuku.
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    setOtvorene(true);
  };

  const kopiruj = async () => {
    try {
      await navigator.clipboard.writeText(adresa());
      setSkopirovane(true);
      toast.success(t("Odkaz skopírovaný"));
      setTimeout(() => setSkopirovane(false), 2000);
    } catch {
      toast.error(t("ui.schranka_nie_je_dostupna_adresu_oznac_a_skop"));
    }
  };

  const url = encodeURIComponent(adresa());
  const text = encodeURIComponent(nazov);
  const polozka =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent/40";

  return (
    <Popover open={otvorene} onOpenChange={setOtvorene}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            void klik();
          }}
          className="inline-flex items-center gap-1.5 underline-offset-2 hover:underline"
        >
          <Share2 className="size-4" /> {t("Zdieľať")}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1.5">
        <a
          className={polozka}
          href={`https://www.facebook.com/sharer/sharer.php?u=${url}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Facebook className="size-4" /> Facebook
        </a>
        <a
          className={polozka}
          href={`https://wa.me/?text=${text}%20${url}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle className="size-4" /> WhatsApp
        </a>
        <a className={polozka} href={`mailto:?subject=${text}&body=${url}`}>
          <Mail className="size-4" /> {t("E-mail")}
        </a>
        <button type="button" className={polozka} onClick={() => void kopiruj()}>
          {skopirovane ? <Check className="size-4" /> : <Link2 className="size-4" />}{" "}
          {t("Skopírovať odkaz")}
        </button>
      </PopoverContent>
    </Popover>
  );
}
