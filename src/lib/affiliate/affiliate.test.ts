import { describe, it, expect, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { csvZaznamy } from "./csv-stream.ts";
import { AwinMerchantProvider, parsujDatum, parsujMerchantov, awinProvideri } from "./awin.ts";
import { normalizujTicketmaster, TicketmasterProvider } from "./ticketmaster.ts";
import { orezRaw } from "./util.ts";
import {
  chybyKonfiguracie,
  externalEventsEnabled,
  nazovProvidera,
  PROVIDER_REGEX,
  vsetciProvideri,
} from "./index.ts";
import { TiqetsProvider } from "./tiqets.ts";
import { GetYourGuideProvider } from "./gyg.ts";
import { StubHubProvider, smieSekundarnyTrh } from "./stubhub.ts";
import { classicticProvider, tickadooProvider } from "./odkazy.ts";
import { dedupKluc, deduplikuj, normalizujText, prioritaProviderov } from "./dedup.ts";

async function* kusy(...k: string[]) {
  for (const x of k) yield x;
}
async function zoznam<T>(g: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const x of g) out.push(x);
  return out;
}
const q = (url: string) => new URL(url).searchParams;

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
    expect(await zoznam(csvZaznamy(kusy('a\n"x"', '"y"\n')))).toEqual([{ a: 'x"y' }]);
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
  it("nikto nie je zapnutý, hlavný vypínač je vypnutý, žiadna chyba", () => {
    expect(vsetciProvideri({}).filter((p) => p.isEnabled())).toEqual([]);
    expect(chybyKonfiguracie({})).toEqual([]);
    expect(externalEventsEnabled({})).toBe(false);
    expect(externalEventsEnabled({ EXTERNAL_EVENTS_ENABLED: "true" })).toBe(true);
  });
  it("vypnutý provider nič nesťahuje", async () => {
    const p = new TicketmasterProvider({});
    expect(await p.fetchEvents({ from: new Date(), to: new Date() })).toEqual([]);
  });
  it("všetky id providerov spĺňajú check v databáze", () => {
    const env = { AWIN_MERCHANTS: "eventim_de:11388:1:Eventim DE" };
    for (const p of vsetciProvideri(env)) expect(p.id).toMatch(PROVIDER_REGEX);
  });
});

describe("AWIN_MERCHANTS", () => {
  it("CSV aj JSON, chybná položka sa preskočí bez pádu", () => {
    const csv = parsujMerchantov({
      AWIN_MERCHANTS:
        "eventim_de:11388:555:Eventim DE, ticketio_de:124006::ticket.io, tiqets_uk:12430:1|2:Tiqets:experiences, Zly Slug:1:2:x, bez_mid::1:y",
    });
    expect(csv.merchanti.map((m) => [m.slug, m.mid, m.feedIds, m.label, m.kind])).toEqual([
      ["eventim_de", "11388", ["555"], "Eventim DE", "events"],
      ["ticketio_de", "124006", [], "ticket.io", "events"],
      ["tiqets_uk", "12430", ["1", "2"], "Tiqets", "experiences"],
    ]);
    expect(csv.chyby).toHaveLength(2);

    const json = parsujMerchantov({
      AWIN_MERCHANTS: JSON.stringify([
        {
          slug: "eventim_uk",
          mid: "15330",
          feedIds: ["9"],
          label: "Eventim UK",
          fields: { start_at: "Custom_1", nic: "x" },
        },
      ]),
    });
    expect(json.merchanti[0].fields).toEqual({ start_at: "custom_1" });
    expect(parsujMerchantov({ AWIN_MERCHANTS: "[zly json" }).chyby).toHaveLength(1);
  });
  it("label do UI podľa konfigurácie", () => {
    const env = { AWIN_MERCHANTS: "eventim_de:11388:1:Eventim DE" };
    expect(nazovProvidera(env, "awin:eventim_de")).toBe("Eventim DE");
    expect(nazovProvidera(env, "ticketmaster")).toBe("Ticketmaster");
  });
});

