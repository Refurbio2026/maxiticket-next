import { describe, expect, it } from "vitest";
import {
  klucMesta,
  klucMiesta,
  nadpisLandingu,
  omrvinkyPodujatia,
  popisLandingu,
  prehlad,
  roky,
  sMestom,
  titulokLandingu,
  vyfiltruj,
  zakladMesta,
  type PodujatieLandingu,
} from "./landing";

const DNES = "2026-12-20";
const p = (x: Partial<PodujatieLandingu> & { title: string }): PodujatieLandingu => ({
  id: x.title,
  slug: x.title.toLowerCase().replace(/\s+/g, "-"),
  category: "Divadlo",
  city: "Bratislava",
  venue: "Divadlo Aréna",
  event_date: "2027-01-10",
  ...x,
});

const ZOZNAM = [
  p({ title: "Tučniak", city: "Bratislava - Staré mesto", venue: "BBD", event_date: "2027-01-23" }),
  p({ title: "Hamlet", category: "divadlo", city: "Bratislava - Rača", venue: "Divadlo Rača" }),
  p({
    title: "Kapela",
    category: "Koncert",
    city: "Prievidza",
    venue: "Dom kultúry",
    event_date: "2027-02-01",
  }),
  p({
    title: "Starý",
    event_date: "2026-01-01",
    dates: [{ event_date: "2027-03-05", status: "on_sale" }],
  }),
];

describe("landing", () => {
  it("mestské časti patria pod mesto, kľúč bez diakritiky", () => {
    expect(zakladMesta("Bratislava - Rača")).toBe("Bratislava");
    expect(klucMesta("Bratislava – Staré mesto")).toBe("bratislava");
    expect(klucMesta("Dolný Kubín")).toBe("dolny-kubin");
    expect(klucMiesta("Dom kultúry", "Prievidza")).toBe("dom-kultury-prievidza");
    expect(
      klucMiesta(
        "Bratislavské bábkové divadlo, Dunajská 36, Bratislava - Staré mesto",
        "Bratislava",
      ),
    ).toBe("bratislavske-babkove-divadlo-bratislava");
    expect(klucMiesta("Dom Kultúry Čadca", "Čadca")).toBe("dom-kultury-cadca");
  });

  it("šiesty pád pre známe mestá, inak pomlčka", () => {
    expect(sMestom("Divadlo", "Bratislava")).toBe("Divadlo v Bratislave");
    expect(sMestom("Koncerty", "Prievidza")).toBe("Koncerty v Prievidzi");
    expect(sMestom("Divadlo", "Vechec")).toBe("Divadlo – Vechec");
  });

  it("filter zlúči zápisy kategórie a časti mesta", () => {
    expect(
      vyfiltruj(ZOZNAM, { mesto: "bratislava", kategoria: "divadlo" }).map((e) => e.title),
    ).toEqual(["Tučniak", "Hamlet", "Starý"]);
    expect(vyfiltruj(ZOZNAM, { miesto: "dom-kultury-prievidza" })).toHaveLength(1);
  });

  it("prehľad počíta mestá, kategórie a miesta", () => {
    const x = prehlad(ZOZNAM);
    expect(x.mesta[0]).toMatchObject({ kluc: "bratislava", nazov: "Bratislava", pocet: 3 });
    expect(x.kategorie.find((k) => k.kluc === "divadlo")?.pocet).toBe(3);
    expect(x.mestoKategoria.find((k) => k.kluc === "bratislava/divadlo")?.nazov).toBe(
      "Divadlo v Bratislave",
    );
  });

  it("titulok, nadpis a rok podľa termínov", () => {
    expect(nadpisLandingu("kategoria", { kategoria: "Koncerty" })).toBe("Koncerty na Slovensku");
    expect(
      titulokLandingu("mesto-kategoria", { mesto: "Bratislava", kategoria: "Divadlo" }, "2027"),
    ).toBe("Divadlo v Bratislave – program a vstupenky 2027 | eticketo.eu");
    // „Starý“ má stĺpec v minulosti, ale termín v marci 2027.
    expect(roky(ZOZNAM, DNES)).toBe("2027");
  });

  it("popis má najviac 160 znakov a začína počtom", () => {
    const d = popisLandingu(
      "mesto",
      { mesto: "Bratislava" },
      vyfiltruj(ZOZNAM, { mesto: "bratislava" }),
      DNES,
    );
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.startsWith("3 podujatia v Bratislave od 10. 1. 2027.")).toBe(true);
  });

  it("omrvinky detailu vedú cez mesto a kategóriu", () => {
    expect(omrvinkyPodujatia(ZOZNAM[0]).map((o) => o.cesta)).toEqual([
      "/",
      "/vstupenky/bratislava",
      "/vstupenky/bratislava/divadlo",
      "/podujatia/tučniak",
    ]);
  });
});
