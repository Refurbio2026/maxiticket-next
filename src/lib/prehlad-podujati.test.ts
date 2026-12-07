import { describe, it, expect, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";

// Server klient sa pri importe pokúsi čítať premenné prostredia — v teste netreba.
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

import { dniObdobia, kapacitaTerminu, posunDni } from "./prehlad-podujati.server";
import type { PrehladPodujati } from "./prehlad-podujati.server";
import { prehladDoExcelu, prehladDoPdf, datumSk } from "./prehlad-podujati-export.server";
import { stlpec, zostavXlsx, nazovHarku } from "./xlsx.server";

describe("kapacitaTerminu — rovnaké pravidlá ako submitOrder", () => {
  it("kapacita termínu má prednosť pred podujatím", () => {
    expect(kapacitaTerminu(100, 500, [])).toBe(100);
  });
  it("bez kapacity termínu sa zdedí z podujatia", () => {
    expect(kapacitaTerminu(null, 500, [])).toBe(500);
  });
  it("0 na termíne znamená bez limitu, nie zdedenie", () => {
    expect(kapacitaTerminu(0, 500, [])).toBe(null);
  });
  it("bez kapacity sa spočítajú typy vstupeniek", () => {
    expect(kapacitaTerminu(null, null, [50, 30])).toBe(80);
  });
  it("jeden typ bez limitu = celé bez limitu", () => {
    expect(kapacitaTerminu(null, 0, [50, 0])).toBe(null);
  });
});

describe("dni obdobia", () => {
  it("vrátane krajov a cez prelom mesiaca", () => {
    expect(dniObdobia("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
  it("posun cez zmenu času nevynechá deň", () => {
    expect(posunDni("2026-10-24", 1)).toBe("2026-10-25");
    expect(posunDni("2026-10-25", 1)).toBe("2026-10-26");
  });
});

const prehlad: PrehladPodujati = {
  od: "2026-11-08",
  do: "2026-12-07",
  rozsah: "nadchadzajuce",
  podujatia: [
    {
      id: "a",
      title: "Štúdio L+S: Čaj o piatej & <hostia>",
      image_url: null,
      status: "published",
      city: "Bratislava",
      venue: "Štúdio L+S",
      organizer_id: "o1",
      organizer_name: "Ďatelinka s.r.o.",
      termin: "2026-12-20",
      prvy_termin: "2026-12-20",
      posledny_termin: "2026-12-21",
      pocet_terminov: 2,
      kapacita: 400,
      predane: 312,
      objednavky: 140,
      trzba: 7800.5,
      obsadenost: 0.78,
      zobrazenia: 900,
      obdobie: { predane: 40, objednavky: 18, trzba: 1000, zobrazenia: 600, konverzia: 0.03 },
      dni: [
        { d: "2026-12-01", v: 10, n: 4, t: 250, z: 0 },
        { d: "2026-12-02", v: 30, n: 14, t: 750, z: 0 },
      ],
    },
    {
      id: "b",
      title: "Festival bez limitu",
      image_url: null,
      status: "published",
      city: "Trenčín",
      venue: null,
      organizer_id: "o2",
      organizer_name: "Iný organizátor",
      termin: "2026-12-31",
      prvy_termin: "2026-12-31",
      posledny_termin: "2026-12-31",
      pocet_terminov: 1,
      kapacita: null,
      predane: 5,
      objednavky: 2,
      trzba: 100,
      obsadenost: null,
      zobrazenia: 0,
      obdobie: { predane: 5, objednavky: 2, trzba: 100, zobrazenia: 0, konverzia: null },
      dni: [{ d: "2026-12-01", v: 5, n: 2, t: 100, z: 0 }],
    },
  ],
  spolu: {
    podujatia: 2,
    predane: 317,
    trzba: 7900.5,
    obdobie: { predane: 45, objednavky: 20, trzba: 1100, zobrazenia: 600, konverzia: 0.0333 },
  },
  dni: [],
};

describe("export do Excelu", () => {
  const zip = unzipSync(prehladDoExcelu(prehlad));
  const harok1 = strFromU8(zip["xl/worksheets/sheet1.xml"]);
  const harok2 = strFromU8(zip["xl/worksheets/sheet2.xml"]);

  it("má všetky povinné časti balíka", () => {
    for (const f of [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
    ]) {
      expect(zip[f], f).toBeDefined();
    }
    expect(strFromU8(zip["xl/workbook.xml"])).toContain('name="Po dňoch"');
  });

  it("diakritika a špeciálne znaky prežijú, HTML sa escapuje", () => {
    expect(harok1).toContain("Štúdio L+S: Čaj o piatej &amp; &lt;hostia&gt;");
    expect(harok1).toContain("Ďatelinka s.r.o.");
  });

  it("sumy sú čísla, nie text", () => {
    expect(harok1).toMatch(/<c r="J2" s="2"><v>7800.5<\/v><\/c>/);
    expect(harok1).toMatch(/<c r="I2" s="3"><v>0.78<\/v><\/c>/);
  });

  it("kapacita bez limitu je čitateľný text a obsadenosť prázdna", () => {
    expect(harok1).toContain("bez limitu");
    expect(harok1).not.toMatch(/<c r="I3"/);
  });

  it("riadok Spolu sedí so súčtom", () => {
    expect(harok1).toContain(">Spolu<");
    expect(harok1).toMatch(/<v>317<\/v>/);
  });

  it("po dňoch: riadok na podujatie a deň, zoradené", () => {
    const riadky = harok2.match(/<row /g) || [];
    expect(riadky.length).toBe(4); // hlavička + 3 dni
    expect(harok2.indexOf("Festival")).toBeLessThan(harok2.indexOf("2026-12-02"));
  });
});

describe("xlsx pomocníky", () => {
  it("písmená stĺpcov", () => {
    expect(stlpec(0)).toBe("A");
    expect(stlpec(25)).toBe("Z");
    expect(stlpec(26)).toBe("AA");
    expect(stlpec(27)).toBe("AB");
  });
  it("riadiace znaky v texte nerozbijú súbor", () => {
    const zip = unzipSync(zostavXlsx([{ nazov: "X", riadky: [["a\u0001b"]] }]));
    expect(strFromU8(zip["xl/worksheets/sheet1.xml"])).toContain(">ab<");
  });
  it("názov hárku bez zakázaných znakov a do 31 znakov", () => {
    expect(nazovHarku("a/b:c")).toBe("a b c");
    expect(nazovHarku("x".repeat(40)).length).toBe(31);
  });
});

describe("export do PDF", () => {
  it("vznikne platné PDF aj s prázdnym výberom", () => {
    const pdf = Buffer.from(prehladDoPdf(prehlad), "base64");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const prazdne = Buffer.from(
      prehladDoPdf({ ...prehlad, podujatia: [], spolu: { ...prehlad.spolu, podujatia: 0 } }),
      "base64",
    );
    expect(prazdne.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("veľa podujatí sa zalomí na ďalšie strany", () => {
    const vela = {
      ...prehlad,
      podujatia: Array.from({ length: 80 }, (_, i) => ({ ...prehlad.podujatia[0], id: `e${i}` })),
    };
    const pdf = Buffer.from(prehladDoPdf(vela), "base64").toString("latin1");
    expect((pdf.match(/\/Type \/Page\b/g) || []).length).toBeGreaterThan(2);
  });
});

describe("datumSk", () => {
  it("formát bez úvodných núl", () => {
    expect(datumSk("2026-01-05")).toBe("5. 1. 2026");
    expect(datumSk(null)).toBe("—");
  });
});
