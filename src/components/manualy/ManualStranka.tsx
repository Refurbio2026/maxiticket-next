// Stránka jedného manuálu: text z MANUALY, tlačidlo na PDF. Spoločná pre
// admin (/admin/manualy/*) aj organizátora (/organizer/manual), aby sa
// zobrazenie a sťahovanie nerozišli.
import { useServerFn } from "@tanstack/react-start";
import { useMemo } from "react";
import { toast } from "sonner";
import { ManualView } from "@/components/manualy/ManualView";
import { downloadBase64 } from "@/lib/download";
import { parseManual } from "@/lib/manual-markdown";
import { MANUALY, type ManualKey } from "@/lib/manualy";
import { renderManualPdf } from "@/lib/manualy.functions";
import { useI18n } from "@/hooks/use-i18n";

export function ManualStranka({ manual }: { manual: ManualKey }) {
  const { t } = useI18n();
  const m = MANUALY[manual];
  const chapters = useMemo(() => parseManual(m.text), [m.text]);
  const pdf = useServerFn(renderManualPdf);
  return (
    <ManualView
      chapters={chapters}
      eyebrow={t("Manuály")}
      title={m.title}
      description={m.description}
      updated={m.updated}
      stiahniPdf={async () => {
        try {
          const r = await pdf({ data: { manual } });
          downloadBase64(r.filename, r.base64);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : t("ui.pdf_sa_nepodarilo_pripravit"));
        }
      }}
    />
  );
}
