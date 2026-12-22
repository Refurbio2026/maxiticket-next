import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { SEKCIA_SUBORU, sekciaCesty, sekciaFunkcie, smieDoSekcie } from "./admin-sekcie";

const LIB = join(__dirname);

function suboryFunkcii(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return suboryFunkcii(p);
    return n.endsWith(".functions.ts") ? [p] : [];
  });
}

describe("sekcie administrácie", () => {
  it("každý súbor so server funkciami pod prihlásením má pridelenú sekciu", () => {
    const chyba = suboryFunkcii(LIB)
      .filter((p) => readFileSync(p, "utf8").includes("requireSupabaseAuth"))
      .map((p) => relative(LIB, p))
      .filter((k) => !(k in SEKCIA_SUBORU));
    expect(chyba).toEqual([]);
  });

  it("v zozname nie sú súbory, ktoré neexistujú", () => {
    const existuju = new Set(suboryFunkcii(LIB).map((p) => relative(LIB, p)));
    expect(Object.keys(SEKCIA_SUBORU).filter((k) => !existuju.has(k))).toEqual([]);
  });

  it("sekcia funkcie podľa súboru a výnimiek", () => {
    expect(sekciaFunkcie("src/lib/bank.functions.ts", "runMatching")).toBe("eticketo");
    expect(sekciaFunkcie("/abs/path/src/lib/admin-stats.functions.ts", "getFinanceStats")).toBe(
      "financie",
    );
    expect(sekciaFunkcie("src/lib/admin-stats.functions.ts", "getAdminOverview")).toBe("prehlad");
    expect(sekciaFunkcie("src/lib/refund-reasons.functions.ts", "listRefundReasons")).toBeNull();
    expect(sekciaFunkcie("src/lib/users.functions.ts", "zmazPouzivatela")).toBe("system");
    expect(sekciaFunkcie("src/lib/users.functions.ts", "mojeAdminSekcie")).toBeNull();
    expect(sekciaFunkcie("src/lib/account.functions.ts", "getMyTickets")).toBeNull();
    expect(sekciaFunkcie("src/lib/neznamy.functions.ts", "x")).toBeUndefined();
  });

  it("cesty administrácie", () => {
    expect(sekciaCesty("/admin")).toBe("prehlad");
    expect(sekciaCesty("/admin/")).toBe("prehlad");
    expect(sekciaCesty("/admin/events/marketing")).toBe("marketing");
    expect(sekciaCesty("/admin/events/events")).toBe("podujatia");
    expect(sekciaCesty("/admin/marketing-automation")).toBe("marketing");
    expect(sekciaCesty("/admin/system/users")).toBe("system");
    expect(sekciaCesty("/admin/manualy/admin")).toBeNull();
    expect(sekciaCesty("/admin/eticketo/bank-unmatched")).toBe("eticketo");
  });

  it("každá admin stránka patrí do sekcie alebo je zámerne voľná (manuály, dochádzka)", () => {
    const routes = join(LIB, "..", "routes");
    const cesty = readdirSync(routes)
      .filter((n) => /^admin(\.|$)/.test(n) && n.endsWith(".tsx"))
      .map(
        (n) =>
          "/" +
          n
            .replace(/\.tsx$/, "")
            .replace(/\.index$/, "")
            .split(".")
            .join("/"),
      );
    // Voľné zámerne: manuály a vlastná dochádzka (zapisuje si ju každý zamestnanec).
    const volne = ["/admin/manualy", "/admin/dochadzka"];
    const bez = cesty.filter(
      (c) => sekciaCesty(c) === null && !volne.some((v) => c === v || c.startsWith(v + "/")),
    );
    expect(bez).toEqual([]);
  });

  it("plný prístup a obmedzenie", () => {
    expect(smieDoSekcie(null, "system")).toBe(true);
    expect(smieDoSekcie(["predaj"], "system")).toBe(false);
    expect(smieDoSekcie(["predaj"], "predaj")).toBe(true);
    expect(smieDoSekcie([], null)).toBe(true);
    expect(smieDoSekcie(["eticketo"], ["predaj", "eticketo"])).toBe(true);
    expect(smieDoSekcie(["marketing"], ["predaj", "eticketo"])).toBe(false);
  });
});
