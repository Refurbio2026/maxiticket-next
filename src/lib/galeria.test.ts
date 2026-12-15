import { describe, expect, it } from "vitest";
import { MAX_GALERIA, vycistiGaleriu } from "./galeria";

describe("galéria podujatia", () => {
  it("prepustí len https odkazy bez duplikátov", () => {
    expect(
      vycistiGaleriu([
        "https://x.supabase.co/a.jpg",
        "javascript:alert(1)",
        "http://x/b.jpg",
        " https://x.supabase.co/a.jpg ",
        42,
      ]),
    ).toEqual(["https://x.supabase.co/a.jpg"]);
  });

  it("oreže na maximum a znesie nezmysel", () => {
    const vela = Array.from({ length: 20 }, (_, i) => `https://x/${i}.jpg`);
    expect(vycistiGaleriu(vela)).toHaveLength(MAX_GALERIA);
    expect(vycistiGaleriu(null)).toEqual([]);
  });
});
