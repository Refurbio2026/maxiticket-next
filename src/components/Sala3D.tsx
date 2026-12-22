// 3D pohľad na sálu pri výbere vstupenky. Načítava sa až na kliknutie
// (three.js je samostatný balík), výber sedadla ide cez ten istý `onToggle`
// ako 2D mapa a geometriu počíta `postavScenu` z rozloženia sály.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { HallLayout } from "@/lib/layout-types";
import type { SeatInventoryRow } from "@/lib/ticketing-db";
import {
  postavScenu,
  stavyMiest,
  type Miesto3D,
  type Plocha3D,
  type StavMiesta,
} from "@/lib/sala-3d";
import { seatPrice } from "@/lib/cena-sedadla";
import { volneMiestoPlochy } from "@/lib/miesta-saly";
import type { CustomerSeat } from "@/components/CustomerSeatingMap";
import { useI18n } from "@/hooks/use-i18n";

type Props = {
  layout: HallLayout;
  basePrice: number;
  vipPrice: number;
  zonePrices?: Record<string, number>;
  inventory: SeatInventoryRow[];
  selected: string[];
  onToggle: (seat: CustomerSeat) => void;
  onZavriet: () => void;
  popisVybranych?: string;
  /** Náhľad v editore sál: bez cien a stavov predaja, klik len ukáže výhľad. */
  nahlad?: boolean;
};

/** Farby čalúnenia podľa stavu — realistické látky, stav musí byť stále čitateľný. */
const LATKA: Record<StavMiesta | "vip", string> = {
  available: "#9b1b2a", // bordový zamat
  vip: "#b8860b", // zlatý
  reserved: "#6d28d9", // fialová — nesmie splývať so zlatou VIP
  sold: "#3a3f47",
  selected: "#2563eb",
};

export const LEGENDA_3D = LATKA;

function farbaMiesta(m: Pick<Miesto3D, "is_vip">, stav: StavMiesta) {
  if (stav === "available" && m.is_vip) return LATKA.vip;
  return LATKA[stav];
}

/**
 * Stolička v metroch (šírka 0,56 m), predkom k −Z. Dve časti, aby mal rám
 * inú látku než čalúnenie: `latka` (sedák, operadlo) sa farbí podľa stavu,
 * `ram` (bočnice, opierky, zadná škrupina) je tmavé drevo.
 */
const SIRKA_STOLICKY = 0.56;
function geometrieStolicky(): { latka: THREE.BufferGeometry; ram: THREE.BufferGeometry } {
  const spoj = (casti: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(casti.map((c) => (c.index ? c.toNonIndexed() : c)));
    casti.forEach((c) => c.dispose());
    return g!;
  };
  // Zaoblené len čalúnenie (2 segmenty); rám sú hranoly — tisíce stoličiek
  // musia ísť plynulo aj na telefóne.
  const kus = (
    w: number,
    h: number,
    d: number,
    r: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    return g;
  };
  const latka = spoj([
    kus(0.47, 0.1, 0.47, 0.04, 0, 0.45, -0.04), // sedák
    kus(0.47, 0.5, 0.09, 0.04, 0, 0.74, 0.2, -0.16), // operadlo, mierne naklonené
    // Čalúnený chrbát operadla — stav miesta je vidieť aj zozadu, z prehľadu sály.
    kus(0.49, 0.52, 0.03, 0.012, 0, 0.73, 0.255, -0.16),
  ]);
  const ram = spoj([
    kus(0.035, 0.62, 0.44, 0, -0.262, 0.31, 0), // bočnice
    kus(0.035, 0.62, 0.44, 0, 0.262, 0.31, 0),
    kus(0.06, 0.045, 0.46, 0, -0.262, 0.64, -0.01), // opierky
    kus(0.06, 0.045, 0.46, 0, 0.262, 0.64, -0.01),
  ]);
  return { latka, ram };
}

