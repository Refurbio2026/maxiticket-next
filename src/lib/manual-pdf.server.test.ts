import { writeFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseManual } from "./manual-markdown";
import { MANUALY } from "./manualy";
import { generateManualPdfBase64 } from "./manual-pdf.server";

describe("generateManualPdfBase64", () => {
  it("vytvorí PDF manuálu pre adminov s titulkou a všetkými kapitolami", () => {
    const m = MANUALY.admin;
    const chapters = parseManual(m.text);
    const pdf = Buffer.from(generateManualPdfBase64(chapters, m), "base64");
    if (process.env.MANUAL_PDF_OUT) writeFileSync(process.env.MANUAL_PDF_OUT, pdf);

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const strany = (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
    // titulka + každá kapitola začína na novej strane
    expect(strany).toBeGreaterThanOrEqual(chapters.length + 1);
    expect(pdf.length).toBeLessThan(1_500_000);
  });

  it("vytvorí PDF manuálu pre organizátorov", () => {
    const m = MANUALY.organizator;
    const chapters = parseManual(m.text);
    const pdf = Buffer.from(generateManualPdfBase64(chapters, m), "base64");
    if (process.env.MANUAL_ORG_PDF_OUT) writeFileSync(process.env.MANUAL_ORG_PDF_OUT, pdf);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const strany = (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
    expect(strany).toBeGreaterThanOrEqual(chapters.length + 1);
  });
});
