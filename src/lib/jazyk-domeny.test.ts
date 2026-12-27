import { describe, expect, it } from "vitest";
import { jazykDomeny } from "./jazyk-domeny";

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
