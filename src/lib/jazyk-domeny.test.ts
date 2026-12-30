import { describe, expect, it } from "vitest";
import { jazykDomeny, jeEticketoCom } from "./jazyk-domeny";

describe("jazykDomeny", () => {
  it("eticketo.com a jej subdomény sú po anglicky", () => {
    expect(jazykDomeny("eticketo.com")).toBe("en");
    expect(jazykDomeny("www.eticketo.com")).toBe("en");
    expect(jazykDomeny("ETICKETO.COM:443")).toBe("en");
  });
  it("ostatné domény ostávajú po slovensky", () => {
    expect(jazykDomeny("eticketo.eu")).toBe("sk");
    expect(jazykDomeny("bbd.eticketo.eu")).toBe("sk");
    expect(jazykDomeny("eticketo.com.utocnik.sk")).toBe("sk");
    expect(jazykDomeny("noteticketo.com")).toBe("sk");
    expect(jazykDomeny(null)).toBe("sk");
    expect(jazykDomeny("127.0.0.1:3000")).toBe("sk");
  });
});

describe("jeEticketoCom", () => {
  it("rozozná eticketo.com aj subdomény, nie .eu ani iné domény", () => {
    expect(jeEticketoCom("eticketo.com")).toBe(true);
    expect(jeEticketoCom("ETICKETO.COM:443")).toBe(true);
    expect(jeEticketoCom("www.eticketo.com")).toBe(true);
    expect(jeEticketoCom("eticketo.eu")).toBe(false);
    expect(jeEticketoCom("maxiticket.sk")).toBe(false);
    expect(jeEticketoCom("noteticketo.com")).toBe(false);
    expect(jeEticketoCom(null)).toBe(false);
  });
});