describe("buildAffiliateUrl", () => {
  it("AWIN: cread.php s merchantom, publisherom, clickref a cieľom", () => {
    const [p] = awinProvideri({
      AWIN_PUBLISHER_ID: "123",
      AWIN_MERCHANTS: "eventim_de:11388:1:Eventim DE",
    }).provideri;
    const u = p.buildAffiliateUrl("https://www.eventim.de/e?a=1&b=2", "ab-12");
    expect(u.startsWith("https://www.awin1.com/cread.php?")).toBe(true);
    expect(q(u).get("awinmid")).toBe("11388");
    expect(q(u).get("awinaffid")).toBe("123");
    expect(q(u).get("clickref")).toBe("ab12");
    expect(q(u).get("ued")).toBe("https://www.eventim.de/e?a=1&b=2");
    // Hotový aw_deep_link dostane clickref, cudzí odkaz nie.
    expect(
      q(p.withClickId("https://www.awin1.com/pclick.php?p=1&a=123", "c1")).get("clickref"),
    ).toBe("c1");
    expect(p.withClickId("https://www.eventim.de/x", "c1")).toBe("https://www.eventim.de/x");
  });
  it("Ticketmaster: odkaz z API sa nemení (Impact)", () => {
    const p = new TicketmasterProvider({ TICKETMASTER_API_KEY: "k" });
    expect(p.buildAffiliateUrl("https://www.ticketmaster.at/e/1")).toBe(
      "https://www.ticketmaster.at/e/1",
    );
    expect(p.withClickId("https://www.ticketmaster.at/e/1")).toBe(
      "https://www.ticketmaster.at/e/1",
    );
  });
  it("Tiqets: partner a kampaň len na vlastnej doméne", () => {
    const p = new TiqetsProvider({ TIQETS_PARTNER_ID: "p1" });
    const u = p.buildAffiliateUrl("https://www.tiqets.com/en/x", "c9");
    expect(q(u).get("partner")).toBe("p1");
    expect(q(u).get("tq_campaign")).toBe("c9");
    expect(p.buildAffiliateUrl("https://zly.example/x")).toBe("https://zly.example/x");
    expect(p.searchUrl("Vienna")).toContain("q=Vienna");
    expect(new TiqetsProvider({}).searchUrl("Vienna")).toBeNull();
  });
  it("GetYourGuide: partner_id a cmp", () => {
    const p = new GetYourGuideProvider({ GYG_PARTNER_ID: "G1" });
    const u = p.buildAffiliateUrl("https://www.getyourguide.com/vienna-l7/", "c2");
    expect(q(u).get("partner_id")).toBe("G1");
    expect(q(u).get("cmp")).toBe("c2");
    expect(p.canImport()).toBe(false);
    expect(new GetYourGuideProvider({ GYG_PARTNER_ID: "G1", GYG_API_KEY: "k" }).canImport()).toBe(
      true,
    );
  });
  it("StubHub: Partnerize camref, pubref a zakódovaný cieľ", () => {
    const p = new StubHubProvider({ STUBHUB_AFFILIATE_ID: "1100l5" });
    expect(p.buildAffiliateUrl("https://www.stubhub.com/x?y=1", "c3")).toBe(
      "https://stubhub.prf.hn/click/camref:1100l5/pubref:c3/destination:https%3A%2F%2Fwww.stubhub.com%2Fx%3Fy%3D1",
    );
    expect(p.withClickId(p.buildAffiliateUrl("https://www.stubhub.com/x"), "c4")).toContain(
      "/pubref:c4/",
    );
    expect(p.canImport()).toBe(false);
  });
  it("Classictic / tickadoo: bez šablóny vypnuté, so šablónou dosadí url, id aj clickid", () => {
    expect(classicticProvider({ CLASSICTIC_AFFILIATE_ID: "a" }).isEnabled()).toBe(false);
    const p = tickadooProvider({
      TICKADOO_AFFILIATE_ID: "t7",
      TICKADOO_LINK_TEMPLATE: "https://go.example/?aff={id}&sub={clickid}&to={url}",
    });
    expect(p.isEnabled()).toBe(true);
    const u = p.buildAffiliateUrl("https://www.tickadoo.com/a?b=1", "c5");
    expect(q(u).get("aff")).toBe("t7");
    expect(q(u).get("sub")).toBe("c5");
    expect(q(u).get("to")).toBe("https://www.tickadoo.com/a?b=1");
    expect(q(p.searchUrl("Wien")!).get("to")).toBe("https://www.tickadoo.com/search?q=Wien");
  });
});

