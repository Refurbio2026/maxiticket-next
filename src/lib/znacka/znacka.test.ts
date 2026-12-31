import { describe, expect, it } from "vitest";
import {
  bezpecnaAdresa,
  cssZnacky,
  pataLogaZDb,
  pataTextZDb,
  textNaFarbe,
  type Znacka,
} from "./znacka";

const z = (o: Partial<Znacka>): Znacka => ({
  slug: "maxiticket",
  nazov: "MaxiTicket",
  logoSvetle: null,
  logoTmave: null,
  favicon: null,
  farbaPrimarna: null,
  farbaAkcent: null,
  pataLoga: [],
  pataText: null,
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
  it("logá v pätke len s bezpečnou adresou, najviac 6", () => {
    expect(pataLogaZDb(null)).toEqual([]);
    expect(
      pataLogaZDb([
        { src: "https://eticketo.eu/brand/eu.jpeg", alt: "EÚ" },
        { src: "javascript:alert(1)", alt: "x" },
        { alt: "bez adresy" },
      ]),
    ).toEqual([{ src: "https://eticketo.eu/brand/eu.jpeg", alt: "EÚ" }]);
    expect(pataLogaZDb(Array(9).fill({ src: "/a.png", alt: "" }))).toHaveLength(6);
  });
  it("text práv v pätke s aktuálnym rokom", () => {
    expect(pataTextZDb("©2004–{rok} MaxiTicket s.r.o. | Všetky práva vyhradené", 2027)).toBe(
      "©2004–2027 MaxiTicket s.r.o. | Všetky práva vyhradené",
    );
    expect(pataTextZDb("  ")).toBeNull();
    expect(pataTextZDb(null)).toBeNull();
  });
  it("text na farbe podľa jasu", () => {
    expect(textNaFarbe("#FFCC00")).toBe("#111111");
    expect(textNaFarbe("#1A1A6E")).toBe("#ffffff");
  });
});

describe("hero farby tenanta", () => {
  it("tmavú modrú zosvetlí na čitateľný text", async () => {
    const { farbaNaTmave, kontrast } = await import("./znacka");
    const c = farbaNaTmave("#0f4b8e");
    expect(kontrast(c, "#12121f")).toBeGreaterThanOrEqual(4.5);
    expect(c).not.toBe("#0f4b8e");
    expect(farbaNaTmave("#ffb020")).toBe("#ffb020");
  });
  it("cssZnacky nastaví premenné hero", () => {
    const css = cssZnacky(z({ farbaPrimarna: "#0f4b8e", farbaAkcent: null }));
    expect(css).toContain("--hero-akcent:#");
    expect(css).toContain("--hero-tlacidlo:linear-gradient(100deg,#0f4b8e,#0f4b8e)");
    expect(css).toContain("--hero-na-tlacidle:#ffffff");
  });
});

describe("značka tenanta v titulku", () => {
  it("prepíše titulok a meta značky, nie odkazy", async () => {
    const { prepisZnackuVHtml } = await import("./znacka");
    const h = prepisZnackuVHtml(
      '<title>Koncert | eticketo.eu</title><meta property="og:site_name" content="eTicketo"><link rel="canonical" href="https://eticketo.eu/x"><a href="https://eticketo.eu">eticketo.eu</a>',
      "MaxiTicket",
    );
    expect(h).toContain("<title>Koncert | MaxiTicket</title>");
    expect(h).toContain('content="MaxiTicket"');
    expect(h).toContain('href="https://eticketo.eu/x"');
    expect(h).toContain(">eticketo.eu</a>");
  });
});
