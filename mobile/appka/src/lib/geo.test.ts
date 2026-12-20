import { describe, expect, it } from "vitest";
import { km, maTerminV, sedi, vOkoli } from "./geo";
import type { PodujatieAppky } from "./protokol";

const p = (x: Partial<PodujatieAppky>): PodujatieAppky => ({
  id: "1", cesta: "/podujatia/x", nazov: "Tučniak", kategoria: "Divadlo", mesto: "Bratislava",
  miesto: "BBD", obrazok: null, cenaOd: 10, lat: 48.1453, lng: 17.118,
  terminy: [{ id: "t", datum: "2027-01-23", cas: "10:00", stav: "on_sale" }], ...x,
});

describe("geo", () => {
  it("Bratislava – Trnava je asi 45 km", () => {
    const d = km({ lat: 48.1486, lng: 17.1077 }, { lat: 48.3774, lng: 17.5872 });
    expect(d).toBeGreaterThan(40);
    expect(d).toBeLessThan(47);
  });
  it("okruh vyradí vzdialené a bez súradníc, radí podľa vzdialenosti", () => {
    const ja = { lat: 48.1486, lng: 17.1077 };
    const z = vOkoli(
      [
        p({ id: "trnava", lat: 48.3774, lng: 17.5872 }),
        p({ id: "bbd" }),
        p({ id: "nic", lat: null, lng: null }),
        p({ id: "kosice", lat: 48.7164, lng: 21.2611 }),
      ],
      ja,
      50,
    );
    expect(z.map((x) => x.id)).toEqual(["bbd", "trnava"]);
  });
  it("hľadanie bez diakritiky a termín v rozsahu", () => {
    expect(sedi(p({}), "tucniak bratislava")).toBe(true);
    expect(sedi(p({}), "hamlet")).toBe(false);
    expect(maTerminV(p({}), "2027-01-01", "2027-01-31")).toBe(true);
    expect(maTerminV(p({}), "2027-02-01")).toBe(false);
  });
});
