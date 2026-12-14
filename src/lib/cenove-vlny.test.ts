import { describe, expect, it } from "vitest";
import { dovodMimoPredaja, jeVPredaji, stavVlny } from "./cenove-vlny";

const now = new Date("2026-12-16T12:00:00Z");

describe("cenové vlny", () => {
  it("bez okna sa predáva vždy", () => {
    expect(jeVPredaji({}, now)).toBe(true);
    expect(jeVPredaji({ sale_from: null, sale_to: null }, now)).toBe(true);
  });

  it("early bird skončil, druhá vlna beží, tretia ešte nezačala", () => {
    const early = { sale_from: "2026-12-11T00:00:00Z", sale_to: "2026-12-16T00:00:00Z" };
    const druha = { sale_from: "2026-12-16T00:00:00Z", sale_to: "2026-12-18T00:00:00Z" };
    const tretia = { sale_from: "2026-12-18T00:00:00Z", sale_to: "2026-12-23T00:00:00Z" };
    expect(stavVlny(early, now)).toBe("po");
    expect(stavVlny(druha, now)).toBe("v_predaji");
    expect(stavVlny(tretia, now)).toBe("pred");
  });

  it("koniec okna je vylúčený — vlny na seba nadväzujú bez prekryvu", () => {
    const t = { sale_to: "2026-12-16T12:00:00Z" };
    expect(stavVlny(t, now)).toBe("po");
    expect(stavVlny({ sale_from: "2026-12-16T12:00:00Z" }, now)).toBe("v_predaji");
  });

  it("hláška pomenuje vstupenku", () => {
    expect(
      dovodMimoPredaja({ name: "Early bird", sale_to: "2026-12-16T00:00:00Z" }, now),
    ).toContain("Early bird");
    expect(dovodMimoPredaja({ name: "Vlna 2" }, now)).toBeNull();
  });
});
