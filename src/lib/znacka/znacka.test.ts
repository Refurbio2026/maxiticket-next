import { describe, expect, it } from "vitest";
import { bezpecnaAdresa, cssZnacky, textNaFarbe, type Znacka } from "./znacka";

const z = (o: Partial<Znacka>): Znacka => ({
  slug: "maxiticket",
  nazov: "MaxiTicket",
  logoSvetle: null,
  logoTmave: null,
  favicon: null,
  farbaPrimarna: null,
  farbaAkcent: null,
  ...o,
});

describe("Whitelabel — vzhľad", () => {
  it("bez tenanta alebo bez farby nič neprepíše", () => {
    expect(cssZnacky(null)).toBe("");
    expect(cssZnacky(z({}))).toBe("");
  });
  it("farby tenanta prepíšu primárnu farbu aj prechod", () => {
    const css = cssZnacky(z({ farbaPrimarna: "#E30613", farbaAkcent: "#FFCC00" }));
    expect(css).toContain("--primary:#E30613");
    expect(css).toContain("linear-gradient(135deg,#E30613,#FFCC00)");
  });
  it("do štýlu sa nedostane nič iné než farba", () => {
    expect(cssZnacky(z({ farbaPrimarna: "red;}</style><script>" }))).toBe("");
    const css = cssZnacky(z({ farbaPrimarna: "#112233", farbaAkcent: "x}body{" }));
    expect(css).not.toContain("body");
  });
  it("adresa obrázka len https alebo cesta na našom webe", () => {
    expect(bezpecnaAdresa("https://cdn.sk/logo.svg")).toBe("https://cdn.sk/logo.svg");
    expect(bezpecnaAdresa("/brand/x.svg")).toBe("/brand/x.svg");
    expect(bezpecnaAdresa("javascript:alert(1)")).toBeNull();
    expect(bezpecnaAdresa('https://x.sk/a"onerror="x')).toBeNull();
  });
  it("text na farbe podľa jasu", () => {
    expect(textNaFarbe("#FFCC00")).toBe("#111111");
    expect(textNaFarbe("#1A1A6E")).toBe("#ffffff");
  });
});
