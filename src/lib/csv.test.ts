import { describe, it, expect } from "vitest";
import { zostavCsv } from "./csv";

describe("zostavCsv", () => {
  const stlpce = [
    { nazov: "Názov", hodnota: (r: { n: string; c: number | null }) => r.n },
    { nazov: "Cena", hodnota: (r: { n: string; c: number | null }) => r.c },
  ];
  it("BOM, bodkočiarka a úvodzovky", () => {
    const csv = zostavCsv([{ n: 'Štúdio "L+S"; Bratislava', c: 12.5 }], stlpce);
    expect(csv.startsWith("\ufeff")).toBe(true);
    expect(csv).toContain('"Názov";"Cena"');
    expect(csv).toContain('"Štúdio ""L+S""; Bratislava";"12.5"');
  });
  it("vzorec v bunke sa vypne", () => {
    const csv = zostavCsv([{ n: '=HYPERLINK("x")', c: null }], stlpce);
    expect(csv).toContain("\"'=HYPERLINK");
    expect(csv).toContain(';""');
  });
});
