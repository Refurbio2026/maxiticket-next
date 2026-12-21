import { describe, expect, it } from "vitest";
import {
  idMiestaPlochy,
  jeMiestoPlochy,
  kapacitaMapy,
  maPredajneMiesta,
  platneMiesto,
  popisyRadov,
  rozlozIdMiesta,
  skupinyMiest,
  volneMiestoPlochy,
} from "./miesta-saly";
import type { Shape } from "./layout-types";

const tvar = (s: Partial<Shape> & Pick<Shape, "id" | "kind">): Shape => ({
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  ...s,
});

const SALA: Shape[] = [
  tvar({ id: "A", kind: "seats", rows: 2, cols: 3, label: "Prízemie" }),
  tvar({ id: "s1", kind: "seats", label: "Balkón", row: "1", seatNumber: 1 }),
  tvar({ id: "s2", kind: "seats", label: "Balkón", row: "1", seatNumber: 2 }),
  tvar({ id: "s3", kind: "seats", label: "Balkón", row: "2", seatNumber: 1 }),
  tvar({ id: "P", kind: "standing", label: "Voľné sedenie", capacity: 145, predajNaMape: true }),
  tvar({ id: "K", kind: "standing", label: "Státie (kresba)", capacity: 200 }),
  tvar({ id: "J", kind: "stage", label: "Pódium" }),
];

describe("platneMiesto", () => {
  it("pozná sedadlo v mriežke len v jej rozsahu", () => {
    expect(platneMiesto(SALA, "A::r0c0")).toBe(true);
    expect(platneMiesto(SALA, "A::r1c2")).toBe(true);
    expect(platneMiesto(SALA, "A::r2c0")).toBe(false);
    expect(platneMiesto(SALA, "A::r0c3")).toBe(false);
    expect(platneMiesto(SALA, "A")).toBe(false);
  });

  it("pozná samostatné sedadlo", () => {
    expect(platneMiesto(SALA, "s1")).toBe(true);
    expect(platneMiesto(SALA, "s1::r0c0")).toBe(true);
    expect(platneMiesto(SALA, "neexistuje")).toBe(false);
  });

  it("miesto plochy len do kapacity a len na predajnej ploche", () => {
    expect(platneMiesto(SALA, "P::m1")).toBe(true);
    expect(platneMiesto(SALA, "P::m145")).toBe(true);
    expect(platneMiesto(SALA, "P::m146")).toBe(false);
    expect(platneMiesto(SALA, "P::m0")).toBe(false);
    // Plocha bez príznaku je len kresba — predať sa nedá.
    expect(platneMiesto(SALA, "K::m1")).toBe(false);
    expect(platneMiesto(SALA, "J")).toBe(false);
  });
});

describe("rozlozIdMiesta a jeMiestoPlochy", () => {
  it("rozlíši tri druhy miest", () => {
    expect(rozlozIdMiesta("A::r1c2")).toEqual({ shapeId: "A", typ: "mriezka", r: 1, c: 2 });
    expect(rozlozIdMiesta("P::m7")).toEqual({ shapeId: "P", typ: "plocha", k: 7 });
    expect(rozlozIdMiesta("s1")).toEqual({ shapeId: "s1", typ: "sedadlo" });
    expect(jeMiestoPlochy("P::m7")).toBe(true);
    expect(jeMiestoPlochy("A::r0c0")).toBe(false);
    expect(jeMiestoPlochy(null)).toBe(false);
  });
});

describe("kapacitaMapy", () => {
  it("sčíta sedadlá a predajné plochy, kresby nie", () => {
    expect(kapacitaMapy(SALA)).toBe(6 + 3 + 145);
    expect(maPredajneMiesta(SALA)).toBe(true);
    expect(maPredajneMiesta([SALA[5], SALA[6]])).toBe(false);
  });
});

describe("volneMiestoPlochy", () => {
  it("dá prvé voľné miesto a null, keď je plná", () => {
    const plocha = tvar({ id: "T", kind: "standing", capacity: 3, predajNaMape: true });
    const obsadene = new Set([idMiestaPlochy("T", 1)]);
    expect(volneMiestoPlochy(plocha, (id) => obsadene.has(id))).toBe("T::m2");
    obsadene.add("T::m2").add("T::m3");
    expect(volneMiestoPlochy(plocha, (id) => obsadene.has(id))).toBeNull();
  });
});

