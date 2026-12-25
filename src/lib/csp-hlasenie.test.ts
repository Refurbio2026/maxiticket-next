import { describe, expect, it } from "vitest";
import { citajHlasenia } from "./csp-hlasenie";

describe("citajHlasenia", () => {
  it("číta starý formát report-uri a oreže adresy", () => {
    const h = citajHlasenia(
      JSON.stringify({
        "csp-report": {
          "document-uri": "https://eticketo.eu/checkout/success/abc?t=TAJNE",
          "violated-directive": "script-src-elem",
          "blocked-uri": "https://evil.example.com/x.js?token=1",
        },
      }),
    );
    expect(h).toEqual([
      { smernica: "script-src-elem", zdroj: "evil.example.com", stranka: "/checkout/success/abc" },
    ]);
  });

  it("číta Reporting API a vložený skript", () => {
    const h = citajHlasenia(
      JSON.stringify([
        {
          type: "csp-violation",
          body: {
            effectiveDirective: "script-src",
            blockedURL: "inline",
            documentURL: "https://eticketo.eu/",
          },
        },
      ]),
    );
    expect(h).toEqual([{ smernica: "script-src", zdroj: "inline", stranka: "/" }]);
  });

  it("nezmysel ignoruje", () => {
    expect(citajHlasenia("nie json")).toEqual([]);
    expect(citajHlasenia("{}")).toEqual([]);
  });
});