describe("AWIN feed (fixture)", () => {
  it("streamuje gzip CSV, mapuje stĺpce merchanta a preskočí neúplné", async () => {
    const csv = [
      "aw_product_id,product_name,custom_1,custom_2,merchant_deep_link,search_price,currency,in_stock",
      '1,"Konzert A",2027-02-01 20:00,Wien,https://www.eventim.de/a,49.90,EUR,1',
      "2,Bez datumu,,Wien,https://www.eventim.de/b,10,EUR,1",
      "3,Bez odkazu,2027-02-02 20:00,Graz,,10,EUR,1",
      "4,Vypredane,2027-02-03 19:00,Linz,https://www.eventim.de/d,20,EUR,0",
      "5,Daleko,2030-01-01 19:00,Linz,https://www.eventim.de/e,20,EUR,1",
    ].join("\n");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(gzipSync(Buffer.from(csv)), { status: 200 })),
    );
    try {
      const p = new AwinMerchantProvider(
        { AWIN_PUBLISHER_ID: "123", AWIN_FEED_API_KEY: "k" },
        {
          slug: "eventim_de",
          mid: "11388",
          feedIds: ["9"],
          label: "Eventim DE",
          kind: "events",
          fields: { start_at: "custom_1", city: "custom_2" },
        },
      );
      const preskocene: string[] = [];
      const ev = await p.fetchEvents({
        from: new Date("2027-01-01T00:00:00Z"),
        to: new Date("2027-07-01T00:00:00Z"),
        preskoc: (d) => preskocene.push(d),
      });
      expect(ev.map((e) => [e.external_id, e.city, e.price_min, e.sold_out])).toEqual([
        ["1", "Wien", 49.9, false],
        ["4", "Linz", 20, true],
      ]);
      expect(ev[0].provider).toBe("awin:eventim_de");
      expect(ev[0].start_at).toBe("2027-02-01T19:00:00.000Z");
      expect(q(ev[0].url).get("awinmid")).toBe("11388");
      expect(preskocene.sort()).toEqual([
        "chýba odkaz (aw_deep_link / merchant_deep_link)",
        "chýba start_at",
        "mimo okna",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("deduplikácia", () => {
  const z = (provider: string, title: string, venue: string, start: string) => ({
    provider,
    title,
    venue_name: venue,
    city: "Wien",
    start_at: start,
    timezone: "Europe/Vienna",
    dedup_key: dedupKluc({
      title,
      venue_name: venue,
      city: "Wien",
      start_at: start,
      timezone: "Europe/Vienna",
    }),
  });
  it("normalizácia: diakritika, interpunkcia, „Tickets“", () => {
    expect(normalizujText("Rammstein – Tickets (LIVE)")).toBe("rammstein");
    expect(normalizujText("Dvořák: Symfónia č. 9")).toBe("dvorak symfonia c 9");
  });
  it("ten istý koncert od dvoch predajcov ostane raz, podľa priority", () => {
    const tm = z("ticketmaster", "Rammstein", "Ernst-Happel-Stadion", "2027-06-01T18:30:00Z");
    const ev = z(
      "awin:eventim_de",
      "RAMMSTEIN - Tickets",
      "Ernst Happel Stadion Wien",
      "2027-06-01T19:00:00Z",
    );
    const ine = z("ticketmaster", "Rammstein", "Ernst-Happel-Stadion", "2027-06-02T18:30:00Z");
    expect(tm.dedup_key).toBe(ev.dedup_key);
    expect(deduplikuj([tm, ev, ine], prioritaProviderov({}))).toEqual([ev, ine]);
    expect(deduplikuj([tm, ev], ["ticketmaster"])).toEqual([tm]);
  });
  it("polnoc: deň sa ráta v zóne miesta, nie v UTC", () => {
    const a = z("ticketmaster", "X", "Arena Wien", "2027-06-01T22:30:00Z"); // 00:30 2. 6. vo Viedni
    expect(a.dedup_key?.endsWith("2027-06-02")).toBe(true);
  });
});

describe("sekundárny trh", () => {
  it("len vypredaný Ticketmaster, nikdy Eventim", () => {
    expect(smieSekundarnyTrh({ provider: "ticketmaster", sold_out: true })).toBe(true);
    expect(smieSekundarnyTrh({ provider: "ticketmaster", sold_out: false })).toBe(false);
    expect(smieSekundarnyTrh({ provider: "awin:eventim_de", sold_out: true })).toBe(false);
  });
});

describe("normalizujTicketmaster", () => {
  it("mapuje podujatie, offsale = vypredané, bez času odmietne", () => {
    const n = normalizujTicketmaster(
      {
        id: "Z1",
        name: "Koncert",
        url: "https://www.ticketmaster.at/event/Z1",
        dates: {
          start: { dateTime: "2027-03-01T19:00:00Z" },
          timezone: "Europe/Vienna",
          status: { code: "offsale" },
        },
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
      sold_out: true,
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
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    const volania: URLSearchParams[] = [];
    const t0 = new Date("2027-01-01T00:00:00Z").getTime();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const p = new URL(url).searchParams;
        volania.push(p);
        const od = new Date(p.get("startDateTime")!).getTime();
        const dni = (new Date(p.get("endDateTime")!).getTime() - od) / 86_400_000;
        const spolu = od < t0 + 7 * 86_400_000 && dni > 7 ? 1500 : 300;
        const page = Number(p.get("page"));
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
      }),
    );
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
      expect(volania.filter((x) => x.get("page") === "0").length).toBe(3);
      expect(volania.every((x) => Number(x.get("page")) * 200 < 1000)).toBe(true);
      // Prvá strana celého okna sa pri rozpolení zahodí: 2 polovice × 2 strany × 200.
      expect(vysledok.length).toBe(800);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
