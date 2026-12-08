import { describe, expect, it } from "vitest";
import { slabyPredaj } from "./slaby-predaj";

describe("slabyPredaj", () => {
  const dnes = "2026-12-08";
  it("blízke podujatie s nízkou obsadenosťou", () => {
    expect(slabyPredaj({ termin: "2026-12-20", obsadenost: 0.1 }, dnes)).toEqual({ dni: 12 });
    expect(slabyPredaj({ termin: "2026-12-08", obsadenost: 0 }, dnes)).toEqual({ dni: 0 });
  });
  it("vzdialené, dobre predané, odohrané alebo bez kapacity nie", () => {
    expect(slabyPredaj({ termin: "2026-12-23", obsadenost: 0.1 }, dnes)).toBeNull();
    expect(slabyPredaj({ termin: "2026-12-20", obsadenost: 0.3 }, dnes)).toBeNull();
    expect(slabyPredaj({ termin: "2026-12-07", obsadenost: 0 }, dnes)).toBeNull();
    expect(slabyPredaj({ termin: "2026-12-20", obsadenost: null }, dnes)).toBeNull();
    expect(slabyPredaj({ termin: null, obsadenost: 0 }, dnes)).toBeNull();
  });
});
