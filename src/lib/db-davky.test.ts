import { describe, it, expect } from "vitest";
import { poDavkach, vsetkyPreHodnoty, vsetkyStrany, STRANA } from "./db-davky.server";

/** Falošný PostgREST: vráti najviac 1000 riadkov z daného poľa. */
function tabulka(n: number) {
  const riadky = Array.from({ length: n }, (_, i) => ({ id: i }));
  return (od: number, doRiadku: number) =>
    Promise.resolve({ data: riadky.slice(od, Math.min(doRiadku + 1, od + STRANA)), error: null });
}

describe("vsetkyStrany", () => {
  it("načíta všetko aj nad 1000 riadkov", async () => {
    expect((await vsetkyStrany(tabulka(2500))).length).toBe(2500);
    expect((await vsetkyStrany(tabulka(1000))).length).toBe(1000);
    expect((await vsetkyStrany(tabulka(0))).length).toBe(0);
  });
  it("chybu nezamlčí", async () => {
    await expect(
      vsetkyStrany(() => Promise.resolve({ data: null, error: { message: "boom" } })),
    ).rejects.toThrow("boom");
  });
});

describe("dávky", () => {
  it("rozdelí po 100", () => {
    expect(poDavkach(Array.from({ length: 250 }, (_, i) => i)).map((d) => d.length)).toEqual([
      100, 100, 50,
    ]);
  });
  it("vsetkyPreHodnoty spojí výsledky všetkých dávok", async () => {
    const hodnoty = Array.from({ length: 230 }, (_, i) => i);
    const videne: number[] = [];
    const out = await vsetkyPreHodnoty(hodnoty, (davka) => {
      videne.push(davka.length);
      return Promise.resolve({ data: davka.map((id) => ({ id })), error: null });
    });
    expect(videne).toEqual([100, 100, 30]);
    expect(out.length).toBe(230);
  });
});
