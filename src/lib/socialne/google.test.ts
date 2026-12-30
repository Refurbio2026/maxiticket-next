import { describe, expect, it } from "vitest";
import {
  KROKY_LIEVIKA,
  lievikZRiadkov,
  normalizujGa4,
  normalizujLokaciu,
  spracujDniGa,
  spracujTabulkuGa,
  spracujZdrojeGa,
} from "./google";

describe("Google pomocníky", () => {
  it("lokácia Firemného profilu", () => {
    expect(normalizujLokaciu(" accounts/1234/locations/98765 ")).toBe(
      "accounts/1234/locations/98765",
    );
    expect(normalizujLokaciu("https://x/v4/accounts/1234/locations/98765/localPosts")).toBe(
      "accounts/1234/locations/98765",
    );
    expect(normalizujLokaciu("locations/98765")).toBeNull();
    expect(normalizujLokaciu(null)).toBeNull();
  });
  it("ID vlastníctva GA4", () => {
    expect(normalizujGa4("123456789")).toBe("123456789");
    expect(normalizujGa4("properties/123456789")).toBe("123456789");
    expect(normalizujGa4("G-ABC123")).toBeNull();
    expect(normalizujGa4("")).toBeNull();
  });
  it("report po dňoch sa zoradí a prevedie dátum", () => {
    const r = spracujDniGa({
      rows: [
        {
          dimensionValues: [{ value: "20261228" }],
          metricValues: [{ value: "5" }, { value: "7" }, { value: "20" }, { value: "1" }],
        },
        {
          dimensionValues: [{ value: "20261227" }],
          metricValues: [{ value: "3" }, { value: "4" }, { value: "9" }, { value: "0" }],
        },
        { dimensionValues: [{ value: "(other)" }], metricValues: [] },
      ],
    });
    expect(r.map((x) => x.den)).toEqual(["2026-12-27", "2026-12-28"]);
    expect(r[1]).toEqual({
      den: "2026-12-28",
      pouzivatelia: 5,
      navstevy: 7,
      zobrazenia: 20,
      udalosti: 1,
    });
  });
  it("zdroje podľa návštev", () => {
    const z = spracujZdrojeGa({
      rows: [
        { dimensionValues: [{ value: "Direct" }], metricValues: [{ value: "2" }, { value: "2" }] },
        {
          dimensionValues: [{ value: "Organic Search" }],
          metricValues: [{ value: "9" }, { value: "6" }],
        },
      ],
    });
    expect(z[0].kanal).toBe("Organic Search");
    expect(spracujZdrojeGa({})).toEqual([]);
  });
});

describe("GA4 tabuľky a nákupný lievik", () => {
  it("všeobecný report zachová poradie dimenzií a metrík", () => {
    const r = spracujTabulkuGa({
      rows: [
        {
          dimensionValues: [{ value: "google" }, { value: "" }],
          metricValues: [{ value: "12" }, { value: "x" }],
        },
      ],
    });
    expect(r).toEqual([{ d: ["google", "(neurčené)"], m: [12, 0] }]);
  });

  it("lievik má všetky kroky v poradí, chýbajúci krok = 0", () => {
    const l = lievikZRiadkov([
      { d: ["purchase"], m: [3] },
      { d: ["view_item"], m: [100] },
    ]);
    expect(l.map((k) => k.udalost)).toEqual(KROKY_LIEVIKA.map((k) => k.udalost));
    expect(l[0].pocet).toBe(100);
    expect(l[1].pocet).toBe(0);
    expect(l.at(-1)!.pocet).toBe(3);
  });
});
