import { describe, expect, it } from "vitest";
import type { EventRecord } from "@/hooks/use-events";
import { dniSPodujatim, kartyDoHero, nazovBezHodnoty, tentoVikend } from "./hero-podujatia";

const ev = (id: string, title: string, event_date: string, base_price = 10, city = "Bratislava") =>
  ({ id, title, event_date, base_price, city, tickets: [], dates: [] }) as unknown as EventRecord;

describe("kartyDoHero", () => {
  const poukazy = [
    ev("p30", "Darčekový poukaz do bábkového divadla 30€", "2026-12-31", 30),
    ev("p50", "Darčekový poukaz do bábkového divadla 50€", "2026-12-31", 50),
    ev("p20", "Darčekový poukaz do bábkového divadla 20€", "2026-12-31", 20),
  ];

  it("skutočné podujatia majú prednosť pred poukazmi", () => {
    const k = kartyDoHero(
      [...poukazy, ev("a", "Trojkráľový koncert", "2027-01-06"), ev("b", "Kresadlo", "2027-01-10")],
      "2026-12-30",
    );
    expect(k.map((x) => x.nazov)).toEqual(["Trojkráľový koncert", "Kresadlo"]);
  });

  it("poukazy líšiace sa hodnotou sú jedna karta s cenou od", () => {
    const k = kartyDoHero([...poukazy, ev("a", "Trojkráľový koncert", "2027-01-06")], "2026-12-30");
    expect(k).toHaveLength(2);
    expect(k[1].nazov).toBe("Darčekový poukaz do bábkového divadla");
    expect(k[1].hodnoty).toEqual([20, 30, 50]);
    expect(k[1].cenaOd).toBe(20);
    expect(k[1].podujatie.id).toBe("p20");
    expect(k[1].ids.sort()).toEqual(["p20", "p30", "p50"]);
  });

  it("minulé podujatia vynechá", () => {
    expect(kartyDoHero([ev("x", "Staré", "2026-01-01")], "2026-12-30")).toEqual([]);
  });

  it("rovnaký názov v inom meste nezlúči", () => {
    const k = kartyDoHero(
      [
        ev("a", "Turné 2027", "2027-01-06", 10, "Nitra"),
        ev("b", "Turné 2027", "2027-01-07", 10, "Žilina"),
      ],
      "2026-12-30",
    );
    expect(k.map((x) => x.ids.length)).toEqual([1, 1]);
  });
});

describe("pomocníci", () => {
  it("nazovBezHodnoty", () => {
    expect(nazovBezHodnoty("Darčekový poukaz do bábkového divadla 20€")).toBe(
      "Darčekový poukaz do bábkového divadla",
    );
  });
  it("tentoVikend", () => {
    expect(tentoVikend(new Date(2026, 11, 30))).toEqual({ od: "2027-01-02", do: "2027-01-03" });
    expect(tentoVikend(new Date(2027, 0, 3))).toEqual({ od: "2027-01-02", do: "2027-01-03" });
  });
  it("dniSPodujatim berie termíny", () => {
    const e = {
      ...ev("a", "A", "2027-01-06"),
      dates: [{ event_date: "2027-01-06" }, { event_date: "2027-01-08" }],
    } as unknown as EventRecord;
    expect([...dniSPodujatim([e], "2027-01-07")]).toEqual(["2027-01-08"]);
  });
});
