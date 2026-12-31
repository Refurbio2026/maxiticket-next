import { describe, expect, it } from "vitest";
import { zmensenyObrazok } from "./zmenseny-obrazok";

describe("zmensenyObrazok", () => {
  it("Supabase obrázok zmenší", () => {
    expect(
      zmensenyObrazok("https://abc.supabase.co/storage/v1/object/public/event-images/a/b.jpg", 600),
    ).toBe(
      "https://abc.supabase.co/storage/v1/render/image/public/event-images/a/b.jpg?width=600&quality=72",
    );
  });
  it("cudziu adresu nechá", () => {
    expect(zmensenyObrazok("https://example.com/a.jpg", 600)).toBe("https://example.com/a.jpg");
    expect(zmensenyObrazok("/assets/x.jpg", 600)).toBe("/assets/x.jpg");
    expect(zmensenyObrazok(null, 600)).toBeUndefined();
  });
});
