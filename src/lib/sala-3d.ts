// Prevod 2D rozloženia sály (editor, `venue_layouts.shapes`) na 3D scénu pre
// zákaznícky pohľad. Čistý výpočet bez three.js, aby sa dal testovať.
//
// Rozloženie nemá metre ani výšky, preto sa odvodzujú:
//  - mierka z rozostupu susedných sedadiel (jedno miesto ≈ 0,55 m),
//  - hĺbka radov sa natiahne (rady sú v editore nakreslené tesnejšie než
//    v skutočnosti — medzi radmi sa chodí),
//  - výška stúpa so vzdialenosťou od javiska (hľadisko je zošikmené),
//    balkón a lóže sú vyššie,
//  - javisko: nakreslené (`kind = "stage"`), inak nad sedadlami — tak ho
//    kreslí editor aj importované sály.
//
// ID miest, ceny a popisy sú tie isté ako v 2D mape (`CustomerSeatingMap`),
// takže výber v 3D sa účtuje rovnako.
import {
  formatRowLabel,
  SEAT_GAP,
  SEAT_PAD_X,
  SEAT_PAD_Y,
  type HallLayout,
  type HallType,
  type Shape,
} from "./layout-types";
import { seatLabel, seatPrice } from "./cena-sedadla";
import { jePredajnaPlocha } from "./miesta-saly";

export type StavMiesta = "available" | "reserved" | "sold" | "selected";

export type Miesto3D = {
  id: string;
  label: string;
  price: number;
  is_vip: boolean;
  stav: StavMiesta;
  /** Svet v metroch: X naprieč, Z od javiska (kladné = ďalej), Y výška podlahy pod sedadlom. */
  x: number;
  y: number;
  z: number;
  /** Natočenie okolo zvislej osi tak, aby sedadlo hľadelo na javisko. */
  yaw: number;
  /** Šírka miesta v metroch. */
  sirka: number;
};

export type Plocha3D = {
  shape: Shape;
  x: number;
  z: number;
  y: number;
  sirka: number;
  hlbka: number;
  yaw: number;
  /** Predáva sa klikom (voľné sedenie, státie). */
  predajna: boolean;
};

export type Javisko3D = {
  x: number;
  z: number;
  sirka: number;
  hlbka: number;
  vyska: number;
  nazov: string;
};

export type Scena3D = {
  miesta: Miesto3D[];
  plochy: Plocha3D[];
  javisko: Javisko3D;
  /** Obálka hľadiska v metroch. */
  rozsah: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
};

export type VstupScene = {
  inventory: { seat_id: string; status: string; is_vip?: boolean | null }[];
  selected: string[];
  basePrice: number;
  vipPrice: number;
  zonePrices?: Record<string, number>;
};

const SIRKA_MIESTA_M = 0.55;
/** Rady sú v editore tesnejšie než v skutočnosti (≈0,9 m medzi radmi). */
const NATIAHNUTIE_HLBKY = 1.6;
const VYSKA_JAVISKA = 1.0;
/** Prvé metre hľadiska (od prvého radu) ostávajú na rovine. */
const ROVINA_M = 2;
/** Strop stúpania hľadiska — vyššie už je balkón, nie prízemie. */
const MAX_STUPANIE_M = 6;
const VYSKA_BALKONA = 3.2;

function stupanie(typ: HallType | undefined): number {
  if (typ === "stadion" || typ === "sportova-hala") return 0.5;
  if (typ === "kino") return 0.32;
  if (typ === "klub" || typ === "festival") return 0;
  if (typ === "koncertna-hala" || typ === "kulturne-stredisko") return 0.1;
  return 0.16;
}

const jeBalkon = (s: Shape) =>
  /balk|galér|galer|lóž|loz|tribún|tribun/i.test(`${s.label ?? ""} ${s.priceCategory ?? ""}`);

type Bod = { x: number; y: number };

/** Otočenie bodu okolo počiatku tvaru — rovnako ako Konva (stupne, v smere hodín pri osi Y nadol). */
function otoc(p: Bod, stupne = 0): Bod {
  if (!stupne) return p;
  const r = (stupne * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

type Surove = {
  id: string;
  label: string;
  shape: Shape;
  stred: Bod;
  velkost: number;
};

/** Všetky sedadlá s ich stredom v súradniciach editora. */
function sedadla(layout: HallLayout): Surove[] {
  const out: Surove[] = [];
  for (const s of layout.shapes) {
    if (s.kind !== "seats") continue;
    const rows = s.rows ?? 1;
    const cols = s.cols ?? 1;
    if (rows * cols > 1) {
      const ss = s.seatSize ?? 22;
      const startRow = s.startRow ?? 1;
      const startSeat = s.startSeat ?? 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lok = otoc(
            {
              x: SEAT_PAD_X + c * (ss + SEAT_GAP) + ss / 2,
              y: SEAT_PAD_Y + r * (ss + SEAT_GAP) + ss / 2,
            },
            s.rotation,
          );
          out.push({
            id: `${s.id}::r${r}c${c}`,
            label: `${s.label || "Sektor"} · Rad ${formatRowLabel(r, s.rowLabelMode ?? "ABC", startRow)} · ${startSeat + c}`,
            shape: s,
            stred: { x: s.x + lok.x, y: s.y + lok.y },
            velkost: ss,
          });
        }
      }
    } else {
      const lok = otoc({ x: s.width / 2, y: s.height / 2 }, s.rotation);
      out.push({
        id: s.id,
        label: seatLabel(s),
        shape: s,
        stred: { x: s.x + lok.x, y: s.y + lok.y },
        velkost: Math.max(s.width, s.height) || 22,
      });
    }
  }
  return out;
}

