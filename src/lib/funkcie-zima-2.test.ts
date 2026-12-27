import { describe, expect, it } from "vitest";
import { aktivnaVlna, dovodMimoVlny, type TypVlny } from "./cenove-vlny";
import {
  jePlatnyKod,
  kodZKampane,
  normalizujKod,
  odkazPartnera,
  proviziaZ,
} from "./partneri-predaja";

describe("dynamická cena — vlny podľa predaja", () => {
  const typy: (TypVlny & { name: string })[] = [
    { id: "a", name: "Early", quantity: 50, poradie_vlny: 1 },
    { id: "b", name: "Štandard", quantity: 100, poradie_vlny: 2 },
    { id: "c", name: "Na poslednú chvíľu", quantity: 0, poradie_vlny: 3 },
    { id: "x", name: "Študent", quantity: 20, poradie_vlny: null },
  ];
  it("predáva sa prvá nevypredaná vlna", () => {
    expect(aktivnaVlna(typy, new Map())).toBe("a");
    expect(aktivnaVlna(typy, new Map([["a", 50]]))).toBe("b");
    expect(
      aktivnaVlna(
        typy,
        new Map([
          ["a", 50],
          ["b", 100],
        ]),
      ),
    ).toBe("c");
  });
  it("typ mimo radu sa predáva vždy, drahšia vlna až po vypredaní lacnejšej", () => {
    expect(dovodMimoVlny(typy[3], typy, new Map())).toBeNull();
    expect(dovodMimoVlny(typy[1], typy, new Map())).toMatch(/po vypredaní/);
    expect(dovodMimoVlny(typy[0], typy, new Map([["a", 50]]))).toMatch(/vypredané/);
    expect(dovodMimoVlny(typy[1], typy, new Map([["a", 50]]))).toBeNull();
  });
  it("vlna mimo predajného okna sa preskočí", () => {
    const t = [
      { id: "a", quantity: 10, poradie_vlny: 1, sale_to: "2020-01-01T00:00:00Z" },
      { id: "b", quantity: 10, poradie_vlny: 2 },
    ];
    expect(aktivnaVlna(t, new Map())).toBe("b");
  });
});

describe("partneri predaja", () => {
  it("kód sa normalizuje a overuje", () => {
    expect(normalizujKod("  Rádio Expres ")).toBe("radio-expres");
    expect(jePlatnyKod("radio-expres")).toBe(true);
    expect(jePlatnyKod("-zly")).toBe(false);
    expect(jePlatnyKod("ab")).toBe(false);
  });
  it("odkaz nesie UTM značky a kód sa z kampane dá spätne prečítať", () => {
    const u = new URL(odkazPartnera("https://eticketo.eu", "radio-expres", "/podujatia/x"));
    expect(u.pathname).toBe("/podujatia/x");
    expect(u.searchParams.get("utm_source")).toBe("partner");
    expect(u.searchParams.get("utm_medium")).toBe("affiliate");
    expect(kodZKampane(u.searchParams.get("utm_campaign"))).toBe("radio-expres");
    expect(kodZKampane("jesen_2026")).toBeNull();
  });
  it("provízia z tržby po refundáciách, na centy", () => {
    expect(proviziaZ(1234.5, 5)).toBe(61.73);
    expect(proviziaZ(-10, 5)).toBe(0);
  });
});

describe("admin API a whitelabel — sekcie a validácia", () => {
  it("prehľad API je sekcia Systém, správa vlastných kľúčov ostáva voľná", async () => {
    const { sekciaFunkcie, sekciaCesty } = await import("./admin-sekcie");
    expect(sekciaFunkcie("src/lib/verejne-api.functions.ts", "adminApiPrehlad")).toBe("system");
    expect(sekciaFunkcie("src/lib/verejne-api.functions.ts", "mojeApi")).toBeNull();
    expect(sekciaFunkcie("src/lib/whitelabel.functions.ts", "zoznamWhitelabel")).toBe("eticketo");
    expect(sekciaCesty("/admin/whitelabel")).toBe("eticketo");
    expect(sekciaCesty("/admin/system/api")).toBe("system");
  });

  it("žiadosť o whitelabel vyžaduje súhlas a odmietne vyplnenú pascu na roboty", async () => {
    const { ZiadostSchema } = await import("./whitelabel.functions");
    const zaklad = { firma: "Mesto Test", kontakt_meno: "Ján Test", email: "JAN@test.sk" };
    const ok = ZiadostSchema.parse({ ...zaklad, suhlas: true, podujatia_rocne: "12" });
    expect(ok.email).toBe("jan@test.sk");
    expect(ok.podujatia_rocne).toBe(12);
    expect(ok.ico).toBeNull();
    expect(() => ZiadostSchema.parse({ ...zaklad, suhlas: false })).toThrow();
    expect(() => ZiadostSchema.parse({ ...zaklad, suhlas: true, web2: "spam" })).toThrow();
  });
});
