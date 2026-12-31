import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Stage, Layer, Rect, Text as KText, Group } from "react-konva";
import Konva from "konva";

// Telefóny s rozlíšením 3× by kreslili plátno s 9× viac bodmi — na mape sály
// stačí 2×, približovanie je potom plynulé.
if (typeof window !== "undefined") {
  Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
}
import {
  formatRowLabel,
  seatGridSize,
  SEAT_GAP,
  SEAT_PAD_X,
  SEAT_PAD_Y,
  type HallLayout,
  type Shape,
} from "@/lib/layout-types";
import type { SeatInventoryRow } from "@/lib/ticketing-db";
import { jePredajnaPlocha, popisyRadov, volneMiestoPlochy } from "@/lib/miesta-saly";
import { seatLabel, seatPrice } from "@/lib/cena-sedadla";
import { useI18n } from "@/hooks/use-i18n";

// three.js sa načíta až po kliknutí na „3D pohľad“ — stránka bez neho nečaká.
const Sala3D = lazy(() => import("@/components/Sala3D"));

export type CustomerSeat = {
  seat_id: string;
  label: string;
  price: number;
  is_vip: boolean;
};

type Props = {
  layout: HallLayout;
  basePrice: number;
  vipPrice: number;
  /**
   * Ceny cenových zón podujatia, kľúčované názvom zóny malými písmenami.
   * Musia sedieť s tým, čo naúčtuje server (`seat-pricing.server.ts`) — inak by
   * mapa ukázala inú sumu, než z akej sa nakoniec spraví objednávka.
   */
  zonePrices?: Record<string, number>;
  inventory: SeatInventoryRow[];
  selected: string[];
  onToggle: (seat: CustomerSeat) => void;
  customerSeatMapMode?: boolean;
  /** Popis vybraných miest v legende — v blokovaní miest „Zablokované“. */
  popisVybranych?: string;
  /** Mapa vyplní výšku rodiča (okno výberu miest) namiesto pevných 520 px. */
  plnaVyska?: boolean;
  /**
   * Zákaznícky vzhľad v okne výberu miest: tmavá plocha, farby kategórií,
   * vybrané oranžové s číslom, obsadené jednou farbou, legenda mimo mapy.
   * Bez neho (pokladňa, blokovanie miest v admine) ostáva pôvodný vzhľad.
   */
  vzhlad?: VzhladMapy;
};

import { farbyVzhladu, klucZony, type VzhladMapy } from "@/lib/farby-mapy";

const COLORS = {
  available: "#22c55e",
  selected: "#3b82f6",
  reserved: "#f59e0b",
  sold: "#737373",
  vipAvailable: "#eab308",
  stage: "#0f172a",
  sector: "#1e293b",
  standing: "#f59e0b",
  vipArea: "#a855f7",
  entrance: "#475569",
  bar: "#7c2d12",
  wc: "#0e7490",
  tech: "#3f3f46",
  label: "#94a3b8",
};

