import { describe, expect, it } from "vitest";
import {
  chybaPredajaOnline,
  predajNaPokladni,
  predajOnline,
  stavTerminu,
  STAVY_POKLADNA,
  STAVY_TERMINU,
  STAVY_VIDITELNE,
  viditelnyTermin,
} from "./stav-terminu";

describe("stav termínu", () => {
  it("online sa predáva len termín v predaji", () => {
    expect(STAVY_TERMINU.filter(predajOnline)).toEqual(["on_sale"]);
    expect(chybaPredajaOnline("on_sale")).toBeNull();
    expect(chybaPredajaOnline("box_office")).toMatch(/pokladni/);
    expect(chybaPredajaOnline("sold_out")).toMatch(/vypredaný/);
    expect(chybaPredajaOnline("coming_soon")).toMatch(/nezačal/);
    expect(chybaPredajaOnline("cancelled")).toMatch(/zrušený/);
    expect(chybaPredajaOnline(undefined)).not.toBeNull();
  });

  it("pokladňa predáva aj termín iba na pokladni, nič iné", () => {
    expect(STAVY_TERMINU.filter(predajNaPokladni)).toEqual(["on_sale", "box_office"]);
    expect(STAVY_POKLADNA).toEqual(["on_sale", "box_office"]);
  });

  it("verejnosť vidí všetko okrem zrušeného", () => {
    expect(STAVY_TERMINU.filter(viditelnyTermin)).toEqual(STAVY_VIDITELNE);
    expect(viditelnyTermin("cancelled")).toBe(false);
  });

  it("neznámy stav sa nepredáva", () => {
    expect(stavTerminu("nieco")).toBe("coming_soon");
    expect(predajOnline(stavTerminu("nieco"))).toBe(false);
    expect(stavTerminu("sold_out")).toBe("sold_out");
  });
});
