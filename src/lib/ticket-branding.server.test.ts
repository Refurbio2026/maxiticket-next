import { describe, expect, it } from "vitest";
import { formatObrazka, jePovoleneLogo } from "./ticket-branding.server";

const HOST = "aasraovckzekicoobadx.supabase.co";

describe("jePovoleneLogo — server sťahuje len z nášho úložiska", () => {
  it("povolí https adresu úložiska", () => {
    expect(jePovoleneLogo(`https://${HOST}/storage/v1/object/public/x/logo.png`, HOST)).toBe(true);
  });
  it("odmietne cudziu doménu, http, vnútornú sieť a iné cesty", () => {
    expect(jePovoleneLogo("https://evil.example/storage/v1/logo.png", HOST)).toBe(false);
    expect(jePovoleneLogo(`http://${HOST}/storage/v1/object/x.png`, HOST)).toBe(false);
    expect(jePovoleneLogo("https://169.254.169.254/latest/meta-data", HOST)).toBe(false);
    expect(jePovoleneLogo(`https://${HOST}/rest/v1/profiles`, HOST)).toBe(false);
    expect(jePovoleneLogo(`https://${HOST}.evil.example/storage/v1/x.png`, HOST)).toBe(false);
    expect(jePovoleneLogo(null, HOST)).toBe(false);
    expect(jePovoleneLogo(`https://${HOST}/storage/v1/x.png`, null)).toBe(false);
  });
});

describe("formatObrazka — podľa obsahu, nie hlavičky", () => {
  it("PNG a JPEG", () => {
    expect(formatObrazka(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(
      "PNG",
    );
    expect(formatObrazka(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("JPEG");
  });
  it("WebP, SVG a iné nie", () => {
    expect(formatObrazka(new TextEncoder().encode("RIFF....WEBPVP8 "))).toBeNull();
    expect(formatObrazka(new TextEncoder().encode("<svg xmlns="))).toBeNull();
  });
});
