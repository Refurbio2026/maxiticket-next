import { describe, expect, it } from "vitest";
import { kratkyKod, rozdelMiesto } from "./miesto-vstupenky";

describe("rozdelMiesto", () => {
  it("sektor, rad a miesto", () => {
    expect(rozdelMiesto("Prízemie Vľavo · Rad 2 · 11")).toEqual({
      sektor: "Prízemie Vľavo",
      rad: "2",
      miesto: "11",
    });
  });
  it("sála bez sektora", () => {
    expect(rozdelMiesto("Rad 14 · 3")).toEqual({ sektor: null, rad: "14", miesto: "3" });
  });
  it("státie a typ vstupenky ostanú typom", () => {
    expect(rozdelMiesto("Vstupenka")).toBeNull();
    expect(rozdelMiesto("Státie · Plocha")).toBeNull();
    expect(rozdelMiesto("")).toBeNull();
    expect(rozdelMiesto(null)).toBeNull();
  });
});

describe("kratkyKod", () => {
  it("vezme začiatok id z MT2 kódu", () => {
    expect(kratkyKod("MT2.62b540a1f5bb4bc4847feaf99e3c1933.AbCdEfGh")).toBe("62B540A1");
  });
  it("iný tvar nevymýšľa", () => {
    expect(kratkyKod("nieco")).toBe("");
    expect(kratkyKod(undefined)).toBe("");
  });
});
