import { describe, expect, it } from "vitest";
import { postavScenu, rozostup, stavyMiest } from "./sala-3d";
import type { HallLayout, Shape } from "./layout-types";

const sala = (shapes: Shape[], type: HallLayout["type"] = "divadlo"): HallLayout => ({
  id: "l",
  name: "Test",
  type,
  shapes,
  created_at: "",
  updated_at: "",
});
const vstup = { inventory: [], selected: [], basePrice: 10, vipPrice: 20 };

// Importovaná sála: samostatné sedadlá, rad 1 hore, bez javiska.
const importovana: Shape[] = [];
for (let r = 0; r < 10; r++)
  for (let c = 0; c < 12; c++)
    importovana.push({
      id: `s${r}-${c}`,
      kind: "seats",
      x: 100 + c * 16,
      y: 100 + r * 16,
      width: 13,
      height: 13,
      row: String(r + 1),
      seatNumber: c + 1,
      label: "Prízemie",
      priceCategory: "Prízemie",
    });

describe("3D scéna sály", () => {
  it("rozostup sedadiel sa odvodí z rozloženia", () => {
    expect(rozostup(importovana.map((s) => ({ x: s.x, y: s.y })))).toBe(16);
  });

  it("javisko bez kresby je pred prvým radom, rady stúpajú dozadu", () => {
    const sc = postavScenu(sala(importovana), vstup);
    expect(sc.miesta).toHaveLength(120);
    const rad = (n: number) => sc.miesta.filter((m) => m.label.includes(`Rad ${n} `));
    const z1 = rad(1)[0].z;
    const z10 = rad(10)[0].z;
    expect(z1).toBeGreaterThan(0); // pred javiskom
    expect(z10).toBeGreaterThan(z1);
    expect(rad(10)[0].y).toBeGreaterThan(rad(1)[0].y);
    // ~0,55 m medzi susednými sedadlami v rade
    const r1 = rad(1).sort((a, b) => a.x - b.x);
    expect(r1[1].x - r1[0].x).toBeCloseTo(0.55, 2);
    // stred radu hľadí rovno na javisko
    expect(Math.abs(r1[6].yaw)).toBeLessThan(0.15);
    expect(sc.javisko.z).toBeLessThan(0);
  });

  it("ID, popis a cena mriežky sú rovnaké ako v 2D mape", () => {
    const sc = postavScenu(
      sala([
        { id: "st", kind: "stage", x: 0, y: 0, width: 300, height: 60, label: "PÓDIUM" },
        {
          id: "b",
          kind: "seats",
          x: 0,
          y: 120,
          width: 200,
          height: 100,
          rows: 2,
          cols: 3,
          priceCategory: "VIP",
        },
      ]),
      {
        inventory: [{ seat_id: "b::r1c2", status: "sold" }],
        selected: ["b::r0c0"],
        basePrice: 10,
        vipPrice: 20,
        zonePrices: { vip: 35 },
      },
    );
    const m = Object.fromEntries(sc.miesta.map((x) => [x.id, x]));
    expect(Object.keys(m).sort()).toEqual([
      "b::r0c0",
      "b::r0c1",
      "b::r0c2",
      "b::r1c0",
      "b::r1c1",
      "b::r1c2",
    ]);
    expect(m["b::r0c1"].label).toBe("Sektor · Rad A · 2");
    expect(m["b::r0c1"].price).toBe(35);
    expect(m["b::r1c2"].stav).toBe("sold");
    expect(m["b::r0c0"].stav).toBe("selected");
    expect(sc.javisko.nazov).toBe("PÓDIUM");
  });

  it("balkón je vyššie ako prízemie v rovnakej vzdialenosti", () => {
    const sc = postavScenu(
      sala([
        {
          id: "a",
          kind: "seats",
          x: 0,
          y: 300,
          width: 13,
          height: 13,
          label: "Prízemie",
          row: "1",
          seatNumber: 1,
        },
        {
          id: "b",
          kind: "seats",
          x: 16,
          y: 300,
          width: 13,
          height: 13,
          label: "Balkón",
          row: "1",
          seatNumber: 1,
        },
      ]),
      vstup,
    );
    const [a, b] = sc.miesta;
    expect(b.y - a.y).toBeGreaterThan(3);
  });

  it("stavy sa prepočítajú bez prestavby", () => {
    expect(
      stavyMiest(
        [{ id: "a" }, { id: "b" }, { id: "c" }],
        [{ seat_id: "b", status: "reserved" }],
        ["c"],
      ),
    ).toEqual(["available", "reserved", "selected"]);
  });
});
