import * as THREE from 'three';
import type { BuildingCollider } from './types';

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
  carPos: THREE.Vector3;
  cratePos: THREE.Vector3;
  borderZ: number;
  rendezvousPos: THREE.Vector3;
  gateCollider: BuildingCollider;
  borderCleared: () => boolean;
  getDoorHeight: () => number;
  isCarArrived: () => boolean;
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
  // Subtle wind-swept sandstone bands & grit (warm desert palette)
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(156,116,72,0.22)' : 'rgba(218,186,142,0.14)';
    ctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 1100; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(122,86,52,0.22)' : 'rgba(232,202,160,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  tex.needsUpdate = true;
  return tex;
}

export function createPrologueSystem(scene: THREE.Scene): PrologueSystem {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const disposables: THREE.Texture[] = [];

  // Coordinates strictly OUTSIDE the city grid (city ends at z = +774!)
  const borderZ = 792;
  const rendezvousPos = new THREE.Vector3(2.8, 0.14, 892);
  const carParkPos = new THREE.Vector3(-2.4, 0.14, 892);
  const carSpawnPos = new THREE.Vector3(-2.4, 0.14, 988);
  const carPos = carParkPos.clone();
  const cratePos = new THREE.Vector3(-2.4, 0.14, 896.2);
  const trunkLocalOffset = new THREE.Vector3(-2.4, 1.05, 893.55);

  // Shared materials (low-glare matte concrete/sand, roughness >= 0.55)
  const sandTex = makeDesertSandTexture();
  disposables.push(sandTex);
  const hazardTex = makeHazardStripeTexture();
  disposables.push(hazardTex);

  const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96, metalness: 0.02 });
  const duneMat = new THREE.MeshStandardMaterial({ color: 0xb08655, roughness: 0.96, metalness: 0.01 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a5b38, roughness: 0.92, metalness: 0.04 });
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0x6b603b, roughness: 0.95, metalness: 0.0 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.88, metalness: 0.08 });
  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x9c7448, roughness: 0.95, metalness: 0.02 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x2e3440, roughness: 0.78, metalness: 0.18 });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.82, metalness: 0.22 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.65 });
  const rustySlateMat = new THREE.MeshStandardMaterial({ color: 0x3b444d, roughness: 0.68, metalness: 0.45 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.62, metalness: 0.15 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, toneMapped: false });
  const bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });
  const redTrimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });

  // ==================================================================
  // 1. REAL 3D DESERT APPROACH CORRIDOR (z: 792 -> 1212, OUTSIDE city!)
  // ==================================================================
  const desertGroup = new THREE.Group();

  // Warm sandstone desert expanse (slightly above y=0 base plane, zero z-fighting!)
  const desertFloor = new THREE.Mesh(new THREE.PlaneGeometry(680, 440), sandMat);
  desertFloor.rotation.x = -Math.PI * 0.5;
  desertFloor.position.set(0, 0.08, 1012);
  desertFloor.receiveShadow = true;
  desertGroup.add(desertFloor);

  // Dusty gravel road shoulders
  const shoulderMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 410), shoulderMat);
  shoulderMesh.rotation.x = -Math.PI * 0.5;
  shoulderMesh.position.set(0, 0.11, 996);
  desertGroup.add(shoulderMesh);

  // Straight dark asphalt highway running straight north (-Z) into the city border gate
  const highwayMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 410), roadMat);
  highwayMesh.rotation.x = -Math.PI * 0.5;
  highwayMesh.position.set(0, 0.14, 996);
  highwayMesh.receiveShadow = true;
  desertGroup.add(highwayMesh);

  // White edge lines
  for (const sx of [-11.3, 11.3]) {
    const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 396), whiteLineMat);
    edgeLine.rotation.x = -Math.PI * 0.5;
    edgeLine.position.set(sx, 0.155, 992);
    desertGroup.add(edgeLine);
  }

  // Amber dashed centerline + glowing highway bollards flanking the entire corridor
  const dashGeo = new THREE.PlaneGeometry(0.45, 7.5);
  const bollardPostGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.35, 8);
  const bollardCapGeo = new THREE.BoxGeometry(0.34, 0.24, 0.34);
  for (let z = 810; z <= 1166; z += 18) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(0, 0.16, z);
    desertGroup.add(dash);

    if ((z - 810) % 36 === 0 || z <= 864) {
      for (const bx of [-13.2, 13.2]) {
        const post = new THREE.Mesh(bollardPostGeo, darkConcreteMat);
        post.position.set(bx, 0.72, z);
        const cap = new THREE.Mesh(bollardCapGeo, bollardGlowMat);
        cap.position.set(bx, 1.48, z);
        desertGroup.add(post, cap);
      }
    }
  }

  // Low-poly sand dune berms flanking both sides of the desert corridor
  const duneConfigs = [
    [-38, 845, 22, 6, 42], [42, 855, 24, 7, 46],
    [-46, 905, 26, 8, 52], [48, 922, 28, 7.5, 50],
    [-36, 970, 22, 6.5, 44], [40, 986, 24, 8.2, 48],
    [-50, 1045, 32, 9.5, 58], [52, 1060, 30, 9.0, 56],
    [-44, 1120, 28, 8.5, 54], [46, 1135, 28, 8.0, 52],
    [-98, 945, 48, 12, 88], [104, 965, 52, 13, 92],
  ];
  for (const [dx, dz, rx, ry, rz] of duneConfigs) {
    const dune = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), duneMat);
    dune.position.set(dx, ry * 0.42, dz);
    dune.scale.set(rx, ry, rz);
    dune.rotation.y = (dx * 0.17 + dz * 0.09) % Math.PI;
    desertGroup.add(dune);
  }

  // Terraced sandstone desert rock mesas & boulders
  const mesaCoords = [
    [-76, 875, 26, 18, 22], [82, 882, 30, 22, 24],
    [-86, 998, 34, 26, 28], [92, 1015, 32, 24, 26],
    [-68, 1110, 28, 20, 24], [74, 1105, 28, 19, 22],
  ];
  for (const [mx, mz, mw, mh, md] of mesaCoords) {
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(mw * 0.72, mw, mh * 0.65, 7), rockMat);
    lower.position.set(mx, mh * 0.32, mz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(mw * 0.48, mw * 0.7, mh * 0.38, 7), duneMat);
    upper.position.set(mx + 2, mh * 0.80, mz - 1.5);
    desertGroup.add(lower, upper);
  }

  // Scattered roadside desert boulders & dry scrub tufts
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = side * (16.5 + ((i * 19) % 34));
    const bz = 816 + ((i * 41) % 340);
    const s = 0.65 + ((i * 7) % 10) * 0.17;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    boulder.position.set(bx, s * 0.42, bz);
    boulder.scale.set(1.2, 0.72, 1.0);
    boulder.rotation.set(i * 0.4, i * 0.9, 0);
    desertGroup.add(boulder);

    if (i % 2 === 0) {
      const scrub = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 5), scrubMat);
      scrub.position.set(bx + side * 1.4, 0.45, bz + 1.1);
      desertGroup.add(scrub);
    }
  }

  // Overhead highway distance sign gantries (high enough for clean sightline to gate!)
  const addHighwayGantry = (z: number, title: string, sub: string) => {
    const gg = new THREE.Group();
    gg.position.set(0, 0, z);
    const legGeo = new THREE.BoxGeometry(0.75, 11.0, 0.75);
    const legL = new THREE.Mesh(legGeo, steelMat);
    legL.position.set(-13.8, 5.5, 0);
    const legR = legL.clone();
    legR.position.x = 13.8;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.95, 0.95), steelMat);
    beam.position.set(0, 10.6, 0);
    const tex = makeBoardTexture(title, sub, '#f59e0b', '#fbbf24');
    disposables.push(tex);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 2.7),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    );
    board.position.set(0, 10.7, 0.56);
    gg.add(legL, legR, beam, board);
    desertGroup.add(gg);
  };
  addHighwayGantry(858, 'CITY BORDER · 70M', 'PREPARE CARGO SCAN');
  addHighwayGantry(826, 'SCAN ZONE · 35M', 'OBEY OFFICER SIGNALS');

  // Desert Staging Outpost Shack on right shoulder near rendezvous beacon
  const shack = new THREE.Group();
  shack.position.set(20.5, 0.14, 895);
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
  const shackLight = new THREE.PointLight(0xfbbf24, 3.2, 18, 1.5);
  shackLight.position.set(-5.6, 2.5, 0);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 7.2, 6), steelMat);
  antenna.position.set(2.4, 7.6, -1.8);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), redTrimMat);
  antTip.position.set(2.4, 11.3, -1.8);
  shack.add(shackBody, shackRoof, awning, shackLamp, shackLight, antenna, antTip);
  desertGroup.add(shack);

  // Fuel barrels beside shack
  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.25, 10);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.65, metalness: 0.35 });
  for (const [ox, oz] of [[15.2, 892.4], [15.8, 893.5], [14.7, 893.8]]) {
    const b = new THREE.Mesh(barrelGeo, barrelMat);
    b.position.set(ox, 0.76, oz);
    desertGroup.add(b);
  }

  // Subtle desert sun/horizon fill light so sand & gate read sharply at night/dusk!
  const desertFill = new THREE.DirectionalLight(0xffcf99, 1.15);
  desertFill.position.set(-45, 72, 1020);
  desertGroup.add(desertFill);

  group.add(desertGroup);

  // ==================================================================
  // 2. RENDEZVOUS BEACON RING (Walk-to-Mark trigger at z = 892)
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
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.85, 32), outerRingMat);
  outerRing.rotation.x = -Math.PI * 0.5;
  outerRing.position.y = 0.08;
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.45, 28),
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
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 11.5, 24, 1, true), pillarMat);
  pillar.position.y = 5.8;
  beaconGroup.add(outerRing, innerRing, pillar);
  group.add(beaconGroup);

  // ==================================================================
  // 3. PROLOGUE_CAR (VEX Drive-In, Openable Trunk & Illegal Tech Crate)
  // ==================================================================
  const carShell = new THREE.Group();
  carShell.position.copy(carSpawnPos);
  carShell.visible = false;

  const carBodyMat = new THREE.MeshStandardMaterial({ color: 0x2a3338, roughness: 0.62, metalness: 0.58 });
  const carTrimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.68 });
  const carGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.22,
    metalness: 0.85,
    transparent: true,
    opacity: 0.72,
  });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.74, 5.4), carBodyMat);
  chassis.position.y = 0.68;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 2.55), carGlassMat);
  cabin.position.set(0, 1.38, -0.15);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 2.25), carTrimMat);
  roof.position.set(0, 1.80, -0.15);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 1.6), carBodyMat);
  hood.position.set(0, 1.06, -1.85);
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.28), hazardMat);
  bumperF.position.set(0, 0.42, -2.68);
  const headL = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.18, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false })
  );
  headL.position.set(-0.85, 0.74, -2.72);
  const headR = headL.clone();
  headR.position.x = 0.85;
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.16, 0.14), redTrimMat);
  tailBar.position.set(0, 0.78, 2.72);

  // 4 chunky low-slung road tires / hover-rims
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 14);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.9, metalness: 0.2 });
  for (const [wx, wz] of [[-1.3, -1.7], [1.3, -1.7], [-1.3, 1.7], [1.3, 1.7]]) {
    const wh = new THREE.Mesh(wheelGeo, wheelMat);
    wh.position.set(wx, 0.42, wz);
    carShell.add(wh);
  }

  // Openable hinged rear trunk lid + warm bay glow
  const trunkHinge = new THREE.Group();
  trunkHinge.position.set(0, 1.06, 1.15);
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.12, 1.5), carBodyMat);
  trunkLid.position.set(0, 0, 0.75);
  trunkHinge.add(trunkLid);

  const trunkBayGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.05),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.42, toneMapped: false })
  );
  trunkBayGlow.rotation.x = -Math.PI * 0.5;
  trunkBayGlow.position.set(0, 1.06, 1.9);

  // Stowed crate visible inside rear bay once loaded
  const trunkCrate = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.52, 0.78),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 })
  );
  trunkCrate.position.set(0, 1.04, 1.92);
  trunkCrate.visible = false;
  const trunkCrateStripe = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 0.8), cyanTrimMat);
  trunkCrateStripe.position.y = 0.08;
  trunkCrate.add(trunkCrateStripe);

  // VEX sitting visibly in the left driver seat!
  const vexDriver = new THREE.Group();
  vexDriver.position.set(-0.48, 0.92, -0.15);
  const vexTorso = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.62, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.82 })
  );
  vexTorso.position.y = 0.32;
  const vexHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9b394, roughness: 0.7 })
  );
  vexHead.position.y = 0.74;
  const vexVisor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.14), cyanTrimMat);
  vexVisor.position.set(0, 0.75, -0.14);
  vexDriver.add(vexTorso, vexHead, vexVisor);

  // Soft headlight pool projected ahead on asphalt
  const carHeadLight = new THREE.PointLight(0xfef3c7, 3.0, 26, 1.6);
  carHeadLight.position.set(0, 1.0, -3.4);

  carShell.add(
    chassis,
    cabin,
    roof,
    hood,
    bumperF,
    headL,
    headR,
    tailBar,
    trunkHinge,
    trunkBayGlow,
    trunkCrate,
    vexDriver,
    carHeadLight
  );
  group.add(carShell);

  // Physical glowing Illegal Tech Crate beside rear trunk (hidden until Vex parks!)
  const crateGroup = new THREE.Group();
  crateGroup.position.copy(cratePos);
  crateGroup.visible = false;
  const crateBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.68, 0.86),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 })
  );
  crateBody.position.y = 0.34;
  const crateGlowBand = new THREE.Mesh(new THREE.BoxGeometry(1.19, 0.12, 0.9), cyanTrimMat);
  crateGlowBand.position.y = 0.42;
  const crateRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 24),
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
  const crateLight = new THREE.PointLight(0x22d3ee, 2.8, 12, 1.6);
  crateLight.position.set(0, 1.15, 0);
  crateGroup.add(crateBody, crateGlowBand, crateRing, crateLight);
  group.add(crateGroup);

  // ==================================================================
  // 4. MONUMENTAL WALLED CITY BORDER GATE 04 (z = 792) + RISING SLAB
  // ==================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, borderZ);

  // Flanking giant concrete/steel blast towers (~28m tall)
  const towerGeo = new THREE.BoxGeometry(7.2, 28, 10.6);
  const pylonL = new THREE.Mesh(towerGeo, darkConcreteMat);
  pylonL.position.set(-15.8, 14, 0);
  const pylonR = pylonL.clone();
  pylonR.position.x = 15.8;

  // Vertical steel guide tracks for the rising blast door
  const railGeo = new THREE.BoxGeometry(0.95, 25, 1.6);
  const railL = new THREE.Mesh(railGeo, steelMat);
  railL.position.set(-12.2, 12.5, 0);
  const railR = railL.clone();
  railR.position.x = 12.2;
  gateGroup.add(railL, railR);

  // Tower vertical red/amber beacon strips + hazard plinths
  const towerBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const beaconStripGeo = new THREE.BoxGeometry(0.45, 24, 0.25);
  for (const bx of [-14.2, 14.2]) {
    const strip = new THREE.Mesh(beaconStripGeo, towerBeaconMat);
    strip.position.set(bx, 13.5, 5.38);
    gateGroup.add(strip);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.3, 10.8), hazardMat);
    cap.position.set(bx < 0 ? -15.8 : 15.8, 0.75, 0);
    gateGroup.add(cap);
  }

  // Flanking giant perimeter blast walls sealing the city horizon (x: -290..+290)
  const wallGeo = new THREE.BoxGeometry(272, 17, 5.5);
  const wallL = new THREE.Mesh(wallGeo, concreteMat);
  wallL.position.set(-155, 8.5, -0.5);
  const wallR = wallL.clone();
  wallR.position.x = 155;
  gateGroup.add(wallL, wallR);

  // Buttress ribs & warning crest lamps along perimeter walls
  const buttressGeo = new THREE.BoxGeometry(2.6, 17.6, 7.6);
  const crestLampGeo = new THREE.BoxGeometry(1.4, 0.45, 0.45);
  for (let wx = -152; wx <= 152; wx += 28) {
    if (Math.abs(wx) < 24) continue;
    const rib = new THREE.Mesh(buttressGeo, darkConcreteMat);
    rib.position.set(wx, 8.8, -0.5);
    const lamp = new THREE.Mesh(crestLampGeo, bollardGlowMat);
    lamp.position.set(wx, 17.3, 2.4);
    gateGroup.add(rib, lamp);
  }

  // Overhead gantry housing (houses the armored blast slab when lifted!)
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(31.6, 13.6, 9.2), darkConcreteMat);
  gantry.position.set(0, 18.2, 0);
  const gantryBand = new THREE.Mesh(new THREE.BoxGeometry(29.8, 1.15, 0.35), hazardMat);
  gantryBand.position.set(0, 11.75, 4.72);
  gateGroup.add(gantry, gantryBand);

  // 5 Overhead status beacon lamps
  const chevronMats: THREE.MeshBasicMaterial[] = [];
  for (let i = -2; i <= 2; i++) {
    const cm = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
    chevronMats.push(cm);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 0.35), cm);
    lamp.position.set(i * 4.4, 13.1, 4.75);
    gateGroup.add(lamp);
  }

  // Heavy Vertical Armored Blast Door Slab (seated flush at y = 0, rises straight up to y = 11.4!)
  const doorSlabHeight = 11.4;
  const blastDoor = new THREE.Group();
  blastDoor.position.set(0, 0, 0);
  const doorCore = new THREE.Mesh(new THREE.BoxGeometry(24.0, doorSlabHeight, 1.2), steelMat);
  doorCore.position.y = doorSlabHeight * 0.5;
  blastDoor.add(doorCore);
  for (const ry of [1.8, 4.2, 6.6, 9.0]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(23.8, 0.45, 1.55), darkConcreteMat);
    rib.position.y = ry;
    blastDoor.add(rib);
  }
  const doorHazard = new THREE.Mesh(new THREE.BoxGeometry(23.9, 1.05, 1.38), hazardMat);
  doorHazard.position.y = 0.65;
  const doorStatusMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const doorStatusStrip = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.36, 1.52), doorStatusMat);
  doorStatusStrip.position.y = 5.6;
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

  const officer = new THREE.Group();
  officer.position.set(10.2, 0.14, 13.5);
  const offBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 1.05, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 })
  );
  offBody.position.y = 0.92;
  const offHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 })
  );
  offHead.position.y = 1.66;
  const offVisor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.2), cyanTrimMat);
  offVisor.position.set(-0.14, 1.68, 0);
  officer.add(offBody, offHead, offVisor);

  // Dynamic laser scanner arch projecting south of the gate (z = 798..814)
  const archFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.8, 0.65), steelMat);
  archFrameL.position.set(-12.2, 4.4, 12.0);
  const archFrameR = archFrameL.clone();
  archFrameR.position.x = 12.2;
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.85, 1.1), darkConcreteMat);
  archTop.position.set(0, 8.8, 12.0);
  gateGroup.add(archFrameL, archFrameR, archTop);

  const laserBeamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.PlaneGeometry(23.8, 8.4), laserBeamMat);
  laserBeam.position.set(0, 4.3, 12.0);

  // Dynamic overhead south-facing signboard
  const signTexIdle = makeBoardTexture('BORDER GATE 04', 'STOP — CARGO SCAN', '#ef4444', '#fca5a5');
  const signTexScan = makeBoardTexture('SCANNING CARGO', 'HOLD POSITION', '#f59e0b', '#fcd34d');
  const signTexAlert = makeBoardTexture('ANOMALY DETECTED', 'PRESENT CLEARANCE', '#ef4444', '#f87171');
  const signTexClear = makeBoardTexture('CLEARANCE GRANTED', 'GATE OPENING', '#10b981', '#6ee7b7');
  disposables.push(signTexIdle, signTexScan, signTexAlert, signTexClear);
  const signMat = new THREE.MeshBasicMaterial({ map: signTexIdle, toneMapped: false });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 4.4), signMat);
  signMesh.position.set(0, 17.6, 4.78);

  const gateLight = new THREE.PointLight(0xef4444, 5.2, 58, 1.3);
  gateLight.position.set(0, 10.6, 12.5);

  gateGroup.add(pylonL, pylonR, booth, officer, blastDoor, laserBeam, signMesh, gateLight);
  group.add(gateGroup);

  // Live synced road-blocking AABB collider (moves vertically with the rising blast slab!)
  const gateCollider: BuildingCollider = {
    minX: -12.6,
    maxX: 12.6,
    minZ: borderZ - 1.6,
    maxZ: borderZ + 1.6,
    minY: 9999,
    maxY: 10000,
  };

  // ==================================================================
  // 5. TECH PIRATE AMBUSH POOL (5 units max: Wave 1 = 2, Wave 2 = 3)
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

  // Vex drive-in & crate stow animation state
  let carArrived = false;
  let carDriveSpeed = 0;
  let crateStowT = -1; // -1 = inactive, 0..1 = animating into trunk
  let crateStowed = false;
  let trunkTargetAngle = 0;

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
      towerBeaconMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      doorTargetY = 0;
      doorCurrentY = 0;
      blastDoor.position.y = 0;
      laserBeamMat.opacity = 0;
    } else if (state === 'scanning') {
      signMat.map = signTexScan;
      gateLight.color.setHex(0xf59e0b);
      doorStatusMat.color.setHex(0xf59e0b);
      towerBeaconMat.color.setHex(0xf59e0b);
      chevronMats.forEach((m) => m.color.setHex(0xf59e0b));
      laserBeamMat.color.setHex(0x22d3ee);
      laserBeamMat.opacity = 0.44;
      doorTargetY = 0;
    } else if (state === 'alert') {
      signMat.map = signTexAlert;
      gateLight.color.setHex(0xef4444);
      doorStatusMat.color.setHex(0xef4444);
      towerBeaconMat.color.setHex(0xef4444);
      chevronMats.forEach((m) => m.color.setHex(0xef4444));
      laserBeamMat.color.setHex(0xef4444);
      laserBeamMat.opacity = 0.38;
      doorTargetY = 0;
    } else {
      signMat.map = signTexClear;
      gateLight.color.setHex(0x10b981);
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
    trunkHinge.rotation.x = 0;
    carShell.position.copy(carSpawnPos);
    carPos.copy(carSpawnPos);
    carShell.visible = false;
    crateGroup.visible = false;
    crateGroup.position.copy(cratePos);
    crateGroup.scale.setScalar(1);
    trunkCrate.visible = false;
    beaconGroup.visible = true;
  };

  const triggerVexArrival = () => {
    carArrived = false;
    carDriveSpeed = 18;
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
    const endFallback = origin.clone().addScaledVector(dir, 95);
    let best: PirateUnit | null = null;
    let bestScore = 0.88;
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
      // Smooth deceleration along desert road into x = -2.4, z = 892
      const remaining = carShell.position.z - carParkPos.z;
      // Safety stop avoidance if player stands directly in front of the left lane bumper
      const blockingAhead =
        Math.abs(playerPos.x - carShell.position.x) < 2.2 &&
        playerPos.z < carShell.position.z &&
        carShell.position.z - playerPos.z < 5.4;
      const targetSpd = blockingAhead ? 0 : Math.min(20, Math.max(2.2, remaining * 0.58));
      carDriveSpeed = THREE.MathUtils.damp(carDriveSpeed, targetSpd, 4.5, dt);
      carShell.position.z = Math.max(carParkPos.z, carShell.position.z - carDriveSpeed * dt);
      carPos.copy(carShell.position);
      vexHead.position.y = 0.74 + Math.sin(elapsed * 3.2) * 0.015;
      if (carShell.position.z <= carParkPos.z + 0.15) {
        carShell.position.copy(carParkPos);
        carPos.copy(carParkPos);
        carDriveSpeed = 0;
        carArrived = true;
        trunkTargetAngle = -1.08; // Pop open rear trunk lid!
        crateGroup.visible = !crateStowed;
        crateGroup.position.copy(cratePos);
        crateGroup.scale.setScalar(1);
      }
    } else if (phase === 'rendezvous_crate' || phase === 'rendezvous_board') {
      beaconGroup.visible = false;
      carShell.visible = true;
      vexHead.position.y = 0.74 + Math.sin(elapsed * 2.4) * 0.015;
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
          trunkCrate.visible = true;
          trunkTargetAngle = -0.18;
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

    // Smooth rear trunk hinge open/close
    trunkHinge.rotation.x = THREE.MathUtils.damp(trunkHinge.rotation.x, trunkTargetAngle, 6.0, dt);

    // Smooth heavy vertical blast door rise & live AABB collider sync!
    doorCurrentY = THREE.MathUtils.damp(doorCurrentY, doorTargetY, 3.8, dt);
    blastDoor.position.y = doorCurrentY;
    gateCollider.minY = doorCurrentY;
    gateCollider.maxY = doorCurrentY + doorSlabHeight;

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
    isCarArrived: () => carArrived,
    isCrateStowAnimating: () => crateStowT >= 0 && !crateStowed,
    triggerVexArrival,
    startCrateStow,
    setActiveVisible: (v) => {
      group.visible = v;
      if (v) {
        resetRendezvous();
        gateCollider.minY = doorCurrentY;
        gateCollider.maxY = doorCurrentY + doorSlabHeight;
      } else {
        gateCollider.minY = 9999;
        gateCollider.maxY = 10000;
      }
    },
    setCrateStowed: (stowed) => {
      crateStowed = stowed;
      crateStowT = -1;
      crateGroup.visible = !stowed && carArrived;
      trunkCrate.visible = stowed;
      if (stowed) trunkTargetAngle = -0.18;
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
