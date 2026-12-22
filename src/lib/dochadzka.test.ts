import { describe, expect, it } from "vitest";
import { bratislavaNaIso, casBa, denBa, dniMesiaca, hodiny, popisHodin } from "./dochadzka";

describe("dochádzka — čas v Bratislave", () => {
  it("zimný čas (UTC+1)", () => {
    expect(bratislavaNaIso("2026-12-22", "08:00")).toBe("2026-12-22T07:00:00.000Z");
  });
  it("letný čas (UTC+2)", () => {
    expect(bratislavaNaIso("2026-07-01", "08:30")).toBe("2026-07-01T06:30:00.000Z");
  });
  it("nesprávny tvar", () => {
    expect(bratislavaNaIso("2026-12-22", "25:00")).toBeNull();
    expect(bratislavaNaIso("22.12.2026", "08:00")).toBeNull();
  });
  it("späť na HH:MM a deň", () => {
    expect(casBa("2026-12-22T07:05:00.000Z")).toBe("08:05");
    expect(denBa(new Date("2026-12-21T23:30:00.000Z"))).toBe("2026-12-22");
  });
});

describe("dochádzka — hodiny", () => {
  it("odpracovaný čas", () => {
    expect(hodiny("2026-12-22T07:00:00Z", "2026-12-22T15:30:00Z")).toBe(8.5);
    expect(hodiny("2026-12-22T07:00:00Z", null)).toBeNull();
    expect(popisHodin(8.5)).toBe("8 h 30 min");
    expect(popisHodin(8)).toBe("8 h");
    expect(popisHodin(null)).toBe("—");
  });
  it("hranice mesiaca", () => {
    expect(dniMesiaca("2026-02")).toEqual({ od: "2026-02-01", do: "2026-02-28" });
    expect(dniMesiaca("2026-12")).toEqual({ od: "2026-12-01", do: "2026-12-31" });
  });
});
