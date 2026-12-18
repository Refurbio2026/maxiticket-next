import { describe, expect, it } from "vitest";
import { presiel, rozhodniOffline, stavPoServeri, type StavVstupenky } from "./rozhodnutie";

const VONKU: StavVstupenky = { x: false, v: false, p: false };

describe("rozhodniOffline", () => {
  it("prvý vstup, druhý bez odchodu neprejde, po odchode opakovaný vstup", () => {
    const a = rozhodniOffline(VONKU, "in");
    expect(a.vysledok).toBe("valid");
    const b = rozhodniOffline(a.novy, "in");
    expect(b.vysledok).toBe("duplicate");
    expect(b.novy).toBeNull();
    const c = rozhodniOffline(a.novy, "out");
    expect(c.vysledok).toBe("exit");
    const d = rozhodniOffline(c.novy, "in");
    expect(d.vysledok).toBe("reentry");
  });

  it("odchod so vstupenkou, ktorá nie je vnútri, neprejde", () => {
    expect(rozhodniOffline(VONKU, "out").vysledok).toBe("not_inside");
  });

  it("neznáma a vrátená vstupenka neprejde ani dnu, ani von", () => {
    expect(rozhodniOffline(null, "in").vysledok).toBe("invalid");
    const vratena = { x: true, v: true, p: true };
    expect(rozhodniOffline(vratena, "in").vysledok).toBe("refunded");
    expect(rozhodniOffline(vratena, "out").vysledok).toBe("refunded");
  });

  it("vstupenka použitá pred stiahnutím (p) ide ako opakovaný vstup", () => {
    expect(rozhodniOffline({ x: false, v: false, p: true }, "in").vysledok).toBe("reentry");
  });
});

describe("stavPoServeri", () => {
  it("prevezme rozhodnutie servera", () => {
    expect(stavPoServeri(VONKU, "valid")).toEqual({ x: false, v: true, p: true });
    expect(stavPoServeri({ x: false, v: true, p: true }, "exit")).toEqual({ x: false, v: false, p: true });
    // Server povie „už je vnútri“ — zariadenie si to musí poznačiť.
    expect(stavPoServeri(VONKU, "duplicate")?.v).toBe(true);
    expect(stavPoServeri(VONKU, "refunded")?.x).toBe(true);
    expect(stavPoServeri(VONKU, "invalid")).toEqual(VONKU);
  });

  it("presiel", () => {
    expect(["valid", "reentry", "exit"].every((v) => presiel(v as never))).toBe(true);
    expect(["duplicate", "not_inside", "refunded", "invalid"].some((v) => presiel(v as never))).toBe(false);
  });
});
