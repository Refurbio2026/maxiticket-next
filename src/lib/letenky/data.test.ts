import { describe, expect, it } from "vitest";
import {
  hlavnyKod,
  nazovMesta,
  odkazNaLet,
  rozbalOdpoved,
  vyberAkcie,
  vyberDestinacie,
} from "./data";

const NOW = new Date("2027-01-01T00:00:00Z");
const p = (price: number, dep = "2027-02-10T08:00:00Z", extra: Record<string, unknown> = {}) => ({
  price,
  airline: "FR",
  flight_number: 123,
  departure_at: dep,
  return_at: "2027-02-14T20:00:00Z",
  expires_at: "2027-01-05T00:00:00Z",
  ...extra,
});

describe("rozbalOdpoved", () => {
  it("rozbalí ponuky podľa počtu prestupov a zlúči letiská do mesta", () => {
    const r = rozbalOdpoved(
      "BTS",
      { data: { BCN: { "0": p(60), "1": p(40) }, CIA: { "0": p(55) }, LGW: { "0": p(70) } } },
      NOW,
    );
    expect(r.map((x) => [x.destination, x.prestupy, x.price])).toEqual([
      ["BCN", 0, 60],
      ["BCN", 1, 40],
      ["FCO", 0, 55],
      ["LON", 0, 70],
    ]);
  });

  it("zahodí vypršané, odletené a neplatné ponuky aj nezmyselnú odpoveď", () => {
    const r = rozbalOdpoved(
      "BTS",
      {
        data: {
          AAA: { "0": p(50, "2027-02-01T00:00:00Z", { expires_at: "2026-12-30T00:00:00Z" }) },
          BBB: { "0": p(50, "2026-12-20T00:00:00Z") },
          CCC: { "0": p(0) },
          DDD: { x: p(10) },
        },
      },
      NOW,
    );
    expect(r).toEqual([]);
    expect(rozbalOdpoved("BTS", null, NOW)).toEqual([]);
    expect(rozbalOdpoved("BTS", { data: [] }, NOW)).toEqual([]);
    expect(rozbalOdpoved("BTS", { success: false }, NOW)).toEqual([]);
  });

  it("zlučuje všetky letiská z návrhu", () => {
    for (const [k, v] of [
      ["ROM", "FCO"],
      ["BGY", "MXP"],
      ["LIN", "MXP"],
      ["MIL", "MXP"],
      ["STN", "LON"],
      ["SEN", "LON"],
      ["ORY", "PAR"],
      ["BVA", "PAR"],
      ["CDG", "PAR"],
      ["BCN", "BCN"],
    ])
      expect(hlavnyKod(k)).toBe(v);
  });
});

describe("výber ponúk", () => {
  const ponuky = rozbalOdpoved(
    "BTS",
    {
      data: {
        STN: { "0": p(45) },
        LTN: { "0": p(30) },
        BCN: { "0": p(80), "1": p(35) },
        ATH: { "1": p(90) },
        VIE: { "0": p(5) },
      },
    },
    NOW,
  ).concat(rozbalOdpoved("VIE", { data: { BCN: { "0": p(50) }, LHR: { "0": p(25) } } }, NOW));

  it("akcie: len priame lety, každá destinácia raz, najlacnejšia zo všetkých odletov", () => {
    const a = vyberAkcie(ponuky);
    expect(a.map((x) => [x.origin, x.destination, x.price])).toEqual([
      ["VIE", "LON", 25],
      ["VIE", "BCN", 50],
    ]);
  });

  it("akcie: najviac 8", () => {
    const veľa = Array.from({ length: 12 }, (_, i) => ({
      ...ponuky[0],
      destination: `D${i}`,
      price: 100 - i,
    }));
    expect(vyberAkcie(veľa)).toHaveLength(8);
    expect(vyberAkcie(veľa)[0].price).toBe(89);
  });

  it("destinácie: uprednostní priamy let, inak najlacnejšiu ponuku, bez ceny vynechá", () => {
    const d = vyberDestinacie(
      ponuky.filter((x) => x.origin === "BTS"),
      ["BCN", "LON", "ATH", "PMI"],
    );
    expect(d.map((x) => [x.destination, x.prestupy, x.price])).toEqual([
      ["BCN", 0, 80],
      ["LON", 0, 30],
      ["ATH", 1, 90],
    ]);
  });
});

describe("odkaz na let", () => {
  it("skladá adresu fly.maxisky.eu s dátumami", () => {
    expect(
      odkazNaLet({
        origin: "BTS",
        destination: "BCN",
        departure_at: "2027-02-10T08:00:00+01:00",
        return_at: "2027-02-14T20:00:00+01:00",
      }),
    ).toBe(
      "https://fly.maxisky.eu/flights/?origin_iata=BTS&destination_iata=BCN&adults=1&currency=eur&depart_date=2027-02-10&return_date=2027-02-14",
    );
  });
});

describe("názov mesta", () => {
  it("hľadá aj pod kódom zlúčeného mesta, inak vráti kód", () => {
    const m = { ROM: "Rome", MIL: "Milan", BCN: "Barcelona" };
    expect(nazovMesta("FCO", m)).toBe("Rome");
    expect(nazovMesta("MXP", m)).toBe("Milan");
    expect(nazovMesta("BCN", m)).toBe("Barcelona");
    expect(nazovMesta("XYZ", m)).toBe("XYZ");
  });
});
