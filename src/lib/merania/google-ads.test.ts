import { describe, expect, it, vi } from "vitest";
import {
  OKNO_NAKUPU_MS,
  precitajNahlasene,
  pridajNahlasene,
  sendTo,
  smieNahlasitNakup,
  track,
} from "./google-ads";
import { googleAktualizacia, overMerania } from "./kody";

const M = overMerania({
  googleAds: "AW-123456789",
  konverznaNavestie: "nakupLabel_1",
  navestieRegistracia: "regLabel_22",
});

describe("track", () => {
  it("sign_up volá gtag conversion so send_to registrácie", () => {
    const gtag = vi.fn();
    const okno = { gtag } as { gtag: typeof gtag; dataLayer?: unknown[] };
    expect(track(okno, M, "sign_up", {}, true)).toBe("AW-123456789/regLabel_22");
    expect(gtag).toHaveBeenCalledWith("event", "conversion", {
      send_to: "AW-123456789/regLabel_22",
      currency: "EUR",
    });
    expect(okno.dataLayer).toEqual([{ event: "sign_up" }]);
  });

  it("purchase posiela hodnotu, menu a transaction_id", () => {
    const gtag = vi.fn();
    track({ gtag }, M, "purchase", { value: 19.999, currency: "eur", transaction_id: "o-1" }, true);
    expect(gtag).toHaveBeenCalledWith("event", "conversion", {
      send_to: "AW-123456789/nakupLabel_1",
      currency: "EUR",
      value: 20,
      transaction_id: "o-1",
    });
  });

  it("iné udalosti idú len do dataLayer, nie do Ads", () => {
    const gtag = vi.fn();
    const okno: { gtag: typeof gtag; dataLayer?: unknown[] } = { gtag };
    expect(track(okno, M, "view_item", { id: "x" }, true)).toBeNull();
    expect(gtag).not.toHaveBeenCalled();
    expect(okno.dataLayer).toEqual([{ event: "view_item", id: "x" }]);
  });

  it("bez súhlasu s marketingom sa konverzia nepošle", () => {
    const gtag = vi.fn();
    expect(track({ gtag }, M, "purchase", { value: 5 }, false)).toBeNull();
    expect(gtag).not.toHaveBeenCalled();
  });

  it("bez gtag alebo bez nastavenej konverzie nič nespadne", () => {
    expect(track({}, M, "sign_up", {}, true)).toBeNull();
    const gtag = vi.fn();
    const bezReg = overMerania({ googleAds: "AW-123456789", konverznaNavestie: "nakupLabel_1" });
    expect(track({ gtag }, bezReg, "sign_up", {}, true)).toBeNull();
    expect(gtag).not.toHaveBeenCalled();
  });

  it("návestie v zlom tvare sa zahodí (nedostane sa do send_to)", () => {
    const zle = overMerania({ googleAds: "AW-123456789", navestieRegistracia: "x');alert(1);//" });
    expect(sendTo(zle, "sign_up")).toBeNull();
  });
});

describe("nahlásenie nákupu najviac raz", () => {
  const teraz = Date.parse("2026-12-20T12:00:00Z");
  const pred = (ms: number) => new Date(teraz - ms).toISOString();

  it("zaplatená pred chvíľou a nenahlásená → áno", () => {
    expect(smieNahlasitNakup({ id: "a", stav: "paid", zaplatene: pred(60_000) }, [], teraz)).toBe(
      true,
    );
  });
  it("už nahlásená → nie", () => {
    expect(
      smieNahlasitNakup({ id: "a", stav: "paid", zaplatene: pred(60_000) }, ["a"], teraz),
    ).toBe(false);
  });
  it("starší ako 2 hodiny → nie", () => {
    expect(
      smieNahlasitNakup(
        { id: "a", stav: "paid", zaplatene: pred(OKNO_NAKUPU_MS + 1000) },
        [],
        teraz,
      ),
    ).toBe(false);
  });
  it("nezaplatená alebo bez času platby → nie", () => {
    expect(
      smieNahlasitNakup({ id: "a", stav: "awaiting_payment", zaplatene: pred(1000) }, [], teraz),
    ).toBe(false);
    expect(smieNahlasitNakup({ id: "a", stav: "paid", zaplatene: undefined }, [], teraz)).toBe(
      false,
    );
  });
  it("zoznam nahlásených: poškodený zápis = prázdny, bez duplicít, obmedzená dĺžka", () => {
    expect(precitajNahlasene("{zle")).toEqual([]);
    expect(precitajNahlasene('["a",1,"b"]')).toEqual(["a", "b"]);
    expect(pridajNahlasene(["a", "b"], "a")).toEqual(["b", "a"]);
    let z: string[] = [];
    for (let i = 0; i < 80; i++) z = pridajNahlasene(z, `o${i}`);
    expect(z).toHaveLength(50);
    expect(z.at(-1)).toBe("o79");
  });
});

describe("aktualizácia súhlasu", () => {
  it("ide cez gtag a pridá udalosť consent_update pre GTM", () => {
    const s = googleAktualizacia(
      { ad_storage: "granted", analytics_storage: "denied" },
      { analytics: false, marketing: true },
    );
    expect(s).toContain("gtag('consent','update',");
    expect(s).toContain("dataLayer.push({event:'consent_update',analytics:false,marketing:true});");
  });
});
