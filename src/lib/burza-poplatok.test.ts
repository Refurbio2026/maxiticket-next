import { describe, expect, it } from "vitest";
import { poplatokBurzy, vyplataZBurzy } from "./burza-poplatok";

const n = { pct: 5, min: 0.5 };

describe("poplatokBurzy", () => {
  it("percento z ceny nad minimom", () => {
    expect(poplatokBurzy(40, n)).toBe(2);
    expect(poplatokBurzy(25, n)).toBe(1.25);
  });
  it("minimum pri lacnej vstupenke", () => {
    expect(poplatokBurzy(8, n)).toBe(0.5);
  });
  it("nikdy viac než celá suma", () => {
    expect(poplatokBurzy(0.3, n)).toBe(0.3);
  });
  it("nulová alebo záporná suma bez poplatku", () => {
    expect(poplatokBurzy(0, n)).toBe(0);
    expect(poplatokBurzy(-5, n)).toBe(0);
  });
  it("vypnutý poplatok", () => {
    expect(poplatokBurzy(40, { pct: 0, min: 0 })).toBe(0);
  });
  it("zaokrúhlenie na centy", () => {
    expect(poplatokBurzy(12.99, n)).toBe(0.65);
  });
});

describe("vyplataZBurzy", () => {
  it("suma = poplatok + výplata", () => {
    const v = vyplataZBurzy(12.99, n);
    expect(v).toEqual({ suma: 12.99, poplatok: 0.65, vyplata: 12.34 });
  });
  it("lacná vstupenka", () => {
    expect(vyplataZBurzy(0.3, n)).toEqual({ suma: 0.3, poplatok: 0.3, vyplata: 0 });
  });
});