describe("skupinyMiest", () => {
  it("rozdelí sálu na bloky a rady pre hromadné blokovanie", () => {
    const sk = skupinyMiest(SALA);
    const prizemie = sk.find((s) => s.nazov === "Prízemie")!;
    expect(prizemie.miesta).toHaveLength(6);
    expect(prizemie.rady.map((r) => r.nazov)).toEqual(["Rad A", "Rad B"]);
    const balkon = sk.find((s) => s.nazov === "Balkón")!;
    expect(balkon.rady).toEqual([
      { nazov: "Rad 1", miesta: ["s1", "s2"] },
      { nazov: "Rad 2", miesta: ["s3"] },
    ]);
    const plocha = sk.find((s) => s.plocha)!;
    expect(plocha.miesta).toHaveLength(145);
    expect(plocha.miesta[0]).toBe("P::m1");
    expect(sk.some((s) => s.nazov.startsWith("Státie"))).toBe(false);
  });
});

describe("skupinyMiest — sála kreslená po radoch", () => {
  const rad = (id: string, startRow: number, cols: number, label = ""): Shape =>
    tvar({ id, kind: "seats", rows: 1, cols, startRow, rowLabelMode: "123", label });

  it("jednoradové bloky zlúči do jednej skupiny s tlačidlami radov", () => {
    const sk = skupinyMiest([rad("a", 1, 12, "Sedenie"), rad("c", 3, 12), rad("b", 2, 13)]);
    expect(sk).toHaveLength(1);
    expect(sk[0].nazov).toBe("Sedenie");
    expect(sk[0].rady.map((r) => r.nazov)).toEqual(["Rad 1", "Rad 2", "Rad 3"]);
    expect(sk[0].rady[1].miesta).toHaveLength(13);
    expect(sk[0].rady[1].miesta[0]).toBe("b::r0c0");
    expect(sk[0].miesta).toHaveLength(37);
  });

  it("rôzne pomenované skupiny radov nezlieva", () => {
    const sk = skupinyMiest([rad("a", 1, 5, "Ľavá"), rad("b", 1, 5, "Pravá"), rad("c", 2, 5)]);
    expect(sk.map((s) => s.nazov).sort()).toEqual(["Pravá", "Sedadlá", "Ľavá"].sort());
  });
});

describe("popisyRadov", () => {
  const sedadlo = (id: string, label: string, row: string, x: number, y: number): Shape =>
    tvar({ id, kind: "seats", label, row, x, y, width: 13, height: 13 });

  it("rad cez dva sektory dostane číslo len na vonkajších koncoch", () => {
    const sala = [
      sedadlo("a1", "Vľavo", "1", 100, 50),
      sedadlo("a2", "Vľavo", "1", 116, 50),
      sedadlo("b1", "Vpravo", "1", 132, 50),
      sedadlo("b2", "Vpravo", "1", 148, 51),
      sedadlo("c1", "Vľavo", "2", 100, 66),
    ];
    const p = popisyRadov(sala);
    const rad1 = p.filter((x) => x.text === "1");
    expect(rad1).toHaveLength(2);
    expect(rad1.find((x) => x.zarovnanie === "right")!.x + rad1[0].sirka).toBeLessThan(100);
    expect(rad1.find((x) => x.zarovnanie === "left")!.x).toBeGreaterThan(161);
    expect(p.filter((x) => x.text === "2")).toHaveLength(2);
  });

  it("popis, ktorý by zasiahol do sedadla, vynechá", () => {
    const sala = [
      sedadlo("a1", "Vľavo", "1", 100, 50),
      sedadlo("b1", "Vpravo", "2", 118, 50), // tesne vedľa, iný rad
    ];
    const p = popisyRadov(sala);
    expect(p.find((x) => x.text === "1" && x.zarovnanie === "left")).toBeUndefined();
    expect(p.find((x) => x.text === "2" && x.zarovnanie === "right")).toBeUndefined();
    expect(p.find((x) => x.text === "1" && x.zarovnanie === "right")).toBeDefined();
  });

  it("mriežky a sedadlá bez radu nechá tak", () => {
    expect(
      popisyRadov(SALA.filter((s) => s.id !== "s1" && s.id !== "s2" && s.id !== "s3")),
    ).toEqual([]);
  });
});
