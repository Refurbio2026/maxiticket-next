import { describe, expect, it } from "vitest";
import { bezpecnyNazov, parovaciKod, spravaZUpdate, MAX_TEXT } from "./telegram";

const chat = { id: -1001, type: "supergroup", title: "eTicketo" };

describe("telegram", () => {
  it("vyberie správu zo skupiny aj s najväčšou fotkou", () => {
    const r = spravaZUpdate({
      update_id: 1,
      message: {
        message_id: 7,
        date: 1_800_000_000,
        chat,
        from: { id: 5, first_name: "Jana", last_name: "Nová", username: "jana" },
        caption: "plagát",
        reply_to_message: { message_id: 3 },
        photo: [
          { file_id: "a", file_unique_id: "ua", file_size: 100 },
          { file_id: "b", file_unique_id: "ub", file_size: 900 },
        ],
      },
    });
    expect(r?.uprava).toBe(false);
    expect(r?.sprava).toMatchObject({
      chat_id: -1001,
      message_id: 7,
      autor_meno: "Jana Nová",
      text: "plagát",
      odpoved_na_message_id: 3,
    });
    expect(r?.sprava.prilohy).toHaveLength(1);
    expect(r?.sprava.prilohy[0]).toMatchObject({ typ: "foto", file_id: "b", mime: "image/jpeg" });
  });

  it("úpravu označí a súkromný chat ignoruje", () => {
    const u = spravaZUpdate({
      update_id: 2,
      edited_message: { message_id: 7, date: 1, edit_date: 2, chat, text: "x" },
    });
    expect(u?.uprava).toBe(true);
    expect(u?.sprava.upravena_at).toBe(new Date(2000).toISOString());
    expect(
      spravaZUpdate({
        update_id: 3,
        message: { message_id: 1, date: 1, chat: { id: 9, type: "private" } },
      }),
    ).toBeNull();
  });

  it("oreže príliš dlhý text", () => {
    const r = spravaZUpdate({
      update_id: 4,
      message: { message_id: 1, date: 1, chat, text: "a".repeat(MAX_TEXT + 50) },
    });
    expect(r?.sprava.text).toHaveLength(MAX_TEXT);
  });

  it("párovací príkaz", () => {
    expect(parovaciKod("/skupina abc-12345")).toBe("ABC-12345");
    expect(parovaciKod("/skupina@EticketoBot ABC-12345")).toBe("ABC-12345");
    expect(parovaciKod("/skupina")).toBeNull();
    expect(parovaciKod("ahoj /skupina ABC-12345")).toBeNull();
    expect(parovaciKod("/skupina ABC-12345; drop table")).toBeNull();
  });

  it("bezpečný názov súboru", () => {
    expect(bezpecnyNazov("../Plagát č.1.pdf", "x")).toBe("Plagat_c.1.pdf");
    expect(bezpecnyNazov(null, "foto")).toBe("foto");
  });
});
