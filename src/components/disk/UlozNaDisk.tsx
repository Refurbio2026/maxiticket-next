// Tlačidlo „Na Google Disk“ pri exporte. Zobrazí sa len adminovi, keď je
// Disk pripojený; súbor vygeneruje ten istý generátor ako stiahnutie.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { HardDriveUpload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { stavGoogleDisku, ulozExportNaDisk } from "@/lib/google-disk.functions";
import { POVOLENE_MIME } from "@/lib/google-disk/disk";
import { useI18n } from "@/hooks/use-i18n";

type Export = { filename: string; base64: string; mime?: string; content_type?: string };

export function useGoogleDiskPripojeny(): boolean {
  const nacitaj = useServerFn(stavGoogleDisku);
  const { data } = useQuery({
    queryKey: ["google-disk-stav"],
    queryFn: () => nacitaj(),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return !!(data?.admin && data.pripojeny);
}

function mimeZNazvu(nazov: string, dany?: string): string {
  if (dany) return dany;
  if (/\.xlsx$/i.test(nazov))
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (/\.csv$/i.test(nazov)) return "text/csv";
  return "application/pdf";
}

export function UlozNaDisk({
  ziskaj,
  size = "sm",
  variant = "outline",
  className,
}: {
  ziskaj: () => Promise<Export>;
  size?: "sm" | "default";
  variant?: "outline" | "ghost" | "secondary";
  className?: string;
}) {
  const { t } = useI18n();
  const pripojeny = useGoogleDiskPripojeny();
  const uloz = useServerFn(ulozExportNaDisk);
  const [bezi, setBezi] = useState(false);
  if (!pripojeny) return null;

  const klik = async () => {
    setBezi(true);
    try {
      const e = await ziskaj();
      const mime = mimeZNazvu(e.filename, e.mime || e.content_type);
      if (!(POVOLENE_MIME as readonly string[]).includes(mime)) {
        throw new Error(t("ui.tento_typ_suboru_sa_na_disk_neuklada"));
      }
      const r = await uloz({
        data: { nazov: e.filename, mime: mime as (typeof POVOLENE_MIME)[number], base64: e.base64 },
      });
      toast.success(`${t("ui.ulozene_na_google_disk")}: ${r.nazov}`, {
        action: r.odkaz
          ? { label: t("ui.otvorit"), onClick: () => window.open(r.odkaz!, "_blank", "noopener") }
          : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("ui.nepodarilo_sa_ulozit"));
    } finally {
      setBezi(false);
    }
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      onClick={klik}
      disabled={bezi}
    >
      {bezi ? (
        <Loader2 className="mr-1 size-4 animate-spin" />
      ) : (
        <HardDriveUpload className="mr-1 size-4" />
      )}
      {t("ui.na_google_disk")}
    </Button>
  );
}
