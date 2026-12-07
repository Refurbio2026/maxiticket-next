import { describe, it, expect } from "vitest";
import { overProfil, overProfily } from "./socialne-siete";

describe("profily na sociálnych sieťach", () => {
  it("prijme https odkaz na doménu siete", () => {
    expect(overProfil("facebook", "https://www.facebook.com/eticketo.eu")).toBe(
      "https://www.facebook.com/eticketo.eu",
    );
    expect(overProfil("tiktok", "https://www.tiktok.com/@eticketo")).toBe(
      "https://www.tiktok.com/@eticketo",
    );
  });
  it("odmietne cudziu doménu, http aj javascript:", () => {
    expect(overProfil("facebook", "https://facebook.com.podvod.sk/x")).toBeNull();
    expect(overProfil("instagram", "http://instagram.com/x")).toBeNull();
    expect(overProfil("youtube", "javascript:alert(1)")).toBeNull();
    expect(overProfil("x", "https://instagram.com/x")).toBeNull();
  });
  it("overProfily ponechá len platné a známe siete", () => {
    expect(
      overProfily({
        facebook: "https://facebook.com/a",
        instagram: "zle",
        myspace: "https://myspace.com/a",
      }),
    ).toEqual({ facebook: "https://facebook.com/a" });
    expect(overProfily(null)).toEqual({});
  });
});
