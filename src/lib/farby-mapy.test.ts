import { describe, expect, it } from "vitest";
import {
  KLUC_VIP,
  KLUC_ZAKLADNE,
  PALETA_ZON,
  klucZony,
  tvarPoctu,
  zonyLegendy,
} from "./farby-mapy";
import type { Shape } from "./layout-types";

const sedadla = (priceCategory?: string): Shape =>
  ({
    id: Math.random().toString(36),
    kind: "seats",
    x: 0,
    y: 0,
    width: 20,
    height: 20,
    priceCategory,
  }) as Shape;

describe("farby mapy", () => {
  it("skloňuje 1 / 2–4 / 5+", () => {
    expect(tvarPoctu(1)).toBe("1");
    expect(tvarPoctu(2)).toBe("2_4");
    expect(tvarPoctu(4)).toBe("2_4");
    expect(tvarPoctu(5)).toBe("5");
    expect(tvarPoctu(0)).toBe("5");
  });

  it("kategória ide rovnakou cestou ako cena: zóna → VIP → základ", () => {
    const zony = { "kategória a": 20 };
    expect(klucZony("Kategória A", false, zony)).toBe("kategória a");
    expect(klucZony("Neznáma", true, zony)).toBe(KLUC_VIP);
    expect(klucZony(undefined, false, zony)).toBe(KLUC_ZAKLADNE);
  });

  it("legenda má každú kategóriu raz, zoradenú podľa ceny, VIP len ak existuje", () => {
    const shapes = [
      sedadla("Kategória B"),
      sedadla("Kategória A"),
      sedadla("Kategória A"),
      sedadla(),
    ];
    const l = zonyLegendy(shapes, { "kategória a": 25, "kategória b": 18 }, 15, 40, "Základné");
    expect(l.map((z) => [z.nazov, z.cena])).toEqual([
      ["Kategória A", 25],
      ["Kategória B", 18],
      ["Základné", 15],
    ]);
    expect(l.some((z) => z.kluc === KLUC_VIP)).toBe(false);
    expect(new Set(l.map((z) => z.farba)).size).toBe(3);
  });

  it("paleta neobsahuje farbu vybraného ani obsadeného miesta", () => {
    expect(PALETA_ZON).not.toContain("#ffb020");
    expect(PALETA_ZON).not.toContain("#4a4d5e");
  });
});
