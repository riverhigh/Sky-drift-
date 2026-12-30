import * as THREE from 'three';
import type { BuildingCollider, DynamicLightingState, LandingPadInfo, MinimapBuilding, TimeOfDay } from './types';
import { LIGHTING_CONFIGS } from './types';
import type { CityTextures } from './textures';
import { buildAeroTaxiMesh, spinVehicleRotors } from './vehicles';
import { CITY_SPOT_ITEMS, getCitySpotAccent, type CitySpotInfo, type CitySpotKind } from './citySpots';

export interface TrafficAgent {
  curve: THREE.CatmullRomCurve3;
  t: number;
  speed: number;
  lateralOffset: number;
  altitudeOffset: number;
  mesh: THREE.Group;
  trailPositions: Float32Array;
  trailLine: THREE.Mesh;
  trailGeom: THREE.BufferGeometry;
  history: THREE.Vector3[];
  isTaxi?: boolean;
}

interface PlacedFootprint {
  bx: number;
  bz: number;
  cx: number;
  cz: number;
  w: number;
  d: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  isPad?: boolean;
  isSafeHouse?: boolean;
}

interface OccupancyCell {
  bx: number;
  bz: number;
  centerX: number;
  centerZ: number;
  usableMinX: number;
  usableMaxX: number;
  usableMinZ: number;
  usableMaxZ: number;
  reserved: boolean;
  building: PlacedFootprint | null;
}

interface GroundCar {
  archetype: 0 | 1 | 2; // 0 = commuter pod, 1 = sleek coupe, 2 = aero taxi/courier
  instanceIdx: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  roadIdx: number; // index into ROAD_COORDS
  pos: THREE.Vector3;
  baseHoverY: number;
  phase: number;
  yaw: number;
  roll: number;
  pitch: number;
  speed: number;
  prevSpeed: number;
  baseSpeed: number;
  // Smooth quadratic intersection turn state
  turning: boolean;
  turnT: number;
  turnDuration: number;
  turnP0: THREE.Vector3;
  turnP1: THREE.Vector3;
  turnP2: THREE.Vector3;
  nextAxis: 'x' | 'z';
  nextDir: 1 | -1;
  nextRoadIdx: number;
  lastCrossKey: string;
}

export interface CityWorld {
  root: THREE.Group;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uCloudColor: { value: THREE.Color };
    uCloudOpacity: { value: number };
    uTime: { value: number };
  };
  colliders: BuildingCollider[];
  minimapBuildings: MinimapBuilding[];
  roadCoords: number[];
  landingPads: LandingPadInfo[];
  checkpointRoutes: THREE.Vector3[][];
  shardPositions: THREE.Vector3[];
  holoGlobeGroup: THREE.Group;
  traffic: TrafficAgent[];
  spots: CitySpotInfo[];
  findNearestGroundCar: (
    pos: THREE.Vector3,
    maxDist: number
  ) => { index: number; pos: THREE.Vector3; yaw: number; archetype: 0 | 1 | 2; label: string } | null;
  hijackGroundCar: (index: number) => { pos: THREE.Vector3; yaw: number; archetype: 0 | 1 | 2 } | null;
  checkTrafficCollision: (pos: THREE.Vector3, radius: number) => boolean;
  applyLighting: (tod: TimeOfDay) => void;
  applyDynamicLighting: (state: DynamicLightingState) => void;
  update: (
    dt: number,
    elapsed: number,
    playerAltitude?: number,
    playerPos?: THREE.Vector3,
    rainIntensity?: number
  ) => void;
  dispose: () => void;
}

/** Single source of truth for the 2x scaled city grid (~1640m x 1640m core) */
export const CITY_CELL_SIZE = 148;
export const CITY_HALF_CELLS = 5; // Road indices -5..+5 -> [-740 .. +740]
export const ROAD_WIDTH = 34; // ±17m asphalt roadway
export const SIDEWALK_MARGIN = 9; // ±17m..±26m pedestrian sidewalk buffer
export const PARK_LANE_OFFSET = 19; // Twin one-way lanes flanking Central Park Canal (x = 0)
export const STD_LANE_OFFSET = 7.5; // Right-hand driving lanes on standard avenues

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Pre-allocated scratch helpers (zero GC inside update loop) */
const _p = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _look = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _turnTmp = new THREE.Vector3();
const _turnTan = new THREE.Vector3();
const _instDummy = new THREE.Object3D();
_instDummy.rotation.order = 'YXZ';
const _instCarMat = new THREE.Matrix4();
const _instPartMat = new THREE.Matrix4();
const _instColor = new THREE.Color();

function aabbOverlap(
  aMinX: number,
  aMaxX: number,
  aMinZ: number,
  aMaxZ: number,
  bMinX: number,
  bMaxX: number,
  bMinZ: number,
  bMaxZ: number,
  pad = 0
): boolean {
  return (
    aMinX - pad < bMaxX &&
    aMaxX + pad > bMinX &&
    aMinZ - pad < bMaxZ &&
    aMaxZ + pad > bMinZ
  );
}

/**
 * Checks whether an axis-aligned horizontal deck/bridge/pillar volume intersects any placed building.
 */
function hitsAnyFootprint(
  footprints: PlacedFootprint[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  pad = 2.0,
  ignoreA?: PlacedFootprint,
  ignoreB?: PlacedFootprint
): boolean {
  for (let i = 0; i < footprints.length; i++) {
    const f = footprints[i];
    if (f === ignoreA || f === ignoreB) continue;
    if (maxY < 0 || minY > f.maxY + 2.0) continue;
    if (aabbOverlap(minX, maxX, minZ, maxZ, f.minX, f.maxX, f.minZ, f.maxZ, pad)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds an elevated highway deck ribbon from a curve while skipping any segment that clips
 * a placed building footprint and keeping support pillars strictly clear of buildings & driving lanes.
 */
function buildValidatedHighwayRibbon(
  curve: THREE.CatmullRomCurve3,
  width: number,
  segments: number,
  closed: boolean,
  mat: THREE.Material,
  edgeMatLeft: THREE.Material,
  edgeMatRight: THREE.Material,
  pillarMat: THREE.Material,
  footprints: PlacedFootprint[],
  colliders: BuildingCollider[],
  minimapBuildings: MinimapBuilding[]
): THREE.Group {
  const group = new THREE.Group();
  const hw = width * 0.5;
  const sampleUp = new THREE.Vector3(0, 1, 0);

  // Build validated segments individually (contiguous runs keep clean UVs & zero clipping!)
  const validFlags: boolean[] = [];
  const segStarts: THREE.Vector3[] = [];
  const segEnds: THREE.Vector3[] = [];
  const segRights: THREE.Vector3[] = [];

  for (let i = 0; i < segments; i++) {
    const u0 = i / segments;
    const u1 = (i + 1) / segments;
    const p0 = curve.getPointAt(u0 % 1);
    const p1 = curve.getPointAt(u1 % 1);
    const tan = curve.getTangentAt(((u0 + u1) * 0.5) % 1).normalize();
    const right = new THREE.Vector3().crossVectors(tan, sampleUp).normalize();

    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    const midZ = (p0.z + p1.z) * 0.5;
    const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const radXZ = Math.max(hw + 1.5, segLen * 0.52);

    const clipped = hitsAnyFootprint(
      footprints,
      midX - radXZ * 0.65,
      midX + radXZ * 0.65,
      midZ - radXZ * 0.65,
      midZ + radXZ * 0.65,
      midY - 2.6,
      midY + 2.6,
      1.8
    );

    validFlags.push(!clipped);
    segStarts.push(p0);
    segEnds.push(p1);
    segRights.push(right);
  }

  // Emit geometry only for validated clear deck spans
  for (let i = 0; i < segments; i++) {
    if (!validFlags[i]) continue;
    const p0 = segStarts[i];
    const p1 = segEnds[i];
    const r = segRights[i];

    const l0 = p0.clone().addScaledVector(r, -hw);
    const r0 = p0.clone().addScaledVector(r, hw);
    const l1 = p1.clone().addScaledVector(r, -hw);
    const r1 = p1.clone().addScaledVector(r, hw);

    const deckGeom = new THREE.BufferGeometry();
    deckGeom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [l0.x, l0.y, l0.z, r0.x, r0.y, r0.z, l1.x, l1.y, l1.z, r1.x, r1.y, r1.z],
        3
      )
    );
    deckGeom.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)
    );
    deckGeom.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    deckGeom.setIndex([0, 2, 1, 1, 2, 3]);

    const deck = new THREE.Mesh(deckGeom, mat);
    deck.receiveShadow = true;
    const soffit = new THREE.Mesh(deckGeom, pillarMat);
    soffit.position.y = -1.15;
    group.add(deck, soffit);

    // Side glowing barrier rails
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;
    const len3 = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz);

    const railGeom = new THREE.BoxGeometry(0.55, 0.72, len3 + 0.3);
    const railL = new THREE.Mesh(railGeom, edgeMatLeft);
    railL.position.set((l0.x + l1.x) * 0.5, (l0.y + l1.y) * 0.5 + 0.35, (l0.z + l1.z) * 0.5);
    railL.rotation.y = yaw;
    const railR = new THREE.Mesh(railGeom, edgeMatRight);
    railR.position.set((r0.x + r1.x) * 0.5, (r0.y + r1.y) * 0.5 + 0.35, (r0.z + r1.z) * 0.5);
    railR.rotation.y = yaw;
    group.add(railL, railR);

    // Periodic sleek support pillars on outer median/shoulder (never in building or ground-car lane!)
    if (i % 12 === 0 && p0.y > 6 && p0.y < 80) {
      for (const side of [-1, 1]) {
        const px = p0.x + r.x * side * (hw + 1.4);
        const pz = p0.z + r.z * side * (hw + 1.4);
        const pillarBlocked = hitsAnyFootprint(
          footprints,
          px - 1.8,
          px + 1.8,
          pz - 1.8,
          pz + 1.8,
          0,
          p0.y,
          1.2
        );
        if (pillarBlocked) continue;
        // Also avoid putting pillars dead center of Central Park canal (|x| < 9)
        if (Math.abs(px) < 9.5) continue;

        const pH = p0.y - 0.6;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, pH, 8), pillarMat);
        pillar.position.set(px, pH * 0.5, pz);
        group.add(pillar);
        colliders.push({
          minX: px - 1.4,
          maxX: px + 1.4,
          minZ: pz - 1.4,
          maxZ: pz + 1.4,
          minY: 0,
          maxY: pH,
          cx: px,
          cz: pz,
          radius: 1.4,
        });
      }
    }

    // Solid OBB collider so player flies cleanly under OR lands on top without clipping through
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5 - 0.55;
    const midZ = (p0.z + p1.z) * 0.5;
    const segLen = Math.hypot(dx, dz);
    colliders.push({
      minX: midX - hw - 2,
      maxX: midX + hw + 2,
      minZ: midZ - hw - 2,
      maxZ: midZ + hw + 2,
      minY: Math.min(p0.y, p1.y) - 1.8,
      maxY: Math.max(p0.y, p1.y) + 1.3,
      obb: {
        cx: midX,
        cy: midY,
        cz: midZ,
        hx: hw + 0.8,
        hy: 1.25,
        hz: Math.max(2.5, segLen * 0.56),
        cos: Math.cos(yaw),
        sin: Math.sin(yaw),
      },
    });

    if (i % 4 === 0 && !closed) {
      minimapBuildings.push({ x: midX, z: midZ, w: Math.abs(r.x) > 0.5 ? width : segLen, d: Math.abs(r.z) > 0.5 ? width : segLen, isBridge: true });
    }
  }

  return group;
}

/**
 * Sleek aerodynamic multi-part AI hovercar (flying traffic).
 */
function buildTrafficCar(
  hullMat: THREE.Material,
  canopyMat: THREE.Material,
  trimMat: THREE.Material,
  tailMat: THREE.Material
): THREE.Group {
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 5.2), hullMat);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 2.5), canopyMat);
  canopy.position.set(0, 0.52, -0.15);
  const podGeom = new THREE.CylinderGeometry(0.42, 0.42, 1.35, 8);
  podGeom.rotateZ(Math.PI * 0.5);
  const leftPod = new THREE.Mesh(podGeom, hullMat);
  leftPod.position.set(-1.25, -0.1, 0.7);
  const rightPod = new THREE.Mesh(podGeom, hullMat);
  rightPod.position.set(1.25, -0.1, 0.7);
  const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4.4), trimMat);
  stripL.position.set(-1.18, 0.02, 0);
  const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4.4), trimMat);
  stripR.position.set(1.18, 0.02, 0);
  const thrustGeom = new THREE.BoxGeometry(0.65, 0.28, 0.2);
  const tL = new THREE.Mesh(thrustGeom, tailMat);
  tL.position.set(-0.62, -0.05, 2.65);
  const tR = new THREE.Mesh(thrustGeom, tailMat);
  tR.position.set(0.62, -0.05, 2.65);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 0.16), trimMat);
  head.position.set(0, -0.04, -2.62);
  car.add(body, canopy, leftPod, rightPod, stripL, stripR, tL, tR, head);
  return car;
}

