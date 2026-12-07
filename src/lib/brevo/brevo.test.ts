import { describe, it, expect } from "vitest";
import { atributyKontaktu, jeOdhlasenie } from "./brevo";

describe("atribúty kontaktu pre Brevo", () => {
  it("bez nákupov má aspoň dátum súhlasu a nulu", () => {
    expect(
      atributyKontaktu(
        { first_name: null, last_name: null, consent_at: "2026-12-07T10:00:00Z" },
        null,
      ),
    ).toEqual({ ETICKETO_SUHLAS: "2026-12-07", ETICKETO_NAKUPY: 0 });
  });
  it("segmenty z nákupov a meno", () => {
    const a = atributyKontaktu(
      { first_name: "Jana", last_name: "Nová", consent_at: "2026-12-07T10:00:00Z" },
      { nakupy: 3, posledny_nakup: "2026-11-30", kategorie: "Divadlo, Koncert", mesta: "Trenčín" },
    );
    expect(a).toMatchObject({
      FIRSTNAME: "Jana",
      LASTNAME: "Nová",
      ETICKETO_NAKUPY: 3,
      ETICKETO_POSLEDNY_NAKUP: "2026-11-30",
      ETICKETO_KATEGORIE: "Divadlo, Koncert",
      ETICKETO_MESTA: "Trenčín",
    });
  });
});

describe("udalosti webhooku", () => {
  it("odhlásenie a spam áno, otvorenie e-mailu nie", () => {
    expect(jeOdhlasenie("unsubscribed")).toBe(true);
    expect(jeOdhlasenie("spam")).toBe(true);
    expect(jeOdhlasenie("opened")).toBe(false);
    expect(jeOdhlasenie(undefined)).toBe(false);
  });
});
