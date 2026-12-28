import { describe, expect, it } from "vitest";
import { chybaDomeny, chybaSlugu, navrhSlugu, normalizujDomenu } from "./tenanty";

describe("tenanty — slug", () => {
  it("prijme platný slug", () => {
    expect(chybaSlugu("divadlo-nitra")).toBeNull();
    expect(chybaSlugu("eticketo")).toBeNull();
  });
  it("odmietne zlý tvar a rezervované názvy", () => {
    expect(chybaSlugu("Divadlo")).toMatch(/Slug/);
    expect(chybaSlugu("ab")).toMatch(/Slug/);
    expect(chybaSlugu("-zle")).toMatch(/Slug/);
    expect(chybaSlugu("admin")).toMatch(/rezervovaný/);
  });
  it("navrhne slug z názvu firmy", () => {
    expect(navrhSlugu("Divadlo Andreja Bagara, s. r. o.")).toBe("divadlo-andreja-bagara");
    expect(navrhSlugu("Kultúrne centrum Žilina")).toBe("kulturne-centrum-zilina");
    expect(chybaSlugu(navrhSlugu("X"))).toBeNull();
  });
});

describe("tenanty — domény", () => {
  it("normalizuje vstup", () => {
    expect(normalizujDomenu(" https://Vstupenky.Divadlo.sk/program?x=1 ")).toBe(
      "vstupenky.divadlo.sk",
    );
    expect(normalizujDomenu("divadlo.sk.")).toBe("divadlo.sk");
    expect(normalizujDomenu("divadlo.sk:443")).toBe("divadlo.sk");
  });
  it("prijme bežnú doménu", () => {
    expect(chybaDomeny("vstupenky.divadlo.sk", "divadlo")).toBeNull();
  });
  it("odmietne zlý tvar", () => {
    expect(chybaDomeny("divadlo", "divadlo")).toMatch(/tvare/);
    expect(chybaDomeny("zle_meno.sk", "divadlo")).toMatch(/tvare/);
  });
  it("domény eTicketa patria len tenantovi eticketo", () => {
    expect(chybaDomeny("eticketo.eu", "divadlo")).toMatch(/eTicketu/);
    expect(chybaDomeny("divadlo.eticketo.com", "divadlo")).toMatch(/eTicketu/);
    expect(chybaDomeny("www.eticketo.eu", "eticketo")).toBeNull();
    expect(chybaDomeny("noveeticketo.eu", "divadlo")).toBeNull();
  });
});
