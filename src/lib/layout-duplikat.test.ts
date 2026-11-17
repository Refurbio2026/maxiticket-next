import { describe, it, expect } from "vitest";
import { obalka, odsunDuplikatu, type Shape } from "./layout-types";

const tvar = (u: Partial<Shape> & { id: string }): Shape => ({
  kind: "seats",
  x: 0,
  y: 0,
  width: 100,
  height: 80,
  ...u,
});

describe("obálka", () => {
  it("jeden tvar je sám sebe obálkou", () => {
    expect(obalka([tvar({ id: "a", x: 10, y: 20 })])).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 80,
    });
  });

  it("viac tvarov obopne všetky", () => {
    const o = obalka([
      tvar({ id: "a", x: 0, y: 0, width: 50, height: 50 }),
      tvar({ id: "b", x: 200, y: 100, width: 50, height: 50 }),
    ]);
    expect(o).toEqual({ x: 0, y: 0, width: 250, height: 150 });
  });

  it("prázdny výber nevracia nekonečná", () => {
    expect(obalka([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe("odsadenie duplikátu", () => {
  it("kópia ide celá vedľa predlohy, nie na ňu", () => {
    const bloky = [tvar({ id: "a", x: 0, y: 0, width: 300, height: 220 })];
    const { dx } = odsunDuplikatu(bloky);
    // Posun musí byť aspoň taký ako šírka predlohy, inak sa prekrývajú.
    expect(dx).toBeGreaterThanOrEqual(300);
    expect(dx).toBe(324);
  });

  it("kópia sa nikdy neprekrýva s predlohou", () => {
    const bloky = [
      tvar({ id: "a", x: 40, y: 40, width: 120, height: 90 }),
      tvar({ id: "b", x: 160, y: 40, width: 120, height: 90 }),
    ];
    const { dx } = odsunDuplikatu(bloky);
    const o = obalka(bloky);
    const kopia = { x: o.x + dx, width: o.width };
    expect(kopia.x).toBeGreaterThan(o.x + o.width);
  });

  it("zvislo sa neposúva — kópia zostáva v tom istom riadku", () => {
    expect(odsunDuplikatu([tvar({ id: "a" })]).dy).toBe(0);
  });

  it("prázdny výber dá aspoň nejaký posun, nie nulu", () => {
    expect(odsunDuplikatu([]).dx).toBe(40);
  });

  it("medzera sa dá zmeniť", () => {
    expect(odsunDuplikatu([tvar({ id: "a", width: 100 })], 10).dx).toBe(110);
  });
});
