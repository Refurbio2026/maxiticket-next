import { describe, expect, it } from "vitest";
import { cenaTypu, percentoTypu, popisTypu, sumaZlavyTypu } from "./typ-vstupenky";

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

describe("zľava o sumu (ET-165)", () => {
  it("odpočíta sumu od ceny každej zóny zvlášť", () => {
    const zlava3 = { price: 0, discount_amount: 3 };
    expect(cenaTypu(zlava3, 25)).toBe(22);
    expect(cenaTypu(zlava3, 20)).toBe(17);
    expect(cenaTypu(zlava3, 15)).toBe(12);
  });

  it("cena nikdy neklesne pod nulu", () => {
    expect(cenaTypu({ price: 0, discount_amount: 10 }, 7)).toBe(0);
  });

  it("zaokrúhli na centy a berie aj text", () => {
    expect(cenaTypu({ price: 0, discount_amount: "2.5" }, 9.99)).toBe(7.49);
  });

  it("percento má prednosť, nulová suma znamená pevnú cenu", () => {
    expect(sumaZlavyTypu({ price: 0, discount_pct: 50, discount_amount: 3 })).toBeNull();
    expect(cenaTypu({ price: 0, discount_pct: 50, discount_amount: 3 }, 20)).toBe(10);
    expect(cenaTypu({ price: 4, discount_amount: 0 }, 20)).toBe(4);
  });

  it("popis", () => {
    expect(popisTypu({ price: 0, discount_amount: 3 })).toBe("−3.00 €");
  });
});