export function CustomerSeatingMap({
  layout,
  basePrice,
  vipPrice,
  zonePrices,
  inventory,
  selected,
  onToggle,
  customerSeatMapMode = true,
  popisVybranych = "Vybrané",
  plnaVyska = false,
  vzhlad,
}: Props) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 520 });
  // Lišta s ovládaním hore a legenda dole ležia nad mapou — sedadlá pod nimi
  // by sa nedali kliknúť. Mapa sa preto zmestí len do pásu medzi nimi.
  const listaRef = useRef<HTMLDivElement | null>(null);
  const legendaRef = useRef<HTMLDivElement | null>(null);
  const [okraje, setOkraje] = useState({ hore: 64, dole: 48 });
  useEffect(() => {
    const zmeraj = () => {
      const l = listaRef.current;
      const g = legendaRef.current;
      const c = containerRef.current;
      if (!l || !g || !c) return;
      const hore = l.offsetTop + l.offsetHeight + 6;
      const dole = c.clientHeight - g.offsetTop + 6;
      setOkraje((o) => (o.hore === hore && o.dole === dole ? o : { hore, dole }));
    };
    zmeraj();
    const ro = new ResizeObserver(zmeraj);
    if (listaRef.current) ro.observe(listaRef.current);
    if (legendaRef.current) ro.observe(legendaRef.current);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const [pohlad3d, setPohlad3d] = useState(false);
  // Dotyková obrazovka: jeden prst posúva mapu, dva prsty ju zväčšujú.
  // Ťuknutie na sedadlo funguje aj tak — Konva drag začne až po pár pixeloch.
  const [dotyk, setDotyk] = useState(false);
  useEffect(() => {
    setDotyk(window.matchMedia("(pointer: coarse)").matches);
  }, []);
  const canPan = panMode || spaceDown || dotyk;
  const stageCanDrag = customerSeatMapMode ? canPan : true;
  const stip = useRef<{ vzdialenost: number; scale: number } | null>(null);
  const fv = vzhlad ? farbyVzhladu(vzhlad.tmavy) : null;
  /** Farba voľného miesta. */
  const farbaVolneho = (priceCategory: string | undefined, isVip: boolean) =>
    vzhlad
      ? (vzhlad.farbyZon[klucZony(priceCategory, isVip, zonePrices)] ?? "#22b45a")
      : isVip
        ? COLORS.vipAvailable
        : COLORS.available;
  // Na dotyku prvé ťuknutie na oddialenú mapu priblíži (sedadlo aspoň 32 px),
  // až ďalšie vyberá — malé sedadlá sa inak trafiť nedajú.
  const MIN_SEDADLO_PX = 32;
  const klikNaMiesto = (
    e: Konva.KonvaEventObject<MouseEvent | TouchEvent>,
    velkost: number,
    vyber: () => void,
  ) => {
    if (dotyk && velkost * scale < MIN_SEDADLO_PX) {
      const stage = e.target.getStage();
      const ptr = stage?.getPointerPosition();
      if (stage && ptr) {
        const ns = Math.min(4, (MIN_SEDADLO_PX + 4) / velkost);
        const mp = { x: (ptr.x - pos.x) / scale, y: (ptr.y - pos.y) / scale };
        setScale(ns);
        setPos(getBoundedPosition({ x: ptr.x - mp.x * ns, y: ptr.y - mp.y * ns }, ns));
        return;
      }
    }
    vyber();
  };

  // Znovu po návrate z 3D pohľadu — 2D plátno sa vtedy vytvára nanovo.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(320, r.width), h: Math.max(360, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [pohlad3d]);

  const invMap = useMemo(() => {
    const m = new Map<string, SeatInventoryRow>();
    for (const r of inventory) m.set(r.seat_id, r);
    return m;
  }, [inventory]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const bounds = useMemo(() => {
    const shapes = layout.shapes;
    if (!shapes.length) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of shapes) {
      // Pri bloku sedadiel počítame skutočný rozsah z počtu radov a stĺpcov,
      // nie z uloženého `width`/`height`. Staršie sály majú tieto rozmery
      // zastarané (editor ich pri zmene počtu radov neprepočítal), takže
      // „zmestiť na obrazovku" by časť sedadiel odrezalo a k tým sedadlám by
      // sa zákazník nedostal ani posúvaním.
      const grid =
        s.kind === "seats" && (s.rows ?? 0) * (s.cols ?? 0) > 1
          ? seatGridSize(s.rows ?? 1, s.cols ?? 1, s.seatSize ?? 22)
          : null;
      const w = grid ? Math.max(s.width, grid.width) : s.width;
      const h = grid ? Math.max(s.height, grid.height) : s.height;
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x + w);
      maxY = Math.max(maxY, s.y + h);
    }
    return { minX, minY, maxX, maxY };
  }, [layout.shapes]);

  // Čísla radov pri samostatných (importovaných) sedadlách — mriežka si ich kreslí sama.
  const popisyRadovMapy = useMemo(() => popisyRadov(layout.shapes), [layout.shapes]);

  const getBoundedPosition = useCallback(
    (next: { x: number; y: number }, targetScale: number) => {
      if (!bounds) return next;
      const pad = 28;
      const contentW = (bounds.maxX - bounds.minX) * targetScale;
      const contentH = (bounds.maxY - bounds.minY) * targetScale;

      const boundAxis = (
        value: number,
        start: number,
        containerSize: number,
        contentSize: number,
        minContent: number,
        maxContent: number,
      ) => {
        if (contentSize + pad * 2 <= containerSize) {
          return start + (containerSize - contentSize) / 2 - minContent * targetScale;
        }
        const min = start + containerSize - pad - maxContent * targetScale;
        const max = start + pad - minContent * targetScale;
        return Math.min(max, Math.max(min, value));
      };

      const vyska = Math.max(120, size.h - okraje.hore - okraje.dole);
      return {
        x: boundAxis(next.x, 0, size.w, contentW, bounds.minX, bounds.maxX),
        y: boundAxis(next.y, okraje.hore, vyska, contentH, bounds.minY, bounds.maxY),
      };
    },
    [bounds, size.h, size.w, okraje.hore, okraje.dole],
  );

  const fitView = useCallback(() => {
    if (!bounds) return;
    const pad = 48;
    const cw = bounds.maxX - bounds.minX + pad * 2;
    const ch = bounds.maxY - bounds.minY + pad * 2;
    const vyska = Math.max(120, size.h - okraje.hore - okraje.dole);
    const k = Math.min(size.w / cw, vyska / ch, 1.5);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    setScale(k);
    setPos(
      getBoundedPosition(
        { x: size.w / 2 - centerX * k, y: okraje.hore + vyska / 2 - centerY * k },
        k,
      ),
    );
  }, [bounds, getBoundedPosition, size.h, size.w, okraje.hore, okraje.dole]);

  useEffect(() => {
    fitView();
  }, [fitView, layout.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      e.preventDefault();
      setSpaceDown(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const zoomBy = (factor: number) => {
    const oldScale = scale;
    const ns = Math.max(0.3, Math.min(4, oldScale * factor));
    const ptr = { x: size.w / 2, y: size.h / 2 };
    const mp = { x: (ptr.x - pos.x) / oldScale, y: (ptr.y - pos.y) / oldScale };
    setScale(ns);
    setPos(getBoundedPosition({ x: ptr.x - mp.x * ns, y: ptr.y - mp.y * ns }, ns));
  };

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const oldScale = scale;
    const stage = e.target.getStage();
    if (!stage) return;
    const ptr = stage.getPointerPosition();
    if (!ptr) return;
    const mp = { x: (ptr.x - pos.x) / oldScale, y: (ptr.y - pos.y) / oldScale };
    const dir = e.evt.deltaY > 0 ? -1 : 1;
    const ns = Math.max(0.3, Math.min(4, oldScale * (1 + dir * 0.1)));
    setScale(ns);
    setPos(getBoundedPosition({ x: ptr.x - mp.x * ns, y: ptr.y - mp.y * ns }, ns));
  };

  if (pohlad3d) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-border/40 bg-[#0a0a0f] ${
          plnaVyska ? "h-full min-h-[360px]" : "h-[560px]"
        }`}
      >
        <Suspense
          fallback={
            <div className="grid h-full place-items-center text-sm text-white/70">
              {t("ui.nacitavam_3d_salu")}
            </div>
          }
        >
          <Sala3D
            layout={layout}
            basePrice={basePrice}
            vipPrice={vipPrice}
            zonePrices={zonePrices}
            inventory={inventory}
            selected={selected}
            onToggle={onToggle}
            onZavriet={() => setPohlad3d(false)}
            popisVybranych={popisVybranych}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative w-full touch-none overflow-hidden rounded-xl border border-border/40 ${
        fv ? "" : "bg-[#f8fafc]"
      } ${plnaVyska ? "h-full min-h-[360px]" : "h-[520px]"}`}
      style={fv ? { background: fv.plocha } : undefined}
    >
      <div
        ref={listaRef}
        className="absolute left-3 top-3 z-10 flex flex-wrap gap-2 rounded-lg border border-border/50 bg-background/95 p-2 shadow-sm backdrop-blur"
      >
        <MapControlButton onClick={() => zoomBy(1.18)}>+</MapControlButton>
        <MapControlButton onClick={() => zoomBy(0.85)}>−</MapControlButton>
        <button
          type="button"
          onClick={fitView}
          className="h-8 rounded-md border border-border/60 bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
        >
          {t("ui.reset_zobrazenia")}
        </button>
        {/* Na dotykovej obrazovke sa mapa posúva prstom vždy — prepínač netreba. */}
        {!dotyk && (
          <button
            type="button"
            onClick={() => setPanMode((v) => !v)}
            className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors ${
              canPan
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/60 bg-background text-foreground hover:bg-muted"
            }`}
          >
            {t("ui.presun_mapy")}
          </button>
        )}
        <button
          type="button"
          onClick={() => setPohlad3d(true)}
          className="h-8 rounded-md border border-orange-500 bg-orange-500 px-3 text-xs font-semibold text-white hover:bg-orange-600"
        >
          {t("ui.3d_pohlad")}
        </button>
      </div>
      <Stage
        width={size.w}
        height={size.h}
        draggable={stageCanDrag}
        dragBoundFunc={(next) => getBoundedPosition(next, scale)}
        x={pos.x}
        y={pos.y}
        scaleX={scale}
        scaleY={scale}
        onWheel={onWheel}
        onTouchMove={(e) => {
          const t = e.evt.touches;
          if (t.length !== 2) return;
          e.evt.preventDefault();
          const stage = e.target.getStage();
          if (!stage) return;
          if (stage.isDragging()) stage.stopDrag();
          const rect = stage.container().getBoundingClientRect();
          const a = { x: t[0].clientX - rect.left, y: t[0].clientY - rect.top };
          const b = { x: t[1].clientX - rect.left, y: t[1].clientY - rect.top };
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (!stip.current) {
            stip.current = { vzdialenost: d, scale: stage.scaleX() };
            return;
          }
          // Počas približovania sa mení len plátno, nie stav Reactu — inak sa
          // pri každom pohybe prstov znova vykreslia všetky sedadlá a mapa
          // na mobile seká. Stav sa uloží až po zdvihnutí prstov.
          const ns = Math.max(
            0.3,
            Math.min(4, stip.current.scale * (d / stip.current.vzdialenost)),
          );
          const os = stage.scaleX();
          const op = stage.position();
          const stred = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const mp = { x: (stred.x - op.x) / os, y: (stred.y - op.y) / os };
          stage.scale({ x: ns, y: ns });
          stage.position(
            getBoundedPosition({ x: stred.x - mp.x * ns, y: stred.y - mp.y * ns }, ns),
          );
          stage.batchDraw();
        }}
        onTouchEnd={(e) => {
          if (!stip.current) return;
          stip.current = null;
          const stage = e.target.getStage();
          if (!stage) return;
          setScale(stage.scaleX());
          setPos(stage.position());
        }}
        onMouseEnter={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = stageCanDrag ? "grab" : "default";
        }}
        onDragStart={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "grabbing";
        }}
        onDragEnd={(e) => {
          if (e.target === e.target.getStage()) {
            setPos(getBoundedPosition({ x: e.target.x(), y: e.target.y() }, scale));
          }
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = stageCanDrag ? "grab" : "default";
        }}
      >
        <Layer>
          {popisyRadovMapy.map((p) => (
            <KText
              key={`rad-${p.key}`}
              x={p.x}
              y={p.y}
              width={p.sirka}
              text={p.text}
              align={p.zarovnanie}
              fontSize={p.velkost}
              fill={fv?.textSlaby ?? "#64748b"}
              listening={false}
            />
          ))}
          {layout.shapes.map((s) => {
            // Expand a "seats" grid (rows x cols) into individual clickable seats
            if (s.kind === "seats" && (s.rows ?? 0) * (s.cols ?? 0) > 1) {
              const rows = s.rows ?? 1;
              const cols = s.cols ?? 1;
              const ss = s.seatSize ?? 22;
              const gap = SEAT_GAP;
              const padX = SEAT_PAD_X;
              const padY = SEAT_PAD_Y;
              const startRow = s.startRow ?? 1;
              const startSeat = s.startSeat ?? 1;
              // Rovnaká funkcia ako v editore — inak by admin videl iné
              // označenie radu, než čo je na vstupenke zákazníka.
              const rowLabel = (i: number) => formatRowLabel(i, s.rowLabelMode ?? "ABC", startRow);
              const isVipGrid = s.priceCategory === "VIP";
              const nodes: React.ReactNode[] = [];
              if (s.label) {
                nodes.push(
                  <KText
                    key={`hdr-${s.id}`}
                    x={padX}
                    y={2}
                    text={s.label}
                    fontSize={11}
                    fontStyle="bold"
                    fill={fv?.text ?? "#0f172a"}
                  />,
                );
              }
              for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                  const seatId = `${s.id}::r${r}c${c}`;
                  const inv = invMap.get(seatId);
                  const isVip = !!inv?.is_vip || isVipGrid;
                  const unitPrice = seatPrice(
                    s.priceCategory,
                    isVip,
                    basePrice,
                    vipPrice,
                    zonePrices,
                  );
                  let fill = farbaVolneho(s.priceCategory, isVip);
                  let status: "available" | "reserved" | "sold" | "selected" = "available";
                  if (inv?.status === "sold") {
                    fill = fv?.obsadene ?? COLORS.sold;
                    status = "sold";
                  } else if (inv?.status === "reserved") {
                    fill = fv?.obsadene ?? COLORS.reserved;
                    status = "reserved";
                  } else if (fv && inv?.status && inv.status !== "available") {
                    // zablokované a iné stavy sú pre zákazníka tiež „Obsadené“
                    fill = fv.obsadene;
                    status = "sold";
                  }
                  if (selectedSet.has(seatId)) {
                    fill = fv?.vybrane ?? COLORS.selected;
                    status = "selected";
                  }
                  const clickable = status === "available" || status === "selected";
                  const label = `${s.label || "Sektor"} · Rad ${rowLabel(r)} · ${startSeat + c}`;
                  nodes.push(
                    <Rect
                      perfectDrawEnabled={false}
                      key={seatId}
                      x={padX + c * (ss + gap)}
                      y={padY + r * (ss + gap)}
                      width={ss}
                      height={ss}
                      fill={fill}
                      cornerRadius={3}
                      stroke={
                        status === "selected"
                          ? (fv?.okrajVybraneho ?? "#1d4ed8")
                          : (fv?.okrajVolneho ?? "rgba(0,0,0,0.18)")
                      }
                      strokeWidth={status === "selected" ? (fv ? 2 : 1.6) : 0.5}
                      onMouseEnter={(e) => {
                        if (!clickable) return;
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = "pointer";
                      }}
                      onMouseLeave={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = "default";
                      }}
                      onClick={(e) => {
                        if (!clickable) return;
                        klikNaMiesto(e, ss, () =>
                          onToggle({
                            seat_id: seatId,
                            label,
                            price: unitPrice,
                            is_vip: isVip,
                          }),
                        );
                      }}
                      onTap={(e) => {
                        if (!clickable) return;
                        klikNaMiesto(e, ss, () =>
                          onToggle({
                            seat_id: seatId,
                            label,
                            price: unitPrice,
                            is_vip: isVip,
                          }),
                        );
                      }}
                    />,
                  );
                  if (fv && status === "selected") {
                    nodes.push(
                      <KText
                        key={`cislo-${seatId}`}
                        x={padX + c * (ss + gap)}
                        y={padY + r * (ss + gap)}
                        width={ss}
                        height={ss}
                        text={String(startSeat + c)}
                        align="center"
                        verticalAlign="middle"
                        fontSize={Math.max(7, Math.round(ss * 0.45))}
                        fontStyle="bold"
                        fill={fv.cisloVybraneho}
                        listening={false}
                      />,
                    );
                  }
                }
                nodes.push(
                  <KText
                    key={`lbl-${s.id}-${r}`}
                    x={padX - 14}
                    y={padY + r * (ss + gap) + ss / 2 - 6}
                    text={rowLabel(r)}
                    fontSize={10}
                    fill={fv?.textSlaby ?? "#64748b"}
                  />,
                );
              }
              return (
                <Group key={s.id} x={s.x} y={s.y} rotation={s.rotation ?? 0}>
                  {nodes}
                </Group>
              );
            }

            if (s.kind === "seats") {
              const inv = invMap.get(s.id);
              const isVip = !!inv?.is_vip || s.priceCategory === "VIP";
              const unitPrice = seatPrice(s.priceCategory, isVip, basePrice, vipPrice, zonePrices);
              let fill = farbaVolneho(s.priceCategory, isVip);
              let status: "available" | "reserved" | "sold" | "selected" = "available";
              if (inv?.status === "sold") {
                fill = fv?.obsadene ?? COLORS.sold;
                status = "sold";
              } else if (inv?.status === "reserved") {
                fill = fv?.obsadene ?? COLORS.reserved;
                status = "reserved";
              } else if (fv && inv?.status && inv.status !== "available") {
                fill = fv.obsadene;
                status = "sold";
              }
              if (selectedSet.has(s.id)) {
                fill = fv?.vybrane ?? COLORS.selected;
                status = "selected";
              }
              const velkostMiesta = Math.min(s.width, s.height);
              const clickable = status === "available" || status === "selected";
              return (
                <Group
                  key={s.id}
                  x={s.x}
                  y={s.y}
                  rotation={s.rotation ?? 0}
                  onMouseEnter={(e) => {
                    if (clickable) {
                      const stage = e.target.getStage();
                      if (stage) stage.container().style.cursor = "pointer";
                    }
                  }}
                  onMouseLeave={(e) => {
                    const stage = e.target.getStage();
                    if (stage) stage.container().style.cursor = "default";
                  }}
                  onClick={(e) => {
                    if (!clickable) return;
                    klikNaMiesto(e, velkostMiesta, () =>
                      onToggle({
                        seat_id: s.id,
                        label: seatLabel(s),
                        price: unitPrice,
                        is_vip: isVip,
                      }),
                    );
                  }}
                  onTap={(e) => {
                    if (!clickable) return;
                    klikNaMiesto(e, velkostMiesta, () =>
                      onToggle({
                        seat_id: s.id,
                        label: seatLabel(s),
                        price: unitPrice,
                        is_vip: isVip,
                      }),
                    );
                  }}
                >
                  <Rect
                    perfectDrawEnabled={false}
                    width={s.width}
                    height={s.height}
                    fill={fill}
                    cornerRadius={3}
                    stroke={
                      status === "selected"
                        ? (fv?.okrajVybraneho ?? "#1d4ed8")
                        : (fv?.okrajVolneho ?? "rgba(0,0,0,0.15)")
                    }
                    strokeWidth={status === "selected" ? 2 : 0.5}
                  />
                  {fv && status === "selected" && s.seatNumber != null && (
                    <KText
                      width={s.width}
                      height={s.height}
                      text={String(s.seatNumber)}
                      align="center"
                      verticalAlign="middle"
                      fontSize={Math.max(7, Math.round(velkostMiesta * 0.45))}
                      fontStyle="bold"
                      fill={fv.cisloVybraneho}
                      listening={false}
                    />
                  )}
                </Group>
              );
            }
            // Predajná plocha (voľné sedenie, státie, stôl): klik pridá jedno
            // jej voľné miesto. Miesta nemajú polohu, takže sa berie prvé voľné.
            if (jePredajnaPlocha(s)) {
              const kapacita = s.capacity ?? 0;
              const obsadene = (id: string) => {
                const st = invMap.get(id)?.status;
                return (!!st && st !== "available") || selectedSet.has(id);
              };
              let vybrane = 0;
              let volne = 0;
              for (let k = 1; k <= kapacita; k++) {
                const id = `${s.id}::m${k}`;
                if (selectedSet.has(id)) vybrane++;
                else if (!obsadene(id)) volne++;
              }
              const isVip = s.kind === "vip" || s.priceCategory === "VIP";
              const unitPrice = seatPrice(s.priceCategory, isVip, basePrice, vipPrice, zonePrices);
              const pridaj = () => {
                const id = volneMiestoPlochy(s, obsadene);
                if (!id) return;
                onToggle({
                  seat_id: id,
                  label: s.label || t("ui.plocha"),
                  price: unitPrice,
                  is_vip: isVip,
                });
              };
              const plna = volne === 0;
              const text = `${s.label || "Plocha"}\n${plna ? "obsadené" : `voľných ${volne}`}${
                vybrane ? ` · ${popisVybranych.toLowerCase()} ${vybrane}` : ""
              }`;
              return (
                <Group
                  key={s.id}
                  x={s.x}
                  y={s.y}
                  rotation={s.rotation ?? 0}
                  onMouseEnter={(e) => {
                    const stage = e.target.getStage();
                    if (stage && !plna) stage.container().style.cursor = "pointer";
                  }}
                  onMouseLeave={(e) => {
                    const stage = e.target.getStage();
                    if (stage) stage.container().style.cursor = "default";
                  }}
                  onClick={pridaj}
                  onTap={pridaj}
                >
                  <Rect
                    perfectDrawEnabled={false}
                    width={s.width}
                    height={s.height}
                    fill={
                      plna ? COLORS.sold : vybrane ? COLORS.selected : (s.color ?? COLORS.standing)
                    }
                    opacity={0.9}
                    cornerRadius={6}
                    stroke={vybrane ? "#1d4ed8" : "rgba(0,0,0,0.2)"}
                    strokeWidth={vybrane ? 2 : 1}
                  />
                  <KText
                    text={text}
                    width={s.width}
                    height={s.height}
                    align="center"
                    verticalAlign="middle"
                    fontStyle="bold"
                    fontSize={Math.max(9, Math.min(16, s.height / 3.2))}
                    fill="#fff"
                    padding={2}
                  />
                </Group>
              );
            }
            // non-seat shapes (sector, stage, standing, vip area, label, etc.)
            const fill =
              s.kind === "stage"
                ? COLORS.stage
                : s.kind === "standing"
                  ? COLORS.standing
                  : s.kind === "vip"
                    ? COLORS.vipArea
                    : s.kind === "entrance"
                      ? COLORS.entrance
                      : s.kind === "bar"
                        ? COLORS.bar
                        : s.kind === "wc"
                          ? COLORS.wc
                          : s.kind === "tech"
                            ? COLORS.tech
                            : s.kind === "label"
                              ? "transparent"
                              : (s.color ?? COLORS.sector);
            return (
              <Group key={s.id} x={s.x} y={s.y} rotation={s.rotation ?? 0}>
                <Rect
                  perfectDrawEnabled={false}
                  width={s.width}
                  height={s.height}
                  fill={fill}
                  opacity={s.kind === "sector" ? 0.15 : 0.85}
                  cornerRadius={6}
                  stroke={s.kind === "sector" ? "rgba(15,23,42,0.4)" : "transparent"}
                  strokeWidth={1}
                  dash={s.kind === "sector" ? [6, 4] : undefined}
                />
                {s.label && (
                  <KText
                    text={s.label}
                    width={s.width}
                    height={s.height}
                    align="center"
                    verticalAlign="middle"
                    fontStyle="bold"
                    fontSize={Math.max(12, Math.min(22, s.height / 4))}
                    fill={
                      s.kind === "stage" ||
                      s.kind === "standing" ||
                      s.kind === "vip" ||
                      s.kind === "tech"
                        ? "#fff"
                        : (fv?.text ?? "#0f172a")
                    }
                  />
                )}
              </Group>
            );
          })}
        </Layer>
      </Stage>

      {/* Legend overlay */}
      <div
        ref={legendaRef}
        className="absolute bottom-2 left-2 right-2 flex flex-wrap gap-3 rounded-lg bg-background/90 backdrop-blur px-3 py-2 text-[11px] border border-border/40"
      >
        {!fv && (
          <>
            <LegendDot color={COLORS.available} label={t("ui.volne")} />
            <LegendDot color={COLORS.selected} label={popisVybranych} />
            <LegendDot color={COLORS.reserved} label={t("ui.rezervovane")} />
            <LegendDot color={COLORS.sold} label={t("ui.predane")} />
            <LegendDot color={COLORS.vipAvailable} label={t("ui.vip")} />
          </>
        )}
        <span className="ml-auto text-muted-foreground">
          {dotyk
            ? t("ui.mapa_dotyk_napoveda")
            : t("ui.scroll_zoom_posun_len_cez_presun_mapy_alebo_")}
        </span>
      </div>
    </div>
  );
}

function MapControlButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-md border border-border/60 bg-background text-base font-semibold text-foreground hover:bg-muted"
    >
      {children}
    </button>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block w-3 h-3 rounded-sm" style={{ background: color }} />
      {label}
    </span>
  );
}
