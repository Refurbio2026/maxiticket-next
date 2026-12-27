import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

import { krokyHotove, type SprievodcaStav } from "./sprievodca-podujatia";
import { formatCena, MENY_PODUJATIA } from "./meny";
import { klucPermanentky, platiPermanentka } from "./permanentky.server";
import { hashKluca, novyKluc, podpisWebhooku, PREFIX_KLUCA } from "./verejne-api.server";

const zaklad: SprievodcaStav = {
  title: "Vianočný koncert",
  category: "Koncert",
  description: "",
  venue_id: "",
  venue: "Dom kultúry",
  city: "Pezinok",
  address: "",
  event_date: "2027-03-01",
  event_time: "19:00",
  tickets: [{ name: "Vstupné", price: "12,50", quantity: "" }],
};
const dnes = new Date("2027-01-10T10:00:00Z");

describe("sprievodca založením podujatia", () => {
  it("úplne vyplnený sprievodca má všetky kroky hotové", () => {
    expect(krokyHotove(zaklad, dnes)).toEqual([true, true, true, true, true]);
  });
  it("termín v minulosti a vstupenka bez ceny neprejdú", () => {
    const k = krokyHotove(
      { ...zaklad, event_date: "2026-12-01", tickets: [{ name: "A", price: "", quantity: "" }] },
      dnes,
    );
    expect(k[2]).toBe(false);
    expect(k[3]).toBe(false);
    expect(k[4]).toBe(false);
  });
  it("miesto stačí vybrať z číselníka", () => {
    expect(krokyHotove({ ...zaklad, venue: "", city: "", venue_id: "x" }, dnes)[1]).toBe(true);
  });
});

describe("meny", () => {
  it("podujatie predáva len v menách, ktoré vedia brány", () => {
    expect([...MENY_PODUJATIA]).toEqual(["EUR", "CZK"]);
  });
  it("formátuje cenu v mene podujatia", () => {
    expect(formatCena(12.5, "EUR").replace(/\s/g, " ")).toBe("12,50 €");
    expect(formatCena(350, "CZK").replace(/\s/g, " ")).toBe("350 CZK");
    expect(formatCena(9, null).replace(/\s/g, " ")).toBe("9,00 €");
  });
});

describe("permanentky", () => {
  const pass = { id: "p", group_id: "g", permanentka: true, status: "published" };
  const ciel = { id: "e", group_id: "g", permanentka: false, status: "published" };
  it("platí na podujatie z tej istej skupiny", () => {
    expect(platiPermanentka(pass, ciel)).toBe(true);
  });
  it("neplatí v inej skupine, bez skupiny, po zrušení ani bez príznaku", () => {
    expect(platiPermanentka(pass, { ...ciel, group_id: "h" })).toBe(false);
    expect(platiPermanentka({ ...pass, group_id: null }, { ...ciel, group_id: null })).toBe(false);
    expect(platiPermanentka({ ...pass, status: "cancelled" }, ciel)).toBe(false);
    expect(platiPermanentka({ ...pass, permanentka: false }, ciel)).toBe(false);
  });
  it("stav skenera sa vedie zvlášť pre každý termín", () => {
    expect(klucPermanentky("t1", "d1")).not.toBe(klucPermanentky("t1", "d2"));
  });
});

describe("verejné API", () => {
  it("kľúč má prefix a v databáze ide len jeho odtlačok", () => {
    const k = novyKluc();
    expect(k.kluc.startsWith(PREFIX_KLUCA)).toBe(true);
    expect(k.hash).toBe(hashKluca(k.kluc));
    expect(k.hash).not.toContain(k.kluc);
    expect(k.prefix).toBe(k.kluc.slice(0, 12));
  });
  it("podpis webhooku závisí od času aj tela", () => {
    const a = podpisWebhooku("whsec_x", '{"a":1}', 100);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(podpisWebhooku("whsec_x", '{"a":1}', 101)).not.toBe(a);
    expect(podpisWebhooku("whsec_x", '{"a":2}', 100)).not.toBe(a);
  });
});
