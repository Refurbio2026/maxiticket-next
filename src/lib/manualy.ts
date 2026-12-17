// Zoznam manuálov — jediné miesto, odkiaľ berie text stránka aj PDF.
import adminText from "@/content/manualy/admin.md?raw";
import organizatorText from "@/content/manualy/organizator.md?raw";

export const MANUALY = {
  admin: {
    text: adminText,
    title: "Manuál pre adminov",
    description:
      "Ako v administrácii eTicketa založiť podujatie, vrátiť peniaze, vyúčtovať organizátora, nastaviť pokladňu a čo robiť, keď niečo nesedí.",
    updated: "14. 12. 2026",
    pdfFilename: "eticketo-manual-pre-adminov.pdf",
  },
  organizator: {
    text: organizatorText,
    title: "Manuál pre organizátorov",
    description:
      "Ako na eTickete založiť a zverejniť podujatie, predávať na pokladni, púšťať ľudí skenerom, sledovať predaj a dostať peniaze.",
    updated: "17. 12. 2026",
    pdfFilename: "eticketo-manual-pre-organizatorov.pdf",
  },
} as const;

export type ManualKey = keyof typeof MANUALY;
