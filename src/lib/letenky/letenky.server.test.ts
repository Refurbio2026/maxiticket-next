import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.FLIGHTS_CACHE_DIR = mkdtempSync(path.join(tmpdir(), "letenky-test-"));
process.env.TRAVELPAYOUTS_API_TOKEN = "tajny-token-123";
vi.mock("../pristupy.server", () => ({
  pripravPristupy: async () => {},
  hodnota: () => undefined,
}));

const { obnovLetenky, snimok, _vynulujPamat } = await import("./letenky.server");
const { heslaSedia } = await import("./heslo.server");

const buduci = new Date(Date.now() + 30 * 86400_000).toISOString();
const spat = new Date(Date.now() + 34 * 86400_000).toISOString();
const ponuka = (price: number) => ({
  price,
  airline: "FR",
  flight_number: 1,
  departure_at: buduci,
  return_at: spat,
  expires_at: buduci,
});

function fakeFetch(handler: (url: string) => Response | Promise<Response>) {
  const volania: { url: string; headers: Record<string, string> }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    volania.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    return handler(url);
  }) as unknown as typeof fetch;
  return { f, volania };
}
const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });

describe("obnova leteniek", () => {
  beforeEach(() => _vynulujPamat());

  it("stiahne ceny, token pošle len v hlavičke a zostaví sekcie", async () => {
    const { f, volania } = fakeFetch((url) => {
      if (url.includes("/data/cities.json"))
        return ok([
          { code: "BCN", name: "Barcelona", name_translations: { en: "Barcelona" } },
          { code: "LON", name: "London", name_translations: { en: "London" } },
        ]);
      if (url.includes("/data/airlines.json"))
        return ok([{ code: "FR", name: "Ryanair", is_lowcost: true }]);
      if (url.includes("origin=BTS") && !url.includes("destination="))
        return ok({ data: { BCN: { "0": ponuka(49) }, STN: { "0": ponuka(39) } } });
      if (url.includes("origin=VIE")) return ok({ data: { BCN: { "0": ponuka(29) } } });
      return ok({ data: {} });
    });
    const s = await obnovLetenky(f);
    expect(s.stale).toBe(false);
    expect(s.deals.map((d) => [d.origin, d.destination, d.price])).toEqual([
      ["VIE", "BCN", 29],
      ["BTS", "LON", 39],
    ]);
    expect(
      s.destinations.map((d) => [d.destination, d.city, d.airline.name, d.airline.lowcost]),
    ).toEqual([
      ["BCN", "Barcelona", "Ryanair", true],
      ["LON", "London", "Ryanair", true],
    ]);
    for (const v of volania) expect(v.url).not.toContain("tajny-token-123");
    const cenove = volania.filter((v) => v.url.includes("/v1/prices/cheap"));
    expect(cenove.every((v) => v.headers["x-access-token"] === "tajny-token-123")).toBe(true);
    expect(cenove.every((v) => !v.url.includes("depart_date"))).toBe(true);
    expect(
      volania.filter((v) => v.url.includes("/data/")).every((v) => !v.headers["x-access-token"]),
    ).toBe(true);
  });

  it("pri výpadku API (500, 429, prázdny výsledok, timeout) ostane posledný snímok so stale: true", async () => {
    const posledny = await snimok();
    expect(posledny.deals.length).toBeGreaterThan(0);
    for (const zlyhanie of [
      () => new Response("x", { status: 500 }),
      () => new Response("x", { status: 429 }),
      () => ok({ data: {} }),
      () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })),
    ]) {
      _vynulujPamat();
      const { f } = fakeFetch(zlyhanie);
      const s = await obnovLetenky(f);
      expect(s.stale).toBe(true);
      expect(s.deals).toEqual(posledny.deals);
    }
  });

  it("log neobsahuje token", async () => {
    const zapisy: string[] = [];
    const spy = vi
      .spyOn(console, "warn")
      .mockImplementation((...a) => void zapisy.push(a.join(" ")));
    const { f } = fakeFetch(() => new Response("x", { status: 401 }));
    await obnovLetenky(f);
    spy.mockRestore();
    expect(zapisy.join("\n")).not.toContain("tajny-token-123");
  });
});

describe("refresh heslo", () => {
  it("odmietne chýbajúce, zlé aj nenastavené heslo", () => {
    expect(heslaSedia(null, "abc")).toBe(false);
    expect(heslaSedia("zle", "abc")).toBe(false);
    expect(heslaSedia("abc", undefined)).toBe(false);
    expect(heslaSedia("", "")).toBe(false);
    expect(heslaSedia("abc", "abc")).toBe(true);
  });
});
