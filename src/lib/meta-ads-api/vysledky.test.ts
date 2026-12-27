import { describe, expect, it } from "vitest";
import { dniMeta, idUctuMeta, kampaneMeta, rozpocet, suctyMeta, zAkcii } from "./vysledky";

describe("Meta Ads — spracovanie odpovedí", () => {
  it("nákup berie z prvého typu podľa priority, nesčítava duplicitné typy", () => {
    const akcie = [
      { action_type: "link_click", value: "40" },
      { action_type: "offsite_conversion.fb_pixel_purchase", value: "3" },
      { action_type: "omni_purchase", value: "3" },
      { action_type: "purchase", value: "3" },
    ];
    expect(zAkcii(akcie)).toBe(3);
    expect(zAkcii([{ action_type: "purchase", value: "2" }])).toBe(2);
    expect(zAkcii(undefined)).toBe(0);
  });

  it("rozpočet z centov, prázdny = null; ID účtu s predponou act_", () => {
    expect(rozpocet("2500")).toBe(25);
    expect(rozpocet("0")).toBeNull();
    expect(rozpocet(undefined)).toBeNull();
    expect(idUctuMeta("123456789")).toBe("act_123456789");
    expect(idUctuMeta("act_123456789")).toBe("act_123456789");
    expect(idUctuMeta("abc")).toBeNull();
  });

  it("spojí kampane s metrikami, nestratí útratu zmazanej kampane a spočíta ROAS", () => {
    const zoznam = [
      {
        id: "1",
        name: "Tučniak",
        effective_status: "ACTIVE",
        objective: "OUTCOME_SALES",
        daily_budget: "1000",
      },
      { id: "2", name: "Bez výsledkov", status: "PAUSED" },
    ];
    const insights = [
      {
        campaign_id: "1",
        impressions: "1000",
        reach: "800",
        clicks: "60",
        inline_link_clicks: "50",
        spend: "20.5",
        actions: [{ action_type: "omni_purchase", value: "4" }],
        action_values: [{ action_type: "omni_purchase", value: "82" }],
      },
      { campaign_id: "9", campaign_name: "Stará", impressions: "100", spend: "4.5" },
    ];
    const k = kampaneMeta(zoznam, insights);
    expect(k.map((x) => x.id)).toEqual(["1", "9", "2"]);
    expect(k[0]).toMatchObject({
      kliky: 50,
      cena: 20.5,
      nakupy: 4,
      hodnotaNakupov: 82,
      rozpocetDenny: 10,
    });
    expect(k[1].stav).toBe("DELETED");
    const s = suctyMeta(k);
    expect(s.cena).toBe(25);
    expect(s.roas).toBe(3.28);
    expect(s.cenaNakupu).toBe(6.25);
  });

  it("dni zoradí a sčíta", () => {
    const d = dniMeta([
      { date_start: "2027-01-02", spend: "1.1", impressions: "10" },
      { date_start: "2027-01-01", spend: "2", impressions: "5" },
      { date_start: "2027-01-02", spend: "0.9", impressions: "1" },
    ]);
    expect(d.map((x) => [x.datum, x.cena, x.zobrazenia])).toEqual([
      ["2027-01-01", 2, 5],
      ["2027-01-02", 2, 11],
    ]);
  });
});
