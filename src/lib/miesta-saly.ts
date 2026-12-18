// Miesta v sále — čo sa dá na mape predať a ako sa volá.
//
// Izomorfné: mapu kreslí prehliadač, ale overuje ju server. Obe strany musia
// poznať tie isté miesta, inak by sa dalo kúpiť miesto, ktoré na mape nie je
// (server pred 18. 12. 2026 prijal akýkoľvek `seat_id`).
//
// Tri druhy `seat_id`:
//   - `<id tvaru>::r<riadok>c<stĺpec>` — sedadlo v mriežke (rows × cols),
//   - `<id tvaru>` — samostatné sedadlo (oblúky, importované sály),
//   - `<id tvaru>::m<k>` — k-te miesto predajnej plochy (k = 1 … kapacita).
//
// Miesto plochy nemá polohu ani číslo — je to „jedno z N“. Vďaka tomu plochu
// stráži tá istá evidencia ako sedadlá (`seat_inventory`, unikátne na termín
// a miesto): kapacitu plochy nejde prekročiť, rezervácia, refund aj blokovanie
// fungujú bez druhej vetvy.
import { formatRowLabel, type Shape } from "./layout-types";

type TvarMiest = Pick<
  Shape,
  | "id"
  | "kind"
  | "rows"
  | "cols"
  | "capacity"
  | "predajNaMape"
  | "label"
  | "rowLabelMode"
  | "startRow"
  | "startSeat"
  | "row"
  | "seatNumber"
>;

export const jePlocha = (s: Pick<Shape, "kind">): boolean =>
  s.kind === "standing" || s.kind === "vip";

/** Plocha, na ktorú sa dá na mape kliknúť a kúpiť miesto. */
export const jePredajnaPlocha = (s: Pick<Shape, "kind" | "predajNaMape" | "capacity">): boolean =>
  jePlocha(s) && !!s.predajNaMape && (s.capacity ?? 0) > 0;

export const idMiestaPlochy = (shapeId: string, k: number): string => `${shapeId}::m${k}`;

const MRIEZKA = /^(.+)::r(\d+)c(\d+)$/;
const PLOCHA = /^(.+)::m(\d+)$/;

export type RozlozeneMiesto =
  | { shapeId: string; typ: "mriezka"; r: number; c: number }
  | { shapeId: string; typ: "plocha"; k: number }
  | { shapeId: string; typ: "sedadlo" };

export function rozlozIdMiesta(seatId: string): RozlozeneMiesto {
  const p = PLOCHA.exec(seatId);
  if (p) return { shapeId: p[1], typ: "plocha", k: Number(p[2]) };
  const m = MRIEZKA.exec(seatId);
  if (m) return { shapeId: m[1], typ: "mriezka", r: Number(m[2]), c: Number(m[3]) };
  return { shapeId: seatId, typ: "sedadlo" };
}

/** Miesto na ploche — vstupenka nemá rad ani číslo sedadla. */
export const jeMiestoPlochy = (seatId: string | null | undefined): boolean =>
  !!seatId && PLOCHA.test(seatId);

const pocetVMriezke = (s: TvarMiest) => (s.rows ?? 1) * (s.cols ?? 1);

/** Existuje toto miesto v sále? Server podľa toho odmietne vymyslené `seat_id`. */
export function platneMiesto(shapes: TvarMiest[], seatId: string): boolean {
  const kus = rozlozIdMiesta(seatId);
  const tvar = shapes.find((s) => s.id === kus.shapeId);
  if (!tvar) return false;
  if (kus.typ === "plocha") {
    return jePredajnaPlocha(tvar) && kus.k >= 1 && kus.k <= (tvar.capacity ?? 0);
  }
  if (tvar.kind !== "seats") return false;
  if (kus.typ === "mriezka") {
    return kus.r >= 0 && kus.c >= 0 && kus.r < (tvar.rows ?? 1) && kus.c < (tvar.cols ?? 1);
  }
  // Samostatné sedadlo; mriežka 1 × 1 sa na mape kreslí tiež ako jedno sedadlo.
  return pocetVMriezke(tvar) <= 1;
}

