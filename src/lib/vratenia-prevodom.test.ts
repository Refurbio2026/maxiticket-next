import { describe, it, expect } from "vitest";
import { chybaPredSchvalenim, mozePrejst, sepaPrikaz, sepaText } from "./vratenia-prevodom";

const PLATITEL = { iban: "SK3112000000198742637541", nazov: "MaxiTicket s.r.o." };
const PRIJEMCA = "SK0809000000000123123123";

describe("vrátenia prevodom", () => {
  it("prechody stavov", () => {
    expect(mozePrejst("requested", "approved")).toBe(true);
    expect(mozePrejst("requested", "sent")).toBe(false);
    expect(mozePrejst("sent", "requested")).toBe(false);
    expect(mozePrejst("confirmed", "rejected")).toBe(false);
    expect(mozePrejst("rejected", "requested")).toBe(true);
  });

  it("schválenie vyžaduje platný IBAN a meno", () => {
    expect(chybaPredSchvalenim({ iban: null, holder_name: "A", amount: 5 })).toContain(
      "chýba IBAN zákazníka",
    );
    expect(chybaPredSchvalenim({ iban: "SK00123", holder_name: "A", amount: 5 })).toContain(
      "IBAN nie je platný",
    );
    expect(chybaPredSchvalenim({ iban: PRIJEMCA, holder_name: "Ján", amount: 5 })).toEqual([]);
  });

  it("SEPA text bez diakritiky a nebezpečných znakov", () => {
    expect(sepaText("Ľubomír Šťastný <&>", 70)).toBe("Lubomir Stastny");
  });

  it("príkaz pain.001 so súčtom a VS", () => {
    const xml = sepaPrikaz({
      platitel: PLATITEL,
      idDavky: "VRAT-1",
      vytvorene: "2026-12-08T10:00:00.000Z",
      splatnost: "2026-12-09",
      polozky: [
        { id: "a", amount: 10.1, iban: PRIJEMCA, holder_name: "Ján Novák", sprava: "x", vs: "123" },
        { id: "b", amount: 0.2, iban: PRIJEMCA, holder_name: "Eva", sprava: "y" },
      ],
    });
    expect(xml).toContain("<NbOfTxs>2</NbOfTxs>");
    expect(xml).toContain("<CtrlSum>10.30</CtrlSum>");
    expect(xml).toContain("<EndToEndId>/VS123/SS/KS</EndToEndId>");
    expect(xml).toContain("<Nm>Jan Novak</Nm>");
    expect(xml).toContain(`<IBAN>${PRIJEMCA}</IBAN>`);
  });

  it("príkaz odmietne neplatný IBAN", () => {
    expect(() =>
      sepaPrikaz({
        platitel: PLATITEL,
        idDavky: "X",
        vytvorene: "2026-12-08T10:00:00Z",
        splatnost: "2026-12-09",
        polozky: [{ id: "a", amount: 1, iban: "SK0000", holder_name: "A", sprava: "x" }],
      }),
    ).toThrow();
  });
});
