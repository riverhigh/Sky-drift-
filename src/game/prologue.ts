import * as THREE from 'three';
import type { BuildingCollider } from './types';
import { animateHumanoid, buildSculptedHumanoid, type HumanoidRig } from './humanoid';

export type ProloguePhase =
  | 'inactive'
  | 'rendezvous_walk'
  | 'vex_arriving'
  | 'rendezvous_crate'
  | 'rendezvous_board'
  | 'border_drive'
  | 'border_scan'
  | 'border_bribe_take'
  | 'border_bribe_hand'
  | 'wave1'
  | 'wave2'
  | 'complete';

export interface PrologueHudState {
  active: boolean;
  phase: ProloguePhase;
  title: string;
  objective: string;
  promptLabel: string;
  dialogue: string;
  piratesRemaining: number;
  piratesTotal: number;
  waveNumber: 0 | 1 | 2;
  scanAlert: 'idle' | 'scanning' | 'alert' | 'cleared';
  usingPrologueCar: boolean;
  gunnerMode: boolean;
  groundBlend: number;
}

interface PirateUnit {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  active: boolean;
  laneOffset: number;
  distOffset: number;
  bobPhase: number;
  hitFlash: number;
}

interface TracerBolt {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface PrologueSystem {
  group: THREE.Group;
  borderWallGroup: THREE.Group;
  carPos: THREE.Vector3;
  cratePos: THREE.Vector3;
  borderZ: number;
  playerSpawnPos: THREE.Vector3;
  rendezvousPos: THREE.Vector3;
  gateCollider: BuildingCollider;
  airspaceWalls: BuildingCollider[];
  portalClearHeight: number;
  wallHeight: number;
  borderCleared: () => boolean;
  getDoorHeight: () => number;
  isCarArrived: () => boolean;
  isCarVisible: () => boolean;
  isCrateStowAnimating: () => boolean;
  triggerVexArrival: () => void;
  startCrateStow: () => void;
  setActiveVisible: (visible: boolean) => void;
  setCrateStowed: (stowed: boolean) => void;
  setScanState: (state: 'idle' | 'scanning' | 'alert' | 'cleared') => void;
  spawnWave: (wave: 1 | 2, playerPos: THREE.Vector3) => void;
  clearPirates: () => void;
  getAlivePirateCount: () => number;
  getWaveTotal: () => number;
  fireVexTracer: (fromPos: THREE.Vector3, dt: number) => { killed: number };
  firePlayerShot: (origin: THREE.Vector3, dir: THREE.Vector3) => { hit: boolean; killed: boolean };
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3, phase: ProloguePhase, vehicleSpeedMs?: number) => void;
  updateWallEffects: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function makeBoardTexture(
  text: string,
  sub: string,
  borderHex: string,
  textHex: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = textHex;
  ctx.font = '800 34px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 54);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 20px Oxanium, system-ui, sans-serif';
  ctx.fillText(sub, 256, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181b20';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#d97706';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 44, 0);
    ctx.lineTo(x + 20, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.needsUpdate = true;
  return tex;
}

function makeDesertSandTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c29b6a';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(156,116,72,0.22)' : 'rgba(218,186,142,0.14)';
    ctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(122,86,52,0.22)' : 'rgba(232,202,160,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.needsUpdate = true;
  return tex;
}

function makeEnergyFieldTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  // Subtle horizontal laser containment wires
  for (let y = 12; y < 128; y += 22) {
    ctx.fillStyle = y % 44 === 12 ? 'rgba(34,211,238,0.45)' : 'rgba(245,158,11,0.32)';
    ctx.fillRect(0, y, 256, 2);
  }
  // Faint diagonal hex/lattice lines
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  ctx.lineWidth = 1.5;
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 48, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 48, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(34, 1);
  tex.needsUpdate = true;
  return tex;
}

function makeWallPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252b35';
  ctx.fillRect(0, 0, 256, 256);
  // Armored horizontal tiers & panel seams
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(15,23,42,0.55)' : 'rgba(71,85,105,0.22)';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(15,23,42,0.28)';
    ctx.fillRect(0, y + 6, 256, 18);
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = 'rgba(15,23,42,0.52)';
    ctx.fillRect(x, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds Vex's sculpted, ground-only sci-fi hover coupe (ZERO wheels/tires!).
 * Forward faces -Z, rear trunk faces +Z, chassis floats ~0.65m off the road.
 */
function buildSculptedHoverCoupe(
  carBodyMat: THREE.MeshStandardMaterial,
  carSlateMat: THREE.MeshStandardMaterial,
  carRustMat: THREE.MeshStandardMaterial,
  carTrimMat: THREE.MeshStandardMaterial,
  carGlassMat: THREE.MeshStandardMaterial,
  cyanTrimMat: THREE.MeshBasicMaterial,
  redTrimMat: THREE.MeshBasicMaterial,
  amberGlowMat: THREE.MeshBasicMaterial
): {
  shell: THREE.Group;
  bodyBob: THREE.Group;
  trunkHinge: THREE.Group;
  trunkCrate: THREE.Group;
  vexRig: HumanoidRig;
  repulsorGlowMats: THREE.MeshBasicMaterial[];
  groundGlowDiscs: THREE.Mesh[];
  thrusterStreaks: THREE.Mesh[];
  thrusterMat: THREE.MeshBasicMaterial;
} {
  const shell = new THREE.Group();
  const bodyBob = new THREE.Group();
  shell.add(bodyBob);

  // Side-profile wedge coupe extruded cleanly along X, then centered and oriented forward (-Z)
  const hullShape = new THREE.Shape();
  // Coordinates in (z_forward_neg, y): left = -Z nose, right = +Z tail
  hullShape.moveTo(-2.78, 0.24); // low aggressive chin nose
  hullShape.lineTo(-2.62, 0.50); // nose lip
  hullShape.lineTo(-1.82, 0.72); // sculpted low hood
  hullShape.lineTo(-1.05, 0.84); // cowl base
  hullShape.lineTo(-0.30, 1.32); // fast windshield rake
  hullShape.lineTo(0.88, 1.30);  // low sleek coupe roof
  hullShape.lineTo(1.78, 0.90);  // fastback deck
  hullShape.lineTo(2.74, 0.82);  // extended rear tail
  hullShape.lineTo(2.82, 0.42);  // rear diffuser kick
  hullShape.lineTo(2.26, 0.20);  // undertray rear
  hullShape.lineTo(-2.22, 0.16); // flat aero belly
  hullShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.98,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.11,
    bevelSegments: 2,
    curveSegments: 1,
  });
  // Center depth along Z then rotate -PI/2 around Y so profile X becomes world Z
  extrudeGeo.translate(0, 0, -0.99);
  extrudeGeo.rotateY(-Math.PI * 0.5);

  const mainHull = new THREE.Mesh(extrudeGeo, carBodyMat);
  mainHull.position.y = 0.0;
  bodyBob.add(mainHull);

  // Flared side skirts / wide fender pods (replaces wheel arches with hover nacelles!)
  const skirtGeo = new THREE.BoxGeometry(0.42, 0.38, 4.35);
  const skirtTrimGeo = new THREE.BoxGeometry(0.10, 0.10, 3.85);
  const fenderPodGeo = new THREE.BoxGeometry(0.46, 0.42, 1.36);
  for (const sx of [-1.18, 1.18]) {
    const side = sx < 0 ? -1 : 1;
    const skirt = new THREE.Mesh(skirtGeo, carSlateMat);
    skirt.position.set(sx, 0.36, 0.05);
    skirt.rotation.z = side * -0.14;
    bodyBob.add(skirt);

    const accentStrip = new THREE.Mesh(skirtTrimGeo, carRustMat);
    accentStrip.position.set(sx + side * 0.20, 0.34, 0.05);
    bodyBob.add(accentStrip);

    // Sculpted front & rear hover fender nacelles
    const fPod = new THREE.Mesh(fenderPodGeo, carTrimMat);
    fPod.position.set(sx + side * 0.06, 0.42, -1.62);
    fPod.rotation.z = side * -0.12;
    const rPod = new THREE.Mesh(fenderPodGeo, carTrimMat);
    rPod.position.set(sx + side * 0.12, 0.46, 1.54);
    rPod.rotation.z = side * -0.10;
    bodyBob.add(fPod, rPod);
  }