/** Koľko miest sa dá na mape predať — sedadlá plus predajné plochy. */
export function kapacitaMapy(shapes: TvarMiest[]): number {
  let spolu = 0;
  for (const s of shapes) {
    if (s.kind === "seats") spolu += pocetVMriezke(s);
    else if (jePredajnaPlocha(s)) spolu += s.capacity ?? 0;
  }
  return spolu;
}

/** Je na mape vôbec čo vybrať? */
export const maPredajneMiesta = (shapes: TvarMiest[] | undefined | null): boolean =>
  !!shapes?.some((s) => s.kind === "seats" || jePredajnaPlocha(s));

/** Prvé voľné miesto plochy, alebo `null`, keď je plná. */
export function volneMiestoPlochy(
  shape: TvarMiest,
  obsadene: (seatId: string) => boolean,
): string | null {
  const kapacita = shape.capacity ?? 0;
  for (let k = 1; k <= kapacita; k++) {
    const id = idMiestaPlochy(shape.id, k);
    if (!obsadene(id)) return id;
  }
  return null;
}

export type RadMiest = { nazov: string; miesta: string[] };
export type SkupinaMiest = {
  id: string;
  nazov: string;
  miesta: string[];
  rady: RadMiest[];
  /** Predajná plocha — miesta bez čísla, blokuje sa počtom. */
  plocha: boolean;
};

const prirodzene = new Intl.Collator("sk", { numeric: true, sensitivity: "base" });

/**
 * Miesta sály po blokoch a radoch — pre hromadné blokovanie (celý blok, celý
 * rad). Samostatné sedadlá sa zoskupia podľa popisu a radu, ako ich má
 * importovaná sála.
 */
export function skupinyMiest(shapes: TvarMiest[]): SkupinaMiest[] {
  const skupiny: SkupinaMiest[] = [];
  const samostatne = new Map<string, Map<string, string[]>>();

  for (const s of shapes) {
    if (s.kind === "seats" && pocetVMriezke(s) > 1) {
      const rows = s.rows ?? 1;
      const cols = s.cols ?? 1;
      const rady: RadMiest[] = [];
      for (let r = 0; r < rows; r++) {
        const miesta: string[] = [];
        for (let c = 0; c < cols; c++) miesta.push(`${s.id}::r${r}c${c}`);
        rady.push({
          nazov: `Rad ${formatRowLabel(r, s.rowLabelMode ?? "ABC", s.startRow ?? 1)}`,
          miesta,
        });
      }
      skupiny.push({
        id: s.id,
        nazov: s.label?.trim() || "Blok sedadiel",
        miesta: rady.flatMap((r) => r.miesta),
        rady,
        plocha: false,
      });
    } else if (s.kind === "seats") {
      const nazov = s.label?.trim() || "Sedadlá";
      const rad = s.row?.toString().trim() || "";
      const podlaRadu = samostatne.get(nazov) ?? new Map<string, string[]>();
      podlaRadu.set(rad, [...(podlaRadu.get(rad) ?? []), s.id]);
      samostatne.set(nazov, podlaRadu);
    } else if (jePredajnaPlocha(s)) {
      const miesta = Array.from({ length: s.capacity ?? 0 }, (_, i) => idMiestaPlochy(s.id, i + 1));
      skupiny.push({
        id: s.id,
        nazov: s.label?.trim() || "Plocha",
        miesta,
        rady: [],
        plocha: true,
      });
    }
  }

  for (const [nazov, podlaRadu] of samostatne) {
    const rady = [...podlaRadu.entries()]
      .sort(([a], [b]) => prirodzene.compare(a, b))
      .map(([rad, miesta]) => ({ nazov: rad ? `Rad ${rad}` : "Bez radu", miesta }));
    skupiny.push({
      id: `samostatne:${nazov}`,
      nazov,
      miesta: rady.flatMap((r) => r.miesta),
      // Jediný „rad bez radu“ nemá zmysel ponúkať zvlášť.
      rady: rady.length === 1 && rady[0].nazov === "Bez radu" ? [] : rady,
      plocha: false,
    });
  }
  return skupiny;
}
