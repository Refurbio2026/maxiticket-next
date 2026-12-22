import { describe, expect, it } from "vitest";
import { zoradPreKasu } from "./VyberPodujatiaPokladne";
import type { EventRecord } from "@/lib/events.functions";

const ev = (id: string, status: EventRecord["status"], dates: [string, string, string][]) =>
  ({
    id,
    title: id,
    status,
    venue: "",
    city: "",
    dates: dates.map(([event_date, event_time, s], i) => ({
      id: `${id}-${i}`,
      event_date,
      event_time,
      status: s,
    })),
  }) as unknown as EventRecord;

describe("zoradPreKasu", () => {
  it("zoradí podľa najbližšieho predajného termínu a skryje odohrané a zrušené", () => {
    const r = zoradPreKasu(
      [
        ev("neskor", "published", [["2027-03-01", "19:00", "on_sale"]]),
        ev("odohrane", "published", [["2026-12-01", "19:00", "on_sale"]]),
        ev("koncept", "draft", [["2026-12-22", "18:00", "on_sale"]]),
        ev("vypredane", "published", [["2026-12-23", "19:00", "sold_out"]]),
        ev("zrusene", "cancelled", [["2026-12-24", "19:00", "on_sale"]]),
        ev("pokladna", "published", [
          ["2026-12-30", "10:00", "box_office"],
          ["2026-12-21", "10:00", "on_sale"],
        ]),
      ],
      "2026-12-22",
    );
    expect(r.map((p) => p.event.id)).toEqual(["koncept", "pokladna", "neskor"]);
    expect(r[1].najblizsi?.event_date).toBe("2026-12-30");
    expect(r[1].terminov).toBe(1);
  });
});
