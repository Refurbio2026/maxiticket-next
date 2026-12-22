import { describe, expect, it } from "vitest";
import { parsujKontakty } from "./import";

describe("import kontaktov", () => {
  it("CSV z Breva so stĺpcami a bodkočiarkou", () => {
    const r = parsujKontakty(
      "\uFEFFCONTACT ID;EMAIL;FIRSTNAME;LASTNAME\n1;Jana@Example.sk;Jana;Nováková\n2;zly-email;X;Y\n3;jana@example.sk;Jana;Duplicitná",
    );
    expect(r.riadky).toEqual([{ email: "jana@example.sk", meno: "Jana", priezvisko: "Nováková" }]);
    expect(r.preskocenych).toBe(1);
  });

  it("holý zoznam e-mailov", () => {
    const r = parsujKontakty("a@b.sk\n\nc@d.cz\nnie je email");
    expect(r.riadky.map((x) => x.email)).toEqual(["a@b.sk", "c@d.cz"]);
    expect(r.preskocenych).toBe(1);
  });

  it("čiarky a úvodzovky", () => {
    const r = parsujKontakty('email,meno\n"p@q.sk","Novák, Peter"');
    expect(r.riadky).toEqual([{ email: "p@q.sk", meno: "Novák, Peter", priezvisko: null }]);
  });
});
