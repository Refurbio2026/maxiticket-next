import { describe, it, expect } from "vitest";
import { stlpceZdroja, urciKanal, zdrojZAdresy, zlucZdroj, kanalZDomeny } from "./zdroj";

const WEB = "eticketo.eu";
const u = (q: string) => `https://eticketo.eu/events/abc${q}`;

describe("zdrojZAdresy", () => {
  it("UTM z Facebook reklamy je Facebook, platené", () => {
    const z = zdrojZAdresy(
      u("?utm_source=facebook&utm_medium=cpc&utm_campaign=jarne-turne"),
      "https://l.facebook.com/",
      WEB,
    );
    expect(z.kanal).toBe("facebook");
    expect(z.platene).toBe(true);
    expect(z.utm_campaign).toBe("jarne-turne");
  });

  it("Instagram cez skratku ig", () => {
    expect(zdrojZAdresy(u("?utm_source=ig&utm_medium=social"), null, WEB).kanal).toBe("instagram");
  });

  it("newsletter z Breva podľa zdroja aj podľa média", () => {
    expect(zdrojZAdresy(u("?utm_source=brevo"), null, WEB).kanal).toBe("newsletter");
    expect(zdrojZAdresy(u("?utm_source=december&utm_medium=email"), null, WEB).kanal).toBe(
      "newsletter",
    );
  });

  it("neznámy utm_source je 'ine', nie priamo", () => {
    const z = zdrojZAdresy(u("?utm_source=kultura-portal"), null, WEB);
    expect(z.kanal).toBe("ine");
    expect(z.utm_source).toBe("kultura-portal");
  });

  it("gclid bez UTM je platený Google", () => {
    const z = zdrojZAdresy(u("?gclid=Cj0KCQ"), null, WEB);
    expect(z).toMatchObject({ kanal: "google", platene: true, click_id_type: "gclid" });
  });

  it("ttclid je platený TikTok", () => {
    expect(zdrojZAdresy(u("?ttclid=xyz"), null, WEB)).toMatchObject({
      kanal: "tiktok",
      platene: true,
    });
  });

  it("fbclid nie je reklama — Facebook ho pridáva ku každému odkazu", () => {
    const z = zdrojZAdresy(u("?fbclid=IwAR"), "https://m.facebook.com/", WEB);
    expect(z).toMatchObject({ kanal: "facebook", platene: false });
    const bezReferrera = zdrojZAdresy(u("?fbclid=IwAR"), "", WEB);
    expect(bezReferrera.kanal).toBe("facebook");
  });

  it("organický Google podľa domény, aj národnej", () => {
    expect(zdrojZAdresy(u(""), "https://www.google.sk/", WEB)).toMatchObject({
      kanal: "google",
      platene: false,
    });
  });

  it("odkaz z iného webu si drží len doménu, nie cestu", () => {
    const z = zdrojZAdresy(u(""), "https://www.kamdomesta.sk/podujatie/123?meno=jano", WEB);
    expect(z.kanal).toBe("odkaz");
    expect(z.referrer_host).toBe("www.kamdomesta.sk");
  });

  it("vlastný web ani návrat z platobnej brány nie sú zdroj", () => {
    expect(zdrojZAdresy(u(""), "https://eticketo.eu/", WEB).kanal).toBe("priamo");
    expect(zdrojZAdresy(u(""), "https://www.eticketo.eu/x", WEB).kanal).toBe("priamo");
    expect(zdrojZAdresy(u(""), "https://gate.gopay.cz/gw", WEB).kanal).toBe("priamo");
  });

  it("bez ničoho je priamo", () => {
    expect(zdrojZAdresy(u(""), "", WEB)).toMatchObject({ kanal: "priamo", platene: false });
  });

  it("riadiace znaky a dlhé hodnoty sa orežú", () => {
    const z = zdrojZAdresy(u(`?utm_campaign=a%0Ab${"x".repeat(300)}`), null, WEB);
    expect(z.utm_campaign).not.toContain("\n");
    expect(z.utm_campaign!.length).toBe(150);
  });
});

describe("kanalZDomeny", () => {
  it("webmail je e-mail, nie Google", () => {
    expect(kanalZDomeny("mail.google.com")).toBe("email");
    expect(kanalZDomeny("outlook.live.com")).toBe("email");
  });
  it("podvrhnutá doména nie je Facebook", () => {
    expect(kanalZDomeny("notfacebook.com")).toBe("odkaz");
    expect(kanalZDomeny("facebook.com.evil.sk")).toBe("odkaz");
  });
});

describe("zlucZdroj — posledný nepriamy zdroj", () => {
  const fb = zdrojZAdresy(u("?utm_source=facebook"), null, WEB);
  const priamo = zdrojZAdresy(u(""), "", WEB);
  const google = zdrojZAdresy(u(""), "https://www.google.com/", WEB);

  it("priamy návrat neprepíše známy zdroj", () => {
    expect(zlucZdroj(fb, priamo).kanal).toBe("facebook");
  });
  it("nový nepriamy zdroj prepíše starý", () => {
    expect(zlucZdroj(fb, google).kanal).toBe("google");
  });
  it("bez uloženého ostáva priamo", () => {
    expect(zlucZdroj(null, priamo).kanal).toBe("priamo");
  });
});

describe("stlpceZdroja — nedôveryhodný vstup zo servera", () => {
  it("prázdny alebo zlý vstup nič nepridá", () => {
    expect(stlpceZdroja(undefined)).toEqual({});
    expect(stlpceZdroja("facebook")).toEqual({});
  });

  it("kanál od klienta sa ignoruje, určí ho server", () => {
    const s = stlpceZdroja({ kanal: "google", source_channel: "hack", utm_source: "tiktok" });
    expect(s.source_channel).toBe("tiktok");
  });

  it("neznámy typ kliknutia zahodí aj identifikátor", () => {
    const s = stlpceZdroja({ click_id_type: "xclid", click_id: "123" });
    expect(s.click_id_type).toBeNull();
    expect(s.click_id).toBeNull();
    expect(s.source_channel).toBe("priamo");
  });

  it("referrer s cestou alebo zvláštnymi znakmi sa nepoužije", () => {
    expect(stlpceZdroja({ referrer_host: "evil.sk/x?a=1" }).referrer_host).toBeNull();
    expect(stlpceZdroja({ referrer_host: "Www.Google.SK" }).source_channel).toBe("google");
  });

  it("nečíselné typy sa nepretypujú", () => {
    const s = stlpceZdroja({ utm_source: 42, utm_campaign: { a: 1 } });
    expect(s.utm_source).toBeNull();
    expect(s.utm_campaign).toBeNull();
  });
});

describe("urciKanal", () => {
  it("platené médium bez známeho zdroja", () => {
    expect(urciKanal({ utm_source: "seznam", utm_medium: "cpc" })).toEqual({
      kanal: "ine",
      platene: true,
    });
  });
});
