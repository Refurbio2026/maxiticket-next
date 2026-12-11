import { describe, it, expect } from "vitest";
import { csvZaznamy } from "./csv-stream.ts";
import { AwinProvider, parsujDatum, eventimProvider } from "./awin.ts";
import { normalizujTicketmaster, TicketmasterProvider } from "./ticketmaster.ts";
import { orezRaw } from "./util.ts";
import { externalEventsEnabled, vsetciProvideri } from "./index.ts";
import { TiqetsProvider } from "./widgety.ts";

async function* kusy(...k: string[]) {
  for (const x of k) yield x;
}
async function zoznam<T>(g: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const x of g) out.push(x);
  return out;
}

describe("csvZaznamy", () => {
  it("zvláda úvodzovky, nové riadky v poli a hranice kúskov", async () => {
    const r = await zoznam(
      csvZaznamy(kusy('﻿ID,Name\n1,"Ahoj, ""svet"""\r\n2,"vi', 'ac\nriadkov"\n3,', "x")),
    );
    expect(r).toEqual([
      { id: "1", name: 'Ahoj, "svet"' },
      { id: "2", name: "viac\nriadkov" },
      { id: "3", name: "x" },
    ]);
  });
  it("úvodzovka na konci kúsku", async () => {
    const r = await zoznam(csvZaznamy(kusy('a\n"x"', '"y"\n')));
    expect(r).toEqual([{ a: 'x"y' }]);
  });
});

describe("parsujDatum", () => {
  it("miestny čas v zóne aj s letným časom", () => {
    expect(parsujDatum("2026-07-01 20:00", "Europe/Berlin")?.toISOString()).toBe(
      "2026-07-01T18:00:00.000Z",
    );
    expect(parsujDatum("01.01.2027 19:30", "Europe/Berlin")?.toISOString()).toBe(
      "2027-01-01T18:30:00.000Z",
    );
    expect(parsujDatum("2026-07-01T20:00:00+02:00", "UTC")?.toISOString()).toBe(
      "2026-07-01T18:00:00.000Z",
    );
    expect(parsujDatum("zajtra", "UTC")).toBeNull();
  });
});

describe("prázdne prostredie", () => {
  it("nikto nie je zapnutý a hlavný vypínač je vypnutý", () => {
    expect(vsetciProvideri({}).filter((p) => p.isEnabled())).toEqual([]);
    expect(externalEventsEnabled({})).toBe(false);
    expect(externalEventsEnabled({ EXTERNAL_EVENTS_ENABLED: "true" })).toBe(true);
  });
  it("vypnutý provider nič nesťahuje", async () => {
    const p = new TicketmasterProvider({});
    expect(await p.fetchEvents({ from: new Date(), to: new Date() })).toEqual([]);
  });
});

describe("AWIN deeplink", () => {
  it("cread.php s MID, publisherom a zakódovaným cieľom", () => {
    const p = eventimProvider({
      AWIN_PUBLISHER_ID: "123",
      AWIN_FEED_API_KEY: "k",
      EVENTIM_AWIN_MID: "11388",
    });
    expect(p.isEnabled()).toBe(true);
    const u = new URL(p.buildAffiliateUrl("https://www.eventim.de/e?a=1&b=2"));
    expect(u.origin + u.pathname).toBe("https://www.awin1.com/cread.php");
    expect(u.searchParams.get("awinmid")).toBe("11388");
    expect(u.searchParams.get("awinaffid")).toBe("123");
    expect(u.searchParams.get("ued")).toBe("https://www.eventim.de/e?a=1&b=2");
  });
  it("bez publishera sa nezapne", () => {
    expect(
      new AwinProvider(
        { EVENTIM_AWIN_MID: "1" },
        { id: "eventim", label: "E", prefix: "EVENTIM" },
      ).isEnabled(),
    ).toBe(false);
  });
});

