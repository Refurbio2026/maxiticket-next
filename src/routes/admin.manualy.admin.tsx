import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { ManualView } from "@/components/manualy/ManualView";
import { parseManual } from "@/lib/manual-markdown";
import text from "@/content/manualy/admin.md?raw";

export const Route = createFileRoute("/admin/manualy/admin")({
  head: () => ({ meta: [{ title: "Manuál pre adminov · eticketo.eu Admin" }] }),
  component: Page,
});

function Page() {
  const chapters = useMemo(() => parseManual(text), []);
  return (
    <ManualView
      chapters={chapters}
      eyebrow="Manuály"
      title="Manuál pre adminov"
      description="Ako v administrácii eTicketa založiť podujatie, vrátiť peniaze, vyúčtovať organizátora, nastaviť pokladňu a čo robiť, keď niečo nesedí."
      updated="14. 12. 2026"
    />
  );
}
