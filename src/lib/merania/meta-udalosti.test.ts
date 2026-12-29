import { describe, expect, it, vi } from "vitest";
import { metaUdalost, novyMetaStav, vycistiParametre, vyprazdniFrontu } from "./meta-udalosti";

const PIXEL = "2775306142915709";

describe("Meta Pixel — štandardné udalosti", () => {
  it("bez súhlasu s marketingom nepošle nič a nič nezaradí", () => {
    const fbq = vi.fn();
    const stav = novyMetaStav();
    expect(metaUdalost({ fbq }, stav, PIXEL, false, "ViewContent", {}, { kluc: "a" })).toBe(
      "bez-suhlasu",
    );
    expect(fbq).not.toHaveBeenCalled();
    expect(stav.fronta).toHaveLength(0);
    // Po neskoršom súhlase sa tá istá udalosť ešte smie poslať.
    expect(metaUdalost({ fbq }, stav, PIXEL, true, "ViewContent", {}, { kluc: "a" })).toBe(
      "odoslane",
    );
  });

  it("posiela cez trackSingle len na pixel platformy", () => {
    const fbq = vi.fn();
    metaUdalost({ fbq }, novyMetaStav(), PIXEL, true, "AddToCart", {
      content_ids: ["ev1"],
      value: 24.999,
      currency: "EUR",
      content_name: "",
    });
    expect(fbq).toHaveBeenCalledWith("trackSingle", PIXEL, "AddToCart", {
      content_ids: ["ev1"],
      value: 25,
      currency: "EUR",
    });
  });

  it("rovnaký kľúč sa nepošle druhý raz", () => {
    const fbq = vi.fn();
    const stav = novyMetaStav();
    metaUdalost({ fbq }, stav, PIXEL, true, "InitiateCheckout", {}, { kluc: "IC:o1" });
    expect(metaUdalost({ fbq }, stav, PIXEL, true, "InitiateCheckout", {}, { kluc: "IC:o1" })).toBe(
      "duplicita",
    );
    metaUdalost({ fbq }, stav, PIXEL, true, "InitiateCheckout", {}, { kluc: "IC:o2" });
    expect(fbq).toHaveBeenCalledTimes(2);
  });

  it("kým sa pixel nenačíta, udalosť čaká a po načítaní odíde raz", () => {
    const stav = novyMetaStav();
    const okno: { fbq?: (...a: unknown[]) => void } = {};
    expect(metaUdalost(okno, stav, PIXEL, true, "ViewContent", {}, { kluc: "VC:e" })).toBe(
      "vo-fronte",
    );
    expect(metaUdalost(okno, stav, PIXEL, true, "ViewContent", {}, { kluc: "VC:e" })).toBe(
      "duplicita",
    );
    const fbq = vi.fn();
    okno.fbq = fbq;
    expect(vyprazdniFrontu(okno, stav, PIXEL, true)).toBe(1);
    expect(vyprazdniFrontu(okno, stav, PIXEL, true)).toBe(0);
    expect(fbq).toHaveBeenCalledTimes(1);
  });

  it("eventID ide ako štvrtý argument", () => {
    const fbq = vi.fn();
    metaUdalost({ fbq }, novyMetaStav(), PIXEL, true, "PageView", {}, { eventId: "x1" });
    expect(fbq).toHaveBeenCalledWith("trackSingle", PIXEL, "PageView", {}, { eventID: "x1" });
  });

  it("vyčistenie parametrov vyhodí prázdne hodnoty", () => {
    expect(vycistiParametre({ a: undefined, b: "", c: [], d: 0, e: "x" })).toEqual({
      d: 0,
      e: "x",
    });
  });
});
