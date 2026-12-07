import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import {
  cookie,
  fbcZKliku,
  metaTelo,
  normalizujEmail,
  normalizujMeno,
  normalizujTelefon,
  tiktokTelo,
  type NakupPreKonverziu,
} from "./konverzie";
import { kodNakupu, overId, tiktokSkript } from "./kody";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const nakup: NakupPreKonverziu = {
  orderId: "11111111-2222-3333-4444-555555555555",
  cas: 1_765_000_000,
  suma: 45.5,
  mena: "EUR",
  email: "  Jana.Novakova@Example.SK ",
  telefon: "0905 123 456",
  meno: "Jana Nováková",
  url: "https://eticketo.eu/events/e1",
  clickIdType: "fbclid",
  clickId: "IwAR123",
  kontext: { fbp: "fb.1.1700000000000.123", ttp: "abc123def", user_agent: "Mozilla/5.0 X" },
};

describe("normalizácia pred hašovaním", () => {
  it("e-mail malými písmenami bez medzier", () => {
    expect(normalizujEmail("  A@B.SK ")).toBe("a@b.sk");
    expect(normalizujEmail("bez zavináča")).toBeNull();
  });
  it("slovenský telefón dostane predvoľbu 421", () => {
    expect(normalizujTelefon("0905 123 456")).toBe("421905123456");
    expect(normalizujTelefon("+421 905 123 456")).toBe("421905123456");
    expect(normalizujTelefon("00420 777 123 456")).toBe("420777123456");
  });
  it("nejasné číslo sa radšej nepošle", () => {
    expect(normalizujTelefon("905123456")).toBeNull();
    expect(normalizujTelefon("")).toBeNull();
  });
  it("meno bez diakritiky, krstné a priezvisko", () => {
    expect(normalizujMeno("Ján Štefan Ďurovič")).toEqual({ fn: "jan", ln: "durovic" });
    expect(normalizujMeno("Cher")).toEqual({ fn: "cher", ln: null });
  });
  it("fbc len z fbclid", () => {
    expect(fbcZKliku("fbclid", "X", 1000)).toBe("fb.1.1000.X");
    expect(fbcZKliku("gclid", "X", 1000)).toBeNull();
  });
});

describe("Meta Conversions API", () => {
  const telo = metaTelo(nakup, sha);
  const ev = telo.data[0];

  it("event_id = číslo objednávky, rovnaké ako eventID pixelu", () => {
    expect(ev.event_id).toBe(nakup.orderId);
    expect(
      kodNakupu({ metaPixel: "123456789012345" }, { objednavka: nakup.orderId, suma: 1 }),
    ).toContain(`eventID:"${nakup.orderId}"`);
  });

  it("osobné údaje idú len ako haš", () => {
    const json = JSON.stringify(telo);
    expect(json).not.toContain("novakova");
    expect(json).not.toContain("905123456");
    expect(ev.user_data.em).toEqual([sha("jana.novakova@example.sk")]);
    expect(ev.user_data.ph).toEqual([sha("421905123456")]);
    expect(ev.user_data.fn).toEqual([sha("jana")]);
  });

  it("fbp, fbc a user-agent na spárovanie", () => {
    expect(ev.user_data.fbp).toBe("fb.1.1700000000000.123");
    expect(ev.user_data.fbc).toBe("fb.1.1765000000000.IwAR123");
    expect(ev.user_data.client_user_agent).toBe("Mozilla/5.0 X");
  });

  it("testovací kód len keď je zadaný", () => {
    expect(telo).not.toHaveProperty("test_event_code");
    expect(metaTelo(nakup, sha, "TEST123").test_event_code).toBe("TEST123");
  });
});

describe("TikTok Events API", () => {
  const telo = tiktokTelo(
    { ...nakup, clickIdType: "ttclid", clickId: "tt1" },
    "C4ABCDEFGHIJKLMNOPQR",
    sha,
  );
  const ev = telo.data[0];
  it("pixel, udalosť a event_id", () => {
    expect(telo.event_source_id).toBe("C4ABCDEFGHIJKLMNOPQR");
    expect(ev.event).toBe("CompletePayment");
    expect(ev.event_id).toBe(nakup.orderId);
  });
  it("telefón hašovaný v tvare E.164 s plusom", () => {
    expect(ev.user.phone).toBe(sha("+421905123456"));
    expect(ev.user.ttclid).toBe("tt1");
  });
});

describe("TikTok Pixel v prehliadači", () => {
  it("podvrhnuté ID sa zahodí", () => {
    expect(overId("tiktokPixel", "C4ABCDEFGHIJKLMNOPQR")).toBe("C4ABCDEFGHIJKLMNOPQR");
    expect(overId("tiktokPixel", 'C4A");alert(1);("')).toBeNull();
    expect(tiktokSkript('x");alert(1)//')).toBe("");
  });
  it("nákup s rovnakým event_id ako server", () => {
    const kod = kodNakupu({ tiktokPixel: "C4ABCDEFGHIJKLMNOPQR" }, { objednavka: "o1", suma: 10 });
    expect(kod).toContain("CompletePayment");
    expect(kod).toContain('event_id:"o1"');
  });
});

describe("cookie", () => {
  it("prečíta _fbp a odmietne zvláštny obsah", () => {
    expect(cookie("a=1; _fbp=fb.1.17.99; _ttp=xyzxyz", "_fbp")).toBe("fb.1.17.99");
    expect(cookie("_ttp=<script>", "_ttp")).toBeNull();
    expect(cookie("", "_fbp")).toBeNull();
  });
});