  // Aggressive front chin splitter & intake recess
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.09, 0.62), carTrimMat);
  splitter.position.set(0, 0.16, -2.74);
  const intakeRecess = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 0.16), carTrimMat);
  intakeRecess.position.set(0, 0.32, -2.74);
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.62), carSlateMat);
  hoodVent.position.set(0, 0.72, -1.68);
  hoodVent.rotation.x = 0.15;
  bodyBob.add(splitter, intakeRecess, hoodVent);

  // Recessed amber front marker slits + sleek dual LED headlights
  for (const hx of [-0.88, 0.88]) {
    const headBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.085, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false })
    );
    headBlade.position.set(hx, 0.49, -2.78);
    const chinMarker = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.08), amberGlowMat);
    chinMarker.position.set(hx * 0.92, 0.25, -2.84);
    bodyBob.add(headBlade, chinMarker);
  }

  // Weathered armored roof cap & wrap-around smoked cockpit glass
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.48, 2.02), carGlassMat);
  canopy.position.set(0, 1.07, 0.18);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.82), carGlassMat);
  windshield.position.set(0, 1.05, -0.78);
  windshield.rotation.x = -0.96;
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 1.38), carSlateMat);
  roofCap.position.set(0, 1.34, 0.28);
  const dashGlow = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.12), cyanTrimMat);
  dashGlow.position.set(0, 0.87, -0.68);
  bodyBob.add(canopy, windshield, roofCap, dashGlow);

  // Low-glare side mirrors (sleek blade cams)
  for (const mx of [-1.22, 1.22]) {
    const camMirror = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.18), carTrimMat);
    camMirror.position.set(mx, 0.88, -0.72);
    bodyBob.add(camMirror);
  }

  // Twin angled rear exhaust vents + recessed red LED light-bar taillight
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.44, 0.18), carTrimMat);
  rearFascia.position.set(0, 0.62, 2.79);
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.09, 0.08), redTrimMat);
  tailBar.position.set(0, 0.72, 2.90);
  const tailCenterAccent = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.08), amberGlowMat);
  tailCenterAccent.position.set(0, 0.61, 2.90);
  bodyBob.add(rearFascia, tailBar, tailCenterAccent);

  const ventGeo = new THREE.BoxGeometry(0.56, 0.22, 0.24);
  const ventCoreGeo = new THREE.BoxGeometry(0.42, 0.10, 0.08);
  for (const vx of [-0.66, 0.66]) {
    const vent = new THREE.Mesh(ventGeo, carSlateMat);
    vent.position.set(vx, 0.34, 2.78);
    vent.rotation.x = -0.18;
    const core = new THREE.Mesh(ventCoreGeo, amberGlowMat);
    core.position.set(vx, 0.34, 2.90);
    bodyBob.add(vent, core);
  }

  // Slim hinged rear trunk lid sitting cleanly flush when closed & lifting proportionally when popped
  const trunkHinge = new THREE.Group();
  trunkHinge.position.set(0, 0.96, 1.38);
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.075, 1.32), carSlateMat);
  trunkLid.position.set(0, 0, 0.66);
  const trunkLip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.14), carRustMat);
  trunkLip.position.set(0, 0.03, 1.28);
  trunkHinge.add(trunkLid, trunkLip);
  bodyBob.add(trunkHinge);

  // Recessed trunk bay glow strip
  const trunkBayGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.98),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.34, toneMapped: false })
  );
  trunkBayGlow.rotation.x = -Math.PI * 0.5;
  trunkBayGlow.position.set(0, 0.91, 2.02);
  bodyBob.add(trunkBayGlow);

  // Stowed crate visible inside rear bay once loaded
  const trunkCrate = new THREE.Group();
  const trunkCrateBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.44, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 })
  );
  const trunkCrateStripe = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.07, 0.74), cyanTrimMat);
  trunkCrateStripe.position.y = 0.06;
  trunkCrate.add(trunkCrateBox, trunkCrateStripe);
  trunkCrate.position.set(0, 0.92, 2.02);
  trunkCrate.visible = false;
  bodyBob.add(trunkCrate);

  // 4 Recessed Underbelly Hover Repulsor Pods (zero wheels!) + soft asphalt glow discs
  const repulsorGlowMats: THREE.MeshBasicMaterial[] = [];
  const groundGlowDiscs: THREE.Mesh[] = [];
  const podHousingGeo = new THREE.CylinderGeometry(0.38, 0.34, 0.16, 14);
  const podRingGeo = new THREE.RingGeometry(0.18, 0.32, 16);
  const asphaltGlowGeo = new THREE.CircleGeometry(0.88, 18);
  const podCoords: [number, number][] = [
    [-0.96, -1.62],
    [0.96, -1.62],
    [-1.04, 1.54],
    [1.04, 1.54],
  ];
  for (const [px, pz] of podCoords) {
    const housing = new THREE.Mesh(podHousingGeo, carTrimMat);
    housing.position.set(px, 0.12, pz);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(podRingGeo, glowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(px, 0.035, pz);
    bodyBob.add(housing, ring);
    repulsorGlowMats.push(glowMat);

    // Flat glow wash hugging the asphalt (anchored to shell root, NOT bobbing with chassis)
    const washMat = new THREE.MeshBasicMaterial({
      color: pz < 0 ? 0x22d3ee : 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const disc = new THREE.Mesh(asphaltGlowGeo, washMat);
    disc.rotation.x = -Math.PI * 0.5;
    disc.position.set(px, 0.045, pz);
    shell.add(disc);
    groundGlowDiscs.push(disc);
  }

  // Subtle rear/underbelly hover-pod thruster trail streaks (intensify dynamically when speed > 2 m/s)
  const thrusterStreaks: THREE.Mesh[] = [];
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const streakPlaneGeo = new THREE.PlaneGeometry(0.28, 1.0);
  streakPlaneGeo.rotateX(-Math.PI * 0.5);
  const rearStreakSpecs: [number, number, number][] = [
    [-0.66, 0.34, 3.0],
    [0.66, 0.34, 3.0],
    [-1.04, 0.08, 1.72],
    [1.04, 0.08, 1.72],
  ];
  for (const [sx, sy, sz] of rearStreakSpecs) {
    const streak = new THREE.Mesh(streakPlaneGeo, thrusterMat);
    streak.position.set(sx, sy, sz);
    bodyBob.add(streak);
    thrusterStreaks.push(streak);
  }

  // Sculpted VEX sitting cleanly inside the left driver seat (raised proportionally below roofCap y=1.34!)
  const vexRig = buildSculptedHumanoid({ preset: 'vex', seated: true, scale: 0.72 });
  vexRig.group.position.set(-0.44, 0.52, 0.03);
  bodyBob.add(vexRig.group);

  shell.userData.thrusterStreaks = thrusterStreaks;
  shell.userData.thrusterMat = thrusterMat;

  return {
    shell,
    bodyBob,
    trunkHinge,
    trunkCrate,
    vexRig,
    repulsorGlowMats,
    groundGlowDiscs,
    thrusterStreaks,
    thrusterMat,
  };
}

export function updatePrologueChaseThrusters(shell: THREE.Object3D, speedMs: number, elapsed: number): void {
  const streaks = shell.userData?.thrusterStreaks as THREE.Mesh[] | undefined;
  const mat = shell.userData?.thrusterMat as THREE.MeshBasicMaterial | undefined;
  if (!streaks || !mat) return;
  if (speedMs > 2) {
    const norm = THREE.MathUtils.clamp((speedMs - 2) / 15, 0, 1);
    const flicker = 0.86 + Math.sin(elapsed * 38.0) * 0.14;
    mat.opacity = (0.18 + norm * 0.48) * flicker;
    const len = 0.9 + norm * 2.4;
    for (let i = 0; i < streaks.length; i++) {
      const s = streaks[i];
      s.visible = true;
      s.scale.set(0.85 + norm * 0.35, 1, len);
      const baseZ = i < 2 ? 2.9 : 1.65;
      s.position.z = baseZ + len * 0.5;
    }
  } else {
    mat.opacity = 0;
    for (let i = 0; i < streaks.length; i++) {
      streaks[i].visible = false;
    }
  }
}

/**
 * Standalone exterior mesh of Vex's wheel-free PROLOGUE_CAR hover-coupe
 * for chase/third-person camera during the border run so switching view
 * shows Vex's car (never the starter hoverbike).
 */
export function buildPrologueChaseCoupe(): THREE.Group {
  const carBodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.56, metalness: 0.44 });
  const carSlateMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.62, metalness: 0.46 });
  const carRustMat = new THREE.MeshStandardMaterial({ color: 0x9a4d2c, roughness: 0.72, metalness: 0.25 });
  const carTrimMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.48, metalness: 0.68 });
  const carGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1826,
    roughness: 0.16,
    metalness: 0.28,
    transmission: 0.18,
    transparent: true,
    opacity: 0.86,
  });
  const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const redTrimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });

  const coupe = buildSculptedHoverCoupe(
    carBodyMat,
    carSlateMat,
    carRustMat,
    carTrimMat,
    carGlassMat,
    cyanTrimMat,
    redTrimMat,
    amberGlowMat
  );
  // Hide flat asphalt glow discs on chase rig so they don't float under elevated camera angles
  for (const d of coupe.groundGlowDiscs) d.visible = false;
  return coupe.shell;
}

