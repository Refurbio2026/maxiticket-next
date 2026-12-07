import { describe, it, expect } from "vitest";
import { jeRobot } from "./roboty";

describe("jeRobot", () => {
  it("bežný prehliadač nie je robot", () => {
    expect(
      jeRobot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(false);
    expect(
      jeRobot(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      ),
    ).toBe(false);
  });
  it("vyhľadávače a náhľady odkazov sú roboty", () => {
    expect(
      jeRobot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"),
    ).toBe(true);
    expect(
      jeRobot("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"),
    ).toBe(true);
    expect(jeRobot("WhatsApp/2.23.20.0")).toBe(true);
    expect(jeRobot("curl/8.5.0")).toBe(true);
  });
  it("prázdny alebo krátky User-Agent je robot", () => {
    expect(jeRobot("")).toBe(true);
    expect(jeRobot(null)).toBe(true);
    expect(jeRobot("x")).toBe(true);
  });
});
