import { describe, it, expect } from "vitest";
import { newDoc } from "./pdf-base.server";
import { textUsporiadatela } from "./ticket-branding.server";
import {
  generateEventTicketsPdfBase64,
  generateTicketsPdfBase64,
  hexNaRgb,
  riadkyOrganizatora,
  rozlozStranu,
  textNaPodklad,
  zalom,
  zalomNazov,
} from "./ticket-pdf.server";

const sirka = 93; // A6 bez okrajov

const DLHY_NAZOV =
  "Veľký novoročný galakoncert Slovenskej filharmónie so sólistami Štátnej opery a hosťami z Viedne, Budapešti a Prahy – ďakovné turné 2027 ku 75. výročiu";

describe("zalom", () => {
  it("krátky text nechá na jednom riadku", () => {
    const doc = newDoc([105, 148]);
    doc.setFontSize(11);
    expect(zalom(doc, "14. 1. 2027 · 19:00", sirka, 3)).toEqual(["14. 1. 2027 · 19:00"]);
  });

  it("dlhý text oreže na maxLines a posledný riadok skončí „…“ v šírke", () => {
    const doc = newDoc([105, 148]);
    doc.setFontSize(11);
    const lines = zalom(doc, "Veľmi dlhé miesto konania ".repeat(30), 80, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    for (const l of lines) expect(doc.getTextWidth(l)).toBeLessThanOrEqual(80);
  });
});

describe("zalomNazov", () => {
  it("krátky názov ostane na 15 pt", () => {
    const doc = newDoc([105, 148]);
    expect(zalomNazov(doc, "Test 3", sirka)).toEqual({ lines: ["Test 3"], size: 15 });
  });

  it("dlhý názov najprv zmenšuje písmo a až potom skracuje", () => {
    const doc = newDoc([105, 148]);
    const r = zalomNazov(doc, DLHY_NAZOV, sirka);
    expect(r.size).toBe(11.5);
    expect(r.lines.length).toBeLessThanOrEqual(3);
    expect(r.lines.at(-1)?.endsWith("…")).toBe(true);
  });
});

describe("rozlozStranu — nič nezasiahne do pätky", () => {
  const udalost = {
    title: DLHY_NAZOV,
    event_date: "2027-01-14",
    event_time: "19:00",
    venue: "Mestské kultúrne stredisko Ľubochňa, veľká sála s balkónom a prístavbou ".repeat(2),
    city: "Ľubochňa",
  };

  it("krátka vstupenka má QR 40 mm", () => {
    const doc = newDoc([105, 148]);
    const r = rozlozStranu(doc, {
      index: 0,
      total: 1,
      event: { ...udalost, title: "Test 3", venue: "KD" },
      seatLabel: "Vstupenka",
      hasSeat: false,
      qrCode: "MT2.62b540a1f5bb4bc4847feaf99e3c1933.AbCdEfGh",
      orderId: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
      holder: "Ján Novák",
    });
    expect(r.qr).toBe(40);
    expect(r.spodok).toBeLessThanOrEqual(r.limit);
  });

  it("najhorší prípad (dlhý názov, miesto, sektor, e-mail, pečiatka) sa zmestí", () => {
    const doc = newDoc([105, 148]);
    const r = rozlozStranu(doc, {
      index: 0,
      total: 1,
      event: udalost,
      seatLabel: "Prízemie vľavo pri balkóne a lóžach pre hostí · Rad 14 · 112",
      hasSeat: true,
      qrCode: "MT2.62b540a1f5bb4bc4847feaf99e3c1933.AbCdEfGh",
      orderId: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
      holder: "Mária Terézia Novotná-Ďurovičová",
      extra: [["E-mail", "velmi.dlhy.email.zakaznika@nejaka-firma-s-dlhou-domenou.sk"]],
      stamp: "POUŽITÁ 14. 1. 2027 19:02:11",
    });
    expect(r.qr).toBeGreaterThanOrEqual(30);
    expect(r.spodok).toBeLessThanOrEqual(r.limit);
  });
});

describe("farba organizátora", () => {
  it("prijme len #RRGGBB", () => {
    expect(hexNaRgb("#12AB34")).toEqual({ r: 18, g: 171, b: 52 });
    expect(hexNaRgb("red")).toBeNull();
    expect(hexNaRgb("#12AB3")).toBeNull();
    expect(hexNaRgb(null)).toBeNull();
  });
  it("na svetlom páse tmavé písmo, na tmavom biele", () => {
    expect(textNaPodklad({ r: 255, g: 230, b: 0 })).not.toEqual({ r: 255, g: 255, b: 255 });
    expect(textNaPodklad({ r: 20, g: 40, b: 120 })).toEqual({ r: 255, g: 255, b: 255 });
  });
});

const strany = (b64: string) => {
  const pdf = Buffer.from(b64, "base64");
  const t = pdf.toString("latin1");
  return {
    hlavicka: pdf.subarray(0, 5).toString(),
    pocet: (t.match(/\/Type \/Page\b/g) ?? []).length,
    // A6 = 105 × 148 mm = 297,64 × 419,53 pt
    a6: [...t.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].every(
      (m) => Math.abs(Number(m[1]) - 297.64) < 0.5 && Math.abs(Number(m[2]) - 419.53) < 0.5,
    ),
  };
};

describe("generateTicketsPdfBase64", () => {
  it("objednávka s viacerými vstupenkami má A6 stranu na každú", async () => {
    const b64 = await generateTicketsPdfBase64({
      orderId: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
      customerEmail: "a@b.sk",
      customerName: "Ján Novák",
      event: {
        title: "Štefanská zábava",
        event_date: "2027-01-14",
        event_time: "19:00",
        venue: "KD",
        city: "Ľubochňa",
      },
      tickets: [
        { seat_label: "Sála · Rad 1 · 1", qr_code: "MT2.a.b", has_seat: true },
        { seat_label: "Vstupenka", qr_code: "MT2.c.d", has_seat: false },
      ],
      branding: { nazov: "Bábkové divadlo", farba: "#1E3A8A" },
    });
    const s = strany(b64);
    expect(s.hlavicka).toBe("%PDF-");
    expect(s.pocet).toBe(2);
    expect(s.a6).toBe(true);
  });

  it("hromadné PDF podujatia je tiež A6", async () => {
    const b64 = await generateEventTicketsPdfBase64({
      event: { title: "X", event_date: "2027-01-14", event_time: "19:00", venue: "KD", city: "" },
      tickets: [
        {
          seat_label: "Vstupenka",
          has_seat: false,
          qr_code: "MT2.a.b",
          order_id: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
          customer_name: "Ján",
          customer_email: "a@b.sk",
          used_at: null,
        },
      ],
    });
    const s = strany(b64);
    expect(s.pocet).toBe(1);
    expect(s.a6).toBe(true);
  });
});

describe("údaje organizátora na vstupenke", () => {
  const usporiadatel = textUsporiadatela({
    company_name:
      "Bratislavské bábkové divadlo, príspevková organizácia Bratislavského samosprávneho kraja",
    ico: "00164861",
    billing_address: "Dunajská 36\n811 08 Bratislava",
  });

  it("skladá usporiadateľa z vyplnených údajov", () => {
    expect(
      textUsporiadatela({
        company_name: "Divadlo s. r. o.",
        ico: "123",
        billing_address: "Hlavná 1\nPezinok",
      }),
    ).toBe("Usporiadateľ: Divadlo s. r. o., IČO 123, Hlavná 1, Pezinok");
    expect(textUsporiadatela({ display_name: "Kino" })).toBe("Usporiadateľ: Kino");
    expect(textUsporiadatela({})).toBeNull();
  });

  it("dlhý text oreže na 4 riadky a nezasiahne do QR ani pätky", () => {
    const doc = newDoc([105, 148]);
    const riadky = riadkyOrganizatora(doc, {
      usporiadatel,
      info: "Informácie a rezervácie: 02/52 63 23 06, pokladňa otvorená hodinu pred začiatkom predstavenia. ".repeat(
        4,
      ),
    });
    expect(riadky.length).toBe(4);
    expect(riadky[3].endsWith("…")).toBe(true);
    const rezerva = riadky.length * 2.5 + 1.5;
    const r = rozlozStranu(
      doc,
      {
        index: 0,
        total: 1,
        event: {
          title: DLHY_NAZOV,
          event_date: "2027-01-14",
          event_time: "19:00",
          venue: "Veľká sála ".repeat(8),
          city: "Bratislava",
        },
        seatLabel: "Prízemie vľavo · Rad 14 · 112",
        hasSeat: true,
        qrCode: "MT2.62b540a1f5bb4bc4847feaf99e3c1933.AbCdEfGh",
        orderId: "62b540a1-f5bb-4bc4-847f-eaf99e3c1933",
        holder: "Mária Terézia Novotná-Ďurovičová",
      },
      rezerva,
    );
    expect(r.qr).toBeGreaterThanOrEqual(30);
    expect(r.spodok).toBeLessThanOrEqual(r.limit);
  });

  it("bez údajov nezaberie miesto", () => {
    expect(riadkyOrganizatora(newDoc([105, 148]), {})).toEqual([]);
  });
});
