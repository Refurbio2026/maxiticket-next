import { describe, expect, it } from "vitest";
import { dniMesiaca, druhObjednavky, zostavPrehlad, type ObjednavkaPrehladu } from "./pos-prehlad";

const o = (x: Partial<ObjednavkaPrehladu> & { id: string }): ObjednavkaPrehladu => ({
  channel: "pos",
  payment_method: "cash",
  status: "paid",
  total_amount: 10,
  refunded_amount: null,
  paid_at: "2026-12-22T10:00:00Z",
  ...x,
});

describe("druhObjednavky", () => {
  it("pokladňa podľa spôsobu platby, inak online", () => {
    expect(druhObjednavky({ channel: "pos", payment_method: "card" })).toBe("card");
    expect(druhObjednavky({ channel: "pos", payment_method: "free" })).toBe("free");
    expect(druhObjednavky({ channel: "pos", payment_method: null })).toBe("cash");
    expect(druhObjednavky({ channel: "web", payment_method: "card" })).toBe("online");
    expect(druhObjednavky({ channel: null, payment_method: null })).toBe("online");
  });
});

describe("zostavPrehlad", () => {
  const vst = new Map([
    ["a", { vydane: 2, platne: 2 }],
    ["b", { vydane: 1, platne: 1 }],
    ["c", { vydane: 3, platne: 0 }],
    ["d", { vydane: 4, platne: 4 }],
    ["e", { vydane: 1, platne: 1 }],
  ]);
  const objednavky = [
    o({ id: "a", total_amount: 20 }),
    o({ id: "b", payment_method: "card", total_amount: 15 }),
    o({ id: "c", status: "refunded", total_amount: 30 }), // storno z pokladne bez sumy
    o({ id: "d", channel: "web", payment_method: null, total_amount: 40, refunded_amount: 10 }),
    o({ id: "e", payment_method: "free", total_amount: 0, paid_at: "2026-12-01T23:30:00Z" }),
  ];

  it("rozpíše počty a sumy podľa spôsobu", () => {
    const p = zostavPrehlad(objednavky, vst);
    const r = Object.fromEntries(p.riadky.map((x) => [x.druh, x]));
    expect(r.cash).toMatchObject({
      objednavky: 2,
      vstupenky: 5,
      platne: 2,
      brutto: 50,
      vratene: 30,
      netto: 20,
    });
    expect(r.card).toMatchObject({ objednavky: 1, vstupenky: 1, netto: 15 });
    expect(r.online).toMatchObject({
      objednavky: 1,
      vstupenky: 4,
      brutto: 40,
      vratene: 10,
      netto: 30,
    });
    expect(r.free).toMatchObject({ objednavky: 1, vstupenky: 1, netto: 0 });
    expect(r.transfer.objednavky).toBe(0);
    expect(p.spolu).toMatchObject({
      objednavky: 5,
      vstupenky: 11,
      platne: 8,
      brutto: 105,
      vratene: 40,
      netto: 65,
    });
    expect(p.dni).toEqual([]);
  });

  it("mesačný rozpis má všetky dni a deň v slovenskom čase", () => {
    const p = zostavPrehlad(objednavky, vst, "2026-12");
    expect(p.dni).toHaveLength(31);
    // 1. 12. 23:30 UTC = 2. 12. 00:30 v Bratislave
    expect(p.dni[0].vstupenky).toBe(0);
    expect(p.dni[1].vstupenky).toBe(1);
    const d22 = p.dni[21];
    expect(d22.sumy).toMatchObject({ cash: 20, card: 15, online: 30 });
    expect(d22.spolu).toBe(65);
  });

  it("dni mesiaca vrátane februára", () => {
    expect(dniMesiaca("2027-02")).toHaveLength(28);
    expect(dniMesiaca("2028-02")).toHaveLength(29);
  });
});
