import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo } from "react";
import { toast } from "sonner";
import { ManualView } from "@/components/manualy/ManualView";
import { downloadBase64 } from "@/lib/download";
import { parseManual } from "@/lib/manual-markdown";
import { MANUALY } from "@/lib/manualy";
import { renderManualPdf } from "@/lib/manualy.functions";

export const Route = createFileRoute("/admin/manualy/admin")({
  head: () => ({ meta: [{ title: "Manuál pre adminov · eticketo.eu Admin" }] }),
  component: Page,
});

const M = MANUALY.admin;

function Page() {
  const chapters = useMemo(() => parseManual(M.text), []);
  const pdf = useServerFn(renderManualPdf);
  return (
    <ManualView
      chapters={chapters}
      eyebrow="Manuály"
      title={M.title}
      description={M.description}
      updated={M.updated}
      stiahniPdf={async () => {
        try {
          const r = await pdf({ data: { manual: "admin" } });
          downloadBase64(r.filename, r.base64);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "PDF sa nepodarilo pripraviť");
        }
      }}
    />
  );
}