describe("Tiqets", () => {
  it("parameter len na vlastnej doméne", () => {
    const p = new TiqetsProvider({ TIQETS_PARTNER_ID: "p1" });
    expect(p.buildAffiliateUrl("https://www.tiqets.com/en/x")).toContain("partner=p1");
    expect(p.buildAffiliateUrl("https://zly.example/x")).toBe("https://zly.example/x");
  });
});

describe("normalizujTicketmaster", () => {
  it("mapuje podujatie a odmietne bez času", () => {
    const n = normalizujTicketmaster(
      {
        id: "Z1",
        name: "Koncert",
        url: "https://www.ticketmaster.at/event/Z1",
        dates: { start: { dateTime: "2027-03-01T19:00:00Z" }, timezone: "Europe/Vienna" },
        priceRanges: [{ min: 40, max: 90, currency: "EUR" }],
        classifications: [{ segment: { name: "Music" } }],
        _embedded: {
          venues: [
            {
              name: "Stadthalle",
              city: { name: "Wien" },
              country: { countryCode: "at" },
              location: { latitude: "48.2", longitude: "16.3" },
            },
          ],
        },
      },
      "2026-12-11T00:00:00.000Z",
    );
    expect(n).toMatchObject({
      provider: "ticketmaster",
      city: "Wien",
      country_code: "AT",
      price_min: 40,
      price_max: 90,
      category: "Music",
      lat: 48.2,
    });
    expect(normalizujTicketmaster({ id: "Z2", name: "x", url: "https://a.b" }, "")).toBeNull();
  });
});

describe("orezRaw", () => {
  it("drží raw malý", () => {
    const r = orezRaw({ a: "x".repeat(5000), b: 1, c: { d: "y".repeat(1000) } }, ["a", "b", "c"]);
    expect(JSON.stringify(r).length).toBeLessThan(400);
    expect(r.b).toBe(1);
    expect(r.c).toBeUndefined();
  });
});

describe("Ticketmaster stránkovanie a delenie okien", () => {
  it("okno nad 1000 rozpolí, stránky číta do hĺbky 1000 a duplicity zlúči", async () => {
    const { vi } = await import("vitest");
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    const volania: URLSearchParams[] = [];
    const t0 = new Date("2027-01-01T00:00:00Z").getTime();
    const fetchMock = vi.fn(async (url: string) => {
      const q = new URL(url).searchParams;
      volania.push(q);
      const od = new Date(q.get("startDateTime")!).getTime();
      const dni = (new Date(q.get("endDateTime")!).getTime() - od) / 86_400_000;
      // Prvý týždeň okna má 1500 podujatí, zvyšok 300.
      const spolu = od < t0 + 7 * 86_400_000 && dni > 7 ? 1500 : 300;
      const page = Number(q.get("page"));
      const events = Array.from({ length: 200 }, (_, i) => ({
        id: `E${od}-${page * 200 + i}`,
        name: "x",
        url: "https://www.ticketmaster.de/e",
        dates: { start: { dateTime: new Date(od + 3_600_000).toISOString() } },
      }));
      return new Response(
        JSON.stringify({
          _embedded: { events },
          page: { totalElements: spolu, totalPages: Math.ceil(spolu / 200), number: page },
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const p = new TicketmasterProvider({
        TICKETMASTER_API_KEY: "k",
        TICKETMASTER_COUNTRIES: "AT",
      });
      const beh = p.fetchEvents({
        from: new Date("2027-01-01T00:00:00Z"),
        to: new Date("2027-01-15T00:00:00Z"),
      });
      await vi.runAllTimersAsync();
      const vysledok = await beh;
      // Okno 14 dní (1500) → dve polovice po 7 dňoch (300 = 2 stránky).
      expect(volania.filter((q) => q.get("page") === "0").length).toBe(3);
      expect(volania.every((q) => Number(q.get("page")) * 200 < 1000)).toBe(true);
      expect(volania.every((q) => q.get("countryCode") === "AT")).toBe(true);
      // Prvá strana celého okna sa pri rozpolení zahodí: 2 polovice × 2 strany × 200.
      expect(vysledok.length).toBe(800);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
