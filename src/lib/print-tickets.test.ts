import { describe, expect, it } from "vitest";
import { dokumentTlace, KLUC_FORMATU, nacitajFormat } from "./print-tickets";

const vstupenky = [
  {
    id: "1",
    code: "MT2.62b540a1f5bb4bc4847feaf99e3c1933.AbCdEfGh",
    ticket_type_name: "Sála · Rad 2 · 11",
    price: 25,
    status: "valid",
  },
  {
    id: "2",
    code: "MT2.73c651b2a6cc5cd5958afbaa0f4d2a44.IjKlMnOp",
    ticket_type_name: "Vstupenka",
    price: 18.5,
    status: "valid",
  },
];
const predaj = { id: "s1", receipt_number: "2026-000123", event_title: "Koncert <b>", total: 43.5 };

describe("nacitajFormat", () => {
  it("predvolene termotlačiareň, inak uložená voľba", () => {
    expect(nacitajFormat(null)).toBe("termo80");
    expect(nacitajFormat({ getItem: () => "zebra" })).toBe("zebra");
    expect(nacitajFormat({ getItem: () => "nieco" })).toBe("termo80");
    expect(
      nacitajFormat({
        getItem: () => {
          throw new Error("blokované");
        },
      }),
    ).toBe("termo80");
  });
});

describe("dokumentTlace", () => {
  const html = dokumentTlace(vstupenky, predaj, {
    title: "Koncert <b>",
    event_date: "2027-01-14",
    event_time: "19:00:00",
  });

  it("má všetky tri formáty a pamätá voľbu", () => {
    for (const f of ["termo80", "zebra", "a4"]) expect(html).toContain(`id="f-${f}"`);
    expect(html).toContain(KLUC_FORMATU);
    expect(html).toContain("size: 79mm 152mm; margin: 0;");
    expect(html).toContain("size: A4; margin: 14mm;");
  });

  it("na Zebre je štítok na každú vstupenku", () => {
    const zebra = html.split('id="f-zebra"')[1].split("</template>")[0];
    expect(zebra.match(/class="stitok"/g)).toHaveLength(2);
    expect(zebra).toContain("qr40");
    expect(zebra).toContain("Objednávka <strong>2026-000123</strong>");
  });

  it("v tlači skryje ovládanie", () => {
    expect(html).toMatch(/@media print \{\s*\.ovladanie, template \{ display: none !important; \}/);
  });

  it("názov podujatia escapuje", () => {
    expect(html).not.toContain("Koncert <b>");
    expect(html).toContain("Koncert &lt;b&gt;");
  });

  it("dátum po slovensky a sektor/rad/miesto", () => {
    expect(html).toContain("14. 1. 2027 · 19:00");
    expect(html).toContain("Sála · Rad 2 · Miesto 11");
  });
});
