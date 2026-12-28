import { describe, expect, it } from "vitest";
import {
  chybyPrispevku,
  jeSchvalenie,
  jeSchvalovatel,
  nazovVidea,
  textSOdkazom,
  zostavajuce,
} from "./prispevky";

describe("schválenie v Telegrame", () => {
  it("rozpozná schvaľujem aj bez diakritiky a s interpunkciou", () => {
    expect(jeSchvalenie("schvaľujem")).toBe(true);
    expect(jeSchvalenie("Schvalujem.")).toBe(true);
    expect(jeSchvalenie("  SCHVAĽUJEM, ide to ")).toBe(true);
  });
  it("neberie iné odpovede", () => {
    expect(jeSchvalenie("neschvaľujem")).toBe(false);
    expect(jeSchvalenie("skoro schvaľujem")).toBe(false);
    expect(jeSchvalenie("")).toBe(false);
    expect(jeSchvalenie(null)).toBe(false);
  });
  it("schvaľovať smú len Paco, Tony a Jana", () => {
    expect(jeSchvalovatel("Paco")).toBe(true);
    expect(jeSchvalovatel("Tony Baron")).toBe(true);
    expect(jeSchvalovatel("jana")).toBe(true);
    expect(jeSchvalovatel("Stanislava")).toBe(false);
    expect(jeSchvalovatel("eTicketo")).toBe(false);
    expect(jeSchvalovatel(null)).toBe(false);
  });
});

describe("kontrola príspevku", () => {
  const obr = "https://x.supabase.co/storage/v1/object/public/event-images/a.jpg";
  it("Facebook s textom prejde", () => {
    expect(chybyPrispevku({ text: "Ahoj", platformy: ["facebook"] })).toEqual([]);
  });
  it("Instagram bez obrázka neprejde", () => {
    expect(chybyPrispevku({ text: "Ahoj", platformy: ["instagram"] })).toContain(
      "Instagram: príspevok potrebuje obrázok.",
    );
    expect(chybyPrispevku({ text: "Ahoj", obrazok_url: obr, platformy: ["instagram"] })).toEqual(
      [],
    );
  });
  it("YouTube potrebuje video a názov", () => {
    const ch = chybyPrispevku({ text: "", platformy: ["youtube"] });
    expect(ch).toContain("YouTube: príspevok potrebuje video.");
    expect(ch).toContain("YouTube: video potrebuje názov.");
  });
  it("limit textu Google profilu", () => {
    const ch = chybyPrispevku({ text: "a".repeat(1501), platformy: ["google_profil"] });
    expect(ch[0]).toMatch(/Google Firemný profil: text má 1501 znakov/);
  });
  it("bez siete a s neznámou sieťou neprejde", () => {
    expect(chybyPrispevku({ text: "x", platformy: [] })).toContain("Vyberte aspoň jednu sieť.");
    expect(chybyPrispevku({ text: "x", platformy: ["twitter"] })).toContain("Neznáma sieť.");
  });
  it("odkaz len https", () => {
    expect(chybyPrispevku({ text: "x", odkaz: "http://a.sk", platformy: ["facebook"] })).toContain(
      "Odkaz musí začínať https://.",
    );
    expect(
      chybyPrispevku({ text: "x", odkaz: "javascript:alert(1)", platformy: ["facebook"] }),
    ).toContain("Odkaz musí začínať https://.");
  });
});

describe("pomocníky", () => {
  it("odkaz sa pridá na koniec, ak v texte nie je", () => {
    expect(textSOdkazom("Príďte", "https://eticketo.eu/x")).toBe("Príďte\n\nhttps://eticketo.eu/x");
    expect(textSOdkazom("Príďte https://eticketo.eu/x", "https://eticketo.eu/x")).toBe(
      "Príďte https://eticketo.eu/x",
    );
    expect(textSOdkazom(" Príďte ", null)).toBe("Príďte");
  });
  it("názov videa bez < > a do 100 znakov", () => {
    expect(nazovVidea("<b>Trailer</b>")).toBe("bTrailer/b");
    expect(nazovVidea("a".repeat(120))).toHaveLength(100);
  });
  it("opakovaný beh preskočí úspešné platformy", () => {
    expect(
      zostavajuce(["facebook", "instagram"], {
        facebook: { ok: true, id: "1", at: "2026-12-29T00:00:00Z" },
        instagram: { ok: false, chyba: "x", at: "2026-12-29T00:00:00Z" },
      }),
    ).toEqual(["instagram"]);
  });
});
