import { describe, expect, it } from "vitest";
import {
  dnesSk,
  hlavickaPodujatia,
  indexovatelne,
  popisPodujatia,
  strukturovaneUdaje,
  titulokPodujatia,
  typUdalosti,
  type PodujatieSeo,
} from "./seo-podujatia";

const DNES = "2026-12-17";

function podujatie(p: Partial<PodujatieSeo> = {}): PodujatieSeo {
  return {
    id: "0d64aa0f-2306-40b1-a6b9-321f2ece0d20",
    slug: "tucniak-s-cervenou-ciapockou-bratislava-2027",
    title: "Tučniak s červenou čiapočkou",
    category: "divadlo",
    city: "Bratislava",
    venue: "Divadlo Ludus",
    status: "published",
    event_date: "2027-01-24",
    event_time: "10:00:00",
    base_price: 12,
    dates: [{ event_date: "2027-01-24", event_time: "10:00:00", status: "on_sale" }],
    ...p,
  };
}

describe("titulokPodujatia", () => {
  it("skladá názov, mesto a značku", () => {
    expect(titulokPodujatia(podujatie())).toBe(
      "Tučniak s červenou čiapočkou – Bratislava | eticketo.eu",
    );
  });
  it("mesto vynechá, keď ho názov už obsahuje (aj bez diakritiky)", () => {
    expect(titulokPodujatia({ title: "Vianoce v Trencine 2026", city: "Trenčín" })).toBe(
      "Vianoce v Trencine 2026 | eticketo.eu",
    );
  });
  it("dlhý názov skráti na hranici slova a titulok neprekročí 70 znakov", () => {
    const t = titulokPodujatia({
      title:
        "FESTIVAL PRIENIKY: PRIESTOR · ČAS – Tobias Piero Dohm (DE) a hostia z celej Európy na jednom pódiu",
      city: "Bratislava",
    });
    expect(t.length).toBeLessThanOrEqual(70);
    expect(t.endsWith("… | eticketo.eu")).toBe(true);
    expect(t).not.toMatch(/\s…/);
  });
});

describe("popisPodujatia", () => {
  it("jeden termín: mesto, miesto, dátum a čas", () => {
    expect(popisPodujatia(podujatie(), DNES)).toBe(
      "Tučniak s červenou čiapočkou – Bratislava, Divadlo Ludus, 24. 1. 2027 o 10:00. Informácie o podujatí a online predaj vstupeniek na eticketo.eu.",
    );
  });
  it("viac termínov: počet a rozsah", () => {
    const p = podujatie({
      dates: [
        { event_date: "2027-03-01", event_time: "19:00:00", status: "on_sale" },
        { event_date: "2027-01-24", event_time: "10:00:00", status: "on_sale" },
        { event_date: "2026-11-01", event_time: "10:00:00", status: "on_sale" },
        { event_date: "2027-02-01", event_time: "10:00:00", status: "cancelled" },
      ],
    });
    expect(popisPodujatia(p, DNES)).toContain("2 termíny od 24. 1. 2027 do 1. 3. 2027.");
  });
  it("dve predstavenia v jeden deň: dátum a časy", () => {
    const p = podujatie({
      dates: [
        { event_date: "2027-01-24", event_time: "15:00:00", status: "on_sale" },
        { event_date: "2027-01-24", event_time: "10:00:00", status: "on_sale" },
      ],
    });
    expect(popisPodujatia(p, DNES)).toContain("2 termíny 24. 1. 2027 o 10:00, 15:00.");
  });
  it('päť a viac termínov: „termínov"', () => {
    const dates = ["01", "02", "03", "04", "05"].map((d) => ({
      event_date: `2027-02-${d}`,
      event_time: "19:00:00",
      status: "on_sale",
    }));
    expect(popisPodujatia(podujatie({ dates }), DNES)).toContain("5 termínov od 1. 2. 2027");
  });
  it("odohrané podujatie to povie", () => {
    const p = podujatie({
      dates: [{ event_date: "2026-10-01", event_time: "19:00:00", status: "on_sale" }],
    });
    expect(popisPodujatia(p, DNES)).toContain("Podujatie sa už uskutočnilo.");
  });
  it("nikdy nepresiahne 160 znakov a nekončí useknutým slovom", () => {
    const p = podujatie({
      title: "Veľmi dlhý názov podujatia ".repeat(8).trim(),
      venue: "Dom kultúry a mládeže s veľkou sálou",
    });
    const popis = popisPodujatia(p, DNES);
    expect(popis.length).toBeLessThanOrEqual(160);
    expect(popis).toMatch(/[.…]$/);
  });
});

