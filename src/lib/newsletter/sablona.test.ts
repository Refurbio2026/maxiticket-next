import { describe, expect, it } from "vitest";
import { bezpecnaUrl, obsahNaHtml, sUtm, vykresliNewsletter } from "./sablona";

const O = { domena: "eticketo.eu", kampan: "nl_vianoce", webUrl: "https://eticketo.eu/" };
const KOMU = {
  meno: "Jana Nováková",
  odhlasitUrl: "https://eticketo.eu/newsletter/odhlasit?e=x&t=y",
};

describe("šablóna newslettera", () => {
  it("HTML z textu sa escapuje — vložený skript sa nespustí", () => {
    const h = obsahNaHtml('Ahoj <script>alert(1)</script> "x"');
    expect(h).not.toContain("<script>");
    expect(h).toContain("&lt;script&gt;");
  });

  it("odseky, nadpis, odrážky, tučné a odkazy", () => {
    const h = obsahNaHtml(
      "## Novinky\n\nPrvý **dôležitý** riadok\ndruhý\n\n- jeden\n- dva\n\n[Program](https://eticketo.eu/events)",
    );
    expect(h).toContain("<h2");
    expect(h).toContain("<strong>dôležitý</strong>");
    expect(h).toContain("riadok<br>druhý");
    expect(h).toContain("<li>jeden</li><li>dva</li>");
    expect(h).toContain('href="https://eticketo.eu/events"');
  });

  it("javascript: odkaz neprejde", () => {
    expect(bezpecnaUrl("javascript:alert(1)")).toBeNull();
    expect(obsahNaHtml("[klik](javascript:alert(1))")).not.toContain("href=");
  });

  it("UTM len na náš web", () => {
    expect(sUtm("https://eticketo.eu/events", "eticketo.eu", "nl_x")).toContain(
      "utm_campaign=nl_x",
    );
    expect(sUtm("https://bbd.eticketo.eu/", "eticketo.eu", "nl_x")).toContain(
      "utm_source=newsletter",
    );
    expect(sUtm("https://google.com/", "eticketo.eu", "nl_x")).toBe("https://google.com/");
  });

  it("meno, podujatia, tlačidlo a odhlásenie", () => {
    const r = vykresliNewsletter(
      {
        predmet: "Ahoj {{meno}}, vianočný program",
        nahlad: "To najlepšie na sviatky",
        obsah: "Ahoj {{meno}},\n\npozri, čo hráme.",
        podujatia: [
          {
            nazov: "Tučniak",
            kedy: "31. 1. 2027 · 19:00",
            kde: "Bratislava",
            url: "https://eticketo.eu/podujatia/tucniak",
            obrazok: "https://x.supabase.co/a.jpg",
          },
        ],
        tlacidlo_text: "Celý program",
        tlacidlo_url: "https://eticketo.eu/events",
      },
      KOMU,
      O,
    );
    expect(r.predmet).toBe("Ahoj Jana, vianočný program");
    expect(r.html).toContain("Ahoj Jana,");
    expect(r.html).toContain("Tučniak");
    expect(r.html).toContain("utm_campaign=nl_vianoce");
    expect(r.html).toContain("Odhlásiť sa");
    expect(r.html).toContain("newsletter/odhlasit?e=x&amp;t=y");
    expect(r.text).toContain("Odhlásiť sa z noviniek: https://eticketo.eu/newsletter/odhlasit");
  });

  it("bez mena zmizne aj medzera pred ním", () => {
    const r = vykresliNewsletter(
      { predmet: "Ahoj {{meno}}!", obsah: "Ahoj {{meno}}, ahoj." },
      { odhlasitUrl: "https://eticketo.eu/o" },
      O,
    );
    expect(r.predmet).toBe("Ahoj!");
    expect(r.html).toContain("Ahoj, ahoj.");
  });
});

describe("obrázky, GIFy a videá", () => {
  it("rozozná odkaz na YouTube a GIPHY", async () => {
    const { youtubeId, giphyGif } = await import("./sablona");
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://evil.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(giphyGif("https://giphy.com/gifs/happy-dance-3o7TKSjRrfIPjeiVyM")).toBe(
      "https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif",
    );
    expect(giphyGif("https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif")).toBe(
      "https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif",
    );
    expect(giphyGif("https://i.giphy.com/3o7TKSjRrfIPjeiVyM.gif")).toBe(
      "https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif",
    );
    expect(giphyGif("https://example.com/x.gif")).toBeNull();
  });
  it("vykreslí obrázok, GIF a náhľad videa na samostatnom riadku; javascript: nepustí", async () => {
    const { obsahNaHtml, obsahNaText } = await import("./sablona");
    const h = obsahNaHtml(
      "Úvod\n![Plagát](https://eticketo.eu/a.jpg)\nhttps://youtu.be/dQw4w9WgXcQ\nhttps://giphy.com/gifs/x-abc123\n![zlé](javascript:alert(1))",
    );
    expect(h).toContain('<img src="https://eticketo.eu/a.jpg" alt="Plagát"');
    expect(h).toContain("https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    expect(h).toContain("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(h).toContain("https://media.giphy.com/media/abc123/giphy.gif");
    expect(h).toContain("Úvod");
    expect(h).not.toContain('javascript:alert(1)"');
    expect(h).not.toMatch(/<img[^>]+javascript:/);
    expect(obsahNaText("![Plagát](https://eticketo.eu/a.jpg)")).toBe(
      "Plagát: https://eticketo.eu/a.jpg",
    );
  });
});

describe("nadpis pri videu", () => {
  it("## nad videom ostane nadpisom", async () => {
    const { obsahNaHtml } = await import("./sablona");
    const h = obsahNaHtml("## Video z koncertu\nhttps://youtu.be/dQw4w9WgXcQ");
    expect(h).toContain("<h2");
    expect(h).toContain(">Video z koncertu</h2>");
    expect(h).not.toContain("## ");
  });
});
