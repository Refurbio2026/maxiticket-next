import { describe, expect, it } from "vitest";
import { MAX_LOG, zlozDizajn } from "./dizajn-vstupenky";

describe("zlozDizajn", () => {
  it("bez nastavenia je prázdny (= značka eTicketo)", () => {
    expect(zlozDizajn(null)).toMatchObject({ logo: null, loga: [], textHore: null, farba: null });
  });
  it("logá podujatia pridá za logá organizátora, bez duplicít, najviac 6", () => {
    const d = zlozDizajn({ loga: ["a", "b", "c"] }, { loga: ["c", "d", "e", "f", "g", "h"] });
    expect(d.loga).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(d.loga).toHaveLength(MAX_LOG);
  });
  it("text podujatia prebije text organizátora, prázdny nie", () => {
    expect(zlozDizajn({ textHore: "Org" }, { textHore: "Ev" }).textHore).toBe("Ev");
    expect(zlozDizajn({ textHore: "Org" }, { textHore: "  " }).textHore).toBe("Org");
  });
  it("neplatnú farbu zahodí", () => {
    expect(zlozDizajn({ farba: "red" }).farba).toBeNull();
    expect(zlozDizajn({ farba: "#12ab3F" }).farba).toBe("#12ab3F");
  });
});