interface HoverTrafficArchetypeGeoms {
  hull: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  pod: THREE.BufferGeometry;
  podLeftMat: THREE.Matrix4;
  podRightMat: THREE.Matrix4;
  underglow: THREE.BufferGeometry;
  headlight: THREE.BufferGeometry;
  taillight: THREE.BufferGeometry;
  beacon?: THREE.BufferGeometry;
  isTaxi: boolean;
}

interface HoverTrafficBatch {
  hull: THREE.InstancedMesh;
  canopy: THREE.InstancedMesh;
  pods: THREE.InstancedMesh;
  underglow: THREE.InstancedMesh;
  headlight: THREE.InstancedMesh;
  taillight: THREE.InstancedMesh;
  beacon?: THREE.InstancedMesh;
  podLeftMat: THREE.Matrix4;
  podRightMat: THREE.Matrix4;
}

/**
 * Extrudes a side-profile silhouette (shape +X = nose, shape +Y = up)
 * and rotates it so nose faces local -Z and width is centered along X.
 */
function makeSideProfileHull(
  pts: [number, number][],
  width: number,
  bevelSize: number,
  bevelThickness: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geom.translate(0, 0, -width * 0.5);
  geom.rotateY(Math.PI * 0.5);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Three wheel-free sci-fi hover-car archetypes for street-level ground traffic:
 * 0 = compact commuter pod, 1 = sleek coupe, 2 = aero taxi/courier.
 * Emissives are capped with toneMapped: true so night/dusk lanes stay crisp without glare.
 */
function createHoverTrafficSharedAssets() {
  const commuterPaints = [0x475569, 0x334155, 0x2a4f7c, 0x64748b, 0x7a2b3f, 0xd4d4d8, 0x1e6659];
  const taxiPaints = [0xca8a04, 0xd97706, 0x292524, 0xeab308];

  const makePodMat = (x: number, y: number, z: number) =>
    new THREE.Matrix4().makeTranslation(x, y, z);

  // 0. Compact Commuter Pod (chamfered rounded capsule-wedge)
  const podArchetype: HoverTrafficArchetypeGeoms = {
    hull: makeSideProfileHull(
      [
        [-1.95, 0.14],
        [-1.72, -0.2],
        [1.45, -0.22],
        [1.98, -0.02],
        [2.02, 0.18],
        [1.35, 0.44],
        [0.55, 0.6],
        [-0.85, 0.62],
        [-1.62, 0.48],
      ],
      1.62,
      0.08,
      0.14
    ),
    canopy: makeSideProfileHull(
      [
        [-1.18, 0.42],
        [1.12, 0.36],
        [0.46, 0.8],
        [-0.72, 0.8],
      ],
      1.32,
      0.06,
      0.09
    ),
    pod: new THREE.CylinderGeometry(0.24, 0.17, 1.48, 8).rotateX(Math.PI * 0.5),
    podLeftMat: makePodMat(-0.92, -0.06, 1.15),
    podRightMat: makePodMat(0.92, -0.06, 1.15),
    underglow: new THREE.BoxGeometry(1.42, 0.055, 2.75).translate(0, -0.26, 0.05),
    headlight: new THREE.BoxGeometry(1.36, 0.09, 0.08).translate(0, 0.07, -2.06),
    taillight: new THREE.BoxGeometry(1.56, 0.1, 0.08).translate(0, 0.18, 2.02),
    isTaxi: false,
  };

  // 1. Sleek Coupe (low, wide fastback wedge)
  const coupeArchetype: HoverTrafficArchetypeGeoms = {
    hull: makeSideProfileHull(
      [
        [-2.42, 0.2],
        [-2.12, -0.18],
        [1.95, -0.22],
        [2.52, -0.06],
        [2.46, 0.1],
        [1.42, 0.34],
        [0.4, 0.44],
        [-1.35, 0.48],
        [-2.22, 0.4],
      ],
      1.82,
      0.07,
      0.14
    ),
    canopy: makeSideProfileHull(
      [
        [-1.65, 0.34],
        [1.28, 0.26],
        [0.35, 0.72],
        [-0.88, 0.7],
      ],
      1.44,
      0.06,
      0.09
    ),
    pod: new THREE.CylinderGeometry(0.24, 0.16, 2.05, 8).rotateX(Math.PI * 0.5),
    podLeftMat: makePodMat(-1.06, -0.04, 1.1),
    podRightMat: makePodMat(1.06, -0.04, 1.1),
    underglow: new THREE.BoxGeometry(1.66, 0.055, 3.6).translate(0, -0.25, 0.08),
    headlight: new THREE.BoxGeometry(1.68, 0.08, 0.08).translate(0, 0.02, -2.54),
    taillight: new THREE.BoxGeometry(1.88, 0.09, 0.08).translate(0, 0.22, 2.48),
    isTaxi: false,
  };

  // 2. Aero Taxi / Courier (faceted shuttle wedge with roof beacon + warm amber underglow)
  const taxiArchetype: HoverTrafficArchetypeGeoms = {
    hull: makeSideProfileHull(
      [
        [-2.28, 0.16],
        [-1.96, -0.2],
        [1.8, -0.22],
        [2.36, -0.02],
        [2.32, 0.2],
        [1.58, 0.52],
        [0.76, 0.68],
        [-1.45, 0.7],
        [-2.18, 0.54],
      ],
      1.84,
      0.08,
      0.14
    ),
    canopy: makeSideProfileHull(
      [
        [-1.6, 0.48],
        [1.46, 0.42],
        [0.72, 0.94],
        [-1.24, 0.96],
      ],
      1.5,
      0.06,
      0.09
    ),
    pod: new THREE.CylinderGeometry(0.25, 0.2, 1.92, 8).rotateX(Math.PI * 0.5),
    podLeftMat: makePodMat(-1.06, -0.06, 0.95),
    podRightMat: makePodMat(1.06, -0.06, 0.95),
    underglow: new THREE.BoxGeometry(1.64, 0.06, 3.35).translate(0, -0.26, 0.05),
    headlight: new THREE.BoxGeometry(1.58, 0.1, 0.08).translate(0, 0.1, -2.38),
    taillight: new THREE.BoxGeometry(1.8, 0.11, 0.08).translate(0, 0.28, 2.34),
    beacon: new THREE.BoxGeometry(0.92, 0.14, 0.34).translate(0, 1.07, -0.15),
    isTaxi: true,
  };

  return {
    archetypes: [podArchetype, coupeArchetype, taxiArchetype] as [
      HoverTrafficArchetypeGeoms,
      HoverTrafficArchetypeGeoms,
      HoverTrafficArchetypeGeoms,
    ],
    commuterPaints,
    taxiPaints,
    hullMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.72 }),
    canopyMat: new THREE.MeshStandardMaterial({ color: 0x09101d, roughness: 0.12, metalness: 0.92 }),
    podMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 }),
    cyanGlowMat: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.1,
      toneMapped: true,
    }),
    amberGlowMat: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.1,
      toneMapped: true,
    }),
    headMat: new THREE.MeshStandardMaterial({
      color: 0xe2f5ff,
      emissive: 0xcbe8ff,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      toneMapped: true,
    }),
    tailMat: new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      toneMapped: true,
    }),
    beaconMat: new THREE.MeshStandardMaterial({
      color: 0xfcd34d,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      toneMapped: true,
    }),
  };
}

