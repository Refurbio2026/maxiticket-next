import { describe, expect, it } from "vitest";
import { dni, hladaneVyrazy, kampane, overDatum, sucty, zMikro } from "./vysledky";

describe("výsledky Google Ads", () => {
  it("mikrojednotky na eurá", () => {
    expect(zMikro("12345678")).toBe(12.35);
    expect(zMikro(undefined)).toBe(0);
  });

  it("kampane spojí zoznam s metrikami a zoradí podľa ceny", () => {
    const k = kampane(
      [
        {
          campaign: { id: "1", name: "Divadlo", status: "ENABLED", primaryStatus: "ELIGIBLE" },
          campaignBudget: { amountMicros: "5000000" },
        },
        { campaign: { id: "2", name: "Koncerty", status: "PAUSED" } },
      ],
      [
        {
          campaign: { id: "2" },
          metrics: { impressions: "100", clicks: "10", costMicros: "3000000", conversions: 1 },
        },
        {
          campaign: { id: "2" },
          metrics: { impressions: "50", clicks: "5", costMicros: "1000000", conversions: 0.5 },
        },
        {
          campaign: { id: "1" },
          metrics: { impressions: "10", clicks: "1", costMicros: "500000" },
        },
      ],
    );
    expect(k.map((x) => x.nazov)).toEqual(["Koncerty", "Divadlo"]);
    expect(k[0]).toMatchObject({
      zobrazenia: 150,
      kliky: 15,
      cena: 4,
      konverzie: 1.5,
      rozpocetDenny: null,
    });
    expect(k[1]).toMatchObject({ rozpocetDenny: 5, primarnyStav: "ELIGIBLE", cena: 0.5 });
  });

  it("dni sčíta kampane za ten istý deň a zoradí", () => {
    const d = dni([
      { segments: { date: "2026-12-02" }, metrics: { clicks: "3", costMicros: "1000000" } },
      { segments: { date: "2026-12-01" }, metrics: { clicks: "1", costMicros: "250000" } },
      { segments: { date: "2026-12-02" }, metrics: { clicks: "2", costMicros: "500000" } },
    ]);
    expect(d).toEqual([
      { datum: "2026-12-01", zobrazenia: 0, kliky: 1, cena: 0.25, konverzie: 0 },
      { datum: "2026-12-02", zobrazenia: 0, kliky: 5, cena: 1.5, konverzie: 0 },
    ]);
  });

  it("súčty s CTR, CPC a cenou konverzie; bez delenia nulou", () => {
    expect(sucty([{ zobrazenia: 200, kliky: 10, cena: 5, konverzie: 2 }])).toEqual({
      zobrazenia: 200,
      kliky: 10,
      cena: 5,
      konverzie: 2,
      ctr: 5,
      cpc: 0.5,
      cenaKonverzie: 2.5,
    });
    expect(sucty([])).toMatchObject({ ctr: null, cpc: null, cenaKonverzie: null });
  });

  it("hľadané výrazy", () => {
    expect(
      hladaneVyrazy([
        {
          searchTermView: { searchTerm: "vstupenky divadlo" },
          campaign: { name: "D" },
          metrics: { clicks: "4" },
        },
      ]),
    ).toEqual([
      { vyraz: "vstupenky divadlo", kampan: "D", zobrazenia: 0, kliky: 4, cena: 0, konverzie: 0 },
    ]);
  });

  it("do GAQL ide len dátum v tvare YYYY-MM-DD", () => {
    expect(overDatum("2026-12-20")).toBe("2026-12-20");
    expect(() => overDatum("2026-12-20' OR 1=1")).toThrow();
  });
});
