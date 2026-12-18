// Typy a čisté pomocníky pre rozloženia sál (editor sedenia).
//
// Zámerne bez localStorage a bez závislostí, aby ich mohol importovať aj server
// — `layouts.functions.ts` z nich mapuje riadky z databázy a `payments.functions.ts`
// podľa nich určuje, či je sedadlo VIP.
// Layout = kolekcia tvarov na plátne.

export type ShapeKind =
  "sector" | "seats" | "standing" | "vip" | "stage" | "entrance" | "bar" | "wc" | "tech" | "label";

export type Shape = {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  label?: string;
  color?: string;
  // for seats grid
  rows?: number;
  cols?: number;
  seatSize?: number;
  /** Poradie prvého radu bloku (1 = A). Sála s viacerými blokmi ich reťazí. */
  startRow?: number;
  startSeat?: number;
  /** Označovanie radov písmenami alebo číslami. */
  rowLabelMode?: "ABC" | "123";
  priceCategory?: string;
  capacity?: number;
  /**
   * Plocha (státie, voľné sedenie, VIP plocha) sa predáva na mape: zákazník
   * klikne na plochu a dostane jedno z `capacity` miest bez čísla. Bez príznaku
   * je plocha len kresba — tak sa správali všetky plochy pred 18. 12. 2026.
   */
  predajNaMape?: boolean;
  blocked?: boolean;
  // individual seat metadata (curved rows etc.)
  row?: string;
  seatNumber?: number;
  sectorId?: string;
  priceCategoryId?: string;
  curveGroupId?: string;
  relativeAngle?: number;
  relativeRadius?: number;
  rowLabel?: string;
  radius?: number;
  angle?: number;
  startAngle?: number;
  endAngle?: number;
  rowSpacing?: number;
  seatSpacing?: number;
};

export type CurveGroup = {
  id: string;
  name: string;
  centerX: number;
  centerY: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  rows: number;
  seatsPerRow: number;
  rowSpacing: number;
  seatSpacing: number;
  rotation: number;
  sectorId?: string;
  priceCategoryId?: string;
  color: string;
  rowLabelMode?: "ABC" | "123";
  startSeat?: number;
  seatSize?: number;
};

export type HallType =
  | "stadion"
  | "kino"
  | "divadlo"
  | "klub"
  | "festival"
  | "kulturne-stredisko"
  | "koncertna-hala"
  | "sportova-hala";

export const HALL_TYPE_LABEL: Record<HallType, string> = {
  stadion: "Štadión",
  kino: "Kino",
  divadlo: "Divadlo",
  klub: "Klub",
  festival: "Festival",
  "kulturne-stredisko": "Kultúrne stredisko",
  "koncertna-hala": "Koncertná hala",
  "sportova-hala": "Športová hala",
};

export type HallLayout = {
  id: string;
  name: string;
  type: HallType;
  city?: string;
  address?: string;
  capacity?: number;
  note?: string;
  shapes: Shape[];
  curveGroups?: CurveGroup[];
  created_at: string;
  updated_at: string;
  /** Schvaľovanie sál od organizátorov (viď `StavSaly`). Chýba = schválená. */
  status?: StavSaly;
  review_note?: string;
  owner_id?: string;
  source_layout_id?: string;
};

/**
 * draft — organizátor ju kreslí, pending — čaká na admina, approved — dá sa
 * použiť v podujatí, rejected — admin ju vrátil s poznámkou.
 */
export type StavSaly = "draft" | "pending" | "approved" | "rejected";

export const STAV_SALY_TEXT: Record<StavSaly, string> = {
  draft: "Koncept",
  pending: "Čaká na schválenie",
  approved: "Schválená",
  rejected: "Vrátená na opravu",
};

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export function emptyLayout(name = "Nová hala"): HallLayout {
  const now = new Date().toISOString();
  return {
    id: uid(),
    name,
    type: "koncertna-hala",
    shapes: [],
    curveGroups: [],
    created_at: now,
    updated_at: now,
  };
}

/** Medzera medzi sedadlami a okraje bloku. Editor aj zákaznícka mapa musia kresliť rovnako. */
export const SEAT_GAP = 6;
export const SEAT_PAD_X = 10;
export const SEAT_PAD_Y = 20;

/**
 * Rozmer bloku sedadiel. Je to jediné miesto, kde sa počíta — predtým to bolo
 * rozpísané v editore aj v zákazníckej mape a pri zmene počtu radov sa
 * neprepočítalo vôbec, takže sedadlá pretiekli mimo rámu bloku a zákazníkovi
 * sa pri „zmestiť na obrazovku" odrezali.
 */
export function seatGridSize(rows: number, cols: number, seatSize = 22) {
  return {
    width: Math.max(1, cols) * (seatSize + SEAT_GAP) + 2 * SEAT_PAD_X,
    height: Math.max(1, rows) * (seatSize + SEAT_GAP) + SEAT_PAD_Y + SEAT_PAD_X,
  };
}

/**
 * Označenie radu. `index` je poradie v bloku od nuly, `startRow` poradie prvého
 * radu bloku (1 = A), takže druhý blok môže pokračovať od K.
 * Nad 26 radov prechádza na dvojpísmenové označenie (AA, AB…), aby veľká sála
 * nekončila na znakoch `[`, `\`, `]` ako pri obyčajnom `fromCharCode`.
 */
export function formatRowLabel(index: number, mode: "ABC" | "123" = "ABC", startRow = 1): string {
  const i = index + Math.max(1, startRow) - 1;
  if (mode === "123") return String(i + 1);
  if (i < 26) return String.fromCharCode(65 + i);
  return String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
}

export function computeCapacity(shapes: Shape[]): number {
  let total = 0;
  for (const s of shapes) {
    if (s.kind === "seats") {
      total += Math.max(1, (s.rows ?? 1) * (s.cols ?? 1));
    } else if (s.kind === "standing" || s.kind === "vip") {
      total += s.capacity ?? 0;
    }
  }
  return total;
}

/**
 * Obálka skupiny tvarov — najmenší obdĺžnik, do ktorého sa všetky zmestia.
 */
export function obalka(shapes: Shape[]): { x: number; y: number; width: number; height: number } {
  if (!shapes.length) return { x: 0, y: 0, width: 0, height: 0 };
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const s of shapes) {
    const w = Number.isFinite(s.width) ? s.width : 0;
    const h = Number.isFinite(s.height) ? s.height : 0;
    x1 = Math.min(x1, s.x);
    y1 = Math.min(y1, s.y);
    x2 = Math.max(x2, s.x + w);
    y2 = Math.max(y2, s.y + h);
  }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/**
 * Kam posunúť kópiu pri duplikovaní.
 *
 * PREČO NIE +20: pevné malé odsadenie znamená, že kópia bloku s dvanástimi
 * radmi leží skoro celá na predlohe — sedadlá sa prekrývajú a nedá sa
 * rozlíšiť, čo je nové. Kópia preto ide celá VEDĽA predlohy: o šírku
 * označeného kusa plus medzeru.
 *
 * Vracia aj `dy` (nula), aby sa dal smer zmeniť na jednom mieste.
 */
export function odsunDuplikatu(shapes: Shape[], medzera = 24): { dx: number; dy: number } {
  const o = obalka(shapes);
  // Prázdny alebo nulový výber by inak vrátil kópiu presne na predlohu.
  const dx = o.width > 0 ? o.width + medzera : 40;
  return { dx, dy: 0 };
}
