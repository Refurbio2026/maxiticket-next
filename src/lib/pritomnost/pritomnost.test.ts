import { beforeEach, describe, expect, it } from "vitest";
import { nehlasit, podujatieZCesty, stavZCesty } from "./pritomnost";
import { _vymazPritomnost, pritomnostTeraz, zapisPritomnost } from "./pritomnost.server";

describe("prítomnosť na webe", () => {
  beforeEach(() => _vymazPritomnost());
  it("stav podľa cesty", () => {
    expect(stavZCesty("/")).toBe("prehliada");
    expect(stavZCesty("/podujatia/koncert-2027")).toBe("vyber");
    expect(stavZCesty("/events/abc")).toBe("vyber");
    expect(stavZCesty("/checkout/abc")).toBe("pokladna");
    expect(podujatieZCesty("/podujatia/koncert-2027")).toBe("podujatia/koncert-2027");
    expect(nehlasit("/admin/system")).toBe(true);
    expect(nehlasit("/events")).toBe(false);
  });
  it("spočíta návštevníkov, opakované hlásenie toho istého nezdvojí", () => {
    zapisPritomnost("a1", { stav: "prehliada", podujatie: null, host: "eticketo.eu" });
    zapisPritomnost("b2", { stav: "vyber", podujatie: "podujatia/x", host: "maxiticket.sk" });
    zapisPritomnost("b2", { stav: "vyber", podujatie: "podujatia/x", host: "maxiticket.sk" });
    const p = pritomnostTeraz();
    expect(p.spolu).toBe(2);
    expect(p.vyber).toBe(1);
    expect(p.podujatia).toEqual([{ kluc: "podujatia/x", pocet: 1 }]);
  });
});
