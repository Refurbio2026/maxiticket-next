import { describe, expect, it } from "vitest";
import {
  embedVidea,
  normalizujOdkaz,
  platformaOdkazu,
  vycistiOdkazy,
  youtubeId,
} from "./odkazy-podujatia";

describe("odkazy podujatia", () => {
  it("púšťa len https", () => {
    expect(normalizujOdkaz("javascript:alert(1)")).toBeNull();
    expect(normalizujOdkaz("http://example.com")).toBeNull();
    expect(normalizujOdkaz("data:text/html,x")).toBeNull();
    expect(normalizujOdkaz("https://user:pw@example.com")).toBeNull();
    expect(normalizujOdkaz("www.instagram.com/eticketo")).toBe(
      "https://www.instagram.com/eticketo",
    );
  });

  it("rozozná platformu podľa domény, nie podľa textu v adrese", () => {
    expect(platformaOdkazu("https://www.tiktok.com/@kapela")).toBe("tiktok");
    expect(platformaOdkazu("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("youtube");
    expect(platformaOdkazu("https://youtube.com.zle.sk/watch")).toBe("web");
    expect(platformaOdkazu("https://instagram.com/p/abc")).toBe("instagram");
  });

  it("vytiahne id videa z rôznych podôb adresy", () => {
    for (const u of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
    ]) {
      expect(youtubeId(u)).toBe("dQw4w9WgXcQ");
    }
    expect(youtubeId("https://www.youtube.com/@kanal")).toBeNull();
    expect(embedVidea("https://vimeo.com/123456789")).toContain("player.vimeo.com/video/123456789");
    expect(embedVidea("https://youtu.be/dQw4w9WgXcQ")).toContain("youtube-nocookie.com/embed/");
  });

  it("vyčistí neplatné a duplicitné odkazy", () => {
    expect(
      vycistiOdkazy([
        { url: "https://youtu.be/dQw4w9WgXcQ", nazov: " Trailer " },
        { url: "https://youtu.be/dQw4w9WgXcQ" },
        { url: "ftp://x.sk" },
      ]),
    ).toEqual([{ url: "https://youtu.be/dQw4w9WgXcQ", nazov: "Trailer" }]);
  });
});
