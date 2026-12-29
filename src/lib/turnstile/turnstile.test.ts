import { describe, expect, it } from "vitest";
import { overOdpoved } from "./turnstile";

const D = ["eticketo.eu", "eticketo.com"];

describe("Turnstile — overenie odpovede", () => {
  it("úspech so správnou akciou a doménou prejde", () => {
    expect(
      overOdpoved({ success: true, action: "login", hostname: "eticketo.eu" }, "login", D).ok,
    ).toBe(true);
    expect(
      overOdpoved({ success: true, action: "login", hostname: "divadlo.eticketo.eu" }, "login", D)
        .ok,
    ).toBe(true);
  });
  it("neúspech neprejde a vráti kódy chýb", () => {
    const v = overOdpoved(
      { success: false, "error-codes": ["invalid-input-response"] },
      "login",
      D,
    );
    expect(v).toEqual({ ok: false, dovod: "invalid-input-response" });
  });
  it("token z registrácie sa nedá použiť na prihlásenie", () => {
    expect(overOdpoved({ success: true, action: "signup" }, "login", D).ok).toBe(false);
  });
  it("cudzia doména neprejde", () => {
    expect(
      overOdpoved({ success: true, action: "login", hostname: "zle-eticketo.eu" }, "login", D).ok,
    ).toBe(false);
  });
});
