import { describe, expect, it } from "vitest";
import { kodOverenia } from "./organizer-profile";
import { adresaSubdomeny } from "./subdomena";

describe("kodOverenia", () => {
  const kod = "abcDEF123_-xyzXYZ7890abcdEFGH";
  it("prijme samotný kód aj celý meta tag", () => {
    expect(kodOverenia(kod)).toBe(kod);
    expect(kodOverenia(`<meta name="google-site-verification" content="${kod}" />`)).toBe(kod);
    expect(kodOverenia(`  <meta content='${kod}' name='google-site-verification'>  `)).toBe(kod);
  });
  it("odmietne HTML, skript a krátke hodnoty", () => {
    expect(kodOverenia('<script>alert(1)</script>')).toBeNull();
    expect(kodOverenia(`${kod}"><script>`)).toBeNull();
    expect(kodOverenia("kratky")).toBeNull();
    expect(kodOverenia("")).toBeNull();
    expect(kodOverenia(null)).toBeNull();
  });
});

describe("adresaSubdomeny", () => {
  it("skladá adresu z hlavnej domény", () => {
    expect(adresaSubdomeny("bbd", "https://eticketo.eu")).toBe("https://bbd.eticketo.eu");
    expect(adresaSubdomeny("BBD", "https://www.eticketo.eu/")).toBe("https://bbd.eticketo.eu");
    expect(adresaSubdomeny("bbd", "http://localhost:3000")).toBe("http://bbd.localhost");
  });
});