export function buildCityWorld(
  scene: THREE.Scene,
  textures: CityTextures,
  initialTod: TimeOfDay
): CityWorld {
  const root = new THREE.Group();
  const rng = seededRand(42077);
  const colliders: BuildingCollider[] = [];
  const landingPads: LandingPadInfo[] = [];
  const minimapBuildings: MinimapBuilding[] = [];
  const footprints: PlacedFootprint[] = [];
  const cfg = LIGHTING_CONFIGS[initialTod];

  // Road grid lines at k * 148 for k ∈ [-5 .. +5] => [-740 .. +740] (10x10 city blocks)
  const roadCoords: number[] = [];
  for (let k = -CITY_HALF_CELLS; k <= CITY_HALF_CELLS; k++) {
    roadCoords.push(k * CITY_CELL_SIZE);
  }

  // ------------------------------------------------------------------
  // 1. Atmospheric Sky Dome Shader (Scaled to 2x world horizon)
  // ------------------------------------------------------------------
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(cfg.skyTop) },
    uMidColor: { value: new THREE.Color(cfg.skyMid) },
    uHorizonColor: { value: new THREE.Color(cfg.skyHorizon) },
    uSunColor: { value: new THREE.Color(cfg.sunColor) },
    uSunGlow: { value: new THREE.Color(cfg.sunGlow) },
    uSunDir: { value: new THREE.Vector3(...cfg.sunDir).normalize() },
    uCloudColor: { value: new THREE.Color(cfg.cloudColor) },
    uCloudOpacity: { value: cfg.cloudOpacity },
    uTime: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      uniform vec3 uCloudColor;
      uniform float uCloudOpacity;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.02;
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.34, h));
        col = mix(col, uTopColor, smoothstep(0.28, 0.88, h));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunGlow * pow(sunAmt, 5.0) * 0.55;
        col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.4;
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.4;
          uv.x += uTime * 0.008;
          float c = fbm(uv);
          float cloudMask = smoothstep(0.47, 0.78, c) * smoothstep(0.03, 0.24, dir.y) * smoothstep(0.95, 0.35, dir.y);
          col = mix(col, uCloudColor + uSunGlow * pow(sunAmt, 3.0) * 0.28, cloudMask * uCloudOpacity);
        }
        if (dir.y < 0.0) {
          col = mix(uHorizonColor, uTopColor * 0.45, clamp(-dir.y * 2.5, 0.0, 1.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 20), skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  // ------------------------------------------------------------------
  // 2. Ground Plane, Paved Avenue Grid, Sidewalks & Central Park Canal
  // ------------------------------------------------------------------
  const groundMat = new THREE.MeshStandardMaterial({
    color: cfg.groundColor,
    map: textures.groundGrid,
    roughness: 0.82,
    metalness: 0.14,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), groundMat);
  ground.rotation.x = -Math.PI * 0.5;
  ground.position.y = 0;
  ground.receiveShadow = true;
  root.add(ground);

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.84,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.8,
    metalness: 0.08,
  });
  const laneMarkMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.65,
  });
  const crosswalkMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.55,
  });

  const gridSpan = CITY_CELL_SIZE * CITY_HALF_CELLS * 2 + ROAD_WIDTH * 2; // ~1548m
  const roadStripGeomX = new THREE.PlaneGeometry(gridSpan, ROAD_WIDTH);
  roadStripGeomX.rotateX(-Math.PI * 0.5);
  const roadStripGeomZ = new THREE.PlaneGeometry(ROAD_WIDTH, gridSpan);
  roadStripGeomZ.rotateX(-Math.PI * 0.5);
  const medianXGeom = new THREE.PlaneGeometry(gridSpan, 0.55);
  medianXGeom.rotateX(-Math.PI * 0.5);
  const medianZGeom = new THREE.PlaneGeometry(0.55, gridSpan);
  medianZGeom.rotateX(-Math.PI * 0.5);

  // Horizontal East-West avenues along z = roadCoords[i]
  for (const rz of roadCoords) {
    const road = new THREE.Mesh(roadStripGeomX, asphaltMat);
    road.position.set(0, 0.04, rz);
    road.receiveShadow = true;
    const line = new THREE.Mesh(medianXGeom, laneMarkMat);
    line.position.set(0, 0.08, rz);
    root.add(road, line);
  }

  // Vertical North-South avenues along x = roadCoords[i] (x=0 has twin boulevard lanes flanking canal!)
  const parkLaneGeom = new THREE.PlaneGeometry(14, gridSpan);
  parkLaneGeom.rotateX(-Math.PI * 0.5);
  for (const rx of roadCoords) {
    if (rx === 0) {
      for (const side of [-1, 1]) {
        const bLane = new THREE.Mesh(parkLaneGeom, asphaltMat);
        bLane.position.set(side * PARK_LANE_OFFSET, 0.05, 0);
        bLane.receiveShadow = true;
        root.add(bLane);
      }
      continue;
    }
    const road = new THREE.Mesh(roadStripGeomZ, asphaltMat);
    road.position.set(rx, 0.05, 0);
    road.receiveShadow = true;
    const line = new THREE.Mesh(medianZGeom, laneMarkMat);
    line.position.set(rx, 0.09, 0);
    root.add(road, line);
  }

  // Central lush green park strip & reflecting canal sitting cleanly between x = -12 and x = +12
  const parkMat = new THREE.MeshStandardMaterial({
    color: cfg.parkColor,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const parkStrip = new THREE.Mesh(new THREE.PlaneGeometry(24, gridSpan), parkMat);
  parkStrip.rotation.x = -Math.PI * 0.5;
  parkStrip.position.set(0, 0.06, 0);
  parkStrip.receiveShadow = true;
  root.add(parkStrip);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x164e63,
    roughness: 0.12,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const canal = new THREE.Mesh(new THREE.PlaneGeometry(10.5, gridSpan - 40), waterMat);
  canal.rotation.x = -Math.PI * 0.5;
  canal.position.set(0, 0.1, 0);
  root.add(canal);

  // Subtle low crosswalk bars where E-W avenues cross the Central Park Boulevard
  const crossDeckGeom = new THREE.PlaneGeometry(26, ROAD_WIDTH);
  crossDeckGeom.rotateX(-Math.PI * 0.5);
  const crossStripeGeom = new THREE.PlaneGeometry(2.4, ROAD_WIDTH - 6);
  crossStripeGeom.rotateX(-Math.PI * 0.5);
  for (const rz of roadCoords) {
    const bridgeDeck = new THREE.Mesh(crossDeckGeom, asphaltMat);
    bridgeDeck.position.set(0, 0.12, rz);
    root.add(bridgeDeck);
    const cw = new THREE.Mesh(crossStripeGeom, crosswalkMat);
    cw.position.set(-12, 0.14, rz);
    const cw2 = cw.clone();
    cw2.position.x = 12;
    root.add(cw, cw2);
  }

  // Raised sidewalk plazas neatly inset inside each city block + avenue streetlamps
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  const lampPostMatrices: THREE.Matrix4[] = [];
  const lampBulbMatrices: THREE.Matrix4[] = [];

  for (const rz of roadCoords) {
    if (Math.abs(rz) > CITY_CELL_SIZE * 4) continue;
    for (let x = -CITY_CELL_SIZE * 4; x <= CITY_CELL_SIZE * 4; x += 64) {
      if (Math.abs(x) < 28) continue;
      for (const side of [-1, 1]) {
        const lx = x;
        const lz = rz + side * (ROAD_WIDTH * 0.5 + 2.4);
        _dummy.position.set(lx, 4.75, lz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPostMatrices.push(_dummy.matrix.clone());
        _dummy.position.set(lx, 9.55, lz - side * 0.55);
        _dummy.updateMatrix();
        lampBulbMatrices.push(_dummy.matrix.clone());
      }
    }
  }
  for (let z = -CITY_CELL_SIZE * 4; z <= CITY_CELL_SIZE * 4; z += 56) {
    for (const side of [-1, 1]) {
      const lx = side * 11.4;
      _dummy.position.set(lx, 4.75, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      lampPostMatrices.push(_dummy.matrix.clone());
      _dummy.position.set(lx + side * 0.55, 9.55, z);
      _dummy.updateMatrix();
      lampBulbMatrices.push(_dummy.matrix.clone());
    }
  }

  // ------------------------------------------------------------------
  // 3. Shared Tower Materials
  // ------------------------------------------------------------------
  const towerMats = textures.towerSets.map(
    (set, idx) =>
      new THREE.MeshStandardMaterial({
        color: idx === 3 ? 0xdbeafe : 0xcbd5e1,
        map: set.map,
        emissive: 0xffffff,
        emissiveMap: set.emissiveMap,
        emissiveIntensity: cfg.windowEmissive,
        roughness: 0.55,
        roughnessMap: set.roughnessMap,
        metalness: idx === 3 ? 0.45 : 0.68,
      })
  );
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.85,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: cfg.highwayGlow,
    roughness: 0.25,
    metalness: 0.2,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: cfg.highwayGlow * 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });

  // ------------------------------------------------------------------
  // 4. Centralized Occupancy Grid (10x10 city blocks across ~1500m)
  //    Reserves all avenues, intersections, park canal & AEGIS SAFE-01
  // ------------------------------------------------------------------
  const cells: OccupancyCell[] = [];
  const cellMap = new Map<string, OccupancyCell>();
  const roadHalf = ROAD_WIDTH * 0.5;

  for (let bx = -CITY_HALF_CELLS; bx < CITY_HALF_CELLS; bx++) {
    for (let bz = -CITY_HALF_CELLS; bz < CITY_HALF_CELLS; bz++) {
      const minEdgeX = bx * CITY_CELL_SIZE;
      const maxEdgeX = (bx + 1) * CITY_CELL_SIZE;
      const minEdgeZ = bz * CITY_CELL_SIZE;
      const maxEdgeZ = (bz + 1) * CITY_CELL_SIZE;

      // Extra inner setback along x=0 Central Park Boulevard so park lanes stay wide open!
      const insetLeft = minEdgeX === 0 ? PARK_LANE_OFFSET + 12 : roadHalf + SIDEWALK_MARGIN;
      const insetRight = maxEdgeX === 0 ? PARK_LANE_OFFSET + 12 : roadHalf + SIDEWALK_MARGIN;
      const usableMinX = minEdgeX + insetLeft;
      const usableMaxX = maxEdgeX - insetRight;
      const usableMinZ = minEdgeZ + roadHalf + SIDEWALK_MARGIN;
      const usableMaxZ = maxEdgeZ - roadHalf - SIDEWALK_MARGIN;

      const isSafeHouseCell = bx === 0 && bz === 0;
      const isClubCell = bx === -1 && bz === 0;
      const cell: OccupancyCell = {
        bx,
        bz,
        centerX: (usableMinX + usableMaxX) * 0.5,
        centerZ: (usableMinZ + usableMaxZ) * 0.5,
        usableMinX,
        usableMaxX,
        usableMinZ,
        usableMaxZ,
        reserved: isSafeHouseCell || isClubCell,
        building: null,
      };
      cells.push(cell);
      cellMap.set(`${bx},${bz}`, cell);

      // Lay clean sidewalk apron matching this exact validated block!
      const blockW = usableMaxX - usableMinX + 6;
      const blockD = usableMaxZ - usableMinZ + 6;
      const padMesh = new THREE.Mesh(new THREE.BoxGeometry(blockW, 0.28, blockD), sidewalkMat);
      padMesh.position.set(cell.centerX, 0.14, cell.centerZ);
      padMesh.receiveShadow = true;
      root.add(padMesh);
    }
  }

  // Reserve AEGIS SAFE-01 exact footprint inside block (0, 0) so ZERO towers/bridges clip it!
  const safeHouseFootprint: PlacedFootprint = {
    bx: 0,
    bz: 0,
    cx: 88,
    cz: 83,
    w: 94,
    d: 72,
    minX: 40,
    maxX: 134,
    minZ: 48,
    maxZ: 118,
    maxY: 222,
    isSafeHouse: true,
  };
  footprints.push(safeHouseFootprint);
  const shCell = cellMap.get('0,0');
  if (shCell) shCell.building = safeHouseFootprint;

  // Reserve THE HANGAR CLUB footprint inside block (-1, 0) across the west avenue
  const clubFootprint: PlacedFootprint = {
    bx: -1,
    bz: 0,
    cx: -74,
    cz: 74,
    w: 62,
    d: 58,
    minX: -105,
    maxX: -43,
    minZ: 45,
    maxZ: 103,
    maxY: 36,
  };
  footprints.push(clubFootprint);
  const clubCell = cellMap.get('-1,0');
  if (clubCell) clubCell.building = clubFootprint;

  // Populate validated towers & rooftop landing pads across the 10x10 occupancy grid
  const spireMatrices: THREE.Matrix4[] = [];
  const xBraceMatrices: THREE.Matrix4[] = [];
  const goldTowerMatrices: THREE.Matrix4[] = [];
  const midRiseMatrices: THREE.Matrix4[] = [];
  const collarMatrices: THREE.Matrix4[] = [];
  const mastMatrices: THREE.Matrix4[] = [];
  const rooftopCapMatrices: THREE.Matrix4[] = [];

  const padSlots: { bx: number; bz: number; name: string }[] = [
    { bx: -1, bz: -2, name: 'Aegis North Pad' },
    { bx: 1, bz: -1, name: 'Solara Plaza' },
    { bx: -2, bz: 0, name: 'Westgate Spire' },
    { bx: 2, bz: 1, name: 'Harbor Overlook' },
    { bx: -1, bz: 2, name: 'Verdant Terrace' },
    { bx: 1, bz: 3, name: 'Southline Deck' },
    { bx: 3, bz: -3, name: 'Helios Tower' },
    { bx: -4, bz: 2, name: 'Strata Crown' },
    { bx: 3, bz: 3, name: 'Aurora Spire' },
    { bx: -3, bz: -4, name: 'Summit Deck' },
  ];
  const padMap = new Map<string, string>();
  padSlots.forEach((s) => padMap.set(`${s.bx},${s.bz}`, s.name));

  let padId = 0;
  const padTexMat = new THREE.MeshStandardMaterial({
    map: textures.landingPad,
    roughness: 0.52,
    metalness: 0.35,
  });

  for (const cell of cells) {
    if (cell.reserved) continue;

    const maxW = Math.max(24, cell.usableMaxX - cell.usableMinX - 8);
    const maxD = Math.max(24, cell.usableMaxZ - cell.usableMinZ - 8);
    const cx = cell.centerX + (rng() - 0.5) * 8;
    const cz = cell.centerZ + (rng() - 0.5) * 8;
    const padName = padMap.get(`${cell.bx},${cell.bz}`);

    if (padName) {
      const w = Math.min(maxW, 44 + rng() * 8);
      const d = Math.min(maxD, 44 + rng() * 8);
      const h = 38 + (padId % 4) * 20 + rng() * 12;

      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMats[0]);
      base.position.set(cx, h * 0.5, cz);
      base.castShadow = true;
      base.receiveShadow = true;
      root.add(base);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 3.5, 2.8, d + 3.5), darkTrimMat);
      plinth.position.set(cx, h + 1.4, cz);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 4.2, 0.55, d + 4.2), cyanGlowMat);
      rim.position.set(cx, h + 2.6, cz);
      const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.4, 24), padTexMat);
      padDisc.position.set(cx, h + 3.0, cz);
      padDisc.receiveShadow = true;
      root.add(plinth, rim, padDisc);

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 2.8, 6), darkTrimMat);
          post.position.set(cx + sx * (w * 0.45), h + 4.2, cz + sz * (d * 0.45));
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 8), amberGlowMat);
          bulb.position.set(cx + sx * (w * 0.45), h + 5.7, cz + sz * (d * 0.45));
          root.add(post, bulb);
        }
      }

      const fp: PlacedFootprint = {
        bx: cell.bx,
        bz: cell.bz,
        cx,
        cz,
        w: w + 3.5,
        d: d + 3.5,
        minX: cx - (w + 3.5) * 0.5,
        maxX: cx + (w + 3.5) * 0.5,
        minZ: cz - (d + 3.5) * 0.5,
        maxZ: cz + (d + 3.5) * 0.5,
        maxY: h + 3.2,
        isPad: true,
      };
      cell.building = fp;
      footprints.push(fp);
      minimapBuildings.push({ x: cx, z: cz, w: fp.w, d: fp.d });
      colliders.push({ minX: fp.minX, maxX: fp.maxX, minZ: fp.minZ, maxZ: fp.maxZ, maxY: fp.maxY });
      landingPads.push({
        id: padId++,
        name: padName,
        position: new THREE.Vector3(cx, h + 3.2, cz),
        radius: 19,
      });
      continue;
    }

    const distFromAve = Math.min(Math.abs(cell.bx + 0.5), Math.abs(cell.bz + 0.5));
    const roll = rng();

    let w = Math.min(maxW, 38 + rng() * 16);
    let d = Math.min(maxD, 38 + rng() * 16);
    let h = 68 + rng() * 75;
    let isCylinder = false;
    let cylR = 20;

    if (distFromAve < 2.2 && roll < 0.58) {
      // Hero X-Braced Supertall Tower
      w = Math.min(maxW, 42 + rng() * 16);
      d = Math.min(maxD, 42 + rng() * 16);
      h = 165 + rng() * 105;
      _dummy.position.set(cx, h * 0.5, cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(w, h, d);
      _dummy.updateMatrix();
      xBraceMatrices.push(_dummy.matrix.clone());

      _dummy.position.set(cx, h + 2.5, cz);
      _dummy.scale.set(w * 0.88, 5, d * 0.88);
      _dummy.updateMatrix();
      rooftopCapMatrices.push(_dummy.matrix.clone());

      _dummy.position.set(cx - w * 0.25, h + 22, cz);
      _dummy.scale.set(0.95, 42, 0.95);
      _dummy.updateMatrix();
      mastMatrices.push(_dummy.matrix.clone());
      _dummy.position.set(cx + w * 0.25, h + 16, cz);
      _dummy.scale.set(0.75, 28, 0.75);
      _dummy.updateMatrix();
      mastMatrices.push(_dummy.matrix.clone());
      h += 5;
    } else if (roll < 0.26) {
      // Observation Disc / Saucer Spire
      cylR = Math.min(maxW, maxD) * 0.24;
      h = 128 + rng() * 90;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(cylR * 0.85, cylR * 1.15, h, 14), towerMats[3]);
      shaft.position.set(cx, h * 0.5, cz);
      shaft.castShadow = true;
      const discY = h * (0.64 + rng() * 0.14);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(cylR * 1.85, cylR * 1.45, 13, 20), darkTrimMat);
      disc.position.set(cx, discY, cz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cylR * 1.76, 0.82, 8, 28), cyanGlowMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, discY + 1, cz);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 2.4, 38, 8), darkTrimMat);
      spire.position.set(cx, h + 19, cz);
      root.add(shaft, disc, ring, spire);
      isCylinder = true;
      cylR = cylR * 1.25;
      w = cylR * 2;
      d = cylR * 2;
      h += 6;
    } else if (roll < 0.55) {
      // Tapered Cylindrical Spire
      cylR = Math.min(maxW, maxD) * (0.28 + rng() * 0.1);
      h = 115 + rng() * 125;
      _dummy.position.set(cx, h * 0.5, cz);
      _dummy.rotation.set(0, rng() * Math.PI, 0);
      _dummy.scale.set(cylR, h, cylR);
      _dummy.updateMatrix();
      spireMatrices.push(_dummy.matrix.clone());

      _dummy.position.set(cx, h * 0.76, cz);
      _dummy.scale.set(cylR * 0.94, 2.4, cylR * 0.94);
      _dummy.updateMatrix();
      collarMatrices.push(_dummy.matrix.clone());

      _dummy.position.set(cx, h + 16, cz);
      _dummy.scale.set(0.68, 32, 0.68);
      _dummy.updateMatrix();
      mastMatrices.push(_dummy.matrix.clone());
      isCylinder = true;
      w = cylR * 2;
      d = cylR * 2;
      h += 4;
    } else if (roll < 0.8) {
      // Warm Golden Curtain Tower
      w = Math.min(maxW, 38 + rng() * 18);
      d = Math.min(maxD, 38 + rng() * 18);
      h = 96 + rng() * 110;
      _dummy.position.set(cx, h * 0.5, cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(w, h, d);
      _dummy.updateMatrix();
      goldTowerMatrices.push(_dummy.matrix.clone());

      _dummy.position.set(cx, h + 7, cz);
      _dummy.scale.set(w * 0.68, 14, d * 0.68);
      _dummy.updateMatrix();
      rooftopCapMatrices.push(_dummy.matrix.clone());
      h += 14;
    } else {
      // Stepped Mid-Rise Block
      w = Math.min(maxW, 40 + rng() * 18);
      d = Math.min(maxD, 40 + rng() * 18);
      h = 56 + rng() * 68;
      _dummy.position.set(cx, h * 0.5, cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(w, h, d);
      _dummy.updateMatrix();
      midRiseMatrices.push(_dummy.matrix.clone());
    }

    const fp: PlacedFootprint = {
      bx: cell.bx,
      bz: cell.bz,
      cx,
      cz,
      w,
      d,
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      maxY: h,
    };
    cell.building = fp;
    footprints.push(fp);
    minimapBuildings.push({ x: cx, z: cz, w, d });

    if (isCylinder) {
      colliders.push({
        minX: fp.minX,
        maxX: fp.maxX,
        minZ: fp.minZ,
        maxZ: fp.maxZ,
        maxY: fp.maxY,
        cx,
        cz,
        radius: cylR,
      });
    } else {
      colliders.push({
        minX: fp.minX,
        maxX: fp.maxX,
        minZ: fp.minZ,
        maxZ: fp.maxZ,
        maxY: fp.maxY,
      });
    }
  }

  // Outer silhouette horizon ring (960m..1520m) framing the massive city cleanly (kept OUT of the south desert corridor!)
  for (let i = 0; i < 84; i++) {
    const angle = (i / 84) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    const dist = 960 + rng() * 540;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    // Never place skyscrapers south of the city perimeter wall (desert approach zone!)
    if (cz > 720 || (cz > 580 && Math.abs(cx) < 280)) continue;
    const w = 48 + rng() * 44;
    const h = 95 + rng() * 215;
    _dummy.position.set(cx, h * 0.5, cz);
    _dummy.rotation.set(0, rng() * Math.PI, 0);
    _dummy.scale.set(w, h, w * (0.8 + rng() * 0.4));
    _dummy.updateMatrix();
    if (i % 3 === 0) spireMatrices.push(_dummy.matrix.clone());
    else if (i % 3 === 1) goldTowerMatrices.push(_dummy.matrix.clone());
    else midRiseMatrices.push(_dummy.matrix.clone());
  }

  const addInstanced = (
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    castShadow = false
  ) => {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    root.add(inst);
  };

  addInstanced(new THREE.CylinderGeometry(0.68, 1, 1, 12), towerMats[3], spireMatrices, false);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), towerMats[1], xBraceMatrices, true);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), towerMats[2], goldTowerMatrices, false);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), towerMats[0], midRiseMatrices, false);
  addInstanced(new THREE.CylinderGeometry(1.06, 1.06, 1, 16), cyanGlowMat, collarMatrices, false);
  addInstanced(new THREE.CylinderGeometry(0.28, 1, 1, 6), darkTrimMat, mastMatrices, false);
  addInstanced(new THREE.BoxGeometry(1, 1, 1), darkTrimMat, rooftopCapMatrices, false);
  addInstanced(new THREE.CylinderGeometry(0.18, 0.24, 9.5, 6), lampPostMat, lampPostMatrices, false);
  addInstanced(new THREE.BoxGeometry(1.25, 0.22, 0.5), lampBulbMat, lampBulbMatrices, false);

  // ------------------------------------------------------------------
  // 5. Lush Ground-Level Tree Canopy (strictly inside park & block setbacks!)
  // ------------------------------------------------------------------
  const treeCount = 320;
  const canopyGeom = new THREE.IcosahedronGeometry(1, 1);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });
  const canopyInst = new THREE.InstancedMesh(canopyGeom, canopyMat, treeCount);
  const greenPalette = [0x2d6a4f, 0x40916c, 0x52b788, 0x3b7a57, 0x67a34d];
  const colorTmp = new THREE.Color();

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < treeCount && attempts < treeCount * 6) {
    attempts++;
    const inPark = placedTrees < 200;
    let tx = 0;
    let tz = 0;
    if (inPark) {
      tx = (rng() > 0.5 ? 1 : -1) * (7.2 + rng() * 3.8);
      tz = (rng() - 0.5) * 1420;
      // Keep cross-avenue intersections clear of trees!
      let inIntersection = false;
      for (const rz of roadCoords) {
        if (Math.abs(tz - rz) < ROAD_WIDTH * 0.6) {
          inIntersection = true;
          break;
        }
      }
      if (inIntersection) continue;
    } else {
      const cell = cells[Math.floor(rng() * cells.length)];
      if (cell.reserved || !cell.building) continue;
      // Place along outer landscaped corners of block sidewalks clear of road & tower!
      const sideX = rng() > 0.5 ? 1 : -1;
      const sideZ = rng() > 0.5 ? 1 : -1;
      tx = cell.centerX + sideX * ((cell.usableMaxX - cell.usableMinX) * 0.44);
      tz = cell.centerZ + sideZ * ((cell.usableMaxZ - cell.usableMinZ) * 0.44);
      if (hitsAnyFootprint(footprints, tx - 3, tx + 3, tz - 3, tz + 3, 0, 12, 1.0)) continue;
    }

    const rad = 3.8 + rng() * 3.6;
    const hScale = 0.68 + rng() * 0.35;
    _dummy.position.set(tx, rad * hScale * 0.8 + 2.2, tz);
    _dummy.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    _dummy.scale.set(rad, rad * hScale, rad * (0.85 + rng() * 0.25));
    _dummy.updateMatrix();
    canopyInst.setMatrixAt(placedTrees, _dummy.matrix);
    colorTmp.setHex(greenPalette[Math.floor(rng() * greenPalette.length)]);
    canopyInst.setColorAt(placedTrees, colorTmp);
    placedTrees++;
  }
  canopyInst.count = placedTrees;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  canopyInst.computeBoundingSphere();
  root.add(canopyInst);

  // ------------------------------------------------------------------
  // 6. Validated Elevated Sky-Highways (Routed strictly over road corridors!)
  //    Clearance tiers: y = 32m (inner loop), y = 64m (outer loop) — 32m separation!
  // ------------------------------------------------------------------
  const highwayMat = new THREE.MeshStandardMaterial({
    map: textures.highwayMap,
    emissive: 0xffffff,
    emissiveMap: textures.highwayEmissive,
    emissiveIntensity: cfg.highwayGlow,
    roughness: 0.48,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x263244,
    roughness: 0.55,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });

  // Inner grand loop strictly following ±148 avenue corridors (zero building clipping!)
  const loopCurve1 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-148, 32, -148),
      new THREE.Vector3(0, 34, -148),
      new THREE.Vector3(148, 32, -148),
      new THREE.Vector3(148, 34, 0),
      new THREE.Vector3(148, 32, 148),
      new THREE.Vector3(0, 34, 148),
      new THREE.Vector3(-148, 32, 148),
      new THREE.Vector3(-148, 34, 0),
    ],
    true,
    'catmullrom',
    0.25
  );

  // Outer elevated viaduct strictly following ±296 / ±444 avenue corridors (tier 64m!)
  const loopCurve2 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-296, 64, -296),
      new THREE.Vector3(0, 66, -296),
      new THREE.Vector3(296, 64, -296),
      new THREE.Vector3(296, 66, 0),
      new THREE.Vector3(296, 64, 296),
      new THREE.Vector3(0, 66, 296),
      new THREE.Vector3(-296, 64, 296),
      new THREE.Vector3(-296, 66, 0),
    ],
    true,
    'catmullrom',
    0.22
  );

  root.add(
    buildValidatedHighwayRibbon(
      loopCurve1,
      15,
      128,
      true,
      highwayMat,
      amberGlowMat,
      cyanGlowMat,
      pillarMat,
      footprints,
      colliders,
      minimapBuildings
    )
  );
  root.add(
    buildValidatedHighwayRibbon(
      loopCurve2,
      14,
      160,
      true,
      highwayMat,
      cyanGlowMat,
      amberGlowMat,
      pillarMat,
      footprints,
      colliders,
      minimapBuildings
    )
  );

  // High-altitude open-sky express lanes (pure flying traffic contrails above major corridors)
  const skyLaneCurves = [
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-16, 118, 760),
        new THREE.Vector3(-16, 126, 260),
        new THREE.Vector3(-18, 134, -260),
        new THREE.Vector3(-16, 122, -760),
      ],
      false
    ),
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(16, 148, -760),
        new THREE.Vector3(16, 156, -260),
        new THREE.Vector3(18, 148, 260),
        new THREE.Vector3(16, 140, 760),
      ],
      false
    ),
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-760, 108, -148),
        new THREE.Vector3(-260, 118, -148),
        new THREE.Vector3(260, 122, -148),
        new THREE.Vector3(760, 112, -148),
      ],
      false
    ),
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(760, 166, 296),
        new THREE.Vector3(260, 174, 296),
        new THREE.Vector3(-260, 164, 296),
        new THREE.Vector3(-760, 158, 296),
      ],
      false
    ),
  ];

  // ------------------------------------------------------------------
  // 7. Validated Glass Sky-Bridges (Zero Clipping!)
  //    Span strictly flush between adjacent verified tall anchor cells
  //    at explicit clearance tiers: 72m, 108m, 144m (36m spacing!).
  // ------------------------------------------------------------------
  const bridgeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.36,
  });
  const bridgeTiers = [72, 108, 144];
  let bridgesPlaced = 0;

  const tryPlaceBridge = (cellA: OccupancyCell | undefined, cellB: OccupancyCell | undefined, tierIdx: number) => {
    if (!cellA || !cellB || !cellA.building || !cellB.building) return;
    if (cellA.reserved || cellB.reserved || cellA.building.isPad || cellB.building.isPad) return;
    if (bridgesPlaced >= 12) return;

    const a = cellA.building;
    const b = cellB.building;
    const bh = bridgeTiers[tierIdx % bridgeTiers.length];
    if (a.maxY < bh + 12 || b.maxY < bh + 12) return;

    const alongX = cellA.bz === cellB.bz;
    const bridgeThick = 10.5;
    let cx = 0;
    let cz = 0;
    let spanW = 0;
    let spanD = 0;

    if (alongX) {
      const left = a.cx < b.cx ? a : b;
      const right = a.cx < b.cx ? b : a;
      const startX = left.maxX;
      const endX = right.minX;
      if (endX - startX < 18 || endX - startX > 140) return;
      spanW = endX - startX + 2.0;
      spanD = bridgeThick;
      cx = (startX + endX) * 0.5;
      cz = (left.cz + right.cz) * 0.5;
    } else {
      const north = a.cz < b.cz ? a : b;
      const south = a.cz < b.cz ? b : a;
      const startZ = north.maxZ;
      const endZ = south.minZ;
      if (endZ - startZ < 18 || endZ - startZ > 140) return;
      spanW = bridgeThick;
      spanD = endZ - startZ + 2.0;
      cx = (north.cx + south.cx) * 0.5;
      cz = (startZ + endZ) * 0.5;
    }

    // Strict overlap check against ALL other buildings (including AEGIS SAFE-01!)
    if (
      hitsAnyFootprint(
        footprints,
        cx - spanW * 0.5,
        cx + spanW * 0.5,
        cz - spanD * 0.5,
        cz + spanD * 0.5,
        bh - 3.5,
        bh + 5.5,
        3.0,
        a,
        b
      )
    ) {
      return;
    }

    const span = new THREE.Mesh(new THREE.BoxGeometry(spanW, 3.8, spanD), darkTrimMat);
    span.position.set(cx, bh, cz);
    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(Math.max(1, spanW - 0.6), 2.4, Math.max(1, spanD - 0.6)), bridgeGlassMat);
    glassBand.position.set(cx, bh + 2.9, cz);
    const rail1 = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? spanW : 0.6, 0.55, alongX ? 0.6 : spanD),
      cyanGlowMat
    );
    rail1.position.set(cx + (alongX ? 0 : spanW * 0.5 - 0.3), bh - 2.0, cz + (alongX ? spanD * 0.5 - 0.3 : 0));
    const rail2 = rail1.clone();
    rail2.material = amberGlowMat;
    if (alongX) rail2.position.z = cz - (spanD * 0.5 - 0.3);
    else rail2.position.x = cx - (spanW * 0.5 - 0.3);

    root.add(span, glassBand, rail1, rail2);
    colliders.push({
      minX: cx - spanW * 0.5,
      maxX: cx + spanW * 0.5,
      minZ: cz - spanD * 0.5,
      maxZ: cz + spanD * 0.5,
      minY: bh - 2.4,
      maxY: bh + 4.4,
    });
    minimapBuildings.push({ x: cx, z: cz, w: spanW, d: spanD, isBridge: true });
    bridgesPlaced++;
  };

  for (let bz = -3; bz <= 2; bz++) {
    // Bridges spanning cleanly across Central Park Boulevard & flanking core blocks
    tryPlaceBridge(cellMap.get(`-1,${bz}`), cellMap.get(`0,${bz}`), Math.abs(bz));
    tryPlaceBridge(cellMap.get(`1,${bz}`), cellMap.get(`2,${bz}`), Math.abs(bz) + 1);
    tryPlaceBridge(cellMap.get(`-2,${bz}`), cellMap.get(`-1,${bz}`), Math.abs(bz) + 2);
    tryPlaceBridge(cellMap.get(`-2,${bz}`), cellMap.get(`-2,${bz + 1}`), Math.abs(bz) + 1);
  }

  // ------------------------------------------------------------------
  // 8. Validated Glowing Billboards & Holographic Sky Globe
  // ------------------------------------------------------------------
  const billboardMats = textures.billboards.map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: cfg.billboardIntensity,
        roughness: 0.2,
        metalness: 0.1,
        side: THREE.DoubleSide,
      })
  );

  const billboardSpecs: { x: number; y: number; z: number; ry: number; w: number; h: number }[] = [
    { x: 0, y: 92, z: -222, ry: 0, w: 36, h: 18 },
    { x: 0, y: 84, z: 222, ry: 0, w: 36, h: 18 },
    { x: -148, y: 88, z: -222, ry: Math.PI * 0.5, w: 36, h: 18 },
    { x: 148, y: 96, z: -222, ry: -Math.PI * 0.5, w: 36, h: 18 },
    { x: -148, y: 92, z: 222, ry: Math.PI * 0.5, w: 34, h: 17 },
    { x: 296, y: 102, z: -74, ry: -Math.PI * 0.5, w: 38, h: 19 },
    { x: -296, y: 96, z: 74, ry: Math.PI * 0.5, w: 38, h: 19 },
    { x: -74, y: 86, z: -296, ry: 0, w: 34, h: 17 },
    { x: 74, y: 108, z: -296, ry: 0, w: 36, h: 18 },
    { x: 296, y: 90, z: 222, ry: -Math.PI * 0.5, w: 34, h: 17 },
    { x: -296, y: 84, z: -222, ry: Math.PI * 0.5, w: 34, h: 17 },
    { x: 0, y: 112, z: -444, ry: 0, w: 40, h: 20 },
  ];

  billboardSpecs.forEach((b, i) => {
    const rad = b.w * 0.55;
    if (hitsAnyFootprint(footprints, b.x - rad, b.x + rad, b.z - rad, b.z + rad, b.y - b.h, b.y + b.h, 2.0)) {
      return;
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.4, b.h + 1.4, 1.2), darkTrimMat);
    frame.position.set(b.x, b.y, b.z);
    frame.rotation.y = b.ry;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), billboardMats[i % billboardMats.length]);
    screen.position.set(0, 0, 0.72);
    const backScreen = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), billboardMats[(i + 2) % billboardMats.length]);
    backScreen.position.set(0, 0, -0.72);
    backScreen.rotation.y = Math.PI;
    frame.add(screen, backScreen);
    root.add(frame);

    colliders.push({
      minX: b.x - rad,
      maxX: b.x + rad,
      minZ: b.z - rad,
      maxZ: b.z + rad,
      minY: b.y - b.h * 0.5 - 0.8,
      maxY: b.y + b.h * 0.5 + 0.8,
      obb: {
        cx: b.x,
        cy: b.y,
        cz: b.z,
        hx: b.w * 0.5 + 0.8,
        hy: b.h * 0.5 + 0.8,
        hz: 1.0,
        cos: Math.cos(b.ry),
        sin: Math.sin(b.ry),
      },
    });
  });

  // Iconic rotating Holographic Cyan Sky Globe centered over the north avenue plaza
  const holoGlobeGroup = new THREE.Group();
  holoGlobeGroup.position.set(0, 128, -296);
  const holoWire = new THREE.Mesh(
    new THREE.SphereGeometry(28, 18, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.52 })
  );
  const holoCore = new THREE.Mesh(
    new THREE.SphereGeometry(16, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.2 })
  );
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(36, 0.85, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 })
  );
  holoRing.rotation.x = Math.PI * 0.36;
  holoGlobeGroup.add(holoWire, holoCore, holoRing);
  root.add(holoGlobeGroup);

  // ------------------------------------------------------------------
  // 9. Street-Level Hover Traffic (64 Instanced Wheel-Free Vehicles on Road Grid!)
  //    3 streamlined archetypes + ground-effect bob + turn banking + lane headway
  // ------------------------------------------------------------------
  const groundAssets = createHoverTrafficSharedAssets();
  const groundCars: GroundCar[] = [];
  const lanePosFor = (axis: 'x' | 'z', roadIdx: number, dir: 1 | -1): number => {
    const base = roadCoords[roadIdx];
    if (axis === 'z' && base === 0) {
      // One-way lanes flanking Central Park Canal: +Z southbound on West (-19), -Z northbound on East (+19)
      return dir > 0 ? -PARK_LANE_OFFSET : PARK_LANE_OFFSET;
    }
    // Right-hand driving lanes on standard 34m avenues
    if (axis === 'x') return base + (dir > 0 ? STD_LANE_OFFSET : -STD_LANE_OFFSET);
    return base + (dir > 0 ? -STD_LANE_OFFSET : STD_LANE_OFFSET);
  };
  const straightYawFor = (axis: 'x' | 'z', dir: 1 | -1): number =>
    axis === 'x' ? (dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) : dir > 0 ? Math.PI : 0;

  const activeRoadIndices = [1, 2, 3, 4, 5, 6, 7, 8, 9]; // [-592..+592] strictly on road lanes, clear of SAFE-01
  const totalGroundCars = 112;
  const archetypeCounts: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < totalGroundCars; i++) {
    const archetype = (i % 3) as 0 | 1 | 2;
    const instanceIdx = archetypeCounts[archetype]++;
    const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
    const dir: 1 | -1 = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
    const roadIdx = activeRoadIndices[i % activeRoadIndices.length];
    const laneCoord = lanePosFor(axis, roadIdx, dir);
    const along = -560 + ((i * 127) % 1120);
    // Center height yields ~0.64m–0.94m clear ground-effect gap for enlarged 1.42x hovercars
    const baseHoverY = 0.94 + rng() * 0.3;
    const phase = rng() * Math.PI * 2;
    const yaw = straightYawFor(axis, dir);
    const initSpeed = 19 + rng() * 6;

    const pos = new THREE.Vector3(
      axis === 'x' ? along : laneCoord,
      baseHoverY,
      axis === 'z' ? along : laneCoord
    );

    groundCars.push({
      archetype,
      instanceIdx,
      axis,
      dir,
      roadIdx,
      pos,
      baseHoverY,
      phase,
      yaw,
      roll: 0,
      pitch: 0,
      speed: initSpeed,
      prevSpeed: initSpeed,
      baseSpeed: 19 + rng() * 7,
      turning: false,
      turnT: 0,
      turnDuration: 1.5,
      turnP0: new THREE.Vector3(),
      turnP1: new THREE.Vector3(),
      turnP2: new THREE.Vector3(),
      nextAxis: axis,
      nextDir: dir,
      nextRoadIdx: roadIdx,
      lastCrossKey: '',
    });
  }

  const makeInst = (geom: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh => {
    const inst = new THREE.InstancedMesh(geom, mat, count);
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(inst);
    return inst;
  };

  const hoverBatches: HoverTrafficBatch[] = groundAssets.archetypes.map((arch, idx) => {
    const count = archetypeCounts[idx];
    const batch: HoverTrafficBatch = {
      hull: makeInst(arch.hull, groundAssets.hullMat, count),
      canopy: makeInst(arch.canopy, groundAssets.canopyMat, count),
      pods: makeInst(arch.pod, groundAssets.podMat, count * 2),
      underglow: makeInst(
        arch.underglow,
        arch.isTaxi ? groundAssets.amberGlowMat : groundAssets.cyanGlowMat,
        count
      ),
      headlight: makeInst(arch.headlight, groundAssets.headMat, count),
      taillight: makeInst(arch.taillight, groundAssets.tailMat, count),
      beacon: arch.beacon ? makeInst(arch.beacon, groundAssets.beaconMat, count) : undefined,
      podLeftMat: arch.podLeftMat,
      podRightMat: arch.podRightMat,
    };
    const palette = arch.isTaxi ? groundAssets.taxiPaints : groundAssets.commuterPaints;
    for (let k = 0; k < count; k++) {
      _instColor.setHex(palette[(k + idx * 2) % palette.length]);
      batch.hull.setColorAt(k, _instColor);
    }
    if (batch.hull.instanceColor) {
      batch.hull.instanceColor.needsUpdate = true;
    }
    return batch;
  });

  const writeGroundCarInstance = (c: GroundCar) => {
    const batch = hoverBatches[c.archetype];
    const idx = c.instanceIdx;
    _instDummy.position.set(c.pos.x, c.pos.y, c.pos.z);
    _instDummy.rotation.set(c.pitch, c.yaw, c.roll);
    _instDummy.scale.set(1.42, 1.38, 1.42);
    _instDummy.updateMatrix();
    _instCarMat.copy(_instDummy.matrix);

    batch.hull.setMatrixAt(idx, _instCarMat);
    batch.canopy.setMatrixAt(idx, _instCarMat);
    batch.underglow.setMatrixAt(idx, _instCarMat);
    batch.headlight.setMatrixAt(idx, _instCarMat);
    batch.taillight.setMatrixAt(idx, _instCarMat);
    if (batch.beacon) {
      batch.beacon.setMatrixAt(idx, _instCarMat);
    }

    _instPartMat.multiplyMatrices(_instCarMat, batch.podLeftMat);
    batch.pods.setMatrixAt(idx * 2, _instPartMat);
    _instPartMat.multiplyMatrices(_instCarMat, batch.podRightMat);
    batch.pods.setMatrixAt(idx * 2 + 1, _instPartMat);
  };

  const flushHoverBatches = () => {
    for (let b = 0; b < hoverBatches.length; b++) {
      const batch = hoverBatches[b];
      batch.hull.instanceMatrix.needsUpdate = true;
      batch.canopy.instanceMatrix.needsUpdate = true;
      batch.pods.instanceMatrix.needsUpdate = true;
      batch.underglow.instanceMatrix.needsUpdate = true;
      batch.headlight.instanceMatrix.needsUpdate = true;
      batch.taillight.instanceMatrix.needsUpdate = true;
      if (batch.beacon) batch.beacon.instanceMatrix.needsUpdate = true;
    }
  };

  for (let i = 0; i < groundCars.length; i++) {
    writeGroundCarInstance(groundCars[i]);
  }
  flushHoverBatches();

  const updateGroundTraffic = (dt: number, elapsed: number) => {
    const minLimit = roadCoords[1] - 40;
    const maxLimit = roadCoords[roadCoords.length - 2] + 40;
    const safeClear = 13.0; // Intersection clearance radius for smooth curb-free turns

    for (let i = 0; i < groundCars.length; i++) {
      const c = groundCars[i];
      const hoverY = Math.max(0.58, c.baseHoverY + Math.sin(elapsed * 2.4 + c.phase) * 0.08);
      c.prevSpeed = c.speed;

      if (c.turning) {
        c.turnT += dt / c.turnDuration;
        if (c.turnT >= 1) {
          c.turning = false;
          c.axis = c.nextAxis;
          c.dir = c.nextDir;
          c.roadIdx = c.nextRoadIdx;
          c.pos.set(c.turnP2.x, hoverY, c.turnP2.z);
          c.yaw = straightYawFor(c.axis, c.dir);
          c.roll = THREE.MathUtils.damp(c.roll, 0, 5.5, dt);
          c.pitch = THREE.MathUtils.damp(c.pitch, 0, 5.0, dt);
          writeGroundCarInstance(c);
          continue;
        }
        const t = c.turnT;
        const inv = 1 - t;
        _turnTmp
          .set(0, 0, 0)
          .addScaledVector(c.turnP0, inv * inv)
          .addScaledVector(c.turnP1, 2 * inv * t)
          .addScaledVector(c.turnP2, t * t);
        _turnTan
          .set(0, 0, 0)
          .addScaledVector(c.turnP1, 2 * inv)
          .addScaledVector(c.turnP0, -2 * inv)
          .addScaledVector(c.turnP2, 2 * t)
          .addScaledVector(c.turnP1, -2 * t);
        c.pos.set(_turnTmp.x, hoverY, _turnTmp.z);
        if (_turnTan.lengthSq() > 1e-4) {
          const targetYaw = Math.atan2(-_turnTan.x, -_turnTan.z);
          const dyaw = Math.atan2(Math.sin(targetYaw - c.yaw), Math.cos(targetYaw - c.yaw));
          const yawRate = dt > 1e-4 ? dyaw / dt : 0;
          c.yaw = targetYaw;
          const targetRoll = THREE.MathUtils.clamp(yawRate * 0.22, -0.17, 0.17);
          c.roll = THREE.MathUtils.damp(c.roll, targetRoll, 7.5, dt);
        }
        c.pitch = THREE.MathUtils.damp(c.pitch, -0.015, 4.5, dt);
        writeGroundCarInstance(c);
        continue;
      }

      // Headway / queueing check so hover-cars never stack inside one another
      let blocked = false;
      const fx = c.axis === 'x' ? c.dir : 0;
      const fz = c.axis === 'z' ? c.dir : 0;
      for (let j = 0; j < groundCars.length; j++) {
        if (i === j) continue;
        const other = groundCars[j];
        const dx = other.pos.x - c.pos.x;
        const dz = other.pos.z - c.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead > 0 && ahead < 16.5) {
          const lateral = Math.abs(dx * fz - dz * fx);
          if (lateral < 4.2) {
            blocked = true;
            break;
          }
        }
      }

      const targetSpeed = blocked ? 0 : c.baseSpeed;
      c.speed = THREE.MathUtils.damp(c.speed, targetSpeed, blocked ? 6.5 : 3.2, dt);

      const moveDist = c.speed * dt;
      c.pos.x += fx * moveDist;
      c.pos.z += fz * moveDist;
      c.pos.y = hoverY;

      // Wrap seamlessly at outer boulevard bounds
      if (c.pos.x > maxLimit) {
        c.pos.x = minLimit;
        c.lastCrossKey = '';
      } else if (c.pos.x < minLimit) {
        c.pos.x = maxLimit;
        c.lastCrossKey = '';
      }
      if (c.pos.z > maxLimit) {
        c.pos.z = minLimit;
        c.lastCrossKey = '';
      } else if (c.pos.z < minLimit) {
        c.pos.z = maxLimit;
        c.lastCrossKey = '';
      }

      // Smoothly consider turning left/right onto a cross avenue upon entering an intersection
      const alongCoord = c.axis === 'x' ? c.pos.x : c.pos.z;
      for (let rIdx = 1; rIdx < roadCoords.length - 1; rIdx++) {
        const crossVal = roadCoords[rIdx];
        const dist = (crossVal - alongCoord) * c.dir;
        if (dist > safeClear - 2.0 && dist < safeClear + 2.0) {
          const key = `${rIdx}:${c.axis}:${c.dir}`;
          if (c.lastCrossKey === key) break;
          c.lastCrossKey = key;

          // 35% chance to turn smoothly at an intersection (stays strictly inside road asphalt)
          if (rng() < 0.35 && !blocked) {
            const nextAxis: 'x' | 'z' = c.axis === 'x' ? 'z' : 'x';
            const nextDir: 1 | -1 = rng() > 0.5 ? 1 : -1;
            const nextLane = lanePosFor(nextAxis, rIdx, nextDir);

            c.turnP0.set(c.pos.x, c.baseHoverY, c.pos.z);
            c.turnP1.set(
              c.axis === 'x' ? nextLane : c.pos.x,
              c.baseHoverY,
              c.axis === 'z' ? nextLane : c.pos.z
            );
            const exitOffset = nextDir * (safeClear + 6);
            c.turnP2.set(
              nextAxis === 'x' ? crossVal + exitOffset : nextLane,
              c.baseHoverY,
              nextAxis === 'z' ? crossVal + exitOffset : nextLane
            );
            const arcDist = c.turnP0.distanceTo(c.turnP1) + c.turnP1.distanceTo(c.turnP2);
            c.turnDuration = Math.max(0.95, arcDist / Math.max(10, c.baseSpeed * 0.78));
            c.turnT = 0;
            c.nextAxis = nextAxis;
            c.nextDir = nextDir;
            c.nextRoadIdx = rIdx;
            c.turning = true;
          }
          break;
        }
      }

      const accel = (c.speed - c.prevSpeed) / Math.max(dt, 0.016);
      const targetPitch = THREE.MathUtils.clamp(-accel * 0.0022, -0.04, 0.03);
      c.yaw = straightYawFor(c.axis, c.dir);
      c.roll = THREE.MathUtils.damp(c.roll, 0, 5.5, dt);
      c.pitch = THREE.MathUtils.damp(c.pitch, targetPitch, 4.5, dt);
      writeGroundCarInstance(c);
    }

    flushHoverBatches();
  };

  // ------------------------------------------------------------------
  // 10. AI Hovercar Flying Traffic + Dynamic Flowing Contrail Ribbons
  // ------------------------------------------------------------------
  const traffic: TrafficAgent[] = [];
  const carHullMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.22, metalness: 0.88 });
  const carCanopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.95 });
  const cyanTrailMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const amberTrailMat = new THREE.MeshBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const redTrailMat = new THREE.MeshBasicMaterial({
    color: 0xfb7185,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const allTrafficCurves: { curve: THREE.CatmullRomCurve3; count: number; isSky: boolean; dir: 1 | -1 }[] = [
    { curve: loopCurve1, count: 18, isSky: false, dir: 1 },
    { curve: loopCurve2, count: 18, isSky: false, dir: -1 },
    { curve: skyLaneCurves[0], count: 7, isSky: true, dir: 1 },
    { curve: skyLaneCurves[1], count: 7, isSky: true, dir: 1 },
    { curve: skyLaneCurves[2], count: 7, isSky: true, dir: 1 },
    { curve: skyLaneCurves[3], count: 7, isSky: true, dir: 1 },
  ];

  const trailSegments = 12;
  allTrafficCurves.forEach((lane, laneIdx) => {
    for (let i = 0; i < lane.count; i++) {
      const isTaxi = !lane.isSky && (laneIdx + i) % 4 === 1;
      const isCyan = (laneIdx + i) % 3 !== 2;
      const isRed = (laneIdx + i) % 5 === 0 && !lane.isSky && !isTaxi;
      const trimMat = isTaxi ? amberGlowMat : isRed ? redTrailMat : isCyan ? cyanGlowMat : amberGlowMat;
      const trailMat = isTaxi ? amberTrailMat : isRed ? redTrailMat : isCyan ? cyanTrailMat : amberTrailMat;

      const mesh = isTaxi
        ? buildAeroTaxiMesh()
        : buildTrafficCar(carHullMat, carCanopyMat, trimMat, isCyan ? cyanGlowMat : amberGlowMat);
      mesh.scale.setScalar(lane.isSky ? 1.65 : isTaxi ? 1.48 : 1.42);
      root.add(mesh);

      const trailPositions = new Float32Array((trailSegments + 1) * 2 * 3);
      const trailIndices: number[] = [];
      for (let s = 0; s < trailSegments; s++) {
        const a = s * 2;
        trailIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const trailGeom = new THREE.BufferGeometry();
      trailGeom.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      trailGeom.setIndex(trailIndices);
      const trailLine = new THREE.Mesh(trailGeom, trailMat);
      trailLine.frustumCulled = false;
      root.add(trailLine);

      const startT = (i / lane.count + rng() * 0.04) % 1;
      const startPt = lane.curve.getPointAt(startT);
      const history: THREE.Vector3[] = [];
      for (let s = 0; s <= trailSegments; s++) {
        history.push(startPt.clone());
      }

      traffic.push({
        curve: lane.curve,
        t: startT,
        speed: ((lane.isSky ? 0.042 + rng() * 0.024 : 0.024 + rng() * 0.015) + 5 / Math.max(200, lane.curve.getLength())) * lane.dir,
        lateralOffset: lane.isSky ? (rng() - 0.5) * 18 : (rng() > 0.5 ? 3.8 : -3.8),
        altitudeOffset: lane.isSky ? (rng() - 0.5) * 16 : 2.6 + rng() * 0.8,
        mesh,
        trailPositions,
        trailLine,
        trailGeom,
        history,
        isTaxi,
      });
    }
  });

  // ------------------------------------------------------------------
  // 11. Checkpoint Dash Routes & Free-Roam Energy Shards (2x Scaled Corridors!)
  // ------------------------------------------------------------------
  const checkpointRoutes: THREE.Vector3[][] = [
    [
      new THREE.Vector3(0, 50, 296),
      new THREE.Vector3(0, 62, 74),
      new THREE.Vector3(0, 88, -148),
      new THREE.Vector3(0, 108, -370),
      new THREE.Vector3(296, 94, -370),
    ],
    [
      new THREE.Vector3(0, 54, -148),
      new THREE.Vector3(148, 72, -148),
      new THREE.Vector3(148, 86, 148),
      new THREE.Vector3(0, 68, 296),
      new THREE.Vector3(-148, 76, 148),
    ],
    [
      new THREE.Vector3(0, 134, 0),
      new THREE.Vector3(0, 144, -296),
      new THREE.Vector3(-296, 114, -296),
      new THREE.Vector3(-296, 92, 148),
      new THREE.Vector3(0, 84, 296),
    ],
  ];

  const shardPositions: THREE.Vector3[] = [
    new THREE.Vector3(0, 28, 148),
    new THREE.Vector3(0, 56, 0),
    new THREE.Vector3(0, 96, -148),
    new THREE.Vector3(0, 166, -296), // Perched right above the Holo Globe!
    new THREE.Vector3(0, 128, -518),
    new THREE.Vector3(-148, 78, -296),
    new THREE.Vector3(296, 84, -148),
    new THREE.Vector3(-296, 76, 148),
    new THREE.Vector3(148, 88, 296),
    new THREE.Vector3(-444, 96, 0),
    new THREE.Vector3(444, 88, -296),
    new THREE.Vector3(0, 42, 444),
  ];

  // ------------------------------------------------------------------
  // 12. Soft Volumetric Cloud Deck (228m–274m), Stars & Rain Streaks
  // ------------------------------------------------------------------
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloudPuff,
    color: cfg.cloudColor,
    transparent: true,
    opacity: cfg.cloudOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cloudPlanes: { mesh: THREE.Mesh; speed: number }[] = [];
  const cloudGeom = new THREE.PlaneGeometry(420, 420);
  cloudGeom.rotateX(-Math.PI * 0.5);
  for (let i = 0; i < 44; i++) {
    const cm = new THREE.Mesh(cloudGeom, cloudMat);
    const angle = (i / 44) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const rad = i < 16 ? rng() * 640 : 480 + rng() * 940;
    cm.position.set(Math.cos(angle) * rad, 228 + rng() * 46, Math.sin(angle) * rad);
    const sc = 0.85 + rng() * 1.15;
    cm.scale.set(sc, 1, sc * (0.8 + rng() * 0.4));
    cm.rotation.y = rng() * Math.PI;
    cloudGroup.add(cm);
    cloudPlanes.push({ mesh: cm, speed: 4.5 + rng() * 6.0 });
  }
  root.add(cloudGroup);

  const starCount = 620;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = rng() * Math.PI * 0.44;
    const r = 2000;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r + 180;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 4.0,
    transparent: true,
    opacity: initialTod === 'day' ? 0.0 : 0.72,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeom, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  const rainCount = 420;
  const rainOffsets = new Float32Array(rainCount * 3);
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (rng() - 0.5) * 90;
    const ry = rng() * 58;
    const rz = (rng() - 0.5) * 90;
    rainOffsets[i * 3] = rx;
    rainOffsets[i * 3 + 1] = ry;
    rainOffsets[i * 3 + 2] = rz;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.22;
    rainPositions[i * 6 + 4] = ry - 2.6;
    rainPositions[i * 6 + 5] = rz;
  }
  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbe5ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeom, rainMat);
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  scene.add(root);

  const applyLighting = (tod: TimeOfDay) => {
    const c = LIGHTING_CONFIGS[tod];
    skyUniforms.uTopColor.value.setHex(c.skyTop);
    skyUniforms.uMidColor.value.setHex(c.skyMid);
    skyUniforms.uHorizonColor.value.setHex(c.skyHorizon);
    skyUniforms.uSunColor.value.setHex(c.sunColor);
    skyUniforms.uSunGlow.value.setHex(c.sunGlow);
    skyUniforms.uSunDir.value.set(...c.sunDir).normalize();
    skyUniforms.uCloudColor.value.setHex(c.cloudColor);
    skyUniforms.uCloudOpacity.value = c.cloudOpacity;

    groundMat.color.setHex(c.groundColor);
    parkMat.color.setHex(c.parkColor);
    highwayMat.emissiveIntensity = c.highwayGlow;
    cyanGlowMat.emissiveIntensity = c.highwayGlow;
    amberGlowMat.emissiveIntensity = c.highwayGlow * 0.9;
    towerMats.forEach((m) => (m.emissiveIntensity = c.windowEmissive));
    billboardMats.forEach((m) => (m.emissiveIntensity = c.billboardIntensity));

    const trailOpacity = tod === 'day' ? 0.3 : 0.62;
    cyanTrailMat.opacity = trailOpacity;
    amberTrailMat.opacity = trailOpacity * 0.92;
    redTrailMat.opacity = trailOpacity * 0.92;
    cloudMat.color.setHex(c.cloudColor);
    cloudMat.opacity = Math.min(0.68, c.cloudOpacity + 0.12);
    starMat.opacity = tod === 'day' ? 0.0 : tod === 'sunset' ? 0.42 : 0.78;
  };

  const applyDynamicLighting = (s: DynamicLightingState) => {
    skyUniforms.uTopColor.value.copy(s.skyTop);
    skyUniforms.uMidColor.value.copy(s.skyMid);
    skyUniforms.uHorizonColor.value.copy(s.skyHorizon);
    skyUniforms.uSunColor.value.copy(s.sunColor);
    skyUniforms.uSunGlow.value.copy(s.sunGlow);
    skyUniforms.uSunDir.value.copy(s.sunDir).normalize();
    skyUniforms.uCloudColor.value.copy(s.cloudColor);
    skyUniforms.uCloudOpacity.value = s.cloudOpacity;

    groundMat.color.copy(s.groundColor);
    parkMat.color.copy(s.parkColor);
    highwayMat.emissiveIntensity = s.highwayGlow;
    cyanGlowMat.emissiveIntensity = s.highwayGlow;
    amberGlowMat.emissiveIntensity = s.highwayGlow * 0.9;
    towerMats.forEach((m) => (m.emissiveIntensity = s.windowEmissive));
    billboardMats.forEach((m) => (m.emissiveIntensity = s.billboardIntensity));

    cyanTrailMat.opacity = s.trailOpacity;
    amberTrailMat.opacity = s.trailOpacity * 0.92;
    redTrailMat.opacity = s.trailOpacity * 0.92;
    cloudMat.color.copy(s.cloudColor);
    cloudMat.opacity = Math.min(0.82, s.cloudOpacity + 0.1);
    starMat.opacity = s.starOpacity;
  };

  let currentElapsed = 0;
  const updateTraffic = (dt: number) => {
    currentElapsed += dt;
    for (let i = 0; i < traffic.length; i++) {
      const a = traffic[i];
      a.t += a.speed * dt;
      if (a.t > 1) {
        a.t -= 1;
        if (!a.curve.closed) {
          const resetPt = a.curve.getPointAt(a.t);
          for (let h = 0; h < a.history.length; h++) a.history[h].copy(resetPt);
        }
      } else if (a.t < 0) {
        a.t += 1;
      }

      a.curve.getPointAt(a.t, _p);
      a.curve.getTangentAt(a.t, _tan).normalize();
      if (a.speed < 0) _tan.negate();
      _right.crossVectors(_tan, _up).normalize();

      _p.addScaledVector(_right, a.lateralOffset);
      _p.y += a.altitudeOffset;

      a.mesh.position.copy(_p);
      _look.copy(_p).add(_tan);
      a.mesh.lookAt(_look);
      if (a.isTaxi) {
        spinVehicleRotors(a.mesh, currentElapsed);
      }

      for (let h = a.history.length - 1; h > 0; h--) {
        a.history[h].copy(a.history[h - 1]);
      }
      a.history[0].copy(_p);

      const arr = a.trailPositions;
      for (let s = 0; s < a.history.length; s++) {
        const pt = a.history[s];
        const taper = 1 - s / a.history.length;
        const hw = 0.72 * taper;
        const idx = s * 6;
        arr[idx] = pt.x - _right.x * hw;
        arr[idx + 1] = pt.y;
        arr[idx + 2] = pt.z - _right.z * hw;
        arr[idx + 3] = pt.x + _right.x * hw;
        arr[idx + 4] = pt.y;
        arr[idx + 5] = pt.z + _right.z * hw;
      }
      a.trailGeom.attributes.position.needsUpdate = true;
    }
  };

  for (let w = 0; w < 14; w++) {
    updateTraffic(0.08);
  }

  // ------------------------------------------------------------------
  // 10. Instanced Sidewalk-Only NPC Pedestrians (160 Animated Citizens!)
  //     Strictly confined to raised concrete block sidewalk perimeters (y = 0.28)
  // ------------------------------------------------------------------
  interface SidewalkLoop {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    isLine?: boolean; // single straight sidewalk segment (e.g. Safe House south apron)
  }
  const sidewalkLoops: SidewalkLoop[] = [];
  for (const cell of cells) {
    if (Math.abs(cell.bx) > 3 || Math.abs(cell.bz) > 3) continue;
    if (cell.bx === 0 && cell.bz === 0) {
      // Safe House block: walk strictly along open south sidewalk edge outside the lobby arch
      sidewalkLoops.push({
        minX: cell.usableMinX + 4,
        maxX: cell.usableMaxX - 4,
        minZ: 121.6,
        maxZ: 121.6,
        isLine: true,
      });
      continue;
    }
    // Outer ring 1.5m outside [usableMin..usableMax], still 1.5m inside curb edge (padMesh ±3m)
    sidewalkLoops.push({
      minX: cell.usableMinX - 1.5,
      maxX: cell.usableMaxX + 1.5,
      minZ: cell.usableMinZ - 1.5,
      maxZ: cell.usableMaxZ + 1.5,
    });
  }

  interface StreetNpc {
    loopIdx: number;
    edge: 0 | 1 | 2 | 3; // 0: +X along minZ, 1: +Z along maxX, 2: -X along maxZ, 3: -Z along minX
    dir: 1 | -1; // clockwise (+1) or counter-clockwise (-1)
    t: number; // 0..1 along current edge
    speed: number;
    phase: number;
    scaleY: number;
    x: number;
    z: number;
    yaw: number;
  }

  const NPC_COUNT = 160;
  const SIDEWALK_Y = 0.28;
  const streetNpcs: StreetNpc[] = [];
  for (let i = 0; i < NPC_COUNT; i++) {
    const loopIdx = i % sidewalkLoops.length;
    const loop = sidewalkLoops[loopIdx];
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const edge = (loop.isLine ? (dir > 0 ? 0 : 2) : (i % 4)) as 0 | 1 | 2 | 3;
    const t = rng();
    const speed = 1.45 + rng() * 0.9;
    const phase = rng() * Math.PI * 2;
    const scaleY = 0.92 + rng() * 0.14;
    streetNpcs.push({ loopIdx, edge, dir, t, speed, phase, scaleY, x: 0, z: 0, yaw: 0 });
  }

  const npcTorsoGeom = new THREE.CapsuleGeometry(0.165, 0.34, 4, 8);
  const npcHeadGeom = new THREE.SphereGeometry(0.12, 8, 8);
  const npcHairGeom = new THREE.SphereGeometry(0.128, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const npcLegGeom = new THREE.CapsuleGeometry(0.068, 0.58, 4, 6).translate(0, -0.32, 0);
  const npcArmGeom = new THREE.CapsuleGeometry(0.048, 0.42, 4, 6).translate(0, -0.22, 0);

  const npcTorsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 });
  const npcSkinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.02 });
  const npcHairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 });
  const npcLegMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.06 });
  const npcArmMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.06 });

  const makeNpcInst = (geom: THREE.BufferGeometry, mat: THREE.Material) => {
    const inst = new THREE.InstancedMesh(geom, mat, NPC_COUNT);
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(inst);
    return inst;
  };
  const npcTorsos = makeNpcInst(npcTorsoGeom, npcTorsoMat);
  const npcHeads = makeNpcInst(npcHeadGeom, npcSkinMat);
  const npcHairs = makeNpcInst(npcHairGeom, npcHairMat);
  const npcLegL = makeNpcInst(npcLegGeom, npcLegMat);
  const npcLegR = makeNpcInst(npcLegGeom, npcLegMat);
  const npcArmL = makeNpcInst(npcArmGeom, npcArmMat);
  const npcArmR = makeNpcInst(npcArmGeom, npcArmMat);

  const shirtPalette = [0x334155, 0x0f766e, 0x1d4ed8, 0x7c2d12, 0x6d28d9, 0xbe123c, 0xcbd5e1, 0x475569, 0xd97706];
  const pantsPalette = [0x1e293b, 0x0f172a, 0x334155, 0x3b2f2f, 0x1f2937];
  const skinPalette = [0xe8c4a8, 0xd8a987, 0xbd8964, 0x9c6a49, 0x704832];
  const hairPalette = [0x111827, 0x292524, 0x451a03, 0x78350f, 0x6b7280];

  for (let i = 0; i < NPC_COUNT; i++) {
    const shirtHex = shirtPalette[i % shirtPalette.length];
    _instColor.setHex(shirtHex);
    npcTorsos.setColorAt(i, _instColor);
    npcArmL.setColorAt(i, _instColor);
    npcArmR.setColorAt(i, _instColor);
    _instColor.setHex(pantsPalette[(i * 3) % pantsPalette.length]);
    npcLegL.setColorAt(i, _instColor);
    npcLegR.setColorAt(i, _instColor);
    _instColor.setHex(skinPalette[(i * 7) % skinPalette.length]);
    npcHeads.setColorAt(i, _instColor);
    _instColor.setHex(hairPalette[(i * 5) % hairPalette.length]);
    npcHairs.setColorAt(i, _instColor);
  }
  [npcTorsos, npcArmL, npcArmR, npcLegL, npcLegR, npcHeads, npcHairs].forEach((inst) => {
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  });

  const _npcBase = new THREE.Matrix4();
  const _npcOff = new THREE.Matrix4();
  const _npcChild = new THREE.Matrix4();
  const _npcQuat = new THREE.Quaternion();
  const _npcPos = new THREE.Vector3();
  const _npcScale = new THREE.Vector3(1, 1, 1);
  const _npcEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const updateSidewalkNpcs = (dt: number, elapsed: number) => {
    for (let i = 0; i < streetNpcs.length; i++) {
      const n = streetNpcs[i];
      const loop = sidewalkLoops[n.loopIdx];
      const w = Math.max(1, loop.maxX - loop.minX);
      const d = Math.max(1, loop.maxZ - loop.minZ);
      const edgeLen = loop.isLine ? w : n.edge === 0 || n.edge === 2 ? w : d;

      n.t += (n.speed * dt) / edgeLen;
      if (n.t >= 1) {
        n.t -= 1;
        if (loop.isLine) {
          n.dir = n.dir > 0 ? -1 : 1;
        } else {
          n.edge = ((n.edge + n.dir + 4) % 4) as 0 | 1 | 2 | 3;
        }
      }

      if (loop.isLine) {
        const u = n.dir > 0 ? n.t : 1 - n.t;
        n.x = loop.minX + u * w;
        n.z = loop.minZ;
        n.yaw = n.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        const u = n.dir > 0 ? n.t : 1 - n.t;
        if (n.edge === 0) {
          n.x = loop.minX + u * w;
          n.z = loop.minZ;
          n.yaw = n.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else if (n.edge === 1) {
          n.x = loop.maxX;
          n.z = loop.minZ + u * d;
          n.yaw = n.dir > 0 ? 0 : Math.PI;
        } else if (n.edge === 2) {
          n.x = loop.maxX - u * w;
          n.z = loop.maxZ;
          n.yaw = n.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        } else {
          n.x = loop.minX;
          n.z = loop.maxZ - u * d;
          n.yaw = n.dir > 0 ? Math.PI : 0;
        }
      }

      const stride = elapsed * (n.speed * 3.1) + n.phase;
      const swing = Math.sin(stride);
      const bob = Math.abs(swing) * 0.035;
      const s = n.scaleY;

      // Base transform at feet on exact sidewalk surface (y = 0.28)
      _npcEuler.set(0, n.yaw, 0);
      _npcQuat.setFromEuler(_npcEuler);
      _npcPos.set(n.x, SIDEWALK_Y + bob, n.z);
      _npcScale.set(s, s, s);
      _npcBase.compose(_npcPos, _npcQuat, _npcScale);

      // Torso
      _npcOff.makeTranslation(0, 1.15, 0);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcTorsos.setMatrixAt(i, _npcChild);

      // Head & Hair
      _npcOff.makeTranslation(0, 1.63, 0);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcHeads.setMatrixAt(i, _npcChild);

      _npcOff.makeTranslation(0, 1.65, -0.01);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcHairs.setMatrixAt(i, _npcChild);

      // Legs (opposite swing)
      _npcEuler.set(swing * 0.48, 0, 0);
      _npcQuat.setFromEuler(_npcEuler);
      _npcPos.set(-0.1, 0.78, 0);
      _npcScale.set(1, 1, 1);
      _npcOff.compose(_npcPos, _npcQuat, _npcScale);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcLegL.setMatrixAt(i, _npcChild);

      _npcEuler.set(-swing * 0.48, 0, 0);
      _npcQuat.setFromEuler(_npcEuler);
      _npcPos.set(0.1, 0.78, 0);
      _npcOff.compose(_npcPos, _npcQuat, _npcScale);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcLegR.setMatrixAt(i, _npcChild);

      // Arms (natural counter-swing opposite legs)
      _npcEuler.set(-swing * 0.42, 0, 0);
      _npcQuat.setFromEuler(_npcEuler);
      _npcPos.set(-0.22, 1.32, 0);
      _npcOff.compose(_npcPos, _npcQuat, _npcScale);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcArmL.setMatrixAt(i, _npcChild);

      _npcEuler.set(swing * 0.42, 0, 0);
      _npcQuat.setFromEuler(_npcEuler);
      _npcPos.set(0.22, 1.32, 0);
      _npcOff.compose(_npcPos, _npcQuat, _npcScale);
      _npcChild.multiplyMatrices(_npcBase, _npcOff);
      npcArmR.setMatrixAt(i, _npcChild);
    }

    npcTorsos.instanceMatrix.needsUpdate = true;
    npcHeads.instanceMatrix.needsUpdate = true;
    npcHairs.instanceMatrix.needsUpdate = true;
    npcLegL.instanceMatrix.needsUpdate = true;
    npcLegR.instanceMatrix.needsUpdate = true;
    npcArmL.instanceMatrix.needsUpdate = true;
    npcArmR.instanceMatrix.needsUpdate = true;
  };
  updateSidewalkNpcs(0, 0);

  // ------------------------------------------------------------------
  // 11. Interactive Street-Level City Spots (Supermarket, Bank, Cafe, Clinic)
  //     Anchored strictly on verified open sidewalk frontages facing avenues!
  // ------------------------------------------------------------------
  const makeSpotSignTexture = (title: string, subtitle: string, accentCss: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#070e1a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accentCss;
    ctx.font = '700 46px Oxanium, system-ui, sans-serif';
    ctx.fillText(title, 256, 52);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(subtitle, 256, 94);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  interface SpotPlacement {
    id: string;
    kind: CitySpotKind;
    name: string;
    subtitle: string;
    bx: number;
    bz: number;
    face: 'north' | 'south' | 'east' | 'west';
  }

  const spotPlacements: SpotPlacement[] = [
    {
      id: 'nova-mart',
      kind: 'supermarket',
      name: 'NOVA MART',
      subtitle: '24/7 Supermarket · Snacks & Cells',
      bx: 0,
      bz: 1,
      face: 'north', // Directly across south street from AEGIS SAFE-01!
    },
    {
      id: 'aethel-bank',
      kind: 'bank',
      name: 'AETHEL BANK',
      subtitle: 'Vault Deposits · +5% Daily Yield',
      bx: 1,
      bz: 0,
      face: 'west', // Directly across east street from AEGIS SAFE-01!
    },
    {
      id: 'kinetic-ramen',
      kind: 'cafe',
      name: 'KINETIC RAMEN',
      subtitle: 'Street Cafe · Espresso & Noodles',
      bx: -1,
      bz: 0,
      face: 'east', // Facing Central Park canal boulevard!
    },
    {
      id: 'helix-clinic',
      kind: 'clinic',
      name: 'HELIX CLINIC',
      subtitle: 'Bio-Clinic · Recharge & Stims',
      bx: 0,
      bz: -1,
      face: 'south', // Directly across north street from AEGIS SAFE-01!
    },
    {
      id: 'apex-express',
      kind: 'supermarket',
      name: 'APEX EXPRESS',
      subtitle: 'Corner Market · Energy & Ammo',
      bx: -1,
      bz: 1,
      face: 'north',
    },
    {
      id: 'solara-trust',
      kind: 'bank',
      name: 'SOLARA TRUST',
      subtitle: 'City Bank Branch & ATM',
      bx: 1,
      bz: 1,
      face: 'north',
    },
  ];

  const spots: CitySpotInfo[] = [];
  const spotRings: THREE.Mesh[] = [];
  const shopShellMat = new THREE.MeshStandardMaterial({ color: 0x162030, roughness: 0.56, metalness: 0.42 });
  const shopGlassMat = new THREE.MeshStandardMaterial({ color: 0x0f2538, roughness: 0.14, metalness: 0.85, transparent: true, opacity: 0.78 });
  const shopFloorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.14 });

  for (const sp of spotPlacements) {
    const cell = cellMap.get(`${sp.bx},${sp.bz}`);
    if (!cell || !cell.building) continue;
    const b = cell.building;
    const acc = getCitySpotAccent(sp.kind);

    let sx = b.cx;
    let sz = b.cz;
    let rotY = 0;
    let ix = b.cx;
    let iz = b.cz;

    if (sp.face === 'north') {
      sz = b.minZ - 3.6;
      rotY = Math.PI; // local +Z faces -Z (north toward avenue)
      ix = sx;
      iz = sz - 4.4;
    } else if (sp.face === 'south') {
      sz = b.maxZ + 3.6;
      rotY = 0; // local +Z faces +Z (south toward avenue)
      ix = sx;
      iz = sz + 4.4;
    } else if (sp.face === 'east') {
      sx = b.maxX + 3.6;
      rotY = Math.PI * 0.5;
      ix = sx + 4.4;
      iz = sz;
    } else {
      sx = b.minX - 3.6;
      rotY = -Math.PI * 0.5;
      ix = sx - 4.4;
      iz = sz;
    }

    const kiosk = new THREE.Group();
    kiosk.position.set(sx, SIDEWALK_Y, sz);
    kiosk.rotation.y = rotY;

    const accentMat = new THREE.MeshStandardMaterial({
      color: acc.hex,
      emissive: acc.hex,
      emissiveIntensity: 0.68,
      roughness: 0.3,
      metalness: 0.25,
      toneMapped: true,
    });

    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 6.2), shopFloorMat);
    baseSlab.position.set(0, 0.11, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.4, 5.2), shopShellMat);
    body.position.set(0, 2.3, -0.2);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.8, 0.25), shopGlassMat);
    glass.position.set(0, 1.85, 2.42);
    const interiorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 2.5),
      new THREE.MeshStandardMaterial({
        color: acc.hex,
        emissive: acc.hex,
        emissiveIntensity: 0.28,
        roughness: 0.6,
        toneMapped: true,
      })
    );
    interiorGlow.position.set(0, 1.85, 2.15);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.32, 2.4), shopShellMat);
    awning.position.set(0, 3.65, 3.0);
    awning.rotation.x = 0.12;
    const awningTrim = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.14, 0.16), accentMat);
    awningTrim.position.set(0, 3.48, 4.18);

    const signTex = makeSpotSignTexture(sp.name, sp.subtitle, acc.css);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.72,
      roughness: 0.32,
      toneMapped: true,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 2.2), signMat);
    sign.position.set(0, 5.2, 2.48);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(10.2, 2.5, 0.35), shopShellMat);
    signBack.position.set(0, 5.2, 2.26);

    kiosk.add(baseSlab, body, glass, interiorGlow, awning, awningTrim, signBack, sign);
    root.add(kiosk);

    // Subtle pulsing interact ring flush on the sidewalk right outside the door
    const ringMat = new THREE.MeshStandardMaterial({
      color: acc.hex,
      emissive: acc.hex,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.2, 32), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(ix, SIDEWALK_Y + 0.05, iz);
    root.add(ring);
    spotRings.push(ring);

    spots.push({
      id: sp.id,
      kind: sp.kind,
      name: sp.name,
      subtitle: sp.subtitle,
      accentCss: acc.css,
      accentHex: acc.hex,
      position: { x: ix, y: SIDEWALK_Y, z: iz },
      interactRadius: 7.5,
      items: CITY_SPOT_ITEMS[sp.kind],
    });
  }

  const update = (
    dt: number,
    elapsed: number,
    playerAltitude = 48,
    playerPos?: THREE.Vector3,
    rainIntensity = 0
  ) => {
    skyUniforms.uTime.value = elapsed;
    holoGlobeGroup.rotation.y = elapsed * 0.24;
    holoRing.rotation.z = elapsed * 0.35;
    updateTraffic(dt);
    updateGroundTraffic(dt, elapsed);
    updateSidewalkNpcs(dt, elapsed);
    for (let i = 0; i < spotRings.length; i++) {
      const sr = spotRings[i];
      const pulse = 1 + Math.sin(elapsed * 2.8 + i * 1.1) * 0.08;
      sr.scale.set(pulse, 1, pulse);
    }

    for (let i = 0; i < cloudPlanes.length; i++) {
      const cp = cloudPlanes[i];
      cp.mesh.position.x += cp.speed * dt;
      if (cp.mesh.position.x > 1360) cp.mesh.position.x = -1360;
    }

    const aboveCloudsFactor = THREE.MathUtils.clamp((playerAltitude - 245) / 55, 0, 1);
    stars.position.y = Math.max(0, playerAltitude - 80);
    starMat.size = 3.8 + aboveCloudsFactor * 1.4;

    rainMat.opacity = THREE.MathUtils.clamp(rainIntensity * 0.38, 0, 0.42);
    rainLines.visible = rainMat.opacity > 0.01;
    if (rainLines.visible) {
      const cx = playerPos ? playerPos.x : 0;
      const cy = playerPos ? playerPos.y : 52;
      const cz = playerPos ? playerPos.z : 0;
      rainLines.position.set(cx, cy - 26, cz);
      const attr = rainGeom.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        let ry = rainOffsets[i * 3 + 1] - dt * 52;
        if (ry < 0) ry += 58;
        rainOffsets[i * 3 + 1] = ry;
        const rx = rainOffsets[i * 3];
        const rz = rainOffsets[i * 3 + 2];
        const idx = i * 6;
        arr[idx] = rx;
        arr[idx + 1] = ry;
        arr[idx + 2] = rz;
        arr[idx + 3] = rx - 0.32;
        arr[idx + 4] = ry - 2.8;
        arr[idx + 5] = rz;
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    skyMesh.geometry.dispose();
    skyMat.dispose();
    starGeom.dispose();
    starMat.dispose();
    rainGeom.dispose();
    rainMat.dispose();
    scene.remove(root);
    scene.remove(skyMesh);
    scene.remove(stars);
    scene.remove(rainLines);
  };

  const ARCH_LABELS: Record<0 | 1 | 2, string> = {
    0: 'Commuter Pod',
    1: 'Aero Coupe',
    2: 'Sky Taxi',
  };

  const findNearestGroundCar: CityWorld['findNearestGroundCar'] = (pos, maxDist) => {
    let bestIdx = -1;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < groundCars.length; i++) {
      const c = groundCars[i];
      const dx = c.pos.x - pos.x;
      const dz = c.pos.z - pos.z;
      const dy = Math.abs(c.pos.y - pos.y);
      if (dy > 4.5) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    const chosen = groundCars[bestIdx];
    return {
      index: bestIdx,
      pos: chosen.pos.clone(),
      yaw: chosen.yaw,
      archetype: chosen.archetype,
      label: ARCH_LABELS[chosen.archetype],
    };
  };

  const hijackGroundCar: CityWorld['hijackGroundCar'] = (index) => {
    const c = groundCars[index];
    if (!c) return null;
    const out = { pos: c.pos.clone(), yaw: c.yaw, archetype: c.archetype };
    // Recycle the hijacked NPC car to the far end of its lane so it doesn't overlap the stolen car
    c.turning = false;
    const coord = roadCoords[c.roadIdx];
    const farCoord = c.dir > 0 ? roadCoords[1] - 35 : roadCoords[roadCoords.length - 2] + 35;
    if (c.axis === 'x') c.pos.set(farCoord, c.baseHoverY, coord + c.dir * STD_LANE_OFFSET);
    else c.pos.set(coord - c.dir * STD_LANE_OFFSET, c.baseHoverY, farCoord);
    writeGroundCarInstance(c);
    flushHoverBatches();
    return out;
  };

  const checkTrafficCollision: CityWorld['checkTrafficCollision'] = (pos, radius) => {
    for (let i = 0; i < groundCars.length; i++) {
      const c = groundCars[i];
      if (Math.abs(c.pos.y - pos.y) > 4.0) continue;
      const dx = c.pos.x - pos.x;
      const dz = c.pos.z - pos.z;
      if (dx * dx + dz * dz < (radius + 0.8) * (radius + 0.8)) return true;
    }
    for (let i = 0; i < traffic.length; i++) {
      const a = traffic[i];
      if (Math.abs(a.mesh.position.y - pos.y) > 5.0) continue;
      const dx = a.mesh.position.x - pos.x;
      const dz = a.mesh.position.z - pos.z;
      if (dx * dx + dz * dz < (radius + 2.5) * (radius + 2.5)) return true;
    }
    return false;
  };

  return {
    root,
    skyMesh,
    skyUniforms,
    colliders,
    minimapBuildings,
    roadCoords,
    landingPads,
    checkpointRoutes,
    shardPositions,
    holoGlobeGroup,
    traffic,
    spots,
    findNearestGroundCar,
    hijackGroundCar,
    checkTrafficCollision,
    applyLighting,
    applyDynamicLighting,
    update,
    dispose,
  };
}
