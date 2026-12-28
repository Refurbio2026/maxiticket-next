import { describe, expect, it } from "vitest";
import { jeComHost, jeKrajinaEu, krajinyPreHost, originPodujatia } from "./krajina";

describe("krajina podujatia a doména", () => {
  it("eticketo.com zobrazuje všetko, ostatné len SK a CZ", () => {
    expect(krajinyPreHost("eticketo.com")).toBeNull();
    expect(krajinyPreHost("www.eticketo.com:443")).toBeNull();
    expect(krajinyPreHost("eticketo.eu")).toEqual(["SK", "CZ"]);
    expect(krajinyPreHost("bbd.eticketo.eu")).toEqual(["SK", "CZ"]);
    expect(krajinyPreHost(null)).toEqual(["SK", "CZ"]);
    expect(krajinyPreHost("eticketo.com.utocnik.sk")).toEqual(["SK", "CZ"]);
    expect(jeComHost("noteticketo.com")).toBe(false);
  });
  it("kanonická doména podľa krajiny", () => {
    expect(originPodujatia("SK")).toBe("https://eticketo.eu");
    expect(originPodujatia("cz")).toBe("https://eticketo.eu");
    expect(originPodujatia(null)).toBe("https://eticketo.eu");
    expect(originPodujatia("AU")).toBe("https://eticketo.com");
    expect(jeKrajinaEu("AT")).toBe(false);
  });
});
