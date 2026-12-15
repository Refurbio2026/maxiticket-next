import { describe, expect, it } from "vitest";
import { cenaTypu, percentoTypu, popisTypu } from "./typ-vstupenky";

describe("cena typu vstupenky", () => {
  it("pevná cena nezávisí od základu", () => {
    expect(cenaTypu({ price: 5 }, 20)).toBe(5);
    expect(cenaTypu({ price: "7.5", discount_pct: null }, 0)).toBe(7.5);
  });

  it("percento sa počíta zo základu a zaokrúhli na centy", () => {
    expect(cenaTypu({ price: 0, discount_pct: 50 }, 20)).toBe(10);
    expect(cenaTypu({ price: 0, discount_pct: "33" }, 9.99)).toBe(6.69);
    expect(cenaTypu({ price: 0, discount_pct: 100 }, 12)).toBe(0);
  });

  it("nulové alebo prázdne percento znamená pevnú cenu", () => {
    expect(percentoTypu({ price: 3, discount_pct: 0 })).toBeNull();
    expect(cenaTypu({ price: 3, discount_pct: 0 }, 20)).toBe(3);
  });

  it("popis", () => {
    expect(popisTypu({ price: 0, discount_pct: 50 })).toBe("−50 %");
    expect(popisTypu({ price: 5 })).toBe("5.00 €");
  });
});
