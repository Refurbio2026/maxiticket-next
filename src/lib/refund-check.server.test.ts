import { describe, expect, it } from "vitest";
import { nasStav } from "./payment-gateways/comgate-telo";
import { STAV_BEZ_REFUNDU } from "./refund-check.server";

describe("kontrola refundov", () => {
  it("ComGate stav vrátenej platby nepozná — kontrola ho preskočí", () => {
    // Po refunde ComGate vracia stále PAID; porovnanie by bolo vždy falošný poplach.
    expect(nasStav("PAID")).toBe("paid");
    expect(STAV_BEZ_REFUNDU.has("comgate")).toBe(true);
  });
});
