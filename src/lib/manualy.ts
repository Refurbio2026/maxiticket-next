// Zoznam manuálov — jediné miesto, odkiaľ berie text stránka aj PDF.
import adminText from "@/content/manualy/admin.md?raw";

export const MANUALY = {
  admin: {
    text: adminText,
    title: "Manuál pre adminov",
    description:
      "Ako v administrácii eTicketa založiť podujatie, vrátiť peniaze, vyúčtovať organizátora, nastaviť pokladňu a čo robiť, keď niečo nesedí.",
    updated: "14. 12. 2026",
    pdfFilename: "eticketo-manual-pre-adminov.pdf",
  },
} as const;

export type ManualKey = keyof typeof MANUALY;
