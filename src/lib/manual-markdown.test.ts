import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseManual, parseInline, slugify, normalize } from "./manual-markdown";

describe("parseManual", () => {
  it("rozdelí text na kapitoly, sekcie a bloky", () => {
    const md = [
      "## Prvá kapitola",
      "",
      "Úvodný odsek",
      "na dva riadky.",
      "",
      "### Kroky",
      "",
      "1. jeden",
      "2. dva",
      "",
      "- a",
      "- b",
      "",
      "| A | B |",
      "| --- | --- |",
      "| 1 | 2 |",
      "",
      "```",
      "## nie nadpis",
      "```",
    ].join("\n");
    const [ch] = parseManual(md);
    expect(ch.id).toBe("prva-kapitola");
    expect(ch.lead).toEqual([{ t: "p", text: "Úvodný odsek na dva riadky." }]);
    expect(ch.sections[0].id).toBe("prva-kapitola--kroky");
    expect(ch.sections[0].blocks).toEqual([
      { t: "ol", items: ["jeden", "dva"] },
      { t: "ul", items: ["a", "b"] },
      { t: "table", head: ["A", "B"], rows: [["1", "2"]] },
      { t: "code", text: "## nie nadpis" },
    ]);
  });

  it("rovnaké názvy sekcií dostanú rôzne id", () => {
    const chs = parseManual("## K\n\n### X\n\ntext\n\n### X\n\ntext");
    expect(chs[0].sections.map((s) => s.id)).toEqual(["k--x", "k--x-2"]);
  });

  it("manuál pre adminov sa rozoberie bez straty kapitol", () => {
    const md = readFileSync(new URL("../content/manualy/admin.md", import.meta.url), "utf8");
    const chs = parseManual(md);
    expect(chs.length).toBe(9);
    expect(chs.every((c) => c.sections.length > 0)).toBe(true);
    const ids = chs.flatMap((c) => [c.id, ...c.sections.map((s) => s.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("manuál pre organizátorov sa rozoberie bez straty kapitol", () => {
    const md = readFileSync(new URL("../content/manualy/organizator.md", import.meta.url), "utf8");
    const chs = parseManual(md);
    expect(chs.length).toBe(10);
    expect(chs.every((c) => c.sections.length > 0)).toBe(true);
    const ids = chs.flatMap((c) => [c.id, ...c.sections.map((s) => s.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("parseInline", () => {
  it("rozpozná tučné a kód", () => {
    expect(parseInline("klikni **Uložiť** a `{{meno}}`.")).toEqual([
      { t: "text", text: "klikni " },
      { t: "bold", text: "Uložiť" },
      { t: "text", text: " a " },
      { t: "code", text: "{{meno}}" },
      { t: "text", text: "." },
    ]);
  });
});

describe("slugify / normalize", () => {
  it("odstráni diakritiku", () => {
    expect(slugify("Pokladňa a skener na vstupe")).toBe("pokladna-a-skener-na-vstupe");
    expect(normalize("ŠTORNO")).toBe("storno");
  });
});
