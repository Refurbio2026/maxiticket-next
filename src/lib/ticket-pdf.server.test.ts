import { describe, it, expect } from "vitest";
import { newDoc } from "./pdf-base.server";
import { generateTicketsPdfBase64, zalom, zalomNazov } from "./ticket-pdf.server";

const sirka = 178; // A4 bez okrajov

describe("zalom", () => {
  it("krátky text nechá na jednom riadku", () => {
    const doc = newDoc();
    doc.setFontSize(11);
    expect(zalom(doc, "14. 1. 2027 · 19:00", sirka, 3)).toEqual(["14. 1. 2027 · 19:00"]);
  });

  it("dlhý text oreže na maxLines a posledný riadok skončí „…“ v šírke", () => {
    const doc = newDoc();
    doc.setFontSize(11);
    const lines = zalom(doc, "Veľmi dlhé miesto konania ".repeat(30), 80, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    for (const l of lines) expect(doc.getTextWidth(l)).toBeLessThanOrEqual(80);
  });
});

describe("zalomNazov", () => {
  it("krátky názov ostane na 23 pt", () => {
    const doc = newDoc();
    expect(zalomNazov(doc, "Test 3", sirka)).toEqual({ lines: ["Test 3"], size: 23 });
  });

  it("dlhý názov najprv zmenšuje písmo a až potom skracuje", () => {
    const doc = newDoc();
    const nazov =
      "Veľký novoročný galakoncert Slovenskej filharmónie so sólistami Štátnej opery a hosťami z Viedne, Budapešti a Prahy – ďakovné turné 2027 ku 75. výročiu";
    const r = zalomNazov(doc, nazov, sirka);
    expect(r.size).toBe(17);
    expect(r.lines.length).toBeLessThanOrEqual(3);
    expect(r.lines.at(-1)?.endsWith("…")).toBe(true);
  });
});

describe("generateTicketsPdfBase64", () => {
  it("objednávka s viacerými vstupenkami má stranu na každú", async () => {
    const b64 = await generateTicketsPdfBase64({
      orderId: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
      customerEmail: "a@b.sk",
      event: {
        title: "Štefanská zábava",
        event_date: "2027-01-14",
        event_time: "19:00",
        venue: "KD",
        city: "Ľubochňa",
      },
      tickets: [
        { seat_label: "Rad 1 · 1", qr_code: "MT2.a.b", has_seat: true },
        { seat_label: "Vstupenka", qr_code: "MT2.c.d", has_seat: false },
      ],
    });
    const pdf = Buffer.from(b64, "base64");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect((pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
  });
});
