import * as THREE from 'three';
import type { BuildingCollider } from './types';

export type ProloguePhase =
  | 'inactive'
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
  carPos: THREE.Vector3;
  cratePos: THREE.Vector3;
  borderZ: number;
  rendezvousPos: THREE.Vector3;
  gateCollider: BuildingCollider;
  borderCleared: () => boolean;
  getDoorHeight: () => number;
  setActiveVisible: (visible: boolean) => void;
  setCrateStowed: (stowed: boolean) => void;
  setScanState: (state: 'idle' | 'scanning' | 'alert' | 'cleared') => void;
  spawnWave: (wave: 1 | 2, playerPos: THREE.Vector3) => void;
  clearPirates: () => void;
  getAlivePirateCount: () => number;
  getWaveTotal: () => number;
  fireVexTracer: (fromPos: THREE.Vector3, dt: number) => { killed: number };
  firePlayerShot: (origin: THREE.Vector3, dir: THREE.Vector3) => { hit: boolean; killed: boolean };
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3, phase: ProloguePhase) => void;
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHighwayDistanceSign(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#142622';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Playable 300m 3D Desert-to-City Border Opening (z: 656 → 356 → City Highway):
 * - Low-poly reddish sandstone desert floor, flanking dune berms, mesas, rock outcrops & scrub
 * - Weathered asphalt desert highway with amber dashes, glowing guide beacons & distance signs
 * - Desert rendezvous outpost shack with VEX NPC, physical illegal tech crate, and parked PROLOGUE_CAR
 * - Monumental high-security walled City Border Gate 04 with flanking blast towers, overhead gantry,
 *   laser scanner arch, dynamic status sign, and a heavy vertical blast door slab that rises straight up
 *   from the ground (y: 0 → 11.4m) in sync with its solid road-blocking AABB collider!
 */
export function createPrologueSystem(scene: THREE.Scene): PrologueSystem {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const borderZ = 356;
  const rendezvousPos = new THREE.Vector3(0, 0.28, 656);
  const carPos = new THREE.Vector3(0, 0.28, 648);
  const cratePos = new THREE.Vector3(3.8, 0.28, 653.4);

  const disposables: THREE.Texture[] = [];

  // Controlled low-glare PBR materials (ACESFilmic safe, roughness >= 0.55 on ground/concrete)
  const sandMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.94, metalness: 0.02 });
  const duneMat = new THREE.MeshStandardMaterial({ color: 0x73462d, roughness: 0.92, metalness: 0.02 });
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x5c3724, roughness: 0.9, metalness: 0.04 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x455233, roughness: 0.92, metalness: 0.02 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.88, metalness: 0.06 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x2f343c, roughness: 0.84, metalness: 0.14 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.52, metalness: 0.68 });
  const rustySlateMat = new THREE.MeshStandardMaterial({ color: 0x3b424f, roughness: 0.6, metalness: 0.44 });
  const amberDashMat = new THREE.MeshBasicMaterial({ color: 0xd97706, toneMapped: true });
  const amberTrimMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });
  const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const redTrimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const greenTrimMat = new THREE.MeshBasicMaterial({ color: 0x10b981, toneMapped: false });

  // ==================================================================
  // 1. REAL 300m PLAYABLE DESERT CORRIDOR (z: 356 → 730)
  // ==================================================================
  const desertFloor = new THREE.Mesh(new THREE.PlaneGeometry(760, 420), sandMat);
  desertFloor.rotation.x = -Math.PI * 0.5;
  desertFloor.position.set(0, -0.02, 566);
  desertFloor.receiveShadow = true;
  group.add(desertFloor);

  // Straight weathered desert highway connecting outpost (z=676) → border gate (z=356) → city highway (z=310)
  const desertRoad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.22, 380), asphaltMat);
  desertRoad.position.set(0, 0.09, 498);
  desertRoad.receiveShadow = true;
  group.add(desertRoad);

  // Subtle concrete shoulder curbs along the desert road
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 360), concreteMat);
    curb.position.set(side * 12.2, 0.18, 512);
    group.add(curb);
  }

  // Painted highway dashes + low-glare glowing guide beacons every 34m pointing toward the city skyline
  for (let z = 368; z <= 668; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 7.5), amberDashMat);
    dash.position.set(0, 0.21, z);
    group.add(dash);
  }
  for (let z = 382; z <= 660; z += 36) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.8, 8), steelMat);
      pole.position.set(side * 13.8, 2.4, z);
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.28, 0.45),
        z < 460 ? cyanTrimMat : amberTrimMat
      );
      bulb.position.set(side * 13.8, 4.9, z);
      group.add(pole, bulb);
    }
  }

  // Sculpted flanking desert dune berms & rock mesas (sightline stays 100% open to Border Gate & skyline!)
  const duneConfigs: [number, number, number, number, number][] = [
    [-46, 620, 42, 7.5, 68],
    [52, 608, 48, 8.2, 72],
    [-64, 530, 56, 11.0, 82],
    [60, 515, 52, 9.8, 76],
    [-48, 445, 44, 6.5, 66],
    [54, 438, 46, 7.2, 62],
    [-110, 580, 74, 18.0, 96],
    [118, 565, 78, 20.0, 98],
    [-108, 455, 66, 15.0, 88],
    [112, 468, 72, 16.5, 86],
  ];
  duneConfigs.forEach(([dx, dz, sx, sy, sz], i) => {
    const geo = new THREE.DodecahedronGeometry(1, 1);
    const dune = new THREE.Mesh(geo, i >= 6 ? mesaMat : duneMat);
    dune.scale.set(sx, sy, sz);
    dune.position.set(dx, sy * 0.24 - 1.2, dz);
    dune.rotation.y = i * 0.72;
    group.add(dune);
  });

  // Low-poly roadside boulders & desert scrub bushes
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bz = 376 + ((i * 23) % 288);
    const bx = side * (17 + ((i * 13) % 44));
    if (i % 3 === 0) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 + (i % 3) * 0.35, 0), scrubMat);
      bush.scale.set(1.2, 0.65, 1.1);
      bush.position.set(bx, 0.4, bz);
      group.add(bush);
    } else {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + (i % 4) * 0.55, 0), mesaMat);
      rock.scale.set(1.3, 0.75, 1.0);
      rock.position.set(bx, 0.5, bz);
      rock.rotation.set(i * 0.4, i * 1.1, 0);
      group.add(rock);
    }
  }

  // Overhead highway distance sign gantries leading to Border Gate 04
  const addDistanceSign = (zPos: number, text: string) => {
    const tex = makeHighwayDistanceSign(text);
    disposables.push(tex);
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.2, 0.55), steelMat);
    pL.position.set(-13.6, 4.1, zPos);
    const pR = pL.clone();
    pR.position.x = 13.6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.55, 0.65), steelMat);
    beam.position.set(0, 7.6, zPos);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 3.0),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: true })
    );
    board.position.set(0, 7.7, zPos + 0.38);
    group.add(pL, pR, beam, board);
  };
  addDistanceSign(556, 'CITY BORDER · 200M');
  addDistanceSign(456, 'SCAN ZONE · 100M');

  // ==================================================================
  // 2. DESERT RENDEZVOUS OUTPOST SHACK (z = 656)
  // ==================================================================
  const bayPad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 28), concreteMat);
  bayPad.position.set(0, 0.12, 654);
  group.add(bayPad);

  // Weathered corrugated smuggler shack beside the highway (east side)
  const shack = new THREE.Group();
  shack.position.set(9.8, 0.24, 655.5);
  const shackBody = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 9.6), rustySlateMat);
  shackBody.position.y = 1.9;
  const shackRoof = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.35, 11.4), steelMat);
  shackRoof.position.set(-1.2, 4.05, 0);
  shackRoof.rotation.z = 0.08;
  const shackPost1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.9, 0.28), steelMat);
  shackPost1.position.set(-5.8, 1.95, -4.6);
  const shackPost2 = shackPost1.clone();
  shackPost2.position.z = 4.6;
  const shackStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 7.6), amberTrimMat);
  shackStrip.position.set(-3.65, 3.2, 0);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.72, metalness: 0.38 });
  for (const bz of [-3.4, -2.5]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), barrelMat);
    barrel.position.set(-4.4, 0.58, bz);
    shack.add(barrel);
  }
  shack.add(shackBody, shackRoof, shackPost1, shackPost2, shackStrip);
  group.add(shack);

  const bayLight = new THREE.PointLight(0xf59e0b, 14, 28, 2);
  bayLight.position.set(2.5, 5.8, 654);
  group.add(bayLight);

  // Parked PROLOGUE_CAR visual shell (with open rear trunk waiting for the illegal tech crate!)
  const carShell = new THREE.Group();
  carShell.position.copy(carPos);
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.85, 5.2), rustySlateMat);
  chassis.position.y = 0.92;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.68, 2.55), steelMat);
  cabin.position.set(0, 1.56, -0.35);
  const trunkBay = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.25, 1.45), asphaltMat);
  trunkBay.position.set(0, 1.32, 1.75);
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.45), rustySlateMat);
  trunkLid.position.set(0, 1.98, 1.42);
  trunkLid.rotation.x = -0.68; // propped open to load contraband!
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.1), amberTrimMat);
  headL.position.set(-0.85, 0.92, -2.62);
  const headR = headL.clone();
  headR.position.x = 0.85;
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.1), redTrimMat);
  tailBar.position.set(0, 1.0, 2.62);
  const trunkCrate = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.56, 0.92),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.4 })
  );
  trunkCrate.position.set(0, 1.54, 1.82);
  trunkCrate.visible = false;
  carShell.add(chassis, cabin, trunkBay, trunkLid, headL, headR, tailBar, trunkCrate);
  group.add(carShell);

  // Loose physical Illegal Tech Crate beside shack & car
  const crateGroup = new THREE.Group();
  crateGroup.position.copy(cratePos);
  const crateBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.72, 0.95),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.38,
      metalness: 0.5,
    })
  );
  crateBox.position.y = 0.45;
  const crateRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.22, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    })
  );
  crateRing.rotation.x = -Math.PI * 0.5;
  crateRing.position.y = 0.08;
  crateGroup.add(crateBox, crateRing);
  group.add(crateGroup);

  // Friend NPC: VEX standing beside the crate at the desert shack
  const vexGroup = new THREE.Group();
  vexGroup.position.set(4.8, 0.28, 651.8);
  vexGroup.rotation.y = -0.6;
  const suitDark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc29572, roughness: 0.62 });
  const vexTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 5, 10), suitDark);
  vexTorso.position.y = 1.18;
  const vexCollar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 14), amberTrimMat);
  vexCollar.rotation.x = Math.PI * 0.5;
  vexCollar.position.y = 1.54;
  const vexHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  vexHead.position.y = 1.74;
  const vexVisor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.048, 0.06), cyanTrimMat);
  vexVisor.position.set(0, 1.76, 0.12);
  vexGroup.add(vexTorso, vexCollar, vexHead, vexVisor);
  group.add(vexGroup);

  // ==================================================================
  // 3. MONUMENTAL WALLED CITY BORDER GATE & RISING VERTICAL BLAST DOOR (z = 356)
  // ==================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0.0, borderZ);

  const hazardTex = makeHazardStripeTexture();
  disposables.push(hazardTex);
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.7,
    metalness: 0.2,
  });

  // Flanking monumental concrete/steel blast towers (~21m tall)
  const pylonGeo = new THREE.BoxGeometry(6.8, 22.0, 8.2);
  const pylonL = new THREE.Mesh(pylonGeo, concreteMat);
  pylonL.position.set(-15.4, 11.0, 0);
  const pylonR = new THREE.Mesh(pylonGeo, concreteMat);
  pylonR.position.set(15.4, 11.0, 0);

  // Vertical guide rail channels inside both towers for the rising blast door
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 21.0, 2.2), steelMat);
    rail.position.set(side * 12.15, 10.5, 0);
    const hazardCol = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11.0, 0.35), hazardMat);
    hazardCol.position.set(side * 12.15, 5.5, 4.18);
    gateGroup.add(rail, hazardCol);
  }

  // City perimeter armored blast walls sealing the skyline on both flanks
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(140, 15.0, 5.2), concreteMat);
    wall.position.set(side * 88.8, 7.5, -0.4);
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(140, 0.9, 6.2), steelMat);
    wallCap.position.set(side * 88.8, 15.2, -0.4);
    gateGroup.add(wall, wallCap);
  }

  // Heavy overhead gantry housing (houses the rising blast door slab + scanner arch)
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(38.0, 9.8, 8.4), concreteMat);
  gantry.position.set(0, 17.6, 0);
  const gantryLip = new THREE.Mesh(new THREE.BoxGeometry(38.4, 0.9, 9.2), hazardMat);
  gantryLip.position.set(0, 12.4, 0);
  gateGroup.add(gantry, gantryLip);

  // Border booth & bribeable Officer NPC on east flank
  const booth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.8, 5.6), steelMat);
  booth.position.set(15.2, 1.9, 5.8);
  const officer = new THREE.Group();
  officer.position.set(9.8, 0.28, 6.4);
  officer.rotation.y = -Math.PI * 0.5;
  const offTorso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 0.52, 5, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
  );
  offTorso.position.y = 1.18;
  const offHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  offHead.position.y = 1.75;
  const offCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), steelMat);
  offCap.position.y = 1.88;
  const offVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), amberTrimMat);
  offVisor.position.set(0, 1.76, 0.12);
  officer.add(offTorso, offHead, offCap, offVisor);

  // HEAVY VERTICAL RISING BLAST DOOR SLAB (seats flush at y=0, slides straight up to y=11.4m!)
  const doorSlabHeight = 11.4;
  const blastDoor = new THREE.Group();
  blastDoor.position.set(0, 0, 0);
  const doorCore = new THREE.Mesh(new THREE.BoxGeometry(24.0, doorSlabHeight, 1.2), steelMat);
  doorCore.position.y = doorSlabHeight * 0.5;
  blastDoor.add(doorCore);

  // Armored horizontal blast ribs + recessed hazard stripe at bottom lip
  for (let ry = 1.6; ry <= 9.8; ry += 2.05) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(23.8, 0.42, 1.55), concreteMat);
    rib.position.y = ry;
    blastDoor.add(rib);
  }
  const doorHazard = new THREE.Mesh(new THREE.BoxGeometry(23.8, 1.1, 1.48), hazardMat);
  doorHazard.position.y = 0.65;
  blastDoor.add(doorHazard);

  // Dynamic LED lock status strips on the door face (Red/Amber locked -> Green/Cyan open)
  const doorStatusMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const doorStripTop = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.32, 1.62), doorStatusMat);
  doorStripTop.position.y = 10.6;
  const doorStripMid = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.28, 1.62), doorStatusMat);
  doorStripMid.position.y = 5.4;
  blastDoor.add(doorStripTop, doorStripMid);

  // Overhead gantry lock chevron beacon lamps (flip green on clearance!)
  const chevronMats: THREE.MeshBasicMaterial[] = [];
  for (const cx of [-9.5, -4.8, 0, 4.8, 9.5]) {
    const cm = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.32), cm);
    lamp.position.set(cx, 12.6, 4.72);
    gateGroup.add(lamp);
    chevronMats.push(cm);
  }

  // Sweeping overhead Security Laser Scanner Arch beam
  const laserBeamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.PlaneGeometry(23.6, 11.4), laserBeamMat);
  laserBeam.position.set(0, 5.7, 3.8);

  // Dynamic Checkpoint Status Signboard (south-facing desert side)
  const signTexIdle = makeBoardTexture('BORDER GATE 04', 'APPROACH · SCAN REQUIRED', '#22d3ee', '#e0f2fe');
  const signTexScan = makeBoardTexture('SCANNING CARGO', 'HOLD AT BLAST DOOR', '#f59e0b', '#fde68a');
  const signTexAlert = makeBoardTexture('ANOMALY DETECTED', 'UNREGISTERED TECH', '#ef4444', '#fecaca');
  const signTexClear = makeBoardTexture('CLEARANCE GRANTED', 'GATE OPENING · ENTER CITY', '#10b981', '#a7f3d0');
  disposables.push(signTexIdle, signTexScan, signTexAlert, signTexClear);
  const signMat = new THREE.MeshBasicMaterial({ map: signTexIdle, toneMapped: true });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 5.0), signMat);
  signMesh.position.set(0, 17.6, 4.32);

  const gateLight = new THREE.PointLight(0xef4444, 18, 42, 2);
  gateLight.position.set(0, 9.8, 6.2);

  gateGroup.add(pylonL, pylonR, booth, officer, blastDoor, laserBeam, signMesh, gateLight);
  group.add(gateGroup);

  // Live synced road-blocking AABB collider (moves vertically with the rising blast slab!)
  const gateCollider: BuildingCollider = {
    minX: -12.6,
    maxX: 12.6,
    minZ: borderZ - 1.6,
    maxZ: borderZ + 1.6,
    minY: 0,
    maxY: doorSlabHeight,
  };

  // ==================================================================
  // 4. TECH PIRATE AMBUSH POOL (5 units max: Wave 1 = 2, Wave 2 = 3)
  // ==================================================================
  const pirates: PirateUnit[] = [];
  const pirateBodyMat = new THREE.MeshStandardMaterial({ color: 0x1a0b12, roughness: 0.35, metalness: 0.78 });
  for (let i = 0; i < 5; i++) {
    const pg = new THREE.Group();
    pg.visible = false;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 3.6), pirateBodyMat);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.8), rustySlateMat);
    wingL.position.set(-1.35, 0, 0.25);
    const wingR = wingL.clone();
    wingR.position.x = 1.35;
    const eye = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.16), redTrimMat);
    eye.position.set(0, 0.12, -1.82);
    const thruster = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.09, 6, 14), redTrimMat);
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

  // Tracer bolt pool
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

  const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, colorHex: number) => {
    const tr = tracers[tracerCursor++ % tracers.length];
    tr.start.copy(from);
    tr.end.copy(to);
    tr.life = 0.16;
    tr.maxLife = 0.16;
    (tr.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    const mid = from.clone().lerp(to, 0.5);
    tr.mesh.position.copy(mid);
    tr.mesh.scale.set(1, 1, Math.max(0.5, from.distanceTo(to)));
    tr.mesh.lookAt(to);
    tr.mesh.visible = true;
  };

  const setScanState = (state: 'idle' | 'scanning' | 'alert' | 'cleared') => {
    scanState = state;
    if (state === 'idle') {
      signMat.map = signTexIdle;
      gateLight.color.setHex(0xef4444);
      doorStatusMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      doorTargetY = 0;
      doorCurrentY = 0;
      blastDoor.position.y = 0;
      laserBeamMat.opacity = 0;
    } else if (state === 'scanning') {
      signMat.map = signTexScan;
      gateLight.color.setHex(0xf59e0b);
      doorStatusMat.color.setHex(0xf59e0b);
      chevronMats.forEach((m) => m.color.setHex(0xf59e0b));
      laserBeamMat.color.setHex(0x22d3ee);
      laserBeamMat.opacity = 0.44;
      doorTargetY = 0;
    } else if (state === 'alert') {
      signMat.map = signTexAlert;
      gateLight.color.setHex(0xef4444);
      doorStatusMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      laserBeamMat.color.setHex(0xef4444);
      laserBeamMat.opacity = 0.38;
      doorTargetY = 0;
    } else {
      signMat.map = signTexClear;
      gateLight.color.setHex(0x10b981);
      doorStatusMat.color.setHex(0x10b981);
      chevronMats.forEach((m) => m.color.setHex(0x10b981));
      laserBeamMat.color.setHex(0x10b981);
      laserBeamMat.opacity = 0.14;
      doorTargetY = 11.4; // Slide heavy armored blast door straight up into overhead gantry!
    }
    signMat.needsUpdate = true;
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
      p.maxHp = 3;
      p.hp = p.maxHp;
      p.laneOffset = wave === 1 ? (i === 0 ? -6.5 : 6.5) : (i - 1) * 7.8;
      p.distOffset = wave === 1 ? 26 + i * 6 : 22 + (i % 2) * 8;
      p.pos.set(playerPos.x + p.laneOffset, playerPos.y + 4.5, playerPos.z - p.distOffset);
      p.mesh.position.copy(p.pos);
      p.mesh.visible = true;
    }
    vexFireTimer = 0.7;
  };

  const getAlivePirateCount = () => pirates.filter((p) => p.active).length;

  const fireVexTracer = (fromPos: THREE.Vector3, dt: number): { killed: number } => {
    vexFireTimer -= dt;
    if (vexFireTimer > 0) return { killed: 0 };
    const alive = pirates.filter((p) => p.active);
    if (alive.length === 0) return { killed: 0 };
    vexFireTimer = 0.85;
    const target = alive[Math.floor(Math.random() * alive.length)];
    spawnTracer(fromPos, target.pos, 0x38bdf8);
    target.hp -= 1;
    target.hitFlash = 0.16;
    if (target.hp <= 0) {
      target.active = false;
      target.mesh.visible = false;
      return { killed: 1 };
    }
    return { killed: 0 };
  };

  const firePlayerShot = (origin: THREE.Vector3, dir: THREE.Vector3): { hit: boolean; killed: boolean } => {
    const endFallback = origin.clone().addScaledVector(dir, 95);
    let best: PirateUnit | null = null;
    let bestScore = 0.92;
    const toP = new THREE.Vector3();
    for (const p of pirates) {
      if (!p.active) continue;
      toP.subVectors(p.pos, origin);
      const dist = toP.length();
      if (dist > 115 || dist < 1) continue;
      toP.divideScalar(dist);
      const dot = toP.dot(dir);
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
    spawnTracer(origin, endFallback, 0xfbbf24);
    return { hit: false, killed: false };
  };

  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3, phase: ProloguePhase) => {
    if (!group.visible) return;

    const onFootRendezvous = phase === 'rendezvous_crate' || phase === 'rendezvous_board';
    carShell.visible = onFootRendezvous;
    vexGroup.visible = onFootRendezvous;

    if (onFootRendezvous) {
      vexHead.position.y = 1.74 + Math.sin(elapsed * 2.4) * 0.025;
      crateRing.rotation.z = elapsed * 1.4;
    }

    // Smooth heavy vertical blast door rise & live AABB collider sync!
    doorCurrentY = THREE.MathUtils.damp(doorCurrentY, doorTargetY, 2.2, dt);
    blastDoor.position.y = doorCurrentY;
    gateCollider.minY = doorCurrentY;
    gateCollider.maxY = doorCurrentY + doorSlabHeight;

    // Scanner arch sweep over vehicle bay
    if (scanState === 'scanning') {
      laserBeam.position.z = 3.8 + Math.sin(elapsed * 4.5) * 4.4;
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
      const targetX = THREE.MathUtils.clamp(playerPos.x + p.laneOffset + sway, -12, 12);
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
  };

  return {
    group,
    carPos,
    cratePos,
    borderZ,
    rendezvousPos,
    gateCollider,
    borderCleared: () => scanState === 'cleared',
    getDoorHeight: () => doorCurrentY,
    setActiveVisible: (v) => {
      group.visible = v;
      if (v) {
        gateCollider.minY = doorCurrentY;
        gateCollider.maxY = doorCurrentY + doorSlabHeight;
      } else {
        gateCollider.minY = 9999;
        gateCollider.maxY = 10000;
      }
    },
    setCrateStowed: (stowed) => {
      crateGroup.visible = !stowed;
      trunkCrate.visible = stowed;
    },
    setScanState,
    spawnWave,
    clearPirates,
    getAlivePirateCount,
    getWaveTotal: () => waveTotal,
    fireVexTracer,
    firePlayerShot,
    update,
    dispose,
  };
}