export function createPrologueSystem(scene: THREE.Scene): PrologueSystem {
  // Desert mission props & pirates (hidden when prologue is inactive)
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  // Monumental 100m perimeter wall + Border Gate 04 towers + anti-fly field (ALWAYS visible!)
  const borderWallGroup = new THREE.Group();
  borderWallGroup.visible = true;
  scene.add(borderWallGroup);

  const disposables: THREE.Texture[] = [];

  // Coordinates strictly OUTSIDE the 1600m city grid (-800..+800)
  // Border Gate sits at z = +850, enclosed corridor runs z = 850..650, spawn sits 620m south at z = 1470!
  const borderZ = 850;
  const wallHeight = 100;
  const portalClearHeight = 12.2;
  const HOVER_HEIGHT = 0.65;

  const playerSpawnPos = new THREE.Vector3(0, 2.53, 1470);
  const rendezvousPos = new THREE.Vector3(2.8, 0.14, 1450);
  const carParkPos = new THREE.Vector3(-2.4, 0.14, 1450);
  const carSpawnPos = new THREE.Vector3(-2.4, 0.14, 1540);
  const carPos = carParkPos.clone();
  const cratePos = new THREE.Vector3(-2.4, 0.14, 1454.4);
  const trunkLocalOffset = new THREE.Vector3(-2.4, HOVER_HEIGHT + 0.92, 1452.0);

  // Shared cached scratch vectors (ZERO allocations in update/fire loops!)
  const _mid = new THREE.Vector3();
  const _toP = new THREE.Vector3();
  const _endFallback = new THREE.Vector3();

  // Shared materials (low-glare matte concrete/sand, cached once!)
  const sandTex = makeDesertSandTexture();
  const hazardTex = makeHazardStripeTexture();
  const wallPanelTex = makeWallPanelTexture();
  const energyFieldTex = makeEnergyFieldTexture();
  disposables.push(sandTex, hazardTex, wallPanelTex, energyFieldTex);

  const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96, metalness: 0.02 });
  const duneMat = new THREE.MeshStandardMaterial({ color: 0xb08655, roughness: 0.96, metalness: 0.01 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a5b38, roughness: 0.92, metalness: 0.04 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x6b603b, roughness: 0.95, metalness: 0.0 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.88, metalness: 0.08 });
  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x9c7448, roughness: 0.95, metalness: 0.02 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: wallPanelTex, color: 0x9ca3af, roughness: 0.78, metalness: 0.2 });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1a1f29, roughness: 0.8, metalness: 0.28 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.65 });
  const rustySlateMat = new THREE.MeshStandardMaterial({ color: 0x3b444d, roughness: 0.62, metalness: 0.45 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.62, metalness: 0.15 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, toneMapped: false });
  const bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });
  const redTrimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });

  // ==================================================================
  // 1. ENDLESS OPEN DESERT EXPANSE & HIGHWAY (z: 850 -> 2670)
  // ==================================================================
  const desertGroup = new THREE.Group();

  const desertFloor = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2400), sandMat);
  desertFloor.rotation.x = -Math.PI * 0.5;
  desertFloor.position.set(0, 0.08, 1950);
  desertFloor.receiveShadow = false;
  desertGroup.add(desertFloor);

  const highwayLen = 1820;
  const highwayMidZ = borderZ + highwayLen * 0.5;

  const shoulderMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, highwayLen), shoulderMat);
  shoulderMesh.rotation.x = -Math.PI * 0.5;
  shoulderMesh.position.set(0, 0.11, highwayMidZ);
  desertGroup.add(shoulderMesh);

  const highwayMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, highwayLen), roadMat);
  highwayMesh.rotation.x = -Math.PI * 0.5;
  highwayMesh.position.set(0, 0.14, highwayMidZ);
  desertGroup.add(highwayMesh);

  for (const sx of [-11.3, 11.3]) {
    const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(0.32, highwayLen - 16), whiteLineMat);
    edgeLine.rotation.x = -Math.PI * 0.5;
    edgeLine.position.set(sx, 0.155, highwayMidZ - 4);
    desertGroup.add(edgeLine);
  }

  // Amber dashed centerline + glowing highway bollards (cached geometries!)
  const dashGeo = new THREE.PlaneGeometry(0.45, 7.5);
  const bollardPostGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.35, 6);
  const bollardCapGeo = new THREE.BoxGeometry(0.34, 0.24, 0.34);
  for (let z = borderZ + 18; z <= 2340; z += 26) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(0, 0.16, z);
    desertGroup.add(dash);

    if ((z - (borderZ + 18)) % 52 === 0 || z <= borderZ + 72) {
      for (const bx of [-13.2, 13.2]) {
        const post = new THREE.Mesh(bollardPostGeo, darkConcreteMat);
        post.position.set(bx, 0.72, z);
        const cap = new THREE.Mesh(bollardCapGeo, bollardGlowMat);
        cap.position.set(bx, 1.48, z);
        desertGroup.add(post, cap);
      }
    }
  }

  // Low-poly sand dune berms flanking the full highway expanse (zero buildings!)
  const duneGeo = new THREE.ConeGeometry(1, 1, 7);
  const duneConfigs = [
    [-46, 918, 24, 7, 46], [48, 938, 26, 7.5, 48],
    [-56, 1033, 30, 8.5, 56], [58, 1053, 32, 9.0, 58],
    [-50, 1143, 28, 8, 52], [54, 1168, 30, 8.5, 54],
    [-62, 1268, 34, 10, 62], [60, 1293, 32, 9.5, 60],
    [-58, 1403, 34, 9.5, 64], [56, 1428, 32, 9.0, 58],
    [-66, 1543, 38, 11, 68], [64, 1568, 36, 10.5, 66],
    [-70, 1708, 42, 12, 74], [74, 1738, 44, 13, 78],
    [-82, 1908, 48, 14, 86], [86, 1938, 50, 14.5, 88],
    [-128, 1078, 58, 15, 102], [132, 1118, 60, 16, 108],
    [-138, 1348, 62, 16, 112], [142, 1378, 64, 17, 116],
    [-148, 1648, 68, 18, 120], [154, 1678, 72, 19, 128],
  ];
  for (const [dx, dz, rx, ry, rz] of duneConfigs) {
    const dune = new THREE.Mesh(duneGeo, duneMat);
    dune.position.set(dx, ry * 0.42, dz);
    dune.scale.set(rx, ry, rz);
    dune.rotation.y = (dx * 0.17 + dz * 0.09) % Math.PI;
    desertGroup.add(dune);
  }

  // Terraced sandstone desert rock mesas (distant horizon landmarks)
  const mesaCoords = [
    [-98, 998, 28, 18], [104, 1018, 32, 22],
    [-112, 1218, 36, 26], [116, 1248, 34, 24],
    [-96, 1453, 34, 22], [102, 1483, 32, 20],
    [-122, 1678, 42, 28], [126, 1708, 40, 26],
  ];
  for (const [mx, mz, mw, mh] of mesaCoords) {
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(mw * 0.72, mw, mh * 0.65, 7), rockMat);
    lower.position.set(mx, mh * 0.32, mz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(mw * 0.48, mw * 0.7, mh * 0.38, 7), duneMat);
    upper.position.set(mx + 2, mh * 0.80, mz - 1.5);
    desertGroup.add(lower, upper);
  }

  // Lightweight cached roadside boulders & dry scrub tufts
  const boulderGeo = new THREE.DodecahedronGeometry(1, 0);
  const scrubGeo = new THREE.ConeGeometry(0.45, 0.95, 5);
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = side * (16.5 + ((i * 19) % 44));
    const bz = borderZ + 38 + ((i * 41) % 1100);
    const s = 0.65 + ((i * 7) % 10) * 0.16;
    const boulder = new THREE.Mesh(boulderGeo, rockMat);
    boulder.position.set(bx, s * 0.42, bz);
    boulder.scale.set(1.2 * s, 0.72 * s, 1.0 * s);
    boulder.rotation.set(i * 0.4, i * 0.9, 0);
    desertGroup.add(boulder);

    if (i % 2 === 0) {
      const scrub = new THREE.Mesh(scrubGeo, scrubMat);
      scrub.position.set(bx + side * 1.4, 0.45, bz + 1.1);
      desertGroup.add(scrub);
    }
  }

  // Recycled high-density motion reference pool (lane dashes, shoulder reflectors, low scrub/rocks)
  // Scrolls cleanly along -Z relative to vehicle velocity while speed > 2 m/s!
  const motionGroup = new THREE.Group();
  const motionSpan = 160;
  const motionDashes: THREE.Mesh[] = [];
  const motionDashGeo = new THREE.PlaneGeometry(0.38, 3.8);
  for (let i = 0; i < 16; i++) {
    const d = new THREE.Mesh(motionDashGeo, dashMat);
    d.rotation.x = -Math.PI * 0.5;
    d.position.set(0, 0.165, -i * (motionSpan / 16));
    motionGroup.add(d);
    motionDashes.push(d);
  }
  const motionReflectors: THREE.Group[] = [];
  const reflPostGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
  const reflCapGeo = new THREE.BoxGeometry(0.22, 0.16, 0.22);
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rg = new THREE.Group();
    const post = new THREE.Mesh(reflPostGeo, darkConcreteMat);
    post.position.y = 0.44;
    const cap = new THREE.Mesh(reflCapGeo, side < 0 ? whiteLineMat : bollardGlowMat);
    cap.position.y = 0.84;
    rg.add(post, cap);
    rg.position.set(side * 11.9, 0.12, -i * (motionSpan / 20));
    motionGroup.add(rg);
    motionReflectors.push(rg);
  }
  const motionSideProps: THREE.Mesh[] = [];
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const isRock = i % 3 === 0;
    const m = new THREE.Mesh(isRock ? boulderGeo : scrubGeo, isRock ? rockMat : scrubMat);
    const s = isRock ? 0.45 + (i % 4) * 0.16 : 0.75 + (i % 3) * 0.22;
    m.scale.setScalar(s);
    if (isRock) m.scale.y *= 0.65;
    m.position.set(side * (14.8 + ((i * 7) % 10)), isRock ? s * 0.28 : s * 0.42, -i * (motionSpan / 24));
    m.rotation.y = i * 1.1;
    motionGroup.add(m);
    motionSideProps.push(m);
  }
  motionGroup.visible = false;
  desertGroup.add(motionGroup);

  // Overhead highway distance sign gantries along the 600m approach
  const legGeo = new THREE.BoxGeometry(0.75, 11.2, 0.75);
  const beamGeo = new THREE.BoxGeometry(29.0, 0.95, 0.95);
  const boardGeo = new THREE.PlaneGeometry(11.4, 2.7);
  const addHighwayGantry = (z: number, title: string, sub: string) => {
    const gg = new THREE.Group();
    gg.position.set(0, 0, z);
    const legL = new THREE.Mesh(legGeo, steelMat);
    legL.position.set(-13.8, 5.6, 0);
    const legR = new THREE.Mesh(legGeo, steelMat);
    legR.position.set(13.8, 5.6, 0);
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 10.8, 0);
    const tex = makeBoardTexture(title, sub, '#f59e0b', '#fbbf24');
    disposables.push(tex);
    const board = new THREE.Mesh(boardGeo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    board.position.set(0, 10.9, 0.56);
    gg.add(legL, legR, beam, board);
    desertGroup.add(gg);
  };
  addHighwayGantry(1298, 'BORDER GATE · 445M', 'CARGO CHECKPOINT AHEAD');
  addHighwayGantry(1148, 'BORDER GATE · 295M', 'MAINTAIN LANE SPEED');
  addHighwayGantry(1018, 'CITY BORDER · 165M', 'AIRSPACE LOCKED');
  addHighwayGantry(938, 'CITY BORDER · 85M', 'PREPARE CARGO SCAN');
  addHighwayGantry(884, 'SCAN ZONE · 35M', 'OBEY OFFICER SIGNALS');

  // Desert Staging Outpost Shack near the rendezvous (zero dynamic PointLight for smooth mobile FPS!)
  const shack = new THREE.Group();
  shack.position.set(20.5, 0.14, 1453);
  const shackBody = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.8, 6.8), concreteMat);
  shackBody.position.y = 1.9;
  const shackRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, 7.8), rustySlateMat);
  shackRoof.position.set(0, 4.0, 0);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 5.4), steelMat);
  awning.position.set(-5.2, 2.75, 0);
  const shackLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.25, 2.6),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, toneMapped: false })
  );
  shackLamp.position.set(-4.3, 2.62, 0);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 7.2, 6), steelMat);
  antenna.position.set(2.4, 7.6, -1.8);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), redTrimMat);
  antTip.position.set(2.4, 11.3, -1.8);
  shack.add(shackBody, shackRoof, awning, shackLamp, antenna, antTip);
  desertGroup.add(shack);

  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.25, 8);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.65, metalness: 0.35 });
  for (const [ox, oz] of [[15.2, 1450.4], [15.8, 1451.5], [14.7, 1451.8]]) {
    const b = new THREE.Mesh(barrelGeo, barrelMat);
    b.position.set(ox, 0.76, oz);
    desertGroup.add(b);
  }

  // ==================================================================
  // 1B. 200M ENCLOSED FORTIFIED POST-GATE ENTRY CORRIDOR (z: 850 -> 650)
  // Masks the city reveal cleanly so Tech Pirates ambush in a tense choke point!
  // ==================================================================
  const corridorGroup = new THREE.Group();
  const corrLen = 200;
  const corrCenterZ = borderZ - corrLen * 0.5; // 750
  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(25.6, corrLen), roadMat);
  corrFloor.rotation.x = -Math.PI * 0.5;
  corrFloor.position.set(0, 0.145, corrCenterZ);
  corridorGroup.add(corrFloor);

  const corrWallGeo = new THREE.BoxGeometry(1.4, 14.5, corrLen);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(corrWallGeo, darkConcreteMat);
    wall.position.set(side * 13.0, 7.25, corrCenterZ);
    const hazBand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, corrLen), hazardMat);
    hazBand.position.set(side * 12.22, 1.2, corrCenterZ);
    corridorGroup.add(wall, hazBand);
  }

  const corrRoof = new THREE.Mesh(new THREE.BoxGeometry(27.4, 1.6, corrLen), concreteMat);
  corrRoof.position.set(0, 14.4, corrCenterZ);
  corridorGroup.add(corrRoof);

  // Structural steel ceiling ribs & recessed LED light strips spaced every 16m
  const ribGeo = new THREE.BoxGeometry(24.8, 0.65, 1.2);
  const stripGeo = new THREE.BoxGeometry(8.5, 0.16, 0.45);
  const pylonGeo = new THREE.BoxGeometry(0.9, 13.8, 1.1);
  for (let z = borderZ - 12; z >= borderZ - corrLen + 8; z -= 16) {
    const rib = new THREE.Mesh(ribGeo, steelMat);
    rib.position.set(0, 13.4, z);
    const strip = new THREE.Mesh(stripGeo, z % 32 === 0 ? amberGlowMat : cyanTrimMat);
    strip.position.set(0, 13.0, z);
    const pL = new THREE.Mesh(pylonGeo, steelMat);
    pL.position.set(-12.0, 6.9, z);
    const pR = new THREE.Mesh(pylonGeo, steelMat);
    pR.position.set(12.0, 6.9, z);
    corridorGroup.add(rib, strip, pL, pR);
  }

  // Exit threshold gantry sign visible just as you emerge into the city
  const exitTex = makeBoardTexture('SKYLINE CITY', 'SECTOR 04 ACCESS', '#22d3ee', '#67e8f9');
  disposables.push(exitTex);
  const exitBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(14.2, 3.2),
    new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false })
  );
  exitBoard.position.set(0, 11.4, borderZ - corrLen + 1.2);
  corridorGroup.add(exitBoard);
  desertGroup.add(corridorGroup);

  // Single lightweight directional fill light for warm desert readability (no shadows!)
  const desertFill = new THREE.DirectionalLight(0xffcf99, 1.05);
  desertFill.position.set(-45, 72, 1478);
  desertGroup.add(desertFill);

  group.add(desertGroup);

  // ==================================================================
  // 2. RENDEZVOUS BEACON RING (Walk-to-Mark trigger at z = 1132)
  // ==================================================================
  const beaconGroup = new THREE.Group();
  beaconGroup.position.copy(rendezvousPos);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.85, 28), outerRingMat);
  outerRing.rotation.x = -Math.PI * 0.5;
  outerRing.position.y = 0.08;
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.45, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.1;
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 11.5, 20, 1, true), pillarMat);
  pillar.position.y = 5.8;
  beaconGroup.add(outerRing, innerRing, pillar);
  group.add(beaconGroup);

  // ==================================================================
  // 3. SCULPTED GROUND-ONLY HOVER COUPE (PROLOGUE_CAR — ZERO TIRES!)
  // ==================================================================
  const carBodyMat = new THREE.MeshStandardMaterial({ color: 0x2f3742, roughness: 0.52, metalness: 0.58 });
  const carSlateMat = new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.58, metalness: 0.52 });
  const carRustMat = new THREE.MeshStandardMaterial({ color: 0x7a4229, roughness: 0.65, metalness: 0.35 });
  const carTrimMat = new THREE.MeshStandardMaterial({ color: 0x121822, roughness: 0.48, metalness: 0.65 });
  const carGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.15,
    metalness: 0.86,
    transparent: true,
    opacity: 0.78,
  });

  const coupe = buildSculptedHoverCoupe(
    carBodyMat,
    carSlateMat,
    carRustMat,
    carTrimMat,
    carGlassMat,
    cyanTrimMat,
    redTrimMat,
    amberGlowMat
  );
  const carShell = coupe.shell;
  carShell.position.copy(carSpawnPos);
  carShell.visible = false;
  coupe.bodyBob.position.y = HOVER_HEIGHT;
  group.add(carShell);

  // Physical glowing Illegal Tech Crate beside rear trunk (zero PointLight!)
  const crateGroup = new THREE.Group();
  crateGroup.position.copy(cratePos);
  crateGroup.visible = false;
  const crateBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.64, 0.82),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 })
  );
  crateBody.position.y = 0.32;
  const crateGlowBand = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.11, 0.86), cyanTrimMat);
  crateGlowBand.position.y = 0.38;
  const crateRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 22),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  crateRing.rotation.x = -Math.PI * 0.5;
  crateRing.position.y = 0.05;
  crateGroup.add(crateBody, crateGlowBand, crateRing);
  group.add(crateGroup);

  // ==================================================================
  // 4. MONUMENTAL 100M PERIMETER WALL, 104M GATE TOWERS & ANTI-FLY FIELD
  // ==================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, borderZ);

  // Towering flanking Border Gate towers (104m tall — matches perimeter wall!)
  const towerGeo = new THREE.BoxGeometry(9.2, 104, 13.4);
  const pylonL = new THREE.Mesh(towerGeo, darkConcreteMat);
  pylonL.position.set(-17.2, 52, 0);
  const pylonR = new THREE.Mesh(towerGeo, darkConcreteMat);
  pylonR.position.set(17.2, 52, 0);
  gateGroup.add(pylonL, pylonR);

  // Vertical steel guide tracks inside recessed portal
  const railGeo = new THREE.BoxGeometry(1.05, 30, 1.8);
  const railL = new THREE.Mesh(railGeo, steelMat);
  railL.position.set(-12.2, 15, 0);
  const railR = new THREE.Mesh(railGeo, steelMat);
  railR.position.set(12.2, 15, 0);
  gateGroup.add(railL, railR);

  // Tower vertical beacon strips & crest aviation warning strobes (low-glare)
  const towerBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const beaconStripGeo = new THREE.BoxGeometry(0.42, 88, 0.25);
  const topLightGeo = new THREE.BoxGeometry(2.2, 0.9, 1.2);
  for (const bx of [-14.2, 14.2]) {
    const strip = new THREE.Mesh(beaconStripGeo, towerBeaconMat);
    strip.position.set(bx, 52, 6.76);
    gateGroup.add(strip);
    const baseCap = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.5, 13.6), hazardMat);
    baseCap.position.set(bx < 0 ? -17.2 : 17.2, 0.85, 0);
    gateGroup.add(baseCap);
    const topLight = new THREE.Mesh(topLightGeo, towerBeaconMat);
    topLight.position.set(bx < 0 ? -17.2 : 17.2, 104.5, 0);
    gateGroup.add(topLight);
  }

  // Towering 100m armored city perimeter blast walls sealing the entire horizon (x: -920..+920)
  const wallWidth = 900;
  const wallGeo = new THREE.BoxGeometry(wallWidth, wallHeight, 8.5);
  const wallL = new THREE.Mesh(wallGeo, concreteMat);
  wallL.position.set(-(12.6 + wallWidth * 0.5), wallHeight * 0.5, -0.5);
  const wallR = new THREE.Mesh(wallGeo, concreteMat);
  wallR.position.set(12.6 + wallWidth * 0.5, wallHeight * 0.5, -0.5);
  gateGroup.add(wallL, wallR);

  // Heavy vertical buttress ribs, recessed dark armor bands & faint red/amber top aviation lights
  const buttressGeo = new THREE.BoxGeometry(4.2, wallHeight + 2.0, 12.6);
  const armorBandGeo = new THREE.BoxGeometry(wallWidth, 6.5, 9.2);
  const louverGeo = new THREE.BoxGeometry(wallWidth, 4.2, 11.4);
  const crestLampGeo = new THREE.BoxGeometry(2.0, 0.75, 0.85);
  for (const bandY of [28, 62, 92]) {
    const bandL = new THREE.Mesh(armorBandGeo, darkConcreteMat);
    bandL.position.set(-(12.6 + wallWidth * 0.5), bandY, -0.5);
    const bandR = new THREE.Mesh(armorBandGeo, darkConcreteMat);
    bandR.position.set(12.6 + wallWidth * 0.5, bandY, -0.5);
    gateGroup.add(bandL, bandR);
  }
  const crestLouverL = new THREE.Mesh(louverGeo, steelMat);
  crestLouverL.position.set(-(12.6 + wallWidth * 0.5), wallHeight + 1.2, 0.8);
  const crestLouverR = new THREE.Mesh(louverGeo, steelMat);
  crestLouverR.position.set(12.6 + wallWidth * 0.5, wallHeight + 1.2, 0.8);
  gateGroup.add(crestLouverL, crestLouverR);

  for (let wx = -560; wx <= 560; wx += 40) {
    if (Math.abs(wx) < 30) continue;
    const rib = new THREE.Mesh(buttressGeo, darkConcreteMat);
    rib.position.set(wx, wallHeight * 0.5, -0.5);
    const lamp = new THREE.Mesh(crestLampGeo, wx % 80 === 0 ? redTrimMat : bollardGlowMat);
    lamp.position.set(wx, wallHeight + 3.8, 3.8);
    gateGroup.add(rib, lamp);
  }

  // Overhead towering gate superstructure connecting both 104m towers above the lower portal (y = 12.2 .. 104)
  const upperBridgeH = 104 - portalClearHeight;
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(26.4, upperBridgeH, 11.4), darkConcreteMat);
  gantry.position.set(0, portalClearHeight + upperBridgeH * 0.5, 0);
  const gantryLowerBand = new THREE.Mesh(new THREE.BoxGeometry(25.8, 1.25, 0.4), hazardMat);
  gantryLowerBand.position.set(0, portalClearHeight + 0.65, 5.76);
  const gantryMidBand = new THREE.Mesh(new THREE.BoxGeometry(25.8, 4.2, 12.0), concreteMat);
  gantryMidBand.position.set(0, 56, 0);
  const gantryTopCap = new THREE.Mesh(new THREE.BoxGeometry(28.0, 5.0, 12.8), steelMat);
  gantryTopCap.position.set(0, 101.5, 0);
  gateGroup.add(gantry, gantryLowerBand, gantryMidBand, gantryTopCap);

  // Subtle translucent anti-fly security energy strip along the top rim of the wall (y = 103..124)
  const energyFieldMat = new THREE.MeshBasicMaterial({
    map: energyFieldTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const fieldStrip = new THREE.Mesh(new THREE.PlaneGeometry(1820, 22), energyFieldMat);
  fieldStrip.position.set(0, wallHeight + 13.5, 0);
  gateGroup.add(fieldStrip);

  // 5 Overhead status beacon lamps above the portal opening
  const chevronMats: THREE.MeshBasicMaterial[] = [];
  for (let i = -2; i <= 2; i++) {
    const cm = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
    chevronMats.push(cm);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.62, 0.4), cm);
    lamp.position.set(i * 4.4, portalClearHeight + 2.2, 5.82);
    gateGroup.add(lamp);
  }

  // Heavy Vertical Armored Blast Door Slab (seated flush at y = 0, rises to y = 12.2!)
  const doorSlabHeight = portalClearHeight;
  const blastDoor = new THREE.Group();
  blastDoor.position.set(0, 0, 0);
  const doorCore = new THREE.Mesh(new THREE.BoxGeometry(24.0, doorSlabHeight, 1.4), steelMat);
  doorCore.position.y = doorSlabHeight * 0.5;
  blastDoor.add(doorCore);
  for (const ry of [1.8, 4.4, 7.0, 9.6]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(23.8, 0.48, 1.7), darkConcreteMat);
    rib.position.y = ry;
    blastDoor.add(rib);
  }
  const doorHazard = new THREE.Mesh(new THREE.BoxGeometry(23.9, 1.1, 1.54), hazardMat);
  doorHazard.position.y = 0.65;
  const doorStatusMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const doorStatusStrip = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.4, 1.72), doorStatusMat);
  doorStatusStrip.position.y = 5.8;
  blastDoor.add(doorHazard, doorStatusStrip);

  // Border security booth & Officer NPC
  const booth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, 4.6), darkConcreteMat);
  booth.position.set(13.1, 2.1, 13.5);
  const boothWin = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 1.5, 3.0),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, toneMapped: false })
  );
  boothWin.position.set(11.15, 2.7, 13.5);
  booth.add(boothWin);

  // Sculpted Lead Border Officer (walks up to the car window during cargo scan!) + Support Officer on left lane
  const leadOfficerRig = buildSculptedHumanoid({ preset: 'officer', scale: 1.0, visorColor: 0x38bdf8 });
  const leadOfficer = leadOfficerRig.group;
  const leadOfficerHomeX = 9.4;
  const leadOfficerCarX = 2.65;
  let leadOfficerX = leadOfficerHomeX;
  leadOfficer.position.set(leadOfficerX, 0.14, 13.5);
  leadOfficer.rotation.y = Math.PI * 0.5; // Facing west (-X) toward the lane

  const supportOfficerRig = buildSculptedHumanoid({ preset: 'officer', scale: 0.98, visorColor: 0xf59e0b });
  const supportOfficer = supportOfficerRig.group;
  supportOfficer.position.set(-9.6, 0.14, 12.8);
  supportOfficer.rotation.y = -Math.PI * 0.62; // Facing toward approaching vehicles

  const officer = new THREE.Group();
  officer.add(leadOfficer, supportOfficer);

  // Dynamic laser scanner arch projecting south of the gate (z = 804)
  const archFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.2, 0.65), steelMat);
  archFrameL.position.set(-12.2, 4.6, 12.0);
  const archFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.2, 0.65), steelMat);
  archFrameR.position.set(12.2, 4.6, 12.0);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.9, 1.1), darkConcreteMat);
  archTop.position.set(0, 9.2, 12.0);
  gateGroup.add(archFrameL, archFrameR, archTop);

  const laserBeamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.PlaneGeometry(23.8, 8.8), laserBeamMat);
  laserBeam.position.set(0, 4.4, 12.0);

  // Dynamic overhead south-facing signboard
  const signTexIdle = makeBoardTexture('BORDER GATE 04', 'STOP — CARGO SCAN', '#ef4444', '#fca5a5');
  const signTexScan = makeBoardTexture('SCANNING CARGO', 'HOLD POSITION', '#f59e0b', '#fcd34d');
  const signTexAlert = makeBoardTexture('ANOMALY DETECTED', 'PRESENT CLEARANCE', '#ef4444', '#f87171');
  const signTexClear = makeBoardTexture('CLEARANCE GRANTED', 'GATE OPENING', '#10b981', '#6ee7b7');
  disposables.push(signTexIdle, signTexScan, signTexAlert, signTexClear);
  const signMat = new THREE.MeshBasicMaterial({ map: signTexIdle, toneMapped: false });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 4.9), signMat);
  signMesh.position.set(0, 19.6, 5.86);

  gateGroup.add(pylonL, pylonR, booth, officer, blastDoor, laserBeam, signMesh);
  borderWallGroup.add(gateGroup);

  // Live synced road-blocking AABB collider (rises vertically with the blast slab)
  const gateCollider: BuildingCollider = {
    minX: -12.6,
    maxX: 12.6,
    minZ: borderZ - 2.0,
    maxZ: borderZ + 2.0,
    minY: 0,
    maxY: portalClearHeight,
  };

  // Permanent Anti-Fly Airspace Containment Walls (y: 0 -> 520m, ONLY lower gate portal open!)
  const airspaceWalls: BuildingCollider[] = [
    { minX: -940, maxX: -12.6, minZ: borderZ - 4.2, maxZ: borderZ + 4.2, minY: 0, maxY: 520 },
    { minX: 12.6, maxX: 940, minZ: borderZ - 4.2, maxZ: borderZ + 4.2, minY: 0, maxY: 520 },
    { minX: -12.6, maxX: 12.6, minZ: borderZ - 4.2, maxZ: borderZ + 4.2, minY: portalClearHeight, maxY: 520 },
  ];

  // ==================================================================
  // 5. TECH PIRATE AMBUSH POOL (5 units max: Wave 1 = 2, Wave 2 = 3)
  // ==================================================================
  const pirates: PirateUnit[] = [];
  const pirateBodyMat = new THREE.MeshStandardMaterial({ color: 0x1a0b12, roughness: 0.35, metalness: 0.78 });
  const hullGeo = new THREE.BoxGeometry(1.7, 0.7, 3.6);
  const wingGeo = new THREE.BoxGeometry(1.5, 0.14, 1.8);
  const eyeGeo = new THREE.BoxGeometry(1.1, 0.18, 0.16);
  const thrusterGeo = new THREE.TorusGeometry(0.45, 0.09, 6, 12);
  for (let i = 0; i < 5; i++) {
    const pg = new THREE.Group();
    pg.visible = false;
    const hull = new THREE.Mesh(hullGeo, pirateBodyMat);
    const wingL = new THREE.Mesh(wingGeo, rustySlateMat);
    wingL.position.set(-1.35, 0, 0.25);
    const wingR = new THREE.Mesh(wingGeo, rustySlateMat);
    wingR.position.set(1.35, 0, 0.25);
    const eye = new THREE.Mesh(eyeGeo, redTrimMat);
    eye.position.set(0, 0.12, -1.82);
    const thruster = new THREE.Mesh(thrusterGeo, redTrimMat);
    thruster.position.set(0, 0, 1.82);
    pg.add(hull, wingL, wingR, eye, thruster);
    group.add(pg);
    pirates.push({
      mesh: pg,
      pos: new THREE.Vector3(),
      hp: 0,
      maxHp: 3,
      active: false,
      laneOffset: 0,
      distOffset: 24,
      bobPhase: i * 1.4,
      hitFlash: 0,
    });
  }

  // Tracer bolt pool (zero per-frame allocations!)
  const tracers: TracerBolt[] = [];
  const tracerGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.0, 6);
  tracerGeo.rotateX(Math.PI * 0.5);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9, toneMapped: false });
    const mesh = new THREE.Mesh(tracerGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    tracers.push({ mesh, start: new THREE.Vector3(), end: new THREE.Vector3(), life: 0, maxLife: 0.18 });
  }
  let tracerCursor = 0;
  let vexFireTimer = 0.55;
  let waveTotal = 0;
  let doorTargetY = 0;
  let doorCurrentY = 0;
  let scanState: 'idle' | 'scanning' | 'alert' | 'cleared' = 'idle';

  // Vex drive-in & crate stow animation state
  let carArrived = false;
  let carDriveSpeed = 0;
  let crateStowT = -1;
  let crateStowed = false;
  let trunkTargetAngle = 0;

  const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, colorHex: number) => {
    const tr = tracers[tracerCursor++ % tracers.length];
    tr.start.copy(from);
    tr.end.copy(to);
    tr.life = 0.16;
    tr.maxLife = 0.16;
    (tr.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    _mid.lerpVectors(from, to, 0.5);
    tr.mesh.position.copy(_mid);
    tr.mesh.scale.set(1, 1, Math.max(0.5, from.distanceTo(to)));
    tr.mesh.lookAt(to);
    tr.mesh.visible = true;
  };

  const setScanState = (state: 'idle' | 'scanning' | 'alert' | 'cleared') => {
    scanState = state;
    if (state === 'idle') {
      signMat.map = signTexIdle;
      doorStatusMat.color.setHex(0xef4444);
      towerBeaconMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      doorTargetY = 0;
      doorCurrentY = 0;
      blastDoor.position.y = 0;
      gateCollider.minY = 0;
      gateCollider.maxY = doorSlabHeight;
      laserBeamMat.opacity = 0;
    } else if (state === 'scanning') {
      signMat.map = signTexScan;
      doorStatusMat.color.setHex(0xf59e0b);
      towerBeaconMat.color.setHex(0xf59e0b);
      chevronMats.forEach((m) => m.color.setHex(0xf59e0b));
      laserBeamMat.color.setHex(0x22d3ee);
      laserBeamMat.opacity = 0.44;
      doorTargetY = 0;
    } else if (state === 'alert') {
      signMat.map = signTexAlert;
      doorStatusMat.color.setHex(0xef4444);
      towerBeaconMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      laserBeamMat.color.setHex(0xef4444);
      laserBeamMat.opacity = 0.38;
      doorTargetY = 0;
    } else {
      signMat.map = signTexClear;
      doorStatusMat.color.setHex(0x10b981);
      towerBeaconMat.color.setHex(0x10b981);
      chevronMats.forEach((m) => m.color.setHex(0x10b981));
      laserBeamMat.color.setHex(0x10b981);
      laserBeamMat.opacity = 0.14;
      doorTargetY = doorSlabHeight;
    }
    signMat.needsUpdate = true;
  };

  const resetRendezvous = () => {
    carArrived = false;
    carDriveSpeed = 0;
    crateStowT = -1;
    crateStowed = false;
    trunkTargetAngle = 0;
    coupe.trunkHinge.rotation.x = 0;
    carShell.position.copy(carSpawnPos);
    carPos.copy(carSpawnPos);
    carShell.visible = false;
    crateGroup.visible = false;
    crateGroup.position.copy(cratePos);
    crateGroup.scale.setScalar(1);
    coupe.trunkCrate.visible = false;
    beaconGroup.visible = true;
  };

  const triggerVexArrival = () => {
    carArrived = false;
    carDriveSpeed = 24;
    carShell.position.copy(carSpawnPos);
    carPos.copy(carSpawnPos);
    carShell.visible = true;
    beaconGroup.visible = false;
  };

  const startCrateStow = () => {
    if (crateStowed || crateStowT >= 0) return;
    crateStowT = 0;
  };

  const clearPirates = () => {
    for (const p of pirates) {
      p.active = false;
      p.hp = 0;
      p.mesh.visible = false;
    }
    waveTotal = 0;
  };

  const spawnWave = (wave: 1 | 2, playerPos: THREE.Vector3) => {
    clearPirates();
    const count = wave === 1 ? 2 : 3;
    waveTotal = count;
    for (let i = 0; i < count; i++) {
      const p = pirates[i];
      p.active = true;
      p.maxHp = wave === 1 ? 3 : 2;
      p.hp = p.maxHp;
      p.laneOffset = wave === 1 ? (i === 0 ? -6.5 : 6.5) : (i - 1) * 7.5;
      p.distOffset = wave === 1 ? 28 + i * 6 : 24 + (i % 2) * 8;
      p.pos.set(playerPos.x + p.laneOffset, Math.max(4.5, playerPos.y + 3.2), playerPos.z - p.distOffset);
      p.mesh.position.copy(p.pos);
      p.mesh.visible = true;
    }
    vexFireTimer = 0.5;
  };

  const getAlivePirateCount = (): number => {
    let n = 0;
    for (const p of pirates) if (p.active) n++;
    return n;
  };

  const fireVexTracer = (fromPos: THREE.Vector3, dt: number): { killed: number } => {
    vexFireTimer -= dt;
    if (vexFireTimer > 0) return { killed: 0 };
    const target = pirates.find((p) => p.active);
    if (!target) return { killed: 0 };
    vexFireTimer = 0.58;
    spawnTracer(fromPos, target.pos, 0x38bdf8);
    target.hp -= 1;
    target.hitFlash = 0.18;
    if (target.hp <= 0) {
      target.active = false;
      target.mesh.visible = false;
      return { killed: 1 };
    }
    return { killed: 0 };
  };

  const firePlayerShot = (origin: THREE.Vector3, dir: THREE.Vector3): { hit: boolean; killed: boolean } => {
    _endFallback.copy(origin).addScaledVector(dir, 95);
    let best: PirateUnit | null = null;
    let bestScore = 0.88;
    for (const p of pirates) {
      if (!p.active) continue;
      _toP.subVectors(p.pos, origin);
      const dist = _toP.length();
      if (dist > 115 || dist < 1) continue;
      _toP.divideScalar(dist);
      const dot = _toP.dot(dir);
      if (dot > bestScore) {
        bestScore = dot;
        best = p;
      }
    }
    if (best) {
      spawnTracer(origin, best.pos, 0xfbbf24);
      best.hp -= 1;
      best.hitFlash = 0.18;
      if (best.hp <= 0) {
        best.active = false;
        best.mesh.visible = false;
        return { hit: true, killed: true };
      }
      return { hit: true, killed: false };
    }
    spawnTracer(origin, _endFallback, 0xfbbf24);
    return { hit: false, killed: false };
  };

  const updateWallEffects = (dt: number, elapsed: number) => {
    // Animate anti-fly energy field texture smoothly
    energyFieldTex.offset.x = (elapsed * 0.04) % 1;
    energyFieldMat.opacity = 0.28 + Math.sin(elapsed * 2.2) * 0.06;

    // Smooth vertical blast door rise & live AABB collider sync
    doorCurrentY = THREE.MathUtils.damp(doorCurrentY, doorTargetY, 3.8, dt);
    blastDoor.position.y = doorCurrentY;
    gateCollider.minY = doorCurrentY;
    gateCollider.maxY = doorCurrentY + doorSlabHeight;

    // Animate Border Officers: lead officer steps up to the passenger window during scan/alert!
    const officerTargetX =
      scanState === 'scanning' || scanState === 'alert'
        ? leadOfficerCarX
        : scanState === 'cleared'
          ? 6.2
          : leadOfficerHomeX;
    const prevOffX = leadOfficerX;
    leadOfficerX = THREE.MathUtils.damp(leadOfficerX, officerTargetX, 1.9, dt);
    leadOfficer.position.x = leadOfficerX;
    const offWalkSpeed = Math.abs(leadOfficerX - prevOffX) / Math.max(0.001, dt);
    leadOfficer.rotation.y = officerTargetX < prevOffX + 0.05 ? Math.PI * 0.5 : -Math.PI * 0.5;
    animateHumanoid(leadOfficerRig, dt, elapsed, offWalkSpeed, false);
    animateHumanoid(supportOfficerRig, dt, elapsed, 0, false);
  };

  let motionScrollZ = 0;
  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3, phase: ProloguePhase, vehicleSpeedMs = 0) => {
    if (!group.visible) return;

    // Gentle hover bob + pulsing repulsor pod glow discs (ZERO allocations!)
    const hoverBob = Math.sin(elapsed * 2.5) * 0.04;
    coupe.bodyBob.position.y = HOVER_HEIGHT + hoverBob;
    const podPulse = 0.72 + Math.sin(elapsed * 7.5) * 0.16;
    for (let i = 0; i < coupe.repulsorGlowMats.length; i++) {
      coupe.repulsorGlowMats[i].opacity = podPulse;
    }
    const discScale = 0.96 + Math.sin(elapsed * 5.0) * 0.05;
    for (let i = 0; i < coupe.groundGlowDiscs.length; i++) {
      coupe.groundGlowDiscs[i].scale.setScalar(discScale);
    }

    // Update hover-pod thruster streaks when parked car drives in
    updatePrologueChaseThrusters(carShell, phase === 'vex_arriving' ? carDriveSpeed : 0, elapsed);

    // Diegetic ground-reference motion cues (ONLY run while speed > 2 m/s on desert highway!)
    const showMotionProps =
      (phase === 'border_drive' || phase === 'wave1' || phase === 'wave2') &&
      playerPos.z > borderZ + 8;
    motionGroup.visible = showMotionProps;
    if (showMotionProps) {
      if (vehicleSpeedMs > 2) {
        motionScrollZ = (motionScrollZ + vehicleSpeedMs * 1.25 * dt) % motionSpan;
      }
      const baseZ = playerPos.z + 24;
      for (let i = 0; i < motionDashes.length; i++) {
        const raw = (i * (motionSpan / motionDashes.length) + motionScrollZ) % motionSpan;
        motionDashes[i].position.z = Math.max(borderZ + 12, baseZ - raw);
      }
      for (let i = 0; i < motionReflectors.length; i++) {
        const raw = (i * (motionSpan / motionReflectors.length) + motionScrollZ) % motionSpan;
        motionReflectors[i].position.z = Math.max(borderZ + 12, baseZ - raw);
      }
      for (let i = 0; i < motionSideProps.length; i++) {
        const raw = (i * (motionSpan / motionSideProps.length) + motionScrollZ) % motionSpan;
        motionSideProps[i].position.z = Math.max(borderZ + 14, baseZ - raw);
      }
    }

    // Rendezvous beacon pulse
    if (phase === 'rendezvous_walk') {
      beaconGroup.visible = true;
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.08;
      outerRing.scale.setScalar(pulse);
      outerRingMat.opacity = 0.72 + Math.sin(elapsed * 4.2) * 0.22;
      pillarMat.opacity = 0.14 + Math.sin(elapsed * 3.0) * 0.05;
      carShell.visible = false;
      crateGroup.visible = false;
    } else if (phase === 'vex_arriving') {
      beaconGroup.visible = false;
      carShell.visible = true;
      const remaining = carShell.position.z - carParkPos.z;
      const blockingAhead =
        Math.abs(playerPos.x - carShell.position.x) < 2.2 &&
        playerPos.z < carShell.position.z &&
        carShell.position.z - playerPos.z < 5.8;
      const targetSpd = blockingAhead ? 0 : Math.min(28, Math.max(3.5, remaining * 0.65));
      carDriveSpeed = THREE.MathUtils.damp(carDriveSpeed, targetSpd, 4.5, dt);
      carShell.position.z = Math.max(carParkPos.z, carShell.position.z - carDriveSpeed * dt);
      carPos.copy(carShell.position);
      animateHumanoid(coupe.vexRig, dt, elapsed, 0, true);
      if (carShell.position.z <= carParkPos.z + 0.2) {
        carShell.position.copy(carParkPos);
        carPos.copy(carParkPos);
        carDriveSpeed = 0;
        carArrived = true;
        trunkTargetAngle = -0.95; // Pop open slim rear trunk lid proportionally!
        crateGroup.visible = !crateStowed;
        crateGroup.position.copy(cratePos);
        crateGroup.scale.setScalar(1);
      }
    } else if (phase === 'rendezvous_crate' || phase === 'rendezvous_board') {
      beaconGroup.visible = false;
      carShell.visible = true;
      animateHumanoid(coupe.vexRig, dt, elapsed, 0, true);
      if (crateStowT >= 0 && !crateStowed) {
        crateStowT = Math.min(1, crateStowT + dt * 1.9);
        crateGroup.position.lerpVectors(cratePos, trunkLocalOffset, crateStowT);
        crateGroup.position.y += Math.sin(crateStowT * Math.PI) * 0.7;
        crateGroup.scale.setScalar(1 - crateStowT * 0.35);
        crateRing.visible = false;
        if (crateStowT >= 1) {
          crateStowed = true;
          crateStowT = -1;
          crateGroup.visible = false;
          coupe.trunkCrate.visible = true;
          trunkTargetAngle = -0.05;
        }
      } else if (!crateStowed) {
        crateGroup.visible = true;
        crateRing.visible = true;
        crateRing.rotation.z = elapsed * 1.4;
      }
    } else {
      beaconGroup.visible = false;
      carShell.visible = false;
      crateGroup.visible = false;
    }

    // Smooth slim rear trunk hinge open/close
    coupe.trunkHinge.rotation.x = THREE.MathUtils.damp(coupe.trunkHinge.rotation.x, trunkTargetAngle, 6.0, dt);

    // Scanner arch sweep over vehicle bay
    if (scanState === 'scanning') {
      laserBeam.position.z = 9.0 + Math.sin(elapsed * 4.5) * 4.4;
      laserBeamMat.opacity = 0.34 + Math.sin(elapsed * 12) * 0.1;
    } else if (scanState === 'alert') {
      laserBeamMat.opacity = 0.25 + Math.abs(Math.sin(elapsed * 8)) * 0.2;
    } else if (scanState === 'cleared') {
      laserBeamMat.opacity = THREE.MathUtils.damp(laserBeamMat.opacity, 0, 5, dt);
    }

    // Update pursuing Tech Pirate units
    for (const p of pirates) {
      if (!p.active) continue;
      const sway = Math.sin(elapsed * 1.45 + p.bobPhase) * 3.2;
      const targetX = THREE.MathUtils.clamp(playerPos.x + p.laneOffset + sway, -11, 11);
      const targetZ = playerPos.z - p.distOffset + Math.cos(elapsed * 1.2 + p.bobPhase) * 3.5;
      const targetY = Math.max(4.5, playerPos.y + 3.2 + Math.sin(elapsed * 2.6 + p.bobPhase) * 1.4);
      p.pos.x = THREE.MathUtils.damp(p.pos.x, targetX, 3.2, dt);
      p.pos.y = THREE.MathUtils.damp(p.pos.y, targetY, 3.8, dt);
      p.pos.z = THREE.MathUtils.damp(p.pos.z, targetZ, 4.0, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(playerPos.x, playerPos.y + 1.2, playerPos.z);
      p.mesh.scale.setScalar(p.hitFlash > 0 ? 1.08 : 1.0);
      if (p.hitFlash > 0) p.hitFlash -= dt;
    }

    // Fade active tracers
    for (const tr of tracers) {
      if (!tr.mesh.visible) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.mesh.visible = false;
      } else {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = tr.life / tr.maxLife;
      }
    }
  };

  const dispose = () => {
    disposables.forEach((t) => t.dispose());
    scene.remove(group);
    scene.remove(borderWallGroup);
  };

  return {
    group,
    borderWallGroup,
    carPos,
    cratePos,
    borderZ,
    playerSpawnPos,
    rendezvousPos,
    gateCollider,
    airspaceWalls,
    portalClearHeight,
    wallHeight,
    borderCleared: () => scanState === 'cleared',
    getDoorHeight: () => doorCurrentY,
    isCarArrived: () => carArrived,
    isCarVisible: () => carShell.visible,
    isCrateStowAnimating: () => crateStowT >= 0 && !crateStowed,
    triggerVexArrival,
    startCrateStow,
    setActiveVisible: (v) => {
      group.visible = v;
      if (v) {
        resetRendezvous();
        gateCollider.minY = doorCurrentY;
        gateCollider.maxY = doorCurrentY + doorSlabHeight;
      }
      // Note: borderWallGroup & airspaceWalls remain active permanently so flying cars
      // cannot hop over the fortified perimeter wall even after unlocking Spectre V1!
    },
    setCrateStowed: (stowed) => {
      crateStowed = stowed;
      crateStowT = -1;
      crateGroup.visible = !stowed && carArrived;
      coupe.trunkCrate.visible = stowed;
      if (stowed) trunkTargetAngle = -0.05;
    },
    setScanState,
    spawnWave,
    clearPirates,
    getAlivePirateCount,
    getWaveTotal: () => waveTotal,
    fireVexTracer,
    firePlayerShot,
    update,
    updateWallEffects,
    dispose,
  };
}
