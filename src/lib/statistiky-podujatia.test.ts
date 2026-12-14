import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

import {
  sektorSedadla,
  vypocitajStatistiky,
  type ObjRow,
  type VstupVypoctu,
} from "./statistiky-podujatia.server";

const now = new Date("2026-12-14T12:00:00Z");

function obj(p: Partial<ObjRow> & { id: string }): ObjRow {
  return {
    created_at: "2026-12-10T10:00:00Z",
    paid_at: "2026-12-10T10:05:00Z",
    status: "paid",
    channel: "web",
    payment_method: null,
    total_amount: 0,
    refunded_amount: 0,
    discount_amount: 0,
    promo_code: null,
    payment_vs: null,
    receipt_number: null,
    expires_at: null,
    customer_name: "Ján Novák",
    ...p,
  };
}

function vstup(p: Partial<VstupVypoctu> = {}): VstupVypoctu {
  return {
    objednavky: [
      // web: 2 sedadlá v zóne VIP, kupón
      obj({ id: "a", total_amount: 54, discount_amount: 6, promo_code: "leto" }),
      // pokladňa: 3 státie, jedna vstupenka vrátená
      obj({
        id: "b",
        channel: "pos",
        payment_method: "cash",
        total_amount: 30,
        refunded_amount: 10,
        paid_at: "2026-12-11T18:00:00Z",
      }),
      // bezplatná
      obj({ id: "c", total_amount: 0, payment_method: "free" }),
      // celá vrátená
      obj({ id: "d", status: "refunded", total_amount: 10, refunded_amount: 10 }),
      // čaká na platbu a drží 2 miesta
      obj({ id: "e", status: "pending", paid_at: null, expires_at: "2026-12-14T13:00:00Z" }),
      // vypršaná — nepočíta sa nikde
      obj({ id: "f", status: "expired", paid_at: null, total_amount: 99 }),
    ],
    polozky: [
      {
        order_id: "a",
        label: "Prízemie · Rad 1 · 1",
        quantity: 1,
        unit_price: 30,
        seat_id: "s1::r1c1",
        ticket_type_id: null,
      },
      {
        order_id: "a",
        label: "Prízemie · Rad 1 · 2",
        quantity: 1,
        unit_price: 30,
        seat_id: "s1::r1c2",
        ticket_type_id: null,
      },
      {
        order_id: "b",
        label: "Státie",
        quantity: 3,
        unit_price: 10,
        seat_id: null,
        ticket_type_id: "t1",
      },
      {
        order_id: "c",
        label: "Státie",
        quantity: 1,
        unit_price: 0,
        seat_id: null,
        ticket_type_id: "t1",
      },
      {
        order_id: "d",
        label: "Státie",
        quantity: 1,
        unit_price: 10,
        seat_id: null,
        ticket_type_id: "t1",
      },
      {
        order_id: "e",
        label: "Státie",
        quantity: 2,
        unit_price: 10,
        seat_id: null,
        ticket_type_id: "t1",
      },
      {
        order_id: "f",
        label: "Státie",
        quantity: 9,
        unit_price: 11,
        seat_id: null,
        ticket_type_id: "t1",
      },
    ],
    vstupenky: [
      { order_id: "a", seat_id: "s1::r1c1", refunded_at: null },
      { order_id: "a", seat_id: "s1::r1c2", refunded_at: null },
      { order_id: "b", seat_id: null, refunded_at: null },
      { order_id: "b", seat_id: null, refunded_at: null },
      { order_id: "b", seat_id: null, refunded_at: "2026-12-12T09:00:00Z" },
      { order_id: "c", seat_id: null, refunded_at: null },
      { order_id: "d", seat_id: null, refunded_at: "2026-12-12T09:00:00Z" },
    ],
    typyVstupeniek: new Map([["t1", "Státie"]]),
    zonaTvaru: new Map([["s1", "VIP"]]),
    kapacita: 100,
    od: null,
    do: null,
    sNakupmi: true,
    now,
    ...p,
  };
}

describe("vypocitajStatistiky", () => {
  it("počíta prehľad rovnako ako predaj_podujati", () => {
    const s = vypocitajStatistiky(vstup());
    expect(s.prehlad.predane).toBe(5); // 2 + 2 + 1
    expect(s.prehlad.trzba).toBe(74); // 54 + 20 + 0 + 0
    expect(s.prehlad.objednavky).toBe(3); // d je celá vrátená
    expect(s.prehlad.priemerna_objednavka).toBeCloseTo(24.67, 2);
    expect(s.prehlad.rezervovane).toBe(2);
    expect(s.prehlad.refundovane).toBe(2);
    expect(s.prehlad.bezplatne).toBe(1);
    expect(s.prehlad.volne).toBe(93); // 100 − 5 − 2
    expect(s.prehlad.obsadenost).toBeCloseTo(0.05);
    expect(s.prehlad.kanaly.pos).toEqual({ vstupenky: 2, trzba: 20, objednavky: 1 });
    expect(s.prehlad.kanaly.web.vstupenky).toBe(3);
  });

  it("rozpis po dňoch sedí so súčtami prehľadu", () => {
    const s = vypocitajStatistiky(vstup());
    const v = s.po_dnoch.reduce((a, r) => a + r.vstupenky, 0);
    const t = s.po_dnoch.reduce((a, r) => a + r.trzba, 0);
    expect(v).toBe(5);
    expect(t).toBeCloseTo(74, 2);
    const vip = s.po_dnoch.find((r) => r.kategoria === "VIP")!;
    expect(vip).toMatchObject({
      sektor: "Prízemie",
      typ: "Kupón LETO",
      vstupenky: 2,
      kanal: "web",
    });
    expect(s.po_dnoch.find((r) => r.kanal === "pos")).toMatchObject({
      kategoria: "Státie",
      sektor: "—",
      vstupenky: 2,
      trzba: 20,
    });
  });

  it("kumulatívny priebeh rastie a dni bez predaja doplní", () => {
    const s = vypocitajStatistiky(vstup());
    expect(s.dni.map((d) => d.d)).toEqual(["2026-12-10", "2026-12-11"]);
    expect(s.dni.at(-1)).toMatchObject({ kv: 5, kt: 74 });
  });

  it("obdobie filtruje podľa dňa nákupu, kapacita ostáva celková", () => {
    const s = vypocitajStatistiky(vstup({ od: "2026-12-11", do: "2026-12-11" }));
    expect(s.prehlad.predane).toBe(2);
    expect(s.prehlad.trzba).toBe(20);
    expect(s.prehlad.volne).toBe(93);
    expect(s.nakupy!.map((n) => n.id)).toEqual(["b"]);
  });

  it("bez práva na nákupy nevráti žiadne meno zákazníka", () => {
    const s = vypocitajStatistiky(vstup({ sNakupmi: false }));
    expect(s.nakupy).toBeNull();
    expect(JSON.stringify(s)).not.toContain("Novák");
  });

  it("sektor berie z popisu sedadla", () => {
    expect(sektorSedadla("Prízemie Vľavo · Rad 2 · 13")).toBe("Prízemie Vľavo");
    expect(sektorSedadla("Vstupenka")).toBe("—");
  });
});
