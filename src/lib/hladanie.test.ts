import { describe, expect, it } from "vitest";
import { sedi, vRozsahuDatumov } from "./hladanie";

describe("hladanie", () => {
  it("ignoruje diakritiku, veľkosť a poradie slov", () => {
    expect(sedi("novak bbd", ["Ján Novák", "BBD – Tučniak"])).toBe(true);
    expect(sedi("TUČNIAK", ["tucniak"])).toBe(true);
    expect(sedi("novak hamlet", ["Ján Novák", "BBD"])).toBe(false);
    expect(sedi("  ", ["x"])).toBe(true);
    expect(sedi("42", [null, 42, undefined])).toBe(true);
  });
  it("rozsah dátumov vrátane hraníc", () => {
    expect(vRozsahuDatumov("2026-12-20T10:00:00Z", "2026-12-20", "2026-12-20")).toBe(true);
    expect(vRozsahuDatumov("2026-12-21", undefined, "2026-12-20")).toBe(false);
    expect(vRozsahuDatumov(null, "2026-01-01")).toBe(false);
    expect(vRozsahuDatumov(null)).toBe(true);
  });
});
