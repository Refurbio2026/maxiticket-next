import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hodnoty: Record<string, string | undefined> = {};
vi.mock("@/lib/pristupy.server", () => ({
  hodnota: (_p: string, k: string) => hodnoty[k],
  pripravPristupy: async () => {},
  polozka: () => ({}),
}));

const { zverejniNaFacebooku, zverejniNaInstagrame, metaSocialStav } = await import("./meta.server");

type Volanie = { url: string; telo: string | null; auth: string | null };
let volania: Volanie[] = [];

function odpovede(
  ...o: Array<Record<string, unknown> | { _status: number; error: { message: string } }>
) {
  let i = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      // Výmena za token stránky: test zadáva priamo token stránky, Meta by
      // vrátila ten istý — bez `access_token` sa použije zadaný.
      if (String(url).includes("fields=access_token")) return new Response("{}", { status: 200 });
      const h = new Headers(init?.headers);
      volania.push({
        url,
        telo: init?.body ? String(init.body) : null,
        auth: h.get("authorization"),
      });
      const r = o[Math.min(i++, o.length - 1)];
      const status = "_status" in r ? (r._status as number) : 200;
      return new Response(JSON.stringify(r), { status });
    }),
  );
}

beforeEach(() => {
  volania = [];
  Object.assign(hodnoty, {
    META_SOCIAL_PAGE_TOKEN: "tajny-token",
    META_SOCIAL_PAGE_ID: "1234567890",
    META_SOCIAL_IG_ID: "1784000000",
    META_SOCIAL_API_VERSION: undefined,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("Meta — Facebook", () => {
  it("s obrázkom ide na /photos s textom a odkazom, token v hlavičke", async () => {
    odpovede({ id: "9", post_id: "1234567890_55" });
    const r = await zverejniNaFacebooku({
      text: "Príďte",
      odkaz: "https://eticketo.eu/x",
      obrazokUrl: "https://cdn/a.jpg",
    });
    expect(r).toMatchObject({ ok: true, id: "1234567890_55" });
    expect(volania[0].url).toBe("https://graph.facebook.com/v21.0/1234567890/photos");
    expect(volania[0].auth).toBe("Bearer tajny-token");
    const telo = new URLSearchParams(volania[0].telo ?? "");
    expect(telo.get("caption")).toBe("Príďte\n\nhttps://eticketo.eu/x");
    expect(telo.get("url")).toBe("https://cdn/a.jpg");
    expect(volania[0].url).not.toContain("tajny-token");
  });
  it("bez obrázka ide na /feed s odkazom", async () => {
    odpovede({ id: "1234567890_77" });
    const r = await zverejniNaFacebooku({
      text: "Text",
      odkaz: "https://eticketo.eu/y",
      obrazokUrl: null,
    });
    expect(r.ok).toBe(true);
    expect(volania[0].url).toMatch(/\/feed$/);
    expect(new URLSearchParams(volania[0].telo ?? "").get("link")).toBe("https://eticketo.eu/y");
  });
  it("chyba Mety sa vráti, nič nehádže a token v nej nie je", async () => {
    odpovede({ _status: 400, error: { message: "(#200) Requires pages_manage_posts" } });
    const r = await zverejniNaFacebooku({ text: "x", odkaz: null, obrazokUrl: null });
    expect(r.ok).toBe(false);
    expect(r.chyba).toContain("pages_manage_posts");
    expect(r.chyba).not.toContain("tajny-token");
  });
  it("bez nastavenia sa nevolá nič", async () => {
    hodnoty.META_SOCIAL_PAGE_TOKEN = undefined;
    odpovede({ id: "x" });
    const r = await zverejniNaFacebooku({ text: "x", odkaz: null, obrazokUrl: null });
    expect(r.ok).toBe(false);
    expect(volania).toHaveLength(0);
    expect(metaSocialStav().pripravene).toBe(false);
  });
});

describe("Meta — Instagram", () => {
  it("kontajner → čaká na FINISHED → zverejnenie → odkaz", async () => {
    odpovede(
      { id: "c1" },
      { status_code: "FINISHED" },
      { id: "m1" },
      { permalink: "https://instagram.com/p/abc" },
    );
    const r = await zverejniNaInstagrame({ text: "Ahoj", obrazokUrl: "https://cdn/a.jpg" });
    expect(r).toMatchObject({ ok: true, id: "m1", url: "https://instagram.com/p/abc" });
    expect(volania.map((v) => v.url.replace("https://graph.facebook.com/v21.0/", ""))).toEqual([
      "1784000000/media",
      "c1?fields=status_code",
      "1784000000/media_publish",
      "m1?fields=permalink",
    ]);
    expect(new URLSearchParams(volania[2].telo ?? "").get("creation_id")).toBe("c1");
  });
  it("nespracovaný obrázok sa nezverejní", async () => {
    odpovede({ id: "c1" }, { status_code: "ERROR" });
    const r = await zverejniNaInstagrame({ text: "Ahoj", obrazokUrl: "https://cdn/a.jpg" });
    expect(r.ok).toBe(false);
    expect(volania.some((v) => v.url.endsWith("media_publish"))).toBe(false);
  });
  it("bez obrázka ani bez IG účtu sa nevolá nič", async () => {
    odpovede({ id: "x" });
    expect((await zverejniNaInstagrame({ text: "x", obrazokUrl: null })).ok).toBe(false);
    hodnoty.META_SOCIAL_IG_ID = undefined;
    expect((await zverejniNaInstagrame({ text: "x", obrazokUrl: "https://cdn/a.jpg" })).ok).toBe(
      false,
    );
    expect(volania).toHaveLength(0);
  });
});

describe("Meta — token stránky", () => {
  it("z tokenu systémového používateľa si vypýta token stránky a zverejňuje ním", async () => {
    hodnoty.META_SOCIAL_PAGE_TOKEN = "systemovy-token";
    const auth: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        auth.push(new Headers(init?.headers).get("authorization") ?? "");
        if (String(url).includes("fields=access_token"))
          return new Response(JSON.stringify({ access_token: "token-stranky" }), { status: 200 });
        return new Response(JSON.stringify({ id: "1234567890_1" }), { status: 200 });
      }),
    );
    const r = await zverejniNaFacebooku({ text: "Ahoj", odkaz: null, obrazokUrl: null });
    expect(r.ok).toBe(true);
    expect(auth[0]).toBe("Bearer systemovy-token");
    expect(auth[1]).toBe("Bearer token-stranky");
  });
});
