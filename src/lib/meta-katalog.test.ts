import { describe, expect, it } from "vitest";
import type { EventRecord } from "./events.functions";
import { cistyText, najnizsiaCena, polozkyKatalogu, xmlKatalogu } from "./meta-katalog";

const O = "https://eticketo.eu";
const IMG = `${O}/og.png`;

function ev(p: Partial<EventRecord>): EventRecord {
  return {
    id: "e1",
    organizer_id: "o1",
    title: "Koncert",
    slug: "koncert-bratislava-2027",
    category: "Koncert",
    vat_rate: null,
    currency: "EUR",
    permanentka: false,
    menne_vstupenky: false,
    max_tickets_per_person: null,
    facebook_event_url: null,
    media_links: [],
    gallery: [],
    event_date: "2027-02-01",
    event_time: "19:00",
    venue: "Dom kultúry",
    city: "Bratislava",
    status: "published",
    created_at: "2026-12-01",
    tickets: [],
    dates: [{ id: "d1", event_date: "2027-02-01", event_time: "19:00:00", status: "on_sale" }],
    ...p,
  } as EventRecord;
}

describe("Meta katalóg", () => {
  it("id položky je id podujatia (rovnaké ako content_ids v pixeli)", () => {
    const [p] = polozkyKatalogu([ev({})], O, "2026-12-29", IMG);
    expect(p.id).toBe("e1");
    expect(p.link).toBe(`${O}/podujatia/koncert-bratislava-2027`);
    expect(p.custom_label_0).toBe("2027-02-01 19:00");
    expect(p.availability).toBe("in stock");
  });

  it("vynechá nezverejnené, zrušené a odohrané podujatia", () => {
    const r = polozkyKatalogu(
      [
        ev({ id: "draft", status: "draft" }),
        ev({
          id: "stare",
          dates: [{ id: "x", event_date: "2026-12-01", event_time: "19:00", status: "on_sale" }],
        }),
        ev({
          id: "zrusene",
          dates: [{ id: "y", event_date: "2027-03-01", event_time: "19:00", status: "cancelled" }],
        }),
        ev({ id: "ok" }),
      ],
      O,
      "2026-12-29",
      IMG,
    );
    expect(r.map((p) => p.id)).toEqual(["ok"]);
  });

  it("vypredané alebo len na pokladni je out of stock", () => {
    const [p] = polozkyKatalogu(
      [
        ev({
          dates: [
            { id: "a", event_date: "2027-02-01", event_time: "19:00", status: "sold_out" },
            { id: "b", event_date: "2027-02-02", event_time: "19:00", status: "box_office" },
          ],
        }),
      ],
      O,
      "2026-12-29",
      IMG,
    );
    expect(p.availability).toBe("out of stock");
  });

  it("cena = najnižšia cena typu vstupenky, inak základná, s menou", () => {
    expect(
      najnizsiaCena(ev({ base_price: 30, tickets: [{ price: 18 }, { price: 12.5 }] as never })),
    ).toBe(12.5);
    expect(najnizsiaCena(ev({ base_price: 20 }))).toBe(20);
    const [p] = polozkyKatalogu([ev({ base_price: 9, currency: "czk" })], O, "2026-12-29", IMG);
    expect(p.price).toBe("9.00 CZK");
  });

  it("bez https obrázka použije náhradný", () => {
    const [p] = polozkyKatalogu([ev({ image_url: "http://x/y.jpg" })], O, "2026-12-29", IMG);
    expect(p.image_link).toBe(IMG);
  });

  it("XML je escapované a má polia g:", () => {
    const x = xmlKatalogu(
      polozkyKatalogu([ev({ title: 'Rock & Roll "live"' })], O, "2026-12-29", IMG),
      O,
    );
    expect(x).toContain("<g:title>Rock &amp; Roll &quot;live&quot;</g:title>");
    expect(x).toContain("<g:condition>new</g:condition>");
    expect(x).toContain('xmlns:g="http://base.google.com/ns/1.0"');
  });

  it("čistý text skráti a odstráni značky", () => {
    expect(cistyText("<b>Ahoj</b>\n\n## svet", 100)).toBe("Ahoj svet");
    expect(cistyText("abcdef", 4)).toBe("abc…");
  });
});
