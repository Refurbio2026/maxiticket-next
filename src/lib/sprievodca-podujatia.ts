// Čisté pomocníky sprievodcu založením podujatia (bez Reactu, kvôli testom).

export type TypVstupenky = { name: string; price: string; quantity: string };

export type SprievodcaStav = {
  title: string;
  category: string;
  description: string;
  venue_id: string;
  venue: string;
  city: string;
  address: string;
  event_date: string;
  event_time: string;
  tickets: TypVstupenky[];
};

const cislo = (s: string) => Number(s.trim().replace(",", "."));

/** Ktoré z piatich krokov sú vyplnené tak, že sa dá ísť ďalej. */
export function krokyHotove(s: SprievodcaStav, dnes = new Date()): boolean[] {
  const podujatie = s.title.trim().length >= 3 && s.category !== "";
  const miesto = s.venue_id !== "" || (s.venue.trim() !== "" && s.city.trim() !== "");
  const den = dnes.toISOString().slice(0, 10);
  const termin =
    /^\d{4}-\d{2}-\d{2}$/.test(s.event_date) &&
    s.event_date >= den &&
    /^\d{2}:\d{2}$/.test(s.event_time);
  const vstupenky =
    s.tickets.length > 0 &&
    s.tickets.every(
      (t) =>
        t.name.trim() !== "" &&
        t.price.trim() !== "" &&
        Number.isFinite(cislo(t.price)) &&
        cislo(t.price) >= 0 &&
        (t.quantity.trim() === "" ||
          (Number.isInteger(Number(t.quantity)) && Number(t.quantity) >= 0)),
    );
  return [podujatie, miesto, termin, vstupenky, podujatie && miesto && termin && vstupenky];
}
