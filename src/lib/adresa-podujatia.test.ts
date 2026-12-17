import { describe, expect, it } from "vitest";
import { cestaPodujatia, odkazNaPodujatie, SLUG_PODUJATIA, slugZTextu } from "./adresa-podujatia";
import { kategoriaKluc, nazovKategorie } from "./kategorie";

describe("adresa podujatia", () => {
  it("s textovou adresou ide na /podujatia, bez nej na starú", () => {
    expect(cestaPodujatia({ id: "abc", slug: "tucniak-bratislava-2027" })).toBe(
      "/podujatia/tucniak-bratislava-2027",
    );
    expect(cestaPodujatia({ id: "abc", slug: null })).toBe("/events/abc");
    expect(odkazNaPodujatie({ id: "abc" })).toEqual({ to: "/events/$id", params: { id: "abc" } });
  });
  it("náhľad adresy z textu zodpovedá pravidlu databázy", () => {
    expect(slugZTextu("Tučniak s červenou čiapočkou Bratislava - Staré Mesto 2027")).toBe(
      "tucniak-s-cervenou-ciapockou-bratislava-stare-mesto-2027",
    );
    expect(slugZTextu("Divadlo Wonderland: „Tri letušky v Paríži“")).toBe(
      "divadlo-wonderland-tri-letusky-v-parizi",
    );
    expect(slugZTextu("Gößweinstein Őrség Füred")).toBe("gossweinstein-orseg-fured");
    for (const t of ["Silné reči", "R&D: 50 % zľava!", "  --  "]) {
      const s = slugZTextu(t);
      if (s) expect(SLUG_PODUJATIA.test(s)).toBe(true);
    }
  });
});

describe("kategórie", () => {
  it("rôzny zápis tej istej kategórie je jeden kľúč", () => {
    expect(kategoriaKluc("Divadlo")).toBe("divadlo");
    expect(kategoriaKluc(" divadlo ")).toBe("divadlo");
    expect(kategoriaKluc("Kultúra")).toBe("kultura");
    expect(kategoriaKluc("Šport")).toBe("sport");
    expect(kategoriaKluc("Stand-up")).toBe("stand-up");
    expect(kategoriaKluc(null)).toBe("");
  });
  it("názov pre zákazníka nezávisí od zápisu", () => {
    expect(nazovKategorie("divadlo")).toBe("Divadlo");
    expect(nazovKategorie("Koncert")).toBe("Koncerty");
    expect(nazovKategorie("kultura")).toBe("Kultúra");
    expect(nazovKategorie("Neznáma")).toBe("Neznáma");
  });
});
