import { describe, expect, it } from "vitest";
import { cistyNazov, multipartTelo, naSubor, qRetazec, MIME_PRIECINOK } from "./disk";
import { overStav, podpisStavu } from "./disk.server";

describe("Google Disk — pomocníky", () => {
  it("escapuje apostrof a spätnú lomku v dopyte", () => {
    expect(qRetazec("Peter's \\ priečinok")).toBe("'Peter\\'s \\\\ priečinok'");
  });

  it("čistí názov súboru", () => {
    expect(cistyNazov("a/b\\c\n  d.pdf")).toBe("a-b-c- d.pdf");
    expect(cistyNazov("   ")).toBe("subor");
    expect(cistyNazov("x".repeat(300))).toHaveLength(200);
  });

  it("skladá multipart telo s metadátami aj obsahom", () => {
    const telo = new TextDecoder().decode(
      multipartTelo({ name: "a.pdf" }, new TextEncoder().encode("PDF"), "application/pdf", "HR"),
    );
    expect(telo.startsWith("--HR\r\nContent-Type: application/json")).toBe(true);
    expect(telo).toContain('{"name":"a.pdf"}');
    expect(telo).toContain("Content-Type: application/pdf\r\n\r\nPDF\r\n--HR--");
  });

  it("rozozná priečinok", () => {
    expect(naSubor({ id: "1", name: "x", mimeType: MIME_PRIECINOK }).priecinok).toBe(true);
    expect(naSubor({ id: "1", name: "x", mimeType: "application/pdf", size: "42" }).velkost).toBe(
      42,
    );
  });
});

describe("Google Disk — podpísaný stav OAuth", () => {
  process.env.TICKET_QR_SECRET ||= "test-tajomstvo";
  const user = "11111111-2222-3333-4444-555555555555";

  it("prijme čerstvý stav a vráti používateľa", () => {
    const t = 1_800_000_000_000;
    expect(overStav(podpisStavu(user, t), t + 60_000)).toBe(user);
  });

  it("odmietne starý, budúci alebo pozmenený stav", () => {
    const t = 1_800_000_000_000;
    const s = podpisStavu(user, t);
    expect(overStav(s, t + 16 * 60_000)).toBeNull();
    expect(overStav(s, t - 1000)).toBeNull();
    expect(overStav(s.replace(user, "99999999-2222-3333-4444-555555555555"), t)).toBeNull();
    expect(overStav("nieco", t)).toBeNull();
  });
});
