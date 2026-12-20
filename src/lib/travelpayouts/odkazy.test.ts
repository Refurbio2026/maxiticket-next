import { describe, expect, it } from "vitest";
import { dalsiDen, doplnSablonu, mestoNaHladanie, partnerskyOdkaz } from "./odkazy";

describe("travelpayouts odkazy", () => {
  it("dosadí mesto a dátumy zakódované", () => {
    expect(
      doplnSablonu(
        "https://www.booking.com/searchresults.html?ss={mesto}&checkin={od}&checkout={do}",
        {
          mesto: "Dolný Kubín",
          od: "2027-01-21",
          do: "2027-01-22",
        },
      ),
    ).toBe(
      "https://www.booking.com/searchresults.html?ss=Doln%C3%BD%20Kub%C3%ADn&checkin=2027-01-21&checkout=2027-01-22",
    );
  });
  it("odmietne prázdnu šablónu aj iný protokol", () => {
    expect(doplnSablonu("", { mesto: "A", od: "x", do: "y" })).toBeNull();
    expect(
      doplnSablonu("http://example.com/?q={mesto}", { mesto: "A", od: "x", do: "y" }),
    ).toBeNull();
    expect(doplnSablonu("javascript:alert({mesto})", { mesto: "A", od: "x", do: "y" })).toBeNull();
  });
  it("mesto nevie zmeniť doménu", () => {
    const u = doplnSablonu("https://www.getyourguide.com/s/?q={mesto}", {
      mesto: "x@evil.com/#",
      od: "",
      do: "",
    });
    expect(new URL(u!).hostname).toBe("www.getyourguide.com");
  });
  it("nasledujúci deň aj cez koniec mesiaca a roka", () => {
    expect(dalsiDen("2026-12-31")).toBe("2027-01-01");
    expect(dalsiDen("2027-02-28")).toBe("2027-03-01");
  });
  it("mestská časť sa odreže", () => {
    expect(mestoNaHladanie("Bratislava - Rača")).toBe("Bratislava");
    expect(mestoNaHladanie("Prievidza")).toBe("Prievidza");
  });
  it("nájde partner_url v odpovedi a ignoruje chybné", () => {
    expect(
      partnerskyOdkaz({
        result: { links: [{ code: "success", partner_url: "https://tp.media/r?x=1" }] },
      }),
    ).toBe("https://tp.media/r?x=1");
    expect(
      partnerskyOdkaz({ links: [{ code: "error", partner_url: "https://tp.media/r" }] }),
    ).toBeNull();
    expect(partnerskyOdkaz({ error: "Invalid token" })).toBeNull();
  });
});