/** Textúra opony — zvislé záhyby z prechodu farieb. */
function texturaOpony(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 8;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 512, 0);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    grad.addColorStop(t, i % 2 ? "#5c0a12" : "#9e1726");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Textúra s nápisom (názov javiska, popis plochy). */
function texturaTextu(text: string, farba = "#f5f5f4"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = farba;
  g.font = "600 64px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text.slice(0, 40), 512, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Drevená podlaha — jemné dosky. */
function texturaParkiet(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) {
    const l = 26 + ((i * 37) % 9);
    g.fillStyle = `hsl(28, 35%, ${l}%)`;
    g.fillRect(0, i * 16, 256, 16);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(0, i * 16 + 15, 256, 1);
    g.fillRect(((i * 97) % 256) | 0, i * 16, 1, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

type Vyber = { typ: "miesto"; i: number } | { typ: "plocha"; p: Plocha3D };

export default function Sala3D({
  layout,
  basePrice,
  vipPrice,
  zonePrices,
  inventory,
  selected,
  onToggle,
  onZavriet,
  popisVybranych = "Vybrané",
  nahlad = false,
}: Props) {
  const { t: tr } = useI18n();
  const obal = useRef<HTMLDivElement | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const [posledne, setPosledne] = useState<number | null>(null);
  const [vyhlad, setVyhlad] = useState(false);

  // Geometria sa stavia len pri zmene sály; stavy sa prefarbujú zvlášť.
  const scena = useMemo(
    () => postavScenu(layout, { inventory: [], selected: [], basePrice, vipPrice, zonePrices }),
    [layout, basePrice, vipPrice, zonePrices],
  );
  const stavy = useMemo(
    () => stavyMiest(scena.miesta, inventory, selected),
    [scena, inventory, selected],
  );

  const ref = useRef<{
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    stolicky: THREE.InstancedMesh | null;
    plochy: { mesh: THREE.Mesh; p: Plocha3D }[];
    animacia: {
      od: THREE.Vector3;
      do: THREE.Vector3;
      tOd: THREE.Vector3;
      tDo: THREE.Vector3;
      start: number;
    } | null;
    prehlad: { pos: THREE.Vector3; target: THREE.Vector3 };
  } | null>(null);
  const stavyRef = useRef(stavy);
  stavyRef.current = stavy;
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;
  const vstupRef = useRef({ inventory, selected });
  vstupRef.current = { inventory, selected };

  // Postavenie scény.
  useEffect(() => {
    const el = obal.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setChyba("Tento prehliadač nevie zobraziť 3D. Použite 2D mapu.");
      return;
    }
    const w = el.clientWidth;
    const h = el.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0a0a0f");
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;

    const { rozsah, javisko } = scena;
    const sirkaSaly = Math.max(rozsah.maxX - rozsah.minX, javisko.sirka) + 8;
    const hlbkaSaly = rozsah.maxZ - rozsah.minZ + 10;
    const stredX = (rozsah.minX + rozsah.maxX) / 2;
    const stredZ = (rozsah.minZ + rozsah.maxZ) / 2;
    const vyskaSaly = Math.max(9, rozsah.maxY + 6);
    scene.fog = new THREE.Fog("#0a0a0f", hlbkaSaly * 1.2, hlbkaSaly * 3);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.05, 500);
    const dolezite: THREE.Object3D[] = [];
    const naUpratanie: { dispose: () => void }[] = [env, pmrem];

    // Miestnosť: podlaha, steny, strop.
    const parket = texturaParkiet();
    parket.repeat.set(sirkaSaly / 4, hlbkaSaly / 4);
    const podlaha = new THREE.Mesh(
      new THREE.PlaneGeometry(sirkaSaly + 20, hlbkaSaly + 20),
      new THREE.MeshStandardMaterial({ color: "#3b2a20", roughness: 0.85, map: parket }),
    );
    podlaha.rotation.x = -Math.PI / 2;
    podlaha.position.set(stredX, 0, stredZ);
    podlaha.receiveShadow = true;
    scene.add(podlaha);
    const steny = new THREE.Mesh(
      new THREE.BoxGeometry(sirkaSaly + 4, vyskaSaly, hlbkaSaly + 4),
      new THREE.MeshStandardMaterial({ color: "#1c1a22", roughness: 0.95, side: THREE.BackSide }),
    );
    steny.position.set(stredX, vyskaSaly / 2 - 0.01, stredZ);
    steny.receiveShadow = true;
    scene.add(steny);
    naUpratanie.push(
      parket,
      podlaha.geometry,
      podlaha.material as THREE.Material,
      steny.geometry,
      steny.material as THREE.Material,
    );

    // Javisko s oponou a nápisom.
    const drevo = new THREE.MeshStandardMaterial({
      color: "#5a3b22",
      roughness: 0.55,
      map: parket,
    });
    const pod = new THREE.Mesh(new THREE.BoxGeometry(javisko.sirka, javisko.vyska, javisko.hlbka), [
      new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.9 }),
      drevo,
      drevo,
      new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.9 }),
    ]);
    pod.position.set(javisko.x, javisko.vyska / 2, javisko.z);
    pod.receiveShadow = true;
    pod.castShadow = true;
    scene.add(pod);
    const opona = texturaOpony();
    opona.repeat.set(javisko.sirka / 3, 1);
    const vyskaOpony = Math.min(vyskaSaly - javisko.vyska - 0.5, 7);
    const zadna = new THREE.Mesh(
      new THREE.PlaneGeometry(javisko.sirka + 2, vyskaOpony),
      new THREE.MeshStandardMaterial({ map: opona, roughness: 0.8, color: "#ffffff" }),
    );
    zadna.position.set(
      javisko.x,
      javisko.vyska + vyskaOpony / 2,
      javisko.z - javisko.hlbka / 2 + 0.05,
    );
    zadna.receiveShadow = true;
    scene.add(zadna);
    // Bočné kulisy (portál).
    for (const strana of [-1, 1]) {
      const kulisa = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, vyskaOpony),
        new THREE.MeshStandardMaterial({ map: opona, roughness: 0.8 }),
      );
      kulisa.position.set(
        javisko.x + strana * (javisko.sirka / 2 - 0.2),
        javisko.vyska + vyskaOpony / 2,
        javisko.z + javisko.hlbka / 2 - 0.3,
      );
      kulisa.rotation.y = -strana * 0.5;
      scene.add(kulisa);
      naUpratanie.push(kulisa.geometry, kulisa.material as THREE.Material);
    }
    const napis = texturaTextu(javisko.nazov, "#f8e7c4");
    const tabula = new THREE.Mesh(
      new THREE.PlaneGeometry(
        Math.min(javisko.sirka * 0.8, 10),
        Math.min(javisko.sirka * 0.1, 1.25),
      ),
      new THREE.MeshBasicMaterial({ map: napis, transparent: true }),
    );
    tabula.position.set(
      javisko.x,
      javisko.vyska + vyskaOpony * 0.72,
      javisko.z - javisko.hlbka / 2 + 0.08,
    );
    scene.add(tabula);
    naUpratanie.push(
      opona,
      napis,
      drevo,
      pod.geometry,
      zadna.geometry,
      zadna.material as THREE.Material,
      tabula.geometry,
      tabula.material as THREE.Material,
    );
    (pod.material as THREE.Material[]).forEach((m) => naUpratanie.push(m));

    // Svetlá: tlmené v hľadisku, teplé reflektory na javisku s viditeľným kužeľom.
    scene.add(new THREE.HemisphereLight("#a8b4ff", "#2a1a10", 0.35));
    const hlavne = new THREE.DirectionalLight("#fff2dd", 0.9);
    hlavne.position.set(stredX + sirkaSaly * 0.2, vyskaSaly * 1.6, rozsah.maxZ + 6);
    hlavne.target.position.set(stredX, 0, stredZ);
    hlavne.castShadow = true;
    hlavne.shadow.mapSize.set(2048, 2048);
    const sc = Math.max(sirkaSaly, hlbkaSaly) * 0.7;
    Object.assign(hlavne.shadow.camera, {
      left: -sc,
      right: sc,
      top: sc,
      bottom: -sc,
      near: 1,
      far: 200,
    });
    hlavne.shadow.bias = -0.0005;
    hlavne.shadow.normalBias = 0.03;
    scene.add(hlavne, hlavne.target);
    const reflektory = [-0.3, 0, 0.3].map((p, i) => {
      const s = new THREE.SpotLight(i === 1 ? "#ffe2b0" : "#ffd29a", 140, 40, 0.42, 0.55, 1.6);
      s.position.set(
        javisko.x + p * javisko.sirka,
        vyskaSaly - 0.5,
        Math.min(javisko.z + javisko.hlbka + 6, rozsah.maxZ),
      );
      s.target.position.set(javisko.x + p * javisko.sirka * 0.6, javisko.vyska, javisko.z);
      if (i === 1) {
        s.castShadow = true;
        s.shadow.mapSize.set(1024, 1024);
      }
      scene.add(s, s.target);
      // Kužeľ svetla v prachu.
      const dlzka = s.position.distanceTo(s.target.position);
      const kuzel = new THREE.Mesh(
        new THREE.ConeGeometry(Math.tan(0.42) * dlzka * 0.9, dlzka, 32, 1, true),
        new THREE.MeshBasicMaterial({
          color: "#ffd9a0",
          transparent: true,
          opacity: 0.045,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      kuzel.position.copy(s.position).lerp(s.target.position, 0.5);
      kuzel.lookAt(s.target.position);
      kuzel.rotateX(-Math.PI / 2);
      scene.add(kuzel);
      naUpratanie.push(kuzel.geometry, kuzel.material as THREE.Material);
      return s;
    });
    void reflektory;
    // Rampa — teplé svetlo pozdĺž predku javiska.
    const rampa = new THREE.PointLight("#ffb36b", 18, 14, 2);
    rampa.position.set(javisko.x, javisko.vyska + 0.3, javisko.z + javisko.hlbka / 2 + 0.6);
    scene.add(rampa);

    // Stoličky a stupne pod nimi (instancované — aj tisícky miest sú plynulé).
    let stolicky: THREE.InstancedMesh | null = null;
    let ramy: THREE.InstancedMesh | null = null;
    const n = scena.miesta.length;
    if (n) {
      const { latka: geo, ram: geoRam } = geometrieStolicky();
      const mat = new THREE.MeshStandardMaterial({
        roughness: 0.82,
        metalness: 0.0,
        color: "#ffffff",
      });
      // Zamatový lesk na hranách.
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n  float sheen = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);\n  totalEmissiveRadiance += diffuseColor.rgb * sheen * 0.35;",
        );
      };
      stolicky = new THREE.InstancedMesh(geo, mat, n);
      stolicky.castShadow = true;
      stolicky.receiveShadow = true;
      const matRam = new THREE.MeshStandardMaterial({
        color: "#24170f",
        roughness: 0.5,
        metalness: 0.05,
      });
      ramy = new THREE.InstancedMesh(geoRam, matRam, n);
      ramy.castShadow = true;
      ramy.receiveShadow = true;
      const stupne = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: "#2b2a30", roughness: 0.9 }),
        n,
      );
      stupne.receiveShadow = true;
      stupne.castShadow = true;
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const os = new THREE.Vector3(0, 1, 0);
      let pocetStupnov = 0;
      scena.miesta.forEach((m, i) => {
        q.setFromAxisAngle(os, m.yaw);
        m4.compose(
          new THREE.Vector3(m.x, m.y, m.z),
          q,
          new THREE.Vector3(m.sirka / SIRKA_STOLICKY, 1, 1),
        );
        stolicky!.setMatrixAt(i, m4);
        ramy!.setMatrixAt(i, m4);
        if (m.y > 0.02) {
          m4.compose(
            new THREE.Vector3(m.x, m.y / 2, m.z),
            q,
            new THREE.Vector3(m.sirka * 1.06, m.y, 0.95),
          );
          stupne.setMatrixAt(pocetStupnov++, m4);
        }
      });
      stupne.count = pocetStupnov;
      stolicky.instanceMatrix.needsUpdate = true;
      ramy.instanceMatrix.needsUpdate = true;
      stupne.instanceMatrix.needsUpdate = true;
      scene.add(stolicky, ramy, stupne);
      dolezite.push(stolicky, ramy);
      naUpratanie.push(
        geo,
        mat,
        geoRam,
        matRam,
        stupne.geometry,
        stupne.material as THREE.Material,
      );
    }

    // Plochy (státie, voľné sedenie): nízke pódiá s nápisom.
    const plochy: { mesh: THREE.Mesh; p: Plocha3D }[] = [];
    for (const p of scena.plochy) {
      const farba = p.shape.kind === "vip" ? "#6b21a8" : (p.shape.color ?? "#b45309");
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(p.sirka, 0.12, p.hlbka),
        new THREE.MeshStandardMaterial({
          color: farba,
          roughness: 0.7,
          transparent: true,
          opacity: 0.85,
        }),
      );
      mesh.position.set(p.x, p.y + 0.06, p.z);
      mesh.rotation.y = p.yaw;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (p.shape.label) {
        const t = texturaTextu(p.shape.label);
        const popis = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(p.sirka * 0.9, 8), Math.min(p.sirka * 0.11, 1)),
          new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }),
        );
        popis.rotation.x = -Math.PI / 2;
        popis.rotation.z = p.yaw;
        popis.position.set(p.x, p.y + 0.13, p.z);
        scene.add(popis);
        naUpratanie.push(t, popis.geometry, popis.material as THREE.Material);
      }
      if (p.predajna) {
        plochy.push({ mesh, p });
        dolezite.push(mesh);
      }
      naUpratanie.push(mesh.geometry, mesh.material as THREE.Material);
    }

    // Kamera: prehľad zo zadnej časti sály, mierne zhora.
    const target = new THREE.Vector3(javisko.x, 1.2, Math.max(0, stredZ * 0.4));
    const pos = new THREE.Vector3(
      stredX + sirkaSaly * 0.35,
      Math.max(rozsah.maxY + 7, hlbkaSaly * 0.45),
      rozsah.maxZ + Math.max(6, hlbkaSaly * 0.35),
    );
    camera.position.copy(pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 1.5;
    controls.maxDistance = Math.max(sirkaSaly, hlbkaSaly) * 2.2;
    controls.update();

    ref.current = {
      renderer,
      camera,
      controls,
      stolicky,
      plochy,
      animacia: null,
      prehlad: { pos: pos.clone(), target: target.clone() },
    };

    // Výber myšou / prstom — klik bez ťahania.
    const ray = new THREE.Raycaster();
    const mys = new THREE.Vector2();
    const trafeny = (e: PointerEvent): Vyber | null => {
      const r = renderer.domElement.getBoundingClientRect();
      mys.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mys, camera);
      const hit = ray.intersectObjects(dolezite, false)[0];
      if (!hit) return null;
      if ((hit.object === stolicky || hit.object === ramy) && hit.instanceId != null)
        return { typ: "miesto", i: hit.instanceId };
      const pl = plochy.find((x) => x.mesh === hit.object);
      return pl ? { typ: "plocha", p: pl.p } : null;
    };
    let dole: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      dole = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!dole || Math.hypot(e.clientX - dole.x, e.clientY - dole.y) > 6) return;
      dole = null;
      const v = trafeny(e);
      if (!v) return;
      if (v.typ === "miesto") {
        const m = scena.miesta[v.i];
        const stav = stavyRef.current[v.i];
        if (stav !== "available" && stav !== "selected") return;
        onToggleRef.current({ seat_id: m.id, label: m.label, price: m.price, is_vip: m.is_vip });
        setPosledne(v.i);
      } else {
        const s = v.p.shape;
        const { inventory: inv, selected: vyb } = vstupRef.current;
        const st = new Map(inv.map((r) => [r.seat_id, r.status]));
        const vybSet = new Set(vyb);
        const id = volneMiestoPlochy(s, (x) => {
          const a = st.get(x);
          return (!!a && a !== "available") || vybSet.has(x);
        });
        if (!id) return;
        const isVip = s.kind === "vip" || s.priceCategory === "VIP";
        onToggleRef.current({
          seat_id: id,
          label: s.label || tr("ui.plocha"),
          price: seatPrice(s.priceCategory, isVip, basePrice, vipPrice, zonePrices),
          is_vip: isVip,
        });
      }
    };
    const STAV_TEXT: Record<StavMiesta, string> = {
      available: "voľné",
      selected: popisVybranych.toLowerCase(),
      reserved: "rezervované",
      sold: "predané",
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons) return setTip(null);
      const v = trafeny(e);
      const r = renderer.domElement.getBoundingClientRect();
      if (!v) {
        renderer.domElement.style.cursor = "grab";
        return setTip(null);
      }
      if (v.typ === "miesto") {
        const m = scena.miesta[v.i];
        const stav = stavyRef.current[v.i];
        renderer.domElement.style.cursor =
          stav === "available" || stav === "selected" ? "pointer" : "not-allowed";
        setTip({
          x: e.clientX - r.left,
          y: e.clientY - r.top,
          text: nahlad
            ? `${m.label}${m.is_vip ? " · VIP" : ""}`
            : `${m.label} · ${m.price.toLocaleString("sk-SK")} € · ${STAV_TEXT[stav]}`,
        });
      } else {
        renderer.domElement.style.cursor = "pointer";
        setTip({
          x: e.clientX - r.left,
          y: e.clientY - r.top,
          text: tr("ui.x_klik_prida_miesto", { Plocha: v.p.shape.label || "Plocha" }),
        });
      }
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", () => setTip(null));

    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      if (!nw || !nh) return;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    let raf = 0;
    const slucka = () => {
      raf = requestAnimationFrame(slucka);
      const a = ref.current?.animacia;
      if (a) {
        // Podľa času, nie snímok — slabý telefón by inak letel desiatky sekúnd.
        const t = Math.min(1, (performance.now() - a.start) / 1200);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        camera.position.lerpVectors(a.od, a.do, e);
        controls.target.lerpVectors(a.tOd, a.tDo, e);
        if (t >= 1 && ref.current) ref.current.animacia = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    slucka();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      naUpratanie.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      ref.current = null;
    };
    // Prestavba len pri zmene sály; ceny a výber idú cez ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scena, nahlad]);

  // Prefarbenie podľa stavov bez prestavby.
  useEffect(() => {
    const st = ref.current?.stolicky;
    if (!st) return;
    const c = new THREE.Color();
    scena.miesta.forEach((m, i) => st.setColorAt(i, c.set(farbaMiesta(m, stavy[i]))));
    if (st.instanceColor) st.instanceColor.needsUpdate = true;
  }, [scena, stavy]);

  const letNa = useCallback((pos: THREE.Vector3, target: THREE.Vector3) => {
    const r = ref.current;
    if (!r) return;
    r.animacia = {
      od: r.camera.position.clone(),
      do: pos,
      tOd: r.controls.target.clone(),
      tDo: target,
      start: performance.now(),
    };
  }, []);

  const vyhladZMiesta = useCallback(() => {
    if (posledne == null) return;
    const m = scena.miesta[posledne];
    const j = scena.javisko;
    // Oči sediaceho diváka ≈ 1,2 m nad podlahou, nad vlastným sedákom.
    const oci = new THREE.Vector3(m.x, m.y + 1.2, m.z);
    const ciel = new THREE.Vector3(j.x, j.vyska + 1.2, j.z);
    // Orbit potrebuje cieľ pred kamerou — kúsok smerom k javisku, aby sa dalo rozhliadnuť.
    const smer = ciel.clone().sub(oci).normalize();
    letNa(oci, oci.clone().add(smer.multiplyScalar(0.6)));
    if (ref.current) {
      ref.current.controls.minDistance = 0.1;
    }
    setVyhlad(true);
  }, [letNa, posledne, scena]);

  const prehlad = useCallback(() => {
    const r = ref.current;
    if (!r) return;
    r.controls.minDistance = 1.5;
    letNa(r.prehlad.pos.clone(), r.prehlad.target.clone());
    setVyhlad(false);
  }, [letNa]);

  const posledneMiesto = posledne != null ? scena.miesta[posledne] : null;

  return (
    <div className="relative h-full w-full bg-[#0a0a0f]">
      <div ref={obal} className="absolute inset-0" />
      {chyba && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">
          {chyba}
        </div>
      )}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-2 rounded-lg border border-white/10 bg-black/60 p-2 backdrop-blur">
        <button
          type="button"
          onClick={onZavriet}
          className="h-8 rounded-md border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
        >
          {nahlad ? tr("ui.spat_do_editora") : tr("ui.2d_mapa")}
        </button>
        <button
          type="button"
          onClick={prehlad}
          className="h-8 rounded-md border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
        >
          {tr("ui.cela_sala")}
        </button>
        <button
          type="button"
          onClick={vyhladZMiesta}
          disabled={posledne == null}
          title={posledne == null ? tr("ui.najprv_kliknite_na_sedadlo") : undefined}
          className="h-8 rounded-md border border-orange-400 bg-orange-500 px-3 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-40"
        >
          {tr("ui.vyhlad_z_miesta")}
        </button>
      </div>
      {posledneMiesto && (
        <div className="absolute right-3 top-3 z-10 max-w-[60%] rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-xs text-white backdrop-blur">
          {vyhlad ? tr("ui.pohlad_z_miesta") : tr("ui.naposledy_0c01")}
          <span className="font-semibold">{posledneMiesto.label}</span>
        </div>
      )}
      {tip && (
        <div
          className="pointer-events-none absolute z-20 rounded-md bg-black/85 px-2 py-1 text-xs text-white shadow"
          style={{ left: tip.x + 14, top: tip.y + 14 }}
        >
          {tip.text}
        </div>
      )}
      <div className="absolute bottom-2 left-2 right-2 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-[11px] text-white backdrop-blur">
        {(nahlad
          ? ([
              [LATKA.available, "Sedadlo"],
              [LATKA.vip, "VIP"],
            ] as const)
          : ([
              [LATKA.available, "Voľné"],
              [LATKA.selected, popisVybranych],
              [LATKA.reserved, "Rezervované"],
              [LATKA.sold, "Predané"],
              [LATKA.vip, "VIP"],
            ] as const)
        ).map(([f, t]) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ background: f }} />
            {t}
          </span>
        ))}
        <span className="ml-auto text-white/60">
          {nahlad
            ? tr("ui.tahanim_otacate_koliesko_prsty_priblizenie_k")
            : tr("ui.tahanim_otacate_koliesko_prsty_priblizenie_k_10af")}
        </span>
      </div>
    </div>
  );
}