/** Rohy otočeného obdĺžnika tvaru. */
function rohy(s: Shape): Bod[] {
  return [
    { x: 0, y: 0 },
    { x: s.width, y: 0 },
    { x: s.width, y: s.height },
    { x: 0, y: s.height },
  ].map((p) => {
    const o = otoc(p, s.rotation);
    return { x: s.x + o.x, y: s.y + o.y };
  });
}

/** Typický rozostup susedných sedadiel v px (medián vzdialenosti k najbližšiemu). */
export function rozostup(body: Bod[]): number {
  if (body.length < 2) return 28;
  const vzorka =
    body.length > 400 ? body.filter((_, i) => i % Math.ceil(body.length / 400) === 0) : body;
  const d: number[] = [];
  for (const a of vzorka) {
    let min = Infinity;
    for (const b of body) {
      if (a === b) continue;
      const v = Math.hypot(a.x - b.x, a.y - b.y);
      if (v > 0.5 && v < min) min = v;
    }
    if (Number.isFinite(min)) d.push(min);
  }
  d.sort((x, y) => x - y);
  return d[Math.floor(d.length / 2)] || 28;
}

export function postavScenu(layout: HallLayout, vstup: VstupScene): Scena3D {
  const inv = new Map(vstup.inventory.map((r) => [r.seat_id, r]));
  const vybrane = new Set(vstup.selected);
  const surove = sedadla(layout);
  const plochyTvary = layout.shapes.filter(
    (s) => s.kind === "standing" || s.kind === "vip" || jePredajnaPlocha(s),
  );
  const javiska = layout.shapes.filter((s) => s.kind === "stage");

  // Obálka všetkého, čo sa predáva.
  const body = [...surove.map((s) => s.stred), ...plochyTvary.flatMap(rohy)];
  if (!body.length) body.push({ x: 0, y: 0 });
  const minX = Math.min(...body.map((b) => b.x));
  const maxX = Math.max(...body.map((b) => b.x));
  const minY = Math.min(...body.map((b) => b.y));

  const pitch = rozostup(surove.map((s) => s.stred));
  const k = SIRKA_MIESTA_M / pitch;

  // Javisko a smer „od javiska“.
  let stredJaviska: Bod;
  let rohyJaviska: Bod[];
  let nazov = "JAVISKO";
  if (javiska.length) {
    rohyJaviska = javiska.flatMap(rohy);
    stredJaviska = {
      x: rohyJaviska.reduce((a, b) => a + b.x, 0) / rohyJaviska.length,
      y: rohyJaviska.reduce((a, b) => a + b.y, 0) / rohyJaviska.length,
    };
    const n = javiska.find((s) => s.label?.trim())?.label?.trim();
    if (n) nazov = n.replace(/\s+/g, " ").toUpperCase();
  } else {
    const hlbkaPx = 8 / k;
    const sirkaPx = Math.max((maxX - minX) * 0.7, 10 / k);
    const y = minY - 3 * pitch - hlbkaPx / 2;
    stredJaviska = { x: (minX + maxX) / 2, y };
    rohyJaviska = [
      { x: stredJaviska.x - sirkaPx / 2, y: y - hlbkaPx / 2 },
      { x: stredJaviska.x + sirkaPx / 2, y: y - hlbkaPx / 2 },
      { x: stredJaviska.x + sirkaPx / 2, y: y + hlbkaPx / 2 },
      { x: stredJaviska.x - sirkaPx / 2, y: y + hlbkaPx / 2 },
    ];
  }
  const tazisko = body.length
    ? {
        x: body.reduce((a, b) => a + b.x, 0) / body.length,
        y: body.reduce((a, b) => a + b.y, 0) / body.length,
      }
    : { x: stredJaviska.x, y: stredJaviska.y + 1 };
  let dx = tazisko.x - stredJaviska.x;
  let dy = tazisko.y - stredJaviska.y;
  const dl = Math.hypot(dx, dy);
  if (dl < 1e-6) {
    dx = 0;
    dy = 1;
  } else {
    dx /= dl;
    dy /= dl;
  }
  // Os naprieč (u) a do hĺbky (v); javisko je pri v ≈ 0.
  const uv = (p: Bod) => {
    const rx = p.x - stredJaviska.x;
    const ry = p.y - stredJaviska.y;
    return { u: rx * dy - ry * dx, v: rx * dx + ry * dy };
  };
  const predokJaviska = Math.max(...rohyJaviska.map((p) => uv(p).v));
  const zadokJaviska = Math.min(...rohyJaviska.map((p) => uv(p).v));
  const sirkyJaviska = rohyJaviska.map((p) => uv(p).u);

  const sveta = (p: Bod) => {
    const { u, v } = uv(p);
    return { x: u * k, z: (v - predokJaviska) * k * NATIAHNUTIE_HLBKY };
  };
  const rake = stupanie(layout.type);
  // Stúpanie sa počíta od prvého radu, nie od javiska — pred prvým radom býva orchestrisko.
  const prizemie = surove.filter((x) => !jeBalkon(x.shape));
  const zPrvehoRadu = surove.length
    ? Math.min(...(prizemie.length ? prizemie : surove).map((x) => sveta(x.stred).z))
    : 0;
  const vyska = (z: number, s: Shape) =>
    Math.min(MAX_STUPANIE_M, Math.max(0, z - zPrvehoRadu - ROVINA_M) * rake) +
    (jeBalkon(s) ? VYSKA_BALKONA : 0);
  // Natočenie: sedadlo hľadí na stred javiska. Stolička je postavená predkom
  // k −Z, otočenie o `yaw` okolo Y ju natočí smerom (−sin yaw, −cos yaw).
  const zJaviska = (-(predokJaviska - zadokJaviska) / 2) * k * NATIAHNUTIE_HLBKY;
  const yawK = (x: number, z: number) => Math.atan2(x, z - zJaviska);

  const miesta: Miesto3D[] = surove.map((s) => {
    const r = inv.get(s.id);
    const isVip = !!r?.is_vip || s.shape.priceCategory === "VIP";
    let stav: StavMiesta = "available";
    if (r?.status === "sold") stav = "sold";
    else if (r?.status === "reserved") stav = "reserved";
    if (vybrane.has(s.id)) stav = "selected";
    const w = sveta(s.stred);
    return {
      id: s.id,
      label: s.label,
      price: seatPrice(
        s.shape.priceCategory,
        isVip,
        vstup.basePrice,
        vstup.vipPrice,
        vstup.zonePrices,
      ),
      is_vip: isVip,
      stav,
      x: w.x,
      z: w.z,
      y: vyska(w.z, s.shape),
      yaw: yawK(w.x, w.z),
      // Šírka miesta = rozostup sedadiel, aby stupne nadväzovali bez medzier.
      sirka: SIRKA_MIESTA_M,
    };
  });

  const plochy: Plocha3D[] = plochyTvary.map((s) => {
    const r = rohy(s).map(sveta);
    const cx = r.reduce((a, b) => a + b.x, 0) / 4;
    const cz = r.reduce((a, b) => a + b.z, 0) / 4;
    // Otočenie obdĺžnika v rovine sveta zo smeru jeho hornej hrany.
    const yaw = -Math.atan2(r[1].z - r[0].z, r[1].x - r[0].x);
    return {
      shape: s,
      x: cx,
      z: cz,
      y: vyska(Math.max(0, cz), s) * 0.5,
      sirka: Math.hypot(r[1].x - r[0].x, r[1].z - r[0].z),
      hlbka: Math.hypot(r[3].x - r[0].x, r[3].z - r[0].z),
      yaw,
      predajna: jePredajnaPlocha(s),
    };
  });

  const hlbkaJ = Math.max(4, (predokJaviska - zadokJaviska) * k * NATIAHNUTIE_HLBKY);
  const javisko: Javisko3D = {
    x: ((Math.min(...sirkyJaviska) + Math.max(...sirkyJaviska)) / 2) * k,
    z: -hlbkaJ / 2,
    sirka: Math.max(6, (Math.max(...sirkyJaviska) - Math.min(...sirkyJaviska)) * k),
    hlbka: hlbkaJ,
    vyska: VYSKA_JAVISKA,
    nazov,
  };

  const xs = [
    ...miesta.map((m) => m.x),
    ...plochy.flatMap((p) => [p.x - p.sirka / 2, p.x + p.sirka / 2]),
  ];
  const zs = [
    ...miesta.map((m) => m.z),
    ...plochy.flatMap((p) => [p.z - p.hlbka / 2, p.z + p.hlbka / 2]),
  ];
  const rozsah = {
    minX: Math.min(javisko.x - javisko.sirka / 2, ...xs),
    maxX: Math.max(javisko.x + javisko.sirka / 2, ...xs),
    minZ: -javisko.hlbka,
    maxZ: Math.max(2, ...zs),
    maxY: Math.max(0, ...miesta.map((m) => m.y)),
  };
  return { miesta, plochy, javisko, rozsah };
}

/** Prepočet stavov po zmene výberu alebo obsadenosti bez prestavby geometrie. */
export function stavyMiest(
  miesta: Pick<Miesto3D, "id">[],
  inventory: VstupScene["inventory"],
  selected: string[],
): StavMiesta[] {
  const inv = new Map(inventory.map((r) => [r.seat_id, r.status]));
  const vyb = new Set(selected);
  return miesta.map((m) => {
    if (vyb.has(m.id)) return "selected";
    const s = inv.get(m.id);
    return s === "sold" ? "sold" : s === "reserved" ? "reserved" : "available";
  });
}
