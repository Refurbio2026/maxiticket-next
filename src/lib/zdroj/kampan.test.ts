import { describe, it, expect } from "vitest";
import { novaUtmKampane, odkazDoReklamy, roas, slugKampane, TVAR_UTM } from "./kampan";
import { zdrojZAdresy } from "./zdroj";

describe("slugKampane", () => {
  it("bez diakritiky a medzier", () => {
    expect(slugKampane("Jarné turné 2027 – Žilina!")).toBe("jarne-turne-2027-zilina");
  });
  it("prázdny názov má náhradu", () => {
    expect(slugKampane("***")).toBe("kampan");
  });
  it("výsledok vždy prejde kontrolou databázy", () => {
    for (const n of ["Ďatelinka", "a".repeat(200), "   x  ", "ŠTÚDIO L+S"]) {
      expect(novaUtmKampane(n, "AbC123xyz")).toMatch(TVAR_UTM);
    }
  });
});

describe("odkazDoReklamy", () => {
  it("Meta necháva {{site_source_name}} nezakódované", () => {
    const u = odkazDoReklamy("https://eticketo.eu/", "e1", "meta", "jarne-turne-ab12cd");
    expect(u).toBe(
      "https://eticketo.eu/events/e1?utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign=jarne-turne-ab12cd",
    );
  });

  it("odkaz po nahradení Metou dá Instagram, resp. Facebook", () => {
    const u = odkazDoReklamy("https://eticketo.eu", "e1", "meta", "k1");
    expect(
      zdrojZAdresy(u.replace("{{site_source_name}}", "ig"), null, "eticketo.eu"),
    ).toMatchObject({ kanal: "instagram", platene: true, utm_campaign: "k1" });
    expect(zdrojZAdresy(u.replace("{{site_source_name}}", "fb"), null, "eticketo.eu").kanal).toBe(
      "facebook",
    );
  });

  it("Google a TikTok sa rozpoznajú ako platená reklama", () => {
    const g = odkazDoReklamy("https://eticketo.eu", "e1", "google", "k1");
    expect(zdrojZAdresy(g, null, "eticketo.eu")).toMatchObject({ kanal: "google", platene: true });
    const t = odkazDoReklamy("https://eticketo.eu", null, "tiktok", "k1");
    expect(t.startsWith("https://eticketo.eu/?")).toBe(true);
    expect(zdrojZAdresy(t, null, "eticketo.eu")).toMatchObject({ kanal: "tiktok", platene: true });
  });
});

describe("roas", () => {
  it("bez výdavkov sa nedá vyjadriť", () => {
    expect(roas(100, 0)).toBeNull();
    expect(roas(300, 100)).toBe(3);
  });
});

describe("trvanie a rozpočet kampane", async () => {
  const { trvanieDni, celkovyRozpocet, stavTrvania } = await import("./kampan");
  it("trvanie vrátane oboch dní, aj cez zmenu času", () => {
    expect(trvanieDni("2026-12-01", "2026-12-01")).toBe(1);
    expect(trvanieDni("2026-10-20", "2026-10-30")).toBe(11);
    expect(trvanieDni("2026-12-10", "2026-12-01")).toBeNull();
    expect(trvanieDni(null, "2026-12-01")).toBeNull();
  });
  it("denný rozpočet × dni, celkový ostáva", () => {
    expect(celkovyRozpocet("daily", 20, "2026-12-01", "2026-12-10")).toBe(200);
    expect(celkovyRozpocet("daily", 20, null, null)).toBeNull();
    expect(celkovyRozpocet("total", 300, null, null)).toBe(300);
  });
  it("fáza kampane voči dnešku", () => {
    expect(stavTrvania("2026-12-10", "2026-12-20", "2026-12-07")).toEqual({
      faza: "pred",
      zostavaDni: 11,
    });
    expect(stavTrvania("2026-12-01", "2026-12-10", "2026-12-07")).toEqual({
      faza: "bezi",
      zostavaDni: 4,
    });
    expect(stavTrvania("2026-11-01", "2026-11-10", "2026-12-07").faza).toBe("skoncila");
  });
});
