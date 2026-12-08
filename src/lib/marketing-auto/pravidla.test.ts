import { describe, expect, it } from "vitest";
import {
  bezpecnaCesta,
  isoTyzden,
  jeCasNaSuhrn,
  jeTichyCas,
  odporucania,
  podStropom,
  sUtm,
  zoznamPodujatiHtml,
} from "./pravidla";

describe("marketing automatizácia", () => {
  it("tichý čas a pondelok ráno podľa Bratislavy", () => {
    // 8. 12. 2026 je utorok; 21:30 UTC = 22:30 v Bratislave
    expect(jeTichyCas(new Date("2026-12-08T21:30:00Z"))).toBe(true);
    expect(jeTichyCas(new Date("2026-12-08T09:00:00Z"))).toBe(false);
    expect(jeTichyCas(new Date("2026-12-08T06:30:00Z"))).toBe(true); // 7:30
    expect(jeCasNaSuhrn(new Date("2026-12-14T08:30:00Z"))).toBe(true); // pondelok 9:30
    expect(jeCasNaSuhrn(new Date("2026-12-14T07:30:00Z"))).toBe(false); // pondelok 8:30
    expect(jeCasNaSuhrn(new Date("2026-12-15T08:30:00Z"))).toBe(false); // utorok
  });

  it("ISO týždeň", () => {
    expect(isoTyzden("2026-12-14")).toBe("2026-W51");
    expect(isoTyzden("2026-12-20")).toBe("2026-W51");
    expect(isoTyzden("2027-01-01")).toBe("2026-W53");
    expect(isoTyzden("2027-01-04")).toBe("2027-W01");
  });

  it("odporúčania: organizátor > mesto > žáner, bez navštíveného", () => {
    const nav = { id: "a", organizer_id: "o1", city: "Trnava", category: "Koncert" };
    const k = [
      { id: "a", organizer_id: "o1", city: "Trnava", category: "Koncert", datum: "2027-01-01" },
      { id: "b", organizer_id: "o2", city: "Nitra", category: "Koncert", datum: "2026-12-20" },
      { id: "c", organizer_id: "o2", city: "Trnava", category: "Divadlo", datum: "2027-02-01" },
      { id: "d", organizer_id: "o1", city: "Žilina", category: "Divadlo", datum: "2027-03-01" },
      { id: "e", organizer_id: "o3", city: "Košice", category: "Šport", datum: "2026-12-10" },
    ];
    expect(odporucania(nav, k).map((x) => x.id)).toEqual(["d", "c", "b"]);
  });

  it("strop a bezpečné presmerovanie", () => {
    expect(podStropom(1)).toBe(true);
    expect(podStropom(2)).toBe(false);
    expect(bezpecnaCesta("/events/x?a=1")).toBe("/events/x?a=1");
    expect(bezpecnaCesta("//zly.sk")).toBe("/");
    expect(bezpecnaCesta("https://zly.sk")).toBe("/");
    expect(bezpecnaCesta("/\\zly.sk")).toBe("/");
    expect(sUtm("/events/x", "po_podujati")).toBe(
      "/events/x?utm_source=eticketo&utm_medium=email&utm_campaign=auto_po_podujati",
    );
    expect(sUtm("/events?city=BA", "nove_podujatia")).toContain("?city=BA&utm_source=");
  });

  it("zoznam podujatí escapuje názvy a púšťa len https obrázky", () => {
    const html = zoznamPodujatiHtml([
      {
        id: "1",
        title: "<b>Koncert</b>",
        datum: "2026-12-20",
        cas: "19:00:00",
        venue: "Dom",
        city: "Trnava",
        image_url: "javascript:alert(1)",
        cenaOd: 12,
        url: "https://eticketo.eu/x",
      },
    ]);
    expect(html).toContain("&lt;b&gt;Koncert");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("20. 12. 2026 · 19:00");
  });
});