describe("indexovanie", () => {
  it("publikované s budúcim termínom sa indexuje", () => {
    expect(indexovatelne(podujatie(), DNES)).toBe(true);
  });
  it("odohrané, koncept ani zrušené nie", () => {
    const minule = [{ event_date: "2026-01-01", event_time: "10:00", status: "on_sale" }];
    expect(indexovatelne(podujatie({ dates: minule }), DNES)).toBe(false);
    expect(indexovatelne(podujatie({ status: "draft" }), DNES)).toBe(false);
    expect(indexovatelne(podujatie({ status: "cancelled" }), DNES)).toBe(false);
  });
  it("dnešné predstavenie je ešte budúce", () => {
    const dnes = [{ event_date: DNES, event_time: "19:00", status: "on_sale" }];
    expect(indexovatelne(podujatie({ dates: dnes }), DNES)).toBe(true);
  });
});

describe("hlavickaPodujatia", () => {
  const h = hlavickaPodujatia(podujatie(), "https://eticketo.eu", DNES);
  it("kanonická adresa a og:url sú textová adresa", () => {
    expect(h.links).toEqual([
      {
        rel: "canonical",
        href: "https://eticketo.eu/podujatia/tucniak-s-cervenou-ciapockou-bratislava-2027",
      },
    ]);
    expect(h.meta).toContainEqual({
      property: "og:url",
      content: "https://eticketo.eu/podujatia/tucniak-s-cervenou-ciapockou-bratislava-2027",
    });
  });
  it("bez textovej adresy ostane kanonická stará", () => {
    const bez = hlavickaPodujatia(podujatie({ slug: undefined }), "https://eticketo.eu", DNES);
    expect(bez.links[0].href).toBe(
      "https://eticketo.eu/events/0d64aa0f-2306-40b1-a6b9-321f2ece0d20",
    );
  });
  it("noindex len pri odohranom", () => {
    expect(h.meta.some((m) => "name" in m && m.name === "robots")).toBe(false);
    const stare = hlavickaPodujatia(
      podujatie({ dates: [{ event_date: "2026-01-01", event_time: "10:00", status: "on_sale" }] }),
      "https://eticketo.eu",
      DNES,
    );
    expect(stare.meta).toContainEqual({ name: "robots", content: "noindex, follow" });
  });
});

describe("štruktúrované dáta", () => {
  it("typ podľa kategórie, aj pri inom zápise", () => {
    expect(typUdalosti("divadlo")).toBe("TheaterEvent");
    expect(typUdalosti("Divadlo")).toBe("TheaterEvent");
    expect(typUdalosti("Koncert")).toBe("MusicEvent");
    expect(typUdalosti("festival")).toBe("Festival");
    expect(typUdalosti("Šport")).toBe("SportsEvent");
    expect(typUdalosti("kultura")).toBe("Event");
  });
  it("jeden termín: udalosť s kanonickou adresou a cenou", () => {
    const d = strukturovaneUdaje(podujatie(), "https://eticketo.eu", DNES) as Record<
      string,
      unknown
    >;
    expect(d["@type"]).toBe("TheaterEvent");
    expect(d.url).toBe(
      "https://eticketo.eu/podujatia/tucniak-s-cervenou-ciapockou-bratislava-2027",
    );
    expect(d.startDate).toBe("2027-01-24T10:00:00+01:00");
    expect((d.offers as Record<string, string>).availability).toBe("https://schema.org/InStock");
  });
  it("viac termínov: séria so samostatnou udalosťou na každý budúci termín", () => {
    const d = strukturovaneUdaje(
      podujatie({
        dates: [
          { event_date: "2027-01-24", event_time: "10:00:00", status: "on_sale" },
          { event_date: "2027-01-25", event_time: "10:00:00", status: "on_sale" },
        ],
      }),
      "https://eticketo.eu",
      DNES,
    ) as Record<string, unknown>;
    expect(d["@type"]).toBe("EventSeries");
    const sub = d.subEvent as Array<Record<string, unknown>>;
    expect(sub).toHaveLength(2);
    expect(sub[0]["@type"]).toBe("TheaterEvent");
  });
});

describe("dnesSk", () => {
  it("je dátum v slovenskom čase, nie v UTC", () => {
    // 31. 12. 23:30 UTC je v Bratislave už 1. 1.
    expect(dnesSk(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});
