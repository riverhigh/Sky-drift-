import * as THREE from 'three';
import type {
  BuildingCollider,
  CockpitAccent,
  LandingPadInfo,
  SuitTierId,
  TechModuleId,
  VehicleCustomConfig,
  VehicleId,
  WeaponId,
} from './types';
import { ACCENT_PRESETS, SUIT_TIERS, TECH_MODULES } from './types';
import type { CityTextures } from './textures';
import { buildExteriorVehicleMesh, spinVehicleRotors } from './vehicles';
import { buildTechModuleMesh, buildWeaponMesh, createPlayerHands, disposeObject3D } from './playerGear';
import { buildLobbyNpcs } from './lobbyNpcs';
import type { PcState } from './deskPc';

export type ElevatorState = 'idle_ph' | 'closing' | 'transit_down' | 'idle_ground' | 'transit_up' | 'opening';

export interface SafeHouseRig {
  group: THREE.Group;
  collider: BuildingCollider;
  colliders: BuildingCollider[];
  padInfo: LandingPadInfo;
  roofY: number;
  mezzY: number;
  groundY: number;
  padCenter: THREE.Vector3;
  terminalPos: THREE.Vector3;
  bedPos: THREE.Vector3;
  wardrobePos: THREE.Vector3;
  fridgePos: THREE.Vector3;
  toiletPos: THREE.Vector3;
  bathPos: THREE.Vector3;
  watchPickupPos: THREE.Vector3;
  elevatorCenter: THREE.Vector3;
  walkBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  getFloorHeight: (x: number, z: number, currentY: number) => number;
  resolveOnFootCollision: (pos: THREE.Vector3, radius?: number) => void;
  isInsideElevatorShaft: (x: number, z: number) => boolean;
  isUnderGroundLobby: (x: number, y: number, z: number) => boolean;
  rideElevator: (target?: 'penthouse' | 'ground') => boolean;
  getElevatorSnapshot: () => {
    floor: 'penthouse' | 'ground';
    state: ElevatorState;
    cabY: number;
    doorOpen: number;
  };
  syncOwnedVehicles: (
    owned: VehicleId[],
    active: VehicleId,
    accent: CockpitAccent,
    custom?: VehicleCustomConfig
  ) => void;
  syncWardrobe: (
    ownedWeapons: WeaponId[],
    equippedWeapon: WeaponId | null,
    ownedSuits: SuitTierId[],
    equippedSuit: SuitTierId,
    ownedTechModules: TechModuleId[]
  ) => void;
  setFridgeOpen: (open: boolean) => void;
  syncFridgeItems: (count: number) => void;
  setToiletActive: (active: boolean) => void;
  setBathActive: (active: boolean) => void;
  setWatchPickupVisible: (visible: boolean) => void;
  getLobbyNpcPositions: () => { id: string; role: string; pos: THREE.Vector3 }[];
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    onFoot: boolean,
    approaching: boolean,
    autoLanded: boolean
  ) => {
    doorOpenedJustNow: boolean;
    nearTerminal: boolean;
    nearWardrobe: boolean;
    nearBed: boolean;
    nearFridge: boolean;
    nearToilet: boolean;
    nearBath: boolean;
    nearWatchPickup: boolean;
    nearElevator: boolean;
    elevatorFloor: 'penthouse' | 'ground';
    elevatorState: ElevatorState;
    elevatorCabY: number;
    elevatorArrivedJustNow: boolean;
  };
  getPcInteractables: () => {
    powerMesh: THREE.Object3D;
    screenMesh: THREE.Mesh;
    secondaryScreenMesh: THREE.Mesh;
    focusEyePos: THREE.Vector3;
    focusLookPos: THREE.Vector3;
  };
  setPcTexture: (tex: THREE.CanvasTexture) => void;
  setSecondaryPcTexture: (tex: THREE.CanvasTexture) => void;
  syncPcVisualState: (pcState: PcState) => void;
  dispose: () => void;
}

function makeMonitorTexture(title: string, subtitle: string, accent: string, bg = '#071521'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = 'rgba(56,189,248,0.24)';
  for (let i = 0; i < 8; i++) {
    const bh = 16 + ((i * 23) % 42);
    ctx.fillRect(26 + i * 26, 108 - bh, 16, bh);
  }

  ctx.fillStyle = accent;
  ctx.font = '700 24px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 42);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSkylineTvTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e3a5f');
  grad.addColorStop(1, '#fb923c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle sun disc
  ctx.fillStyle = 'rgba(254, 240, 138, 0.8)';
  ctx.beginPath();
  ctx.arc(360, 122, 34, 0, Math.PI * 2);
  ctx.fill();

  // Stylized skyline silhouette
  ctx.fillStyle = '#090d16';
  const towers = [20, 48, 86, 118, 160, 200, 244, 290, 330, 385, 430, 468];
  towers.forEach((tx, idx) => {
    const w = 24 + (idx % 3) * 14;
    const h = 65 + ((idx * 37) % 105);
    ctx.fillRect(tx, 256 - h, w, h);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(56,189,248,0.55)' : 'rgba(251,191,36,0.5)';
    for (let wy = 256 - h + 10; wy < 246; wy += 14) {
      ctx.fillRect(tx + 5, wy, w - 10, 4);
    }
    ctx.fillStyle = '#090d16';
  });

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '600 18px Oxanium, system-ui, sans-serif';
  ctx.fillText('NEO-HORIZON · LIVE FEED', 22, 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * AEGIS SAFE-01 — Expanded High-Altitude Sky-Penthouse Base (~204m).
 * Ground Floor (x: [78..122], z: [54..112]):
 * - Spacious Living / Sitting Room with U-sectional sofa, holo coffee table, 75" holo-TV & terminal
 * - Wide, completely unobstructed interior staircase climbing NORTH from the sitting room (x: 88..94, z: 80 -> 68)
 * - Modern Cyber-Kitchen with double-door stainless smart fridge, induction stove/oven/hood, sink & faucet,
 *   espresso machine, waterfall marble island with bar stools, and 4-seat dining area
 * - Luxury Spa Bathroom (frosted glass partition, open doorway facing south) with sculpted porcelain toilet,
 *   floating vanity sink + backlit LED mirror, and walk-in glass rain shower
 * - Ground-floor Study / Office Nook beneath the mezzanine
 * - Panoramic East Outdoor Overlook Balcony with lounge chairs & glowing brazier
 *
 * Upper Mezzanine (roofY + 4.4):
 * - Tech Armory Wardrobe (weapons, suits/sculpted hands, tech modules)
 * - Master Rest Pod Bed with nightstands, bedside lamps & overlook seating
 */
export function buildSafeHouse(scene: THREE.Scene, textures: CityTextures): SafeHouseRig {
  const group = new THREE.Group();
  const cx = 76;
  const cz = 84;
  const roofY = 204;
  const mezzY = roofY + 4.4;

  // Materials
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x151b26,
    roughness: 0.42,
    metalness: 0.68,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x1d2534,
    roughness: 0.48,
    metalness: 0.72,
  });
  const slateFloorMat = new THREE.MeshStandardMaterial({
    color: 0x202938,
    roughness: 0.7,
    metalness: 0.14,
  });
  const darkTileMat = new THREE.MeshStandardMaterial({
    color: 0x18202c,
    roughness: 0.64,
    metalness: 0.12,
  });
  const bathTileMat = new THREE.MeshStandardMaterial({
    color: 0x2b3340,
    roughness: 0.72,
    metalness: 0.08,
  });
  const woodFloorMat = new THREE.MeshStandardMaterial({
    color: 0x4f3b2b,
    roughness: 0.62,
    metalness: 0.08,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1e,
    roughness: 0.52,
    metalness: 0.1,
  });
  const warmWallMat = new THREE.MeshStandardMaterial({
    color: 0x2b2420,
    roughness: 0.72,
    metalness: 0.08,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2ad,
    roughness: 0.38,
    metalness: 0.06,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xbec7d1,
    roughness: 0.24,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xb6c1cc,
    roughness: 0.22,
    metalness: 0.9,
  });
  const porcelainMat = new THREE.MeshStandardMaterial({
    color: 0xaab2bd,
    roughness: 0.46,
    metalness: 0.04,
  });
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x222834,
    roughness: 0.42,
    metalness: 0.3,
  });
  const sofaMat = new THREE.MeshStandardMaterial({
    color: 0xd8d1c5,
    roughness: 0.88,
    metalness: 0.04,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0x283548,
    roughness: 0.9,
    metalness: 0.04,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    metalness: 0.1,
    toneMapped: true,
  });
  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xd9b97e,
    emissive: 0xfcd34d,
    emissiveIntensity: 0.58,
    roughness: 0.45,
    metalness: 0.05,
    toneMapped: true,
  });
  const coolMirrorMat = new THREE.MeshStandardMaterial({
    color: 0x5f738a,
    roughness: 0.2,
    metalness: 0.82,
  });
  const frostedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a3648,
    roughness: 0.62,
    metalness: 0.06,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const foliageDarkMat = new THREE.MeshStandardMaterial({
    color: 0x235c37,
    roughness: 0.88,
  });
  const foliageLightMat = new THREE.MeshStandardMaterial({
    color: 0x3a844f,
    roughness: 0.85,
  });

  const disposables: THREE.Texture[] = [];

  // ------------------------------------------------------------------
  // 1. High-Altitude Tower Shaft (raised above Ground Lobby!) & Planters
  // ------------------------------------------------------------------
  const groundY = 0.28;
  const lobbyCeilingY = 5.8;
  const shaftW = 54;
  const shaftD = 48;
  const shaftCenterX = cx + 10; // 86
  const shaftCenterZ = cz - 1; // 83
  const shaftHeight = roofY - 1.5 - lobbyCeilingY;
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(shaftW, shaftHeight, shaftD),
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: textures.towerSets[0].map,
      emissive: 0xffffff,
      emissiveMap: textures.towerSets[0].emissiveMap,
      emissiveIntensity: 1.0,
      roughness: 0.55,
      metalness: 0.62,
    })
  );
  shaft.position.set(shaftCenterX, lobbyCeilingY + shaftHeight * 0.5, shaftCenterZ);
  shaft.receiveShadow = true;
  group.add(shaft);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.65, roofY - 2, 0.65), cyanGlowMat);
      spine.position.set(
        shaftCenterX + sx * (shaftW * 0.5 + 0.2),
        (roofY - 2) * 0.5,
        shaftCenterZ + sz * (shaftD * 0.5 + 0.2)
      );
      group.add(spine);
    }
  }

  const addHangingGreenery = (x: number, y: number, z: number, length: number, alongX: boolean) => {
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? length : 1.5, 0.9, alongX ? 1.5 : length),
      obsidianMat
    );
    planter.position.set(x, y, z);
    group.add(planter);

    const count = Math.max(3, Math.floor(length / 2.8));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      const ox = alongX ? t * length : 0;
      const oz = alongX ? 0 : t * length;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.95 + (i % 2) * 0.28, 0),
        i % 2 === 0 ? foliageLightMat : foliageDarkMat
      );
      bush.position.set(x + ox, y + 0.85, z + oz);
      bush.scale.set(1.2, 0.72, 1.15);
      group.add(bush);

      const vineLen = 2.6 + (i % 3) * 1.65;
      const vine = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, vineLen, 0.45),
        i % 2 === 0 ? foliageDarkMat : foliageLightMat
      );
      vine.position.set(x + ox, y - vineLen * 0.5 - 0.1, z + oz + (alongX ? 0.65 : 0));
      group.add(vine);
    }
  };

  for (const lvl of [1, 2]) {
    const ly = roofY - lvl * 13;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 6.5, 1.6, shaftD + 6.5), obsidianMat);
    collar.position.set(shaftCenterX, ly, shaftCenterZ);
    const collarLed = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 6.8, 0.22, shaftD + 6.8), warmLedMat);
    collarLed.position.set(shaftCenterX, ly - 0.6, shaftCenterZ);
    group.add(collar, collarLed);

    addHangingGreenery(shaftCenterX - shaftW * 0.5 - 2.6, ly + 0.6, shaftCenterZ, 26, false);
    addHangingGreenery(shaftCenterX, ly + 0.6, shaftCenterZ + shaftD * 0.5 + 2.6, 36, true);
    addHangingGreenery(shaftCenterX + shaftW * 0.5 + 2.6, ly + 0.6, shaftCenterZ, 26, false);
  }

  // Helper: glass safety railings
  const addGlassRail = (x: number, z: number, length: number, alongX: boolean, baseY = roofY) => {
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? length : 0.16, 1.35, alongX ? 0.16 : length),
      glassMat
    );
    pane.position.set(x, baseY + 0.68, z);
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? length : 0.24, 0.1, alongX ? 0.24 : length),
      trussMat
    );
    cap.position.set(x, baseY + 1.38, z);
    group.add(pane, cap);
  };

  // Helper: indoor potted tree/plant
  const addIndoorTree = (x: number, y: number, z: number, scale = 1.0) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * scale, 0.58 * scale, 0.95 * scale, 10), obsidianMat);
    pot.position.set(x, y + 0.48 * scale, z);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68 * scale, 0.68 * scale, 0.08 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0x2f2419, roughness: 0.95 })
    );
    soil.position.set(x, y + 0.93 * scale, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * scale, 0.18 * scale, 2.5 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 })
    );
    trunk.position.set(x, y + 2.0 * scale, z);
    const crown1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45 * scale, 1), foliageLightMat);
    crown1.position.set(x, y + 3.45 * scale, z);
    const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0 * scale, 1), foliageDarkMat);
    crown2.position.set(x + 0.5 * scale, y + 2.85 * scale, z - 0.35 * scale);
    group.add(pot, soil, trunk, crown1, crown2);
  };

  // ------------------------------------------------------------------
  // 2. Massive Cantilevered Landing Terrace + Support Trusses
  // ------------------------------------------------------------------
  const padCenter = new THREE.Vector3(60, roofY + 0.16, 94);

  const padDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.9, 34), obsidianMat);
  padDeck.position.set(62, roofY - 0.95, 95);
  padDeck.receiveShadow = true;
  group.add(padDeck);

  [50, 62, 74].forEach((tx) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.6), trussMat);
    brace.position.set(tx, roofY - 10, 99);
    brace.rotation.x = 0.62;
    group.add(brace);
  });
  const westBrace = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 1.8), trussMat);
  westBrace.position.set(55, roofY - 8.5, 95);
  westBrace.rotation.z = 0.62;
  group.add(westBrace);

  // Expanded main deck supporting Hangar Bay & larger Penthouse Wing (x: [47..123], z: [53..113])
  const upperBase = new THREE.Mesh(new THREE.BoxGeometry(76, 2.0, 60), obsidianMat);
  upperBase.position.set(85, roofY - 1.0, 83);
  upperBase.receiveShadow = true;
  group.add(upperBase);

  // Under-truss bracing the east cantilevered penthouse extension
  [116, 116].forEach((tx, idx) => {
    const eBrace = new THREE.Mesh(new THREE.BoxGeometry(16, 1.5, 1.7), trussMat);
    eBrace.position.set(tx, roofY - 7.5, idx === 0 ? 68 : 98);
    eBrace.rotation.z = -0.58;
    group.add(eBrace);
  });

  const padSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 25),
    new THREE.MeshStandardMaterial({
      map: textures.safeHousePad,
      roughness: 0.48,
      metalness: 0.34,
    })
  );
  padSurface.rotation.x = -Math.PI * 0.5;
  padSurface.position.set(padCenter.x, roofY + 0.04, padCenter.z);
  padSurface.receiveShadow = true;
  group.add(padSurface);

  const padRim = new THREE.Mesh(new THREE.BoxGeometry(36.3, 0.28, 0.28), cyanGlowMat);
  padRim.position.set(62, roofY - 0.12, 112);
  const padRimW = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 34.3), cyanGlowMat);
  padRimW.position.set(44, roofY - 0.12, 95);
  group.add(padRim, padRimW);

  const runwayBeacons: THREE.MeshBasicMaterial[] = [];
  const beaconCoords: [number, number][] = [
    [46, 110], [56, 110], [66, 110], [74, 110],
    [46, 100], [46, 90], [46, 80],
    [74, 100], [74, 88],
  ];
  beaconCoords.forEach(([bx, bz]) => {
    const bm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bm);
    bulb.position.set(bx, roofY + 0.22, bz);
    group.add(bulb);
    runwayBeacons.push(bm);
  });

  addGlassRail(60, 111.6, 31, true);
  addGlassRail(44.4, 95, 33, false);

  const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 14), slateFloorMat);
  stepMesh.position.set(76.2, roofY + 0.12, 94);
  group.add(stepMesh);

  const holoRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    toneMapped: false,
  });
  const holoDockRing = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.14, 8, 40), holoRingMat);
  holoDockRing.rotation.x = Math.PI * 0.5;
  holoDockRing.position.set(padCenter.x, roofY + 0.35, padCenter.z);
  group.add(holoDockRing);

  const funnelMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const holoFunnel = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 7.2, 22, 24, 1, true), funnelMat);
  holoFunnel.position.set(padCenter.x, roofY + 11.2, padCenter.z);
  group.add(holoFunnel);

  const skyBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 6.2, 165, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  skyBeacon.position.set(padCenter.x, roofY + 84, padCenter.z);
  group.add(skyBeacon);

  // ------------------------------------------------------------------
  // 3. Covered Drive-In Hangar Bay (x: [47..78], z: [56..78])
  // ------------------------------------------------------------------
  const hangarFloor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 22), slateFloorMat);
  hangarFloor.position.set(62, roofY + 0.1, 67);
  hangarFloor.receiveShadow = true;
  group.add(hangarFloor);

  const hangarRoof = new THREE.Mesh(new THREE.BoxGeometry(31, 1.4, 24), obsidianMat);
  hangarRoof.position.set(62, roofY + 7.2, 67);
  const hangarBack = new THREE.Mesh(new THREE.BoxGeometry(30, 7.2, 0.8), trussMat);
  hangarBack.position.set(62, roofY + 3.6, 56.4);
  const hangarWest = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.2, 22), trussMat);
  hangarWest.position.set(47.4, roofY + 3.6, 67);
  group.add(hangarRoof, hangarBack, hangarWest);

  const hangarLight = new THREE.PointLight(0x7dd3fc, 1.8, 22, 2);
  hangarLight.position.set(62, roofY + 5.8, 67);
  group.add(hangarLight);
  for (const hx of [54, 62, 70]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 16), cyanGlowMat);
    strip.position.set(hx, roofY + 6.45, 67);
    group.add(strip);
  }

  const bayHeader = new THREE.Mesh(new THREE.BoxGeometry(28, 1.0, 1.4), obsidianMat);
  bayHeader.position.set(62, roofY + 6.4, 78);
  const bayLed = new THREE.Mesh(new THREE.BoxGeometry(26, 0.18, 0.2), cyanGlowMat);
  bayLed.position.set(62, roofY + 5.88, 78.6);
  group.add(bayHeader, bayLed);

  const diagTex1 = makeMonitorTexture('AEGIS BAY', 'SYSTEMS ONLINE', '#38bdf8');
  const diagTex2 = makeMonitorTexture('TELEMETRY', 'HOVER CELLS 100%', '#34d399');
  disposables.push(diagTex1, diagTex2);
  const mon1 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), new THREE.MeshBasicMaterial({ map: diagTex1, toneMapped: false }));
  mon1.position.set(55, roofY + 3.8, 57.0);
  const mon2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), new THREE.MeshBasicMaterial({ map: diagTex2, toneMapped: false }));
  mon2.position.set(69, roofY + 3.8, 57.0);
  group.add(mon1, mon2);

  for (const rx of [51, 73]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 4.2), obsidianMat);
    rack.position.set(rx, roofY + 1.4, 60.2);
    const rLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.12), cyanGlowMat);
    rLed.position.set(rx + (rx < 60 ? 0.92 : -0.92), roofY + 1.4, 61.6);
    group.add(rack, rLed);
  }

  const displaySlots = [
    new THREE.Vector3(56.5, roofY + 0.35, 67.5),
    new THREE.Vector3(67.5, roofY + 0.35, 67.5),
  ];
  displaySlots.forEach((slot) => {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.25, 24), obsidianMat);
    plinth.position.set(slot.x, roofY + 0.24, slot.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.08, 6, 32), cyanGlowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(slot.x, roofY + 0.32, slot.z);
    group.add(plinth, ring);
  });

  const displayVehicleGroup = new THREE.Group();
  group.add(displayVehicleGroup);
  let displayRotors: THREE.Group[] = [];

  const syncOwnedVehicles: SafeHouseRig['syncOwnedVehicles'] = (owned, active, accent, custom) => {
    while (displayVehicleGroup.children.length > 0) {
      const child = displayVehicleGroup.children[0];
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      displayVehicleGroup.remove(child);
    }
    displayRotors = [];

    const accentHex = ACCENT_PRESETS.find((a) => a.id === accent)?.hex ?? 0x38bdf8;
    const parkedInHangar = owned.filter((id) => id !== active);
    const showList: VehicleId[] = parkedInHangar.slice(0, 2);

    showList.forEach((vid, idx) => {
      if (!displaySlots[idx]) return;
      const mesh = buildExteriorVehicleMesh(vid, accentHex, custom);
      mesh.position.copy(displaySlots[idx]);
      mesh.scale.setScalar(1.18);
      mesh.rotation.y = Math.PI * 0.08 * (idx === 0 ? 1 : -1);
      displayVehicleGroup.add(mesh);
    });
  };

  addHangingGreenery(62, roofY + 7.2, 78.6, 28, true);

  // ------------------------------------------------------------------
  // 4. Expanded Split-Level Penthouse Wing (x: [78..122], z: [54..112])
  // ------------------------------------------------------------------
  const phX = 100;
  const phZ = 83;
  const phW = 44;
  const phD = 58;
  const phH = 9.2;

  const phFloor = new THREE.Mesh(new THREE.BoxGeometry(phW, 0.24, phD), woodFloorMat);
  phFloor.position.set(phX, roofY + 0.12, phZ);
  phFloor.receiveShadow = true;
  group.add(phFloor);

  // Warm ambient ceiling lights across the expanded penthouse
  const warmLight1 = new THREE.PointLight(0xffd28a, 2.0, 24, 2);
  warmLight1.position.set(92, roofY + 6.8, 96);
  const warmLight2 = new THREE.PointLight(0xffcf7d, 1.8, 22, 2);
  warmLight2.position.set(112, roofY + 6.4, 98);
  const warmLight3 = new THREE.PointLight(0xffe0a8, 1.6, 20, 2);
  warmLight3.position.set(108, roofY + 7.6, 65);
  const bathLight = new THREE.PointLight(0xffd2a0, 0.72, 10, 2);
  bathLight.position.set(83.2, roofY + 3.2, 62);
  group.add(warmLight1, warmLight2, warmLight3, bathLight);

  // Roof + Skylights over mezzanine & central atrium
  const phRoof = new THREE.Mesh(new THREE.BoxGeometry(phW + 4, 0.9, phD + 3), obsidianMat);
  phRoof.position.set(phX + 0.5, roofY + phH, phZ);
  group.add(phRoof);

  const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 22), trussMat);
  skylightFrame.position.set(102, roofY + phH + 0.5, 68);
  const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.12, 20.2), glassMat);
  skylightGlass.position.set(102, roofY + phH + 0.72, 68);
  group.add(skylightFrame, skylightGlass);

  addHangingGreenery(122.6, roofY + phH, 83, 44, false);
  addHangingGreenery(100, roofY + phH, 112.6, 36, true);

  // Structural corner & perimeter columns
  const colGeom = new THREE.BoxGeometry(0.65, phH, 0.65);
  [
    [78.4, 54.4], [121.6, 54.4], [78.4, 111.6], [121.6, 111.6],
    [100.0, 54.4], [100.0, 111.6], [121.6, 81.8], [121.6, 106.2],
    [78.4, 78.0],
  ].forEach(([x, z]) => {
    const col = new THREE.Mesh(colGeom, obsidianMat);
    col.position.set(x, roofY + phH * 0.5, z);
    group.add(col);
  });

  // Exterior walls: solid North wall, Panoramic East & South glass walls
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, 0.55), warmWallMat);
  northWall.position.set(phX, roofY + phH * 0.5, 54.2);
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(phW - 1, phH - 0.5, 0.18), glassMat);
  southGlass.position.set(phX, roofY + phH * 0.5, 111.6);
  // East wall north section (study) & south section (kitchen corner), leaving Balcony open at z: 82..106!
  const eastGlassNorth = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 27.6), glassMat);
  eastGlassNorth.position.set(121.6, roofY + phH * 0.5, 68.0);
  const eastGlassSouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 5.4), glassMat);
  eastGlassSouth.position.set(121.6, roofY + phH * 0.5, 108.9);
  group.add(northWall, southGlass, eastGlassNorth, eastGlassSouth);

  // West wall dividing penthouse from hangar (solid along bathroom/hangar z: 54..78) & glass beside terrace
  const frontX = 78.2;
  const doorCenterZ = 94;
  const westSolidHangar = new THREE.Mesh(new THREE.BoxGeometry(0.55, phH, 24.0), warmWallMat);
  westSolidHangar.position.set(frontX, roofY + phH * 0.5, 66.0);
  const westGlassMid = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 12.2), glassMat);
  westGlassMid.position.set(frontX, roofY + phH * 0.5, 84.1);
  const westGlassSouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 14.0), glassMat);
  westGlassSouth.position.set(frontX, roofY + phH * 0.5, 104.8);
  group.add(westSolidHangar, westGlassMid, westGlassSouth);

  // Automatic Sliding Glass Airlock Doors
  const doorMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 8.6), obsidianMat);
  doorFrameTop.position.set(frontX, roofY + 5.6, doorCenterZ);
  const entryGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 7.8), warmLedMat);
  entryGlow.position.set(frontX - 0.2, roofY + 5.3, doorCenterZ);
  group.add(doorFrameTop, entryGlow);

  const buildDoorLeaf = (side: -1 | 1) => {
    const leaf = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.2, 3.6), doorMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 3.65), obsidianMat);
    frame.position.y = 2.6;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.9, 0.08), cyanGlowMat);
    edge.position.z = side * -1.78;
    leaf.add(pane, frame, edge);
    leaf.position.set(frontX, roofY + 2.7, doorCenterZ + side * 1.8);
    return leaf;
  };
  const doorLeft = buildDoorLeaf(-1);
  const doorRight = buildDoorLeaf(1);
  group.add(doorLeft, doorRight);

  // ------------------------------------------------------------------
  // 5. Outdoor Overlook Balcony (x: [122..130.2], z: [80..108])
  // ------------------------------------------------------------------
  const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.3, 28), slateFloorMat);
  balcFloor.position.set(125.9, roofY + 0.12, 94);
  group.add(balcFloor);
  addGlassRail(130.1, 94, 27.6, false);
  addGlassRail(125.9, 107.9, 8.6, true);
  addGlassRail(125.9, 80.1, 8.6, true);

  for (const czOff of [88.5, 99.5]) {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.7), obsidianMat);
    seatBase.position.set(126.8, roofY + 0.5, czOff);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), sofaMat);
    cushion.position.set(126.8, roofY + 0.85, czOff);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 1.55), sofaMat);
    back.position.set(127.45, roofY + 1.15, czOff);
    group.add(seatBase, cushion, back);
  }
  // Glowing balcony holo fire-pit table
  const brazierBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.62, 16), obsidianMat);
  brazierBase.position.set(126.8, roofY + 0.54, 94);
  const brazierGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, toneMapped: false })
  );
  brazierGlow.position.set(126.8, roofY + 0.88, 94);
  group.add(brazierBase, brazierGlow);
  addIndoorTree(128.4, roofY + 0.26, 82.6, 0.72);
  addIndoorTree(128.4, roofY + 0.26, 105.4, 0.72);

  // ------------------------------------------------------------------
  // 6. Ground Floor — Living / Sitting Room (x: [80..103], z: [82..111])
  // ------------------------------------------------------------------
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x262f3e, roughness: 0.96 });
  const livingRug = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.05, 12.6), rugMat);
  livingRug.position.set(93.5, roofY + 0.26, 98.4);
  group.add(livingRug);

  // Spacious U-shaped modular sectional sofa
  const sofaEast = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.62, 10.6), sofaMat);
  sofaEast.position.set(99.0, roofY + 0.56, 98.5);
  const sofaEastBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.32, 10.6), sofaMat);
  sofaEastBack.position.set(100.05, roofY + 1.0, 98.5);

  const sofaSouth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.62, 2.4), sofaMat);
  sofaSouth.position.set(93.5, roofY + 0.56, 102.6);
  const sofaSouthBack = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.32, 0.52), sofaMat);
  sofaSouthBack.position.set(93.5, roofY + 1.0, 103.62);

  const sofaWest = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 5.4), sofaMat);
  sofaWest.position.set(88.4, roofY + 0.56, 99.8);
  const sofaWestBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.32, 5.4), sofaMat);
  sofaWestBack.position.set(87.38, roofY + 1.0, 99.8);
  group.add(sofaEast, sofaEastBack, sofaSouth, sofaSouthBack, sofaWest, sofaWestBack);

  // Throw pillows
  const pillowColors = [0x38bdf8, 0xfbbf24, 0x334155];
  [
    [99.4, 95.2], [99.4, 101.6], [91.4, 103.0], [95.6, 103.0], [88.0, 101.0],
  ].forEach(([px, pz], idx) => {
    const p = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.48, 0.24),
      new THREE.MeshStandardMaterial({ color: pillowColors[idx % pillowColors.length], roughness: 0.9 })
    );
    p.position.set(px, roofY + 1.08, pz);
    p.rotation.y = idx < 2 ? Math.PI * 0.5 : idx === 4 ? Math.PI * 0.5 : 0;
    p.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.14;
    group.add(p);
  });

  // Central holographic coffee table
  const holoTableBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.52, 2.7), walnutMat);
  holoTableBase.position.set(93.5, roofY + 0.52, 97.2);
  const holoTableTop = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 2.35), cyanGlowMat);
  holoTableTop.position.set(93.5, roofY + 0.82, 97.2);
  const holoCityHolo = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 0.98, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, wireframe: true, toneMapped: false })
  );
  holoCityHolo.position.set(93.5, roofY + 1.38, 97.2);
  group.add(holoTableBase, holoTableTop, holoCityHolo);

  // Vex's Smartwatch Pickup & Holo-Note left on the coffee table
  const watchPickupPos = new THREE.Vector3(92.25, roofY + 0.87, 97.6);
  const watchPickupGroup = new THREE.Group();
  watchPickupGroup.position.copy(watchPickupPos);

  const wpRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const wpRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 28), wpRingMat);
  wpRing.rotation.x = -Math.PI / 2;
  wpRing.position.y = 0.012;
  watchPickupGroup.add(wpRing);

  const wpWatchModel = new THREE.Group();
  wpWatchModel.position.set(-0.08, 0.09, 0.02);
  wpWatchModel.rotation.y = 0.55;
  const wpBandMat = new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.55, metalness: 0.25 });
  const wpCaseMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.28, metalness: 0.82 });
  const wpScreenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const wpBand = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 20), wpBandMat);
  wpBand.rotation.x = Math.PI / 2;
  wpBand.scale.set(1.05, 0.82, 1.0);
  const wpCase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.14), wpCaseMat);
  wpCase.position.set(0, 0.036, 0.068);
  wpCase.rotation.x = 0.22;
  const wpDial = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.105), wpScreenMat);
  wpDial.rotation.x = -Math.PI / 2 + 0.22;
  wpDial.position.set(0, 0.061, 0.072);
  const wpCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 10), wpCaseMat);
  wpCrown.rotation.z = Math.PI / 2;
  wpCrown.position.set(0.1, 0.036, 0.068);
  wpWatchModel.add(wpBand, wpCase, wpDial, wpCrown);
  watchPickupGroup.add(wpWatchModel);

  const wpNoteCanvas = document.createElement('canvas');
  wpNoteCanvas.width = 256;
  wpNoteCanvas.height = 128;
  const wnc = wpNoteCanvas.getContext('2d');
  if (wnc) {
    wnc.fillStyle = 'rgba(7, 17, 29, 0.94)';
    wnc.fillRect(0, 0, 256, 128);
    wnc.strokeStyle = '#38bdf8';
    wnc.lineWidth = 4;
    wnc.strokeRect(5, 5, 246, 118);
    wnc.fillStyle = '#38bdf8';
    wnc.font = '700 22px system-ui, sans-serif';
    wnc.fillText('NOTE FROM VEX', 20, 38);
    wnc.fillStyle = '#e2e8f0';
    wnc.font = '600 18px system-ui, sans-serif';
    wnc.fillText('Take this holo-watch.', 20, 72);
    wnc.fillStyle = '#94a3b8';
    wnc.font = '600 15px system-ui, sans-serif';
    wnc.fillText('Tap [E] to pick up & read', 20, 102);
  }
  const wpNoteTex = new THREE.CanvasTexture(wpNoteCanvas);
  wpNoteTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(wpNoteTex);
  const wpNoteChip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.21),
    new THREE.MeshBasicMaterial({ map: wpNoteTex, side: THREE.DoubleSide, toneMapped: false })
  );
  wpNoteChip.position.set(0.24, 0.16, -0.05);
  wpNoteChip.rotation.set(-0.42, -0.35, 0);
  watchPickupGroup.add(wpNoteChip);

  const wpLightBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.12, 1.05, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    })
  );
  wpLightBeacon.position.y = 0.54;
  watchPickupGroup.add(wpLightBeacon);
  group.add(watchPickupGroup);

  // Floating 75" Holo-TV / Media Wall Console along the south side facing the sofa
  const tvCredenza = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.86, 1.35), walnutMat);
  tvCredenza.position.set(93.5, roofY + 0.68, 110.2);
  const tvWallBack = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.4, 0.32), obsidianMat);
  tvWallBack.position.set(93.5, roofY + 2.8, 110.8);
  const tvTex = makeSkylineTvTexture();
  disposables.push(tvTex);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 3.6),
    new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false })
  );
  tvScreen.position.set(93.5, roofY + 2.95, 110.6);
  tvScreen.rotation.y = Math.PI;
  const tvSoundbar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 0.36), trussMat);
  tvSoundbar.position.set(93.5, roofY + 1.2, 110.1);
  const tvGlow = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.08), warmLedMat);
  tvGlow.position.set(93.5, roofY + 1.13, 109.54);
  group.add(tvCredenza, tvWallBack, tvScreen, tvSoundbar, tvGlow);

  // Arc floor lamp beside sofa
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.14, 14), obsidianMat);
  lampBase.position.set(100.6, roofY + 0.32, 104.6);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 10), chromeMat);
  lampPole.position.set(100.6, roofY + 2.0, 104.6);
  const lampShade = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), warmLedMat);
  lampShade.position.set(99.8, roofY + 3.45, 104.0);
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.05), chromeMat);
  lampArm.position.set(100.2, roofY + 3.68, 104.3);
  lampArm.rotation.y = 0.6;
  group.add(lampBase, lampPole, lampShade, lampArm);

  // Ceiling warm chandelier bars over living room
  for (const lz of [89, 95, 101]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.14, 0.22), warmLedMat);
    bar.position.set(93.5, roofY + phH - 0.55, lz);
    group.add(bar);
  }

  // Indoor architectural greenery
  addIndoorTree(81.6, roofY + 0.24, 108.4, 1.05);
  addIndoorTree(103.8, roofY + 0.24, 83.2, 0.85);

  // Clean Living-Room Media Console (no PC rig here — PC lives on the dual-monitor study desk!)
  const loungeConsolePos = new THREE.Vector3(97.8, roofY + 0.24, 84.2);
  const loungeConsole = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 1.45), obsidianMat);
  loungeConsole.position.set(loungeConsolePos.x, roofY + 0.78, loungeConsolePos.z);
  const loungeConsoleTop = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.08, 1.56), walnutMat);
  loungeConsoleTop.position.set(loungeConsolePos.x, roofY + 1.38, loungeConsolePos.z);
  const loungeArtTex = makeMonitorTexture('SKYLINE DRIFT', 'LOUNGE · AMBIENT', '#38bdf8', '#081426');
  disposables.push(loungeArtTex);
  const loungeTvHousing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 0.14), obsidianMat);
  loungeTvHousing.position.set(loungeConsolePos.x, roofY + 2.6, loungeConsolePos.z - 0.18);
  const loungeTvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.58, 1.68),
    new THREE.MeshBasicMaterial({ map: loungeArtTex, toneMapped: true })
  );
  loungeTvScreen.position.set(loungeConsolePos.x, roofY + 2.6, loungeConsolePos.z - 0.1);
  const loungeTvStand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.22), trussMat);
  loungeTvStand.position.set(loungeConsolePos.x, roofY + 1.66, loungeConsolePos.z - 0.2);
  group.add(loungeConsole, loungeConsoleTop, loungeTvHousing, loungeTvScreen, loungeTvStand);

  // ------------------------------------------------------------------
  // 7. Ground Floor — Modern Cyber-Kitchen & Dining (x: [104..121], z: [82..111])
  // ------------------------------------------------------------------
  const kitchenTile = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.04, 29.0), darkTileMat);
  kitchenTile.position.set(112.8, roofY + 0.26, 97.0);
  kitchenTile.receiveShadow = true;
  group.add(kitchenTile);

  // South Kitchen Counter Run (z: 109.5, x: [108.4..120.2]) — clear of fridge on left
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.38, 2.0), cabinetMat);
  counterBase.position.set(114.3, roofY + 0.93, 109.6);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(12.1, 0.14, 2.2), marbleMat);
  counterTop.position.set(114.3, roofY + 1.66, 109.6);
  const backsplash = new THREE.Mesh(new THREE.BoxGeometry(12.1, 1.9, 0.18), marbleMat);
  backsplash.position.set(114.3, roofY + 2.65, 110.62);
  const underCabLed = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.06, 0.08), warmLedMat);
  underCabLed.position.set(114.3, roofY + 3.45, 110.0);
  const upperCabs = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 1.15), cabinetMat);
  upperCabs.position.set(110.3, roofY + 4.2, 110.15);
  const upperCabsR = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.4, 1.15), cabinetMat);
  upperCabsR.position.set(118.2, roofY + 4.2, 110.15);
  group.add(counterBase, counterTop, backsplash, underCabLed, upperCabs, upperCabsR);

  // Double-Door Openable Stainless Smart Fridge (x: 106.4, z: 109.6) with lit shelved interior & hinged doors
  const fridgePos = new THREE.Vector3(106.4, roofY + 0.28, 107.15);
  const fridgeGroup = new THREE.Group();
  group.add(fridgeGroup);

  // Outer carcass walls framing an open front cavity (faces -Z into kitchen!)
  const fridgeBack = new THREE.Mesh(new THREE.BoxGeometry(2.65, 3.65, 0.22), obsidianMat);
  fridgeBack.position.set(106.4, roofY + 2.08, 110.59);
  const fridgeSideL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.65, 2.2), obsidianMat);
  fridgeSideL.position.set(105.16, roofY + 2.08, 109.6);
  const fridgeSideR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.65, 2.2), obsidianMat);
  fridgeSideR.position.set(107.64, roofY + 2.08, 109.6);
  const fridgeTop = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.2, 2.2), obsidianMat);
  fridgeTop.position.set(106.4, roofY + 3.81, 109.6);
  const fridgeMidDeck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 2.0), obsidianMat);
  fridgeMidDeck.position.set(106.4, roofY + 1.42, 109.55);
  const freezerDrawer = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.05, 2.05), stainlessMat);
  freezerDrawer.position.set(106.4, roofY + 0.82, 109.45);
  const handleF = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), chromeMat);
  handleF.rotation.z = Math.PI * 0.5;
  handleF.position.set(106.4, roofY + 1.15, 108.34);

  // Clean cool-white interior lining + 3 frosted shelves
  const fridgeInnerMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.45,
    metalness: 0.08,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.14,
  });
  const fridgeInnerBack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 0.06), fridgeInnerMat);
  fridgeInnerBack.position.set(106.4, roofY + 2.6, 110.45);
  fridgeGroup.add(fridgeBack, fridgeSideL, fridgeSideR, fridgeTop, fridgeMidDeck, freezerDrawer, handleF, fridgeInnerBack);

  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0.58,
  });
  const shelfYs = [roofY + 1.98, roofY + 2.58, roofY + 3.16];
  shelfYs.forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.045, 1.72), shelfMat);
    shelf.position.set(106.4, sy, 109.52);
    fridgeGroup.add(shelf);
  });

  // Soft bounded fridge interior light (only brightens when doors open!)
  const fridgeInteriorLight = new THREE.PointLight(0xbae6fd, 0.0, 4.8, 2);
  fridgeInteriorLight.position.set(106.4, roofY + 3.35, 109.1);
  fridgeGroup.add(fridgeInteriorLight);

  // Dynamic 3D food & drink props resting inside shelves (shown according to stored item count)
  const fridgeProps: THREE.Object3D[] = [];
  const propPalette = [0x38bdf8, 0x22d3ee, 0x4ade80, 0xf59e0b, 0xfb923c, 0x34d399];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const px = 105.62 + c * 0.52;
      const pz = 109.25 + ((idx % 2) * 0.34);
      const col = propPalette[idx % propPalette.length];
      let mesh: THREE.Mesh;
      if (idx % 3 === 0) {
        // Tall chilled bottle
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.13, 0.42, 10),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.25 })
        );
        mesh.position.set(px, shelfYs[r] + 0.23, pz);
      } else if (idx % 3 === 1) {
        // Bento / snack box
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.16, 0.26),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.1 })
        );
        mesh.position.set(px, shelfYs[r] + 0.1, pz);
      } else {
        // Energy can / ramen cup
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.1, 0.26, 10),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.45 })
        );
        mesh.position.set(px, shelfYs[r] + 0.15, pz);
      }
      fridgeGroup.add(mesh);
      fridgeProps.push(mesh);
    }
  }

  // Hinged French Doors (hinge at outer left x=105.12 and outer right x=107.68)
  const fridgeDoorLPivot = new THREE.Group();
  fridgeDoorLPivot.position.set(105.12, roofY + 2.62, 108.46);
  const fridgeDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.38, 0.16), stainlessMat);
  fridgeDoorL.position.set(0.63, 0, 0);
  const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.24, 8), chromeMat);
  handleL.position.set(1.1, -0.02, -0.15);
  const iceAlcove = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.08), obsidianMat);
  iceAlcove.position.set(0.56, -0.08, -0.09);
  fridgeDoorLPivot.add(fridgeDoorL, handleL, iceAlcove);

  const fridgeDoorRPivot = new THREE.Group();
  fridgeDoorRPivot.position.set(107.68, roofY + 2.62, 108.46);
  const fridgeDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.38, 0.16), stainlessMat);
  fridgeDoorR.position.set(-0.63, 0, 0);
  const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.24, 8), chromeMat);
  handleR.position.set(-1.1, -0.02, -0.15);
  const fridgeScreenTex = makeMonitorTexture('FRESH 3°C', 'PRESS [E] OPEN', '#38bdf8', '#0a1628');
  disposables.push(fridgeScreenTex);
  const fridgeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.92),
    new THREE.MeshBasicMaterial({ map: fridgeScreenTex, toneMapped: true })
  );
  fridgeScreen.position.set(-0.56, 0.12, -0.09);
  fridgeScreen.rotation.y = Math.PI;
  fridgeDoorRPivot.add(fridgeDoorR, handleR, fridgeScreen);
  fridgeGroup.add(fridgeDoorLPivot, fridgeDoorRPivot);

  // Subtle floor interaction ring in front of the smart fridge
  const fridgeBeaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.9, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  fridgeBeaconRing.rotation.x = -Math.PI * 0.5;
  fridgeBeaconRing.position.set(fridgePos.x, roofY + 0.3, fridgePos.z);
  group.add(fridgeBeaconRing);

  let fridgeTargetOpen = false;
  let fridgeOpenAmt = 0;
  const setFridgeOpen: SafeHouseRig['setFridgeOpen'] = (open) => {
    fridgeTargetOpen = open;
  };
  const syncFridgeItems: SafeHouseRig['syncFridgeItems'] = (count) => {
    const shown = Math.min(fridgeProps.length, Math.max(0, count));
    for (let i = 0; i < fridgeProps.length; i++) {
      fridgeProps[i].visible = i < shown;
    }
  };
  syncFridgeItems(6);

  // Induction Cooktop, Built-In Oven & Brushed-Steel Range Hood (x: 114.2)
  const cooktop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 1.4), obsidianMat);
  cooktop.position.set(114.2, roofY + 1.75, 109.55);
  group.add(cooktop);
  const burnerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  [
    [113.65, 109.25], [114.75, 109.25], [113.65, 109.85], [114.75, 109.85],
  ].forEach(([bx, bz]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 20), burnerMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(bx, roofY + 1.78, bz);
    group.add(ring);
  });
  const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 0.1), obsidianMat);
  ovenDoor.position.set(114.2, roofY + 0.92, 108.58);
  const ovenHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), chromeMat);
  ovenHandle.rotation.z = Math.PI * 0.5;
  ovenHandle.position.set(114.2, roofY + 1.32, 108.45);
  const hoodCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 1.85), stainlessMat);
  hoodCanopy.position.set(114.2, roofY + 4.1, 109.65);
  const hoodChimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.9, 0.85), stainlessMat);
  hoodChimney.position.set(114.2, roofY + 6.6, 109.95);
  group.add(ovenDoor, ovenHandle, hoodCanopy, hoodChimney);

  // Espresso Machine (x: 110.2)
  const espBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.72), obsidianMat);
  espBody.position.set(110.2, roofY + 2.09, 109.8);
  const espAccent = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.06), chromeMat);
  espAccent.position.set(110.2, roofY + 2.28, 109.42);
  group.add(espBody, espAccent);

  // Undermount Kitchen Sink & Curved Chrome Gooseneck Faucet (x: 118.2)
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 1.25), obsidianMat);
  sinkBasin.position.set(118.2, roofY + 1.73, 109.5);
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(118.2, roofY + 1.75, 110.2),
    new THREE.Vector3(118.2, roofY + 2.38, 110.2),
    new THREE.Vector3(118.2, roofY + 2.52, 109.85),
    new THREE.Vector3(118.2, roofY + 2.22, 109.58),
  ]);
  const faucet = new THREE.Mesh(new THREE.TubeGeometry(faucetCurve, 14, 0.04, 8, false), chromeMat);
  const soapBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 8), porcelainMat);
  soapBottle.position.set(119.2, roofY + 1.88, 110.0);
  group.add(sinkBasin, faucet, soapBottle);

  // Waterfall Marble Kitchen Island + 3 Bar Stools + Linear Pendant Lights
  const islandBody = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.42, 2.2), walnutMat);
  islandBody.position.set(113.0, roofY + 0.95, 103.5);
  const islandTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.16, 2.85), marbleMat);
  islandTop.position.set(113.0, roofY + 1.72, 103.5);
  const islandSideL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 2.85), marbleMat);
  islandSideL.position.set(107.98, roofY + 0.98, 103.5);
  const islandSideR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 2.85), marbleMat);
  islandSideR.position.set(118.02, roofY + 0.98, 103.5);
  const islandLed = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.08, 0.08), cyanGlowMat);
  islandLed.position.set(113.0, roofY + 0.3, 102.35);
  group.add(islandBody, islandTop, islandSideL, islandSideR, islandLed);

  [110.2, 113.0, 115.8].forEach((sx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.24, 1.05, 10), obsidianMat);
    leg.position.set(sx, roofY + 0.78, 101.4);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.16, 14), sofaMat);
    seat.position.set(sx, roofY + 1.32, 101.4);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.4, 6), obsidianMat);
    wire.position.set(sx, roofY + 6.8, 103.5);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), warmLedMat);
    bulb.position.set(sx, roofY + 4.55, 103.5);
    group.add(leg, seat, wire, bulb);
  });

  // Dining Table & 4 Chairs facing panoramic East Balcony opening
  const diningTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 7.2), walnutMat);
  diningTop.position.set(112.5, roofY + 1.42, 92.5);
  for (const [lx, lz] of [
    [111.2, 89.6], [113.8, 89.6], [111.2, 95.4], [113.8, 95.4],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 1.15, 8), obsidianMat);
    leg.position.set(lx, roofY + 0.82, lz);
    group.add(leg);
  }
  const fruitBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.28, 0.22, 12), porcelainMat);
  fruitBowl.position.set(112.5, roofY + 1.6, 92.5);
  const diningPendant = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 4.8), warmLedMat);
  diningPendant.position.set(112.5, roofY + 4.9, 92.5);
  group.add(diningTop, fruitBowl, diningPendant);

  for (const side of [-1, 1]) {
    for (const czOff of [90.8, 94.2]) {
      const cxPos = 112.5 + side * 2.15;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.85), sofaMat);
      seat.position.set(cxPos, roofY + 0.92, czOff);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.85), sofaMat);
      back.position.set(cxPos + side * 0.36, roofY + 1.38, czOff);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.26, 0.65, 8), obsidianMat);
      base.position.set(cxPos, roofY + 0.56, czOff);
      group.add(seat, back, base);
    }
  }

  // ------------------------------------------------------------------
  // 8. Ground Floor — Luxury Spa Bathroom (x: [78.6..87.8], z: [54.4..69.0])
  //    Frosted-glass partition walls + wide open doorway facing south at x: 81.6..85.2
  // ------------------------------------------------------------------
  const bathFloor = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.05, 14.6), bathTileMat);
  bathFloor.position.set(83.2, roofY + 0.26, 61.7);
  bathFloor.receiveShadow = true;
  group.add(bathFloor);

  // Bathroom acoustic ceiling slab (soft warm spa LED instead of harsh bright strip)
  const bathCeiling = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.28, 14.8), warmWallMat);
  bathCeiling.position.set(83.2, roofY + 4.15, 61.7);
  const bathLedMat = new THREE.MeshStandardMaterial({
    color: 0x8fa3b8,
    emissive: 0x8fb8d6,
    emissiveIntensity: 0.26,
    roughness: 0.55,
    metalness: 0.05,
    toneMapped: true,
  });
  const bathLedStrip = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.07, 0.16), bathLedMat);
  bathLedStrip.position.set(83.2, roofY + 3.98, 61.7);
  group.add(bathCeiling, bathLedStrip);

  // Smoked frosted glass partition east wall (separating bathroom from stairs) & south wall with open doorway
  const bathEastWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.0, 14.6), frostedGlassMat);
  bathEastWall.position.set(87.8, roofY + 2.24, 61.7);
  const bathSouthL = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.0, 0.28), frostedGlassMat);
  bathSouthL.position.set(80.1, roofY + 2.24, 69.0);
  const bathSouthR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.0, 0.28), frostedGlassMat);
  bathSouthR.position.set(86.5, roofY + 2.24, 69.0);
  const bathDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 0.34), obsidianMat);
  bathDoorHeader.position.set(83.4, roofY + 3.95, 69.0);
  group.add(bathEastWall, bathSouthL, bathSouthR, bathDoorHeader);

  // Sculpted Satin-Porcelain Toilet (x: 80.2, z: 57.4, facing east)
  const toiletPos = new THREE.Vector3(81.2, roofY + 0.28, 57.4);
  const toiletGroup = new THREE.Group();
  toiletGroup.position.set(80.2, roofY + 0.28, 57.4);
  const toiletPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.68, 16), porcelainMat);
  toiletPedestal.scale.set(1.35, 1, 0.92);
  toiletPedestal.position.set(0.55, 0.34, 0);
  const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.36, 0.48, 20), porcelainMat);
  toiletBowl.scale.set(1.28, 1, 0.92);
  toiletBowl.position.set(0.68, 0.66, 0);
  const toiletWaterMat = new THREE.MeshStandardMaterial({
    color: 0x3b6e8c,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
  });
  const toiletWater = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 0.04, 16), toiletWaterMat);
  toiletWater.scale.set(1.2, 1, 0.85);
  toiletWater.position.set(0.68, 0.86, 0);
  const toiletSeat = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 10, 22), porcelainMat);
  toiletSeat.rotation.x = Math.PI * 0.5;
  toiletSeat.scale.set(1.24, 0.9, 1);
  toiletSeat.position.set(0.68, 0.92, 0);
  const toiletLid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.07, 18), porcelainMat);
  toiletLid.scale.set(1.18, 1, 0.92);
  toiletLid.rotation.z = 1.42;
  toiletLid.position.set(0.18, 1.38, 0);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.25, 0.98), porcelainMat);
  toiletTank.position.set(-0.2, 1.18, 0);
  const toiletTankCap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 1.04), porcelainMat);
  toiletTankCap.position.set(-0.2, 1.82, 0);
  const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), chromeMat);
  flushBtn.position.set(-0.2, 1.88, 0);
  const tpBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), chromeMat);
  tpBar.rotation.x = Math.PI * 0.5;
  tpBar.position.set(0.42, 1.08, 0.85);
  const tpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 12), porcelainMat);
  tpRoll.rotation.x = Math.PI * 0.5;
  tpRoll.position.set(0.42, 1.08, 0.85);

  // Subtle curved stream mesh shown while peeing
  const peeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(1.42, 1.38, 0),
    new THREE.Vector3(1.06, 1.28, 0),
    new THREE.Vector3(0.7, 0.86, 0)
  );
  const peeStreamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const peeStreamMesh = new THREE.Mesh(new THREE.TubeGeometry(peeCurve, 12, 0.022, 6, false), peeStreamMat);
  peeStreamMesh.visible = false;

  const toiletBeaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.03, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, depthWrite: false })
  );
  toiletBeaconRing.rotation.x = Math.PI * 0.5;
  toiletBeaconRing.position.set(1.55, 0.03, 0);
  toiletGroup.add(toiletPedestal, toiletBowl, toiletWater, toiletSeat, toiletLid, toiletTank, toiletTankCap, flushBtn, tpBar, tpRoll, peeStreamMesh, toiletBeaconRing);
  group.add(toiletGroup);

  // Floating Vanity Sink & Soft Tone-Mapped Backlit Mirror (x: 79.8, z: 63.4, facing east)
  const vanityCab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 3.8), walnutMat);
  vanityCab.position.set(79.6, roofY + 1.18, 63.4);
  const vanityTop = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 3.92), marbleMat);
  vanityTop.position.set(79.6, roofY + 1.74, 63.4);
  const sinkVessel = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.34, 20), porcelainMat);
  sinkVessel.position.set(79.72, roofY + 1.94, 63.4);
  const sinkFaucet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.46, 10), chromeMat);
  sinkFaucet.position.set(79.16, roofY + 2.02, 63.4);
  const sinkSpout = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.06), chromeMat);
  sinkSpout.position.set(79.32, roofY + 2.22, 63.4);
  const mirrorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 2.05, 3.1),
    new THREE.MeshStandardMaterial({
      color: 0x3b4e63,
      emissive: 0x6ea0c2,
      emissiveIntensity: 0.22,
      roughness: 0.55,
      metalness: 0.15,
      toneMapped: true,
    })
  );
  mirrorFrame.position.set(78.66, roofY + 3.0, 63.4);
  const mirrorPane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.88, 2.92), coolMirrorMat);
  mirrorPane.position.set(78.68, roofY + 3.0, 63.4);
  const towelStack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.72), blanketMat);
  towelStack.position.set(79.65, roofY + 1.94, 64.65);
  group.add(vanityCab, vanityTop, sinkVessel, sinkFaucet, sinkSpout, mirrorFrame, mirrorPane, towelStack);

  // Walk-in Smoked-Glass Rain Shower (x: [84.4..87.5], z: [54.8..59.8])
  const showerPan = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 5.0), darkTileMat);
  showerPan.position.set(85.9, roofY + 0.34, 57.3);
  const showerDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), chromeMat);
  showerDrain.position.set(85.9, roofY + 0.42, 57.3);
  const showerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.45, 3.4), glassMat);
  showerGlass.position.set(84.35, roofY + 2.05, 56.5);
  const showerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 8), chromeMat);
  showerPipe.rotation.x = Math.PI * 0.5;
  showerPipe.position.set(86.0, roofY + 3.25, 55.1);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 18), chromeMat);
  showerHead.position.set(86.0, roofY + 3.18, 55.5);
  const mixerValve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12), chromeMat);
  mixerValve.rotation.x = Math.PI * 0.5;
  mixerValve.position.set(86.0, roofY + 2.05, 54.68);
  const bathMat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 1.15), blanketMat);
  bathMat.position.set(85.6, roofY + 0.3, 60.9);
  group.add(showerPan, showerDrain, showerGlass, showerPipe, showerHead, mixerValve, bathMat);

  // Sculpted Freestanding Soaking Bathtub (x: 85.85, z: 64.2) with Animated Fill Water & Steam Puffs
  const bathPos = new THREE.Vector3(85.85, roofY + 0.28, 64.2);
  const tubGroup = new THREE.Group();
  tubGroup.position.set(85.85, roofY + 0.28, 64.2);
  const tubOuterMat = new THREE.MeshStandardMaterial({
    color: 0x3b424d,
    roughness: 0.42,
    metalness: 0.18,
  });
  const tubRimL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.86, 3.3), tubOuterMat);
  tubRimL.position.set(-0.92, 0.43, 0);
  const tubRimR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.86, 3.3), tubOuterMat);
  tubRimR.position.set(0.92, 0.43, 0);
  const tubRimN = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.86, 0.2), tubOuterMat);
  tubRimN.position.set(0, 0.43, -1.55);
  const tubRimS = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.86, 0.2), tubOuterMat);
  tubRimS.position.set(0, 0.43, 1.55);
  const tubBase = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.18, 3.15), porcelainMat);
  tubBase.position.set(0, 0.09, 0);
  const tubTopCap = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 3.34), porcelainMat);
  tubTopCap.position.set(0, 0.87, 0);
  const tubHollowMask = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 2.86), darkTileMat);
  tubHollowMask.position.set(0, 0.865, 0);
  const tubFaucetPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.18, 12), chromeMat);
  tubFaucetPost.position.set(1.16, 0.59, -0.7);
  const tubSpout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.12), chromeMat);
  tubSpout.position.set(0.95, 1.12, -0.7);
  const bathWaterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.18,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.68,
  });
  const bathWater = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 2.88), bathWaterMat);
  bathWater.position.set(0, 0.34, 0);
  const bathBeaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.03, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.32, depthWrite: false })
  );
  bathBeaconRing.rotation.x = Math.PI * 0.5;
  bathBeaconRing.position.set(-1.7, 0.03, 0);

  const steamPuffs: THREE.Mesh[] = [];
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const steamGeo = new THREE.SphereGeometry(0.24, 8, 8);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(steamGeo, steamMat);
    p.position.set(((i % 3) - 1) * 0.45, 0.9 + (i * 0.18), (i < 3 ? -0.55 : 0.55));
    tubGroup.add(p);
    steamPuffs.push(p);
  }
  tubGroup.add(tubRimL, tubRimR, tubRimN, tubRimS, tubBase, tubTopCap, tubHollowMask, tubFaucetPost, tubSpout, bathWater, bathBeaconRing);
  group.add(tubGroup);

  let toiletActive = false;
  let bathActive = false;
  let bathWaterLevel = 0.28;

  // ------------------------------------------------------------------
  // 9. Ground Floor — East Office / Study Nook (under mezzanine)
  //    x: [104..121], z: [55..76] — ACTUAL Interactive AEGIS SAFE-01 PC!
  // ------------------------------------------------------------------
  const terminalPos = new THREE.Vector3(112.5, roofY + 0.24, 58.6);
  const officeRug = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.04, 10.0), rugMat);
  officeRug.position.set(112.5, roofY + 0.26, 62.5);
  const offDesk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 2.05), walnutMat);
  offDesk.position.set(terminalPos.x, roofY + 1.48, terminalPos.z);
  const offLegL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 1.8), obsidianMat);
  offLegL.position.set(110.2, roofY + 0.85, terminalPos.z);
  const offLegR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 1.8), obsidianMat);
  offLegR.position.set(114.8, roofY + 0.85, terminalPos.z);

  // Dual-monitor setup: Left monitor = LIVE interactive AEGIS-OS PC screen, Right monitor = Markets feed
  const termTex = makeMonitorTexture('SAFE - 01', 'STANDBY', '#34d399');
  disposables.push(termTex);
  const pcScreenMat = new THREE.MeshBasicMaterial({ map: termTex, side: THREE.FrontSide, toneMapped: true });
  const mainMonHousing = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.24, 0.1), obsidianMat);
  mainMonHousing.position.set(111.52, roofY + 2.34, 58.18);
  const mainMonStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.14), trussMat);
  mainMonStand.position.set(111.52, roofY + 1.72, 58.12);
  const termScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 1.1), pcScreenMat);
  termScreen.position.set(111.52, roofY + 2.34, 58.24);

  const offMonTex = makeMonitorTexture('DISP-02', 'STANDBY', '#38bdf8');
  disposables.push(offMonTex);
  const pcSecScreenMat = new THREE.MeshBasicMaterial({ map: offMonTex, side: THREE.FrontSide, toneMapped: true });
  const secMonHousing = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.04, 0.09), obsidianMat);
  secMonHousing.position.set(113.62, roofY + 2.28, 58.22);
  secMonHousing.rotation.y = -0.14;
  const secMonStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.12), trussMat);
  secMonStand.position.set(113.62, roofY + 1.7, 58.16);
  const pcSecScr = new THREE.Mesh(
    new THREE.PlaneGeometry(1.66, 0.92),
    pcSecScreenMat
  );
  pcSecScr.position.set(113.61, roofY + 2.28, 58.28);
  pcSecScr.rotation.y = -0.14;

  // Sleek PC tower + status LED strip + physical power switch button on right side of desk
  const pcTower = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.16, 0.98), obsidianMat);
  pcTower.position.set(114.68, roofY + 2.14, 58.52);
  const pcTowerLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    toneMapped: true,
  });
  const pcTowerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.82, 0.04), pcTowerLedMat);
  pcTowerStrip.position.set(114.68, roofY + 2.1, 59.02);
  const pcPowerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    toneMapped: true,
  });
  const pcPowerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), pcPowerMat);
  pcPowerBtn.rotation.x = Math.PI * 0.5;
  pcPowerBtn.position.set(114.68, roofY + 2.58, 59.02);

  // Keyboard & mouse on walnut desk surface
  const pcKb = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.38), trussMat);
  pcKb.position.set(111.72, roofY + 1.58, 59.06);
  const pcMouse = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.26), trussMat);
  pcMouse.position.set(112.56, roofY + 1.58, 59.06);

  const pcFocusEyePos = new THREE.Vector3(112.48, roofY + 2.42, 61.28);
  const pcFocusLookPos = new THREE.Vector3(112.48, roofY + 2.30, 58.24);

  const termRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.055, 6, 32), cyanGlowMat);
  termRing.rotation.x = Math.PI * 0.5;
  termRing.position.set(terminalPos.x, roofY + 0.28, 60.5);

  // Office swivel chair
  const oChairSeat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 1.05), obsidianMat);
  oChairSeat.position.set(112.5, roofY + 0.95, 60.8);
  const oChairBack = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.25, 0.18), obsidianMat);
  oChairBack.position.set(112.5, roofY + 1.62, 61.32);
  const oChairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.36, 0.65, 10), chromeMat);
  oChairStem.position.set(112.5, roofY + 0.58, 60.8);
  // Bookshelf along east study wall
  const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 8.6), obsidianMat);
  shelfFrame.position.set(120.5, roofY + 2.04, 65.5);
  group.add(
    officeRug,
    offDesk,
    offLegL,
    offLegR,
    mainMonHousing,
    mainMonStand,
    termScreen,
    secMonHousing,
    secMonStand,
    pcSecScr,
    pcTower,
    pcTowerStrip,
    pcPowerBtn,
    pcKb,
    pcMouse,
    termRing,
    oChairSeat,
    oChairBack,
    oChairStem,
    shelfFrame
  );
  for (let sy = 0; sy < 4; sy++) {
    const bookRow = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.42, 7.6),
      new THREE.MeshStandardMaterial({ color: sy % 2 === 0 ? 0x38bdf8 : 0xd97706, roughness: 0.72 })
    );
    bookRow.position.set(120.1, roofY + 0.95 + sy * 0.85, 65.5);
    group.add(bookRow);
  }

  // ------------------------------------------------------------------
  // 10. Grand Unobstructed Internal Staircase (Climbing NORTH from Sitting Room!)
  //     x: [88..94] (6m wide!), z: 80 (ground) -> 68 (mezzY = roofY + 4.4)
  // ------------------------------------------------------------------
  const stepCount = 12;
  for (let i = 0; i < stepCount; i++) {
    const t = (i + 0.5) / stepCount;
    const zPos = 80 - t * 12; // Climbing NORTH!
    const yPos = roofY + 0.24 + t * 4.16;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.26, 1.08), obsidianMat);
    tread.position.set(91, yPos, zPos);
    const treadLed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 0.1), warmLedMat);
    treadLed.position.set(91, yPos + 0.14, zPos + 0.48);
    group.add(tread, treadLed);
  }
  // Angled side stringer glass handrails ONLY on x=88.1 and x=93.9 (both ends 100% open!)
  for (const sx of [88.1, 93.9]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 12.8), trussMat);
    rail.position.set(sx, roofY + 3.45, 74);
    rail.rotation.x = Math.atan2(4.16, 12);
    const glassBal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 12.4), glassMat);
    glassBal.position.set(sx, roofY + 2.85, 74);
    glassBal.rotation.x = Math.atan2(4.16, 12);
    group.add(rail, glassBal);
  }

  // ------------------------------------------------------------------
  // 11. Upper Mezzanine Master Suite & Tech Armory (mezzY = roofY + 4.4)
  //     North main deck: x: [88..121.6], z: [54.4..68.2]
  //     East overlook wing: x: [94.2..121.6], z: [68.2..77.2]
  // ------------------------------------------------------------------
  const mezzNorth = new THREE.Mesh(new THREE.BoxGeometry(33.8, 0.42, 13.8), woodFloorMat);
  mezzNorth.position.set(104.8, mezzY - 0.21, 61.3);
  mezzNorth.receiveShadow = true;
  const mezzEast = new THREE.Mesh(new THREE.BoxGeometry(27.4, 0.42, 9.0), woodFloorMat);
  mezzEast.position.set(107.9, mezzY - 0.21, 72.7);
  mezzEast.receiveShadow = true;
  group.add(mezzNorth, mezzEast);

  // Glass overlook railings protecting every open mezzanine edge (leaving top of stairs x: 88..94, z=68 WIDE OPEN!)
  addGlassRail(107.9, 77.1, 27.2, true, mezzY);
  addGlassRail(94.2, 72.7, 9.0, false, mezzY);
  addGlassRail(88.2, 61.3, 13.6, false, mezzY);

  // Master Rest Pod Bed on Upper Mezzanine East Wing
  const bedPos = new THREE.Vector3(114.6, mezzY, 63.0);
  const bedRug = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.04, 9.6), rugMat);
  bedRug.position.set(113.8, mezzY + 0.02, 63.0);
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.56, 7.2), obsidianMat);
  bedBase.position.set(bedPos.x, mezzY + 0.28, bedPos.z);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.44, 6.5), sofaMat);
  mattress.position.set(bedPos.x, mezzY + 0.72, bedPos.z);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 6.62), blanketMat);
  blanket.position.set(bedPos.x - 0.9, mezzY + 0.94, bedPos.z);
  const podHead = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 7.4), trussMat);
  podHead.position.set(117.7, mezzY + 1.05, bedPos.z);
  const podLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 6.8), cyanGlowMat);
  podLed.position.set(117.22, mezzY + 1.78, bedPos.z);
  const bedPillow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 2.3), porcelainMat);
  bedPillow.position.set(116.5, mezzY + 1.0, bedPos.z - 1.45);
  const bedPillow2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 2.3), porcelainMat);
  bedPillow2.position.set(116.5, mezzY + 1.0, bedPos.z + 1.45);
  // Nightstands + glowing bedside lamps
  for (const nz of [58.4, 67.6]) {
    const ns = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 1.2), walnutMat);
    ns.position.set(116.8, mezzY + 0.42, nz);
    const lShade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 12), warmLedMat);
    lShade.position.set(116.8, mezzY + 1.12, nz);
    group.add(ns, lShade);
  }
  const bedSignTex = makeMonitorTexture('REST POD', 'SLEEP · ADVANCE +6H', '#fbbf24');
  disposables.push(bedSignTex);
  const bedSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.85),
    new THREE.MeshBasicMaterial({ map: bedSignTex, toneMapped: false })
  );
  bedSign.position.set(117.2, mezzY + 2.55, bedPos.z);
  bedSign.rotation.y = -Math.PI * 0.5;
  const bedBeaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.04, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65, toneMapped: false })
  );
  bedBeaconRing.rotation.x = Math.PI * 0.5;
  bedBeaconRing.position.set(110.2, mezzY + 0.05, bedPos.z);
  group.add(bedRug, bedBase, mattress, blanket, podHead, podLed, bedPillow, bedPillow2, bedSign, bedBeaconRing);

  // Upper Mezzanine Overlook Reading Chairs
  for (const lx of [106.5, 112.5]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 1.5), sofaMat);
    seat.position.set(lx, mezzY + 0.32, 73.2);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.3), sofaMat);
    back.position.set(lx, mezzY + 0.72, 73.85);
    group.add(seat, back);
  }

  // Illuminated 3D Tech-Stack Wardrobe / Gear Locker on Upper Mezzanine North Wall
  const wardrobeCenter = new THREE.Vector3(96.5, mezzY, 55.6);
  const wardrobePos = new THREE.Vector3(96.5, mezzY, 57.0);
  const wardW = 5.6;
  const wardD = 1.3;
  const wardH = 3.6;

  const wardCabinet = new THREE.Mesh(new THREE.BoxGeometry(wardW, wardH, wardD), obsidianMat);
  wardCabinet.position.set(wardrobeCenter.x, mezzY + wardH * 0.5, wardrobeCenter.z);
  const wardTrimTop = new THREE.Mesh(new THREE.BoxGeometry(wardW + 0.14, 0.12, wardD + 0.1), cyanGlowMat);
  wardTrimTop.position.set(wardrobeCenter.x, mezzY + wardH + 0.04, wardrobeCenter.z + 0.04);
  const wardBase = new THREE.Mesh(new THREE.BoxGeometry(wardW + 0.2, 0.22, wardD + 0.2), trussMat);
  wardBase.position.set(wardrobeCenter.x, mezzY + 0.11, wardrobeCenter.z + 0.06);
  group.add(wardCabinet, wardTrimTop, wardBase);

  const wardTex = makeMonitorTexture('TECH ARMORY', 'WEAPONS · SUITS · TECH', '#38bdf8');
  disposables.push(wardTex);
  const wardHeader = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.65),
    new THREE.MeshBasicMaterial({ map: wardTex, toneMapped: false })
  );
  wardHeader.position.set(wardrobeCenter.x, mezzY + wardH + 0.52, wardrobeCenter.z + 0.55);
  group.add(wardHeader);

  const bayOffsetsX = [-1.68, 0, 1.68];
  const bayColors = [0x34d399, 0x38bdf8, 0xfbbf24];
  const bayGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.05,
    metalness: 0.15,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  bayOffsetsX.forEach((ox, idx) => {
    const backGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 2.55),
      new THREE.MeshBasicMaterial({ color: bayColors[idx], transparent: true, opacity: 0.14 })
    );
    backGlow.position.set(wardrobeCenter.x + ox, mezzY + 1.62, wardrobeCenter.z + 0.56);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.65), trussMat);
    shelf.position.set(wardrobeCenter.x + ox, mezzY + 0.92, wardrobeCenter.z + 0.52);
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(1.44, 2.65, 0.05), bayGlassMat);
    glassPane.position.set(wardrobeCenter.x + ox, mezzY + 1.65, wardrobeCenter.z + 0.72);
    const stripTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.05, 0.08),
      new THREE.MeshBasicMaterial({ color: bayColors[idx], toneMapped: false })
    );
    stripTop.position.set(wardrobeCenter.x + ox, mezzY + 2.94, wardrobeCenter.z + 0.64);
    group.add(backGlow, shelf, glassPane, stripTop);
  });

  const wardBeaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.045, 6, 28),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62, toneMapped: false })
  );
  wardBeaconRing.rotation.x = Math.PI * 0.5;
  wardBeaconRing.position.set(wardrobePos.x, mezzY + 0.05, wardrobePos.z + 0.45);
  group.add(wardBeaconRing);

  const wardrobeLight = new THREE.PointLight(0x7dd3fc, 1.4, 9, 2);
  wardrobeLight.position.set(wardrobeCenter.x, mezzY + 2.6, wardrobeCenter.z + 1.7);
  group.add(wardrobeLight);

  const wardrobeDisplayGroup = new THREE.Group();
  wardrobeDisplayGroup.position.set(wardrobeCenter.x, mezzY, wardrobeCenter.z + 0.42);
  group.add(wardrobeDisplayGroup);

  const wardrobeSpinItems: THREE.Object3D[] = [];

  const syncWardrobe: SafeHouseRig['syncWardrobe'] = (
    ownedWeapons,
    equippedWeapon,
    ownedSuits,
    equippedSuit,
    ownedTechModules
  ) => {
    while (wardrobeDisplayGroup.children.length > 0) {
      const child = wardrobeDisplayGroup.children[0];
      disposeObject3D(child);
      wardrobeDisplayGroup.remove(child);
    }
    wardrobeSpinItems.length = 0;

    const wList = ownedWeapons.length > 0 ? ownedWeapons : (['pistol'] as WeaponId[]);
    wList.slice(0, 3).forEach((wid, idx) => {
      const built = buildWeaponMesh(wid);
      const isEquipped = wid === equippedWeapon;
      built.group.scale.setScalar(isEquipped ? 1.55 : 1.15);
      built.group.position.set(
        bayOffsetsX[0] + (idx - (wList.length - 1) * 0.5) * 0.14,
        1.42 + (idx === 0 ? 0.52 : idx === 1 ? 0.04 : -0.44),
        isEquipped ? 0.2 : 0.08
      );
      built.group.rotation.set(0.12, Math.PI * 0.5, isEquipped ? -0.18 : 0);
      wardrobeDisplayGroup.add(built.group);
      if (isEquipped) wardrobeSpinItems.push(built.group);
    });

    const suitSpec = SUIT_TIERS.find((s) => s.id === equippedSuit) ?? SUIT_TIERS[0];
    const handPedestal = new THREE.Group();
    handPedestal.position.set(bayOffsetsX[1], 1.52, 0.16);
    const leftHand = createPlayerHands(equippedSuit, 'left', 'open');
    leftHand.scale.setScalar(1.65);
    leftHand.position.set(-0.28, 0.05, 0);
    leftHand.rotation.set(-0.65, 0.22, -0.2);
    const rightHand = createPlayerHands(equippedSuit, 'right', 'open');
    rightHand.scale.setScalar(1.65);
    rightHand.position.set(0.28, 0.05, 0);
    rightHand.rotation.set(-0.65, -0.22, 0.2);
    const suitHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.018, 8, 28),
      new THREE.MeshBasicMaterial({ color: suitSpec.seamHex, toneMapped: false })
    );
    suitHalo.rotation.x = Math.PI * 0.5;
    suitHalo.position.y = -0.52;
    handPedestal.add(leftHand, rightHand, suitHalo);
    wardrobeDisplayGroup.add(handPedestal);
    wardrobeSpinItems.push(handPedestal);

    ownedSuits.forEach((sid, idx) => {
      const sSpec = SUIT_TIERS.find((t) => t.id === sid);
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.05, 0.1),
        new THREE.MeshBasicMaterial({ color: sSpec?.seamHex ?? 0x38bdf8, toneMapped: false })
      );
      pip.position.set(bayOffsetsX[1] + (idx - 1) * 0.34, 0.99, 0.34);
      wardrobeDisplayGroup.add(pip);
    });

    const techStep = TECH_MODULES.length > 3 ? 0.44 : 0.56;
    TECH_MODULES.forEach((mod, idx) => {
      const owned = ownedTechModules.includes(mod.id);
      if (owned) {
        const mesh = buildTechModuleMesh(mod.id);
        mesh.scale.setScalar(TECH_MODULES.length > 3 ? 1.02 : 1.18);
        mesh.position.set(bayOffsetsX[2], 1.18 + idx * techStep, 0.16);
        wardrobeDisplayGroup.add(mesh);
        wardrobeSpinItems.push(mesh);
      } else {
        const slotPad = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.05, 12), trussMat);
        slotPad.position.set(bayOffsetsX[2], 1.08 + idx * techStep, 0.16);
        wardrobeDisplayGroup.add(slotPad);
      }
    });
  };

  // ------------------------------------------------------------------
  // 11B. Physical Two-Stop Sky Elevator (Penthouse PH <-> Ground Lobby G)
  // ------------------------------------------------------------------
  const elevX = 82.0;
  const elevZ = 80.2;
  const elevW = 4.6;
  const elevD = 4.6;
  const elevH = 3.9;
  const elevFloorPH = roofY + 0.24;
  const elevFloorG = groundY;
  const elevDoorZ = elevZ + elevD * 0.5; // 82.5 (flush with enclosed ground lobby north wall!)
  const elevatorCenter = new THREE.Vector3(elevX, elevFloorPH, elevZ);

  const elevMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.82,
  });
  const elevDoorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.22,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const elevIndicatorPhTex = makeMonitorTexture('ELEVATOR · PH', 'RIDE TO GROUND LOBBY', '#38bdf8', '#06131f');
  const elevIndicatorGTex = makeMonitorTexture('ELEVATOR · G', 'EXIT SOUTH TO PLAZA', '#34d399', '#061b18');
  const elevPlazaTex = makeMonitorTexture('AEGIS RESIDENCES', 'LOBBY · 01', '#fbbf24', '#0b1220');
  const lobbyDirTex = makeMonitorTexture('AEGIS TOWER', 'PH: SAFE-01 · G: LOBBY', '#38bdf8', '#08121f');
  const lobbyConciergeTex = makeMonitorTexture('CONCIERGE', '24H CHECK-IN · ACCESS', '#fbbf24', '#16110a');
  const secPodiumTex = makeMonitorTexture('SECURITY', 'SCANNER ACTIVE', '#34d399', '#061914');
  const dummyElevTex1 = makeMonitorTexture('LIFT · B-02', 'RESIDENTS ONLY', '#94a3b8', '#0f172a');
  const dummyElevTex2 = makeMonitorTexture('LIFT · B-03', 'SERVICE BAY', '#f59e0b', '#171108');
  disposables.push(
    elevIndicatorPhTex,
    elevIndicatorGTex,
    elevPlazaTex,
    lobbyDirTex,
    lobbyConciergeTex,
    secPodiumTex,
    dummyElevTex1,
    dummyElevTex2
  );

  // Enclosed Luxury Ground-Floor Lobby Hall (x: [66.0..106.0], z: [82.5..105.6])
  const lobbyMinX = 66.0;
  const lobbyMaxX = 106.0;
  const lobbyMinZ = 82.5;
  const lobbyMaxZ = 105.6;
  const lobbyW = lobbyMaxX - lobbyMinX; // 40.0
  const lobbyD = lobbyMaxZ - lobbyMinZ; // 23.1
  const lobbyCenterX = (lobbyMinX + lobbyMaxX) * 0.5; // 86.0
  const lobbyCenterZ = (lobbyMinZ + lobbyMaxZ) * 0.5; // 94.05
  const lobbyDoorCenterX = elevX; // 82.0 aligned straight with elevator!
  const lobbyDoorOpenW = 7.6; // opening x: [78.2..85.8]

  const lobbyFloorSlab = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 2, 0.28, shaftD + 2), darkTileMat);
  lobbyFloorSlab.position.set(shaftCenterX, groundY - 0.14, shaftCenterZ);
  lobbyFloorSlab.receiveShadow = true;
  const lobbyCeiling = new THREE.Mesh(new THREE.BoxGeometry(shaftW, 0.35, shaftD), obsidianMat);
  lobbyCeiling.position.set(shaftCenterX, lobbyCeilingY, shaftCenterZ);
  group.add(lobbyFloorSlab, lobbyCeiling);

  // Matte dark slate/concrete hall floor (prevents mirror-like glare under Night elevator lights)
  const lobbyMarbleMat = new THREE.MeshStandardMaterial({
    color: 0x3b4452,
    roughness: 0.72,
    metalness: 0.06,
  });
  const lobbyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.08,
    metalness: 0.16,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const lobbyLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c28,
    roughness: 0.56,
    metalness: 0.08,
  });
  const lobbySofaMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.82,
    metalness: 0.06,
  });
  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a455,
    roughness: 0.28,
    metalness: 0.85,
  });

  const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(lobbyW, 0.04, lobbyD), lobbyMarbleMat);
  hallFloor.position.set(lobbyCenterX, groundY + 0.02, lobbyCenterZ);
  hallFloor.receiveShadow = true;
  const hallRunner = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, lobbyD - 0.4), darkTileMat);
  hallRunner.position.set(elevX, groundY + 0.026, lobbyCenterZ);
  group.add(hallFloor, hallRunner);

  for (const side of [-2.22, 2.22]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, lobbyD - 0.6), warmLedMat);
    strip.position.set(elevX + side, groundY + 0.04, lobbyCenterZ);
    group.add(strip);
  }

  // Coffered warm architectural ceiling baffles & recessed LED light strips
  for (let bz = 85.4; bz <= 103.4; bz += 3.6) {
    const baffle = new THREE.Mesh(new THREE.BoxGeometry(lobbyW - 1.2, 0.28, 0.42), walnutMat);
    baffle.position.set(lobbyCenterX, lobbyCeilingY - 0.3, bz);
    group.add(baffle);
    if (bz > 86 && bz < 103) {
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(lobbyW - 8.0, 0.08, 0.16), warmLedMat);
      ledBar.position.set(lobbyCenterX, lobbyCeilingY - 0.22, bz + 1.8);
      group.add(ledBar);
    }
  }

  // Bounded decay=2 indoor lobby lighting (prevents white blowout on Night)
  const lobbyLight1 = new THREE.PointLight(0xffe8c2, 1.7, 19, 2);
  lobbyLight1.position.set(elevX, 4.9, 89.5);
  const lobbyLight2 = new THREE.PointLight(0xffe0b2, 1.5, 18, 2);
  lobbyLight2.position.set(96.0, 4.9, 93.0);
  const lobbyLight3 = new THREE.PointLight(0xbae6fd, 1.3, 17, 2);
  lobbyLight3.position.set(elevX, 4.9, 102.5);
  group.add(lobbyLight1, lobbyLight2, lobbyLight3);

  // Outer tower structural piers outside the enclosed lobby walls
  [
    [61.2, 61.2], [110.8, 61.2], [61.2, 104.8], [110.8, 104.8],
  ].forEach(([px, pz]) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, lobbyCeilingY, 2.2), obsidianMat);
    pier.position.set(px, lobbyCeilingY * 0.5, pz);
    const pierStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, lobbyCeilingY - 0.4, 0.18), cyanGlowMat);
    pierStrip.position.set(px + (px < 86 ? 1.12 : -1.12), lobbyCeilingY * 0.5, pz + 1.0);
    group.add(pier, pierStrip);
  });

  // North Architectural Elevator Bank Wall (flush at z = 82.5, flanking working elevator x: 79.7..84.3)
  const northBankL = new THREE.Mesh(new THREE.BoxGeometry(13.6, lobbyCeilingY, 0.48), warmWallMat);
  northBankL.position.set(72.8, lobbyCeilingY * 0.5, lobbyMinZ - 0.16);
  const northBankR = new THREE.Mesh(new THREE.BoxGeometry(21.6, lobbyCeilingY, 0.48), warmWallMat);
  northBankR.position.set(95.2, lobbyCeilingY * 0.5, lobbyMinZ - 0.16);
  group.add(northBankL, northBankR);

  // Decorative vertical walnut slats on North wall
  for (let sx = 66.8; sx <= 105.2; sx += 1.2) {
    if (sx > 71.8 && sx < 76.6) continue;
    if (sx > 79.2 && sx < 84.8) continue;
    if (sx > 87.4 && sx < 92.2) continue;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.24, lobbyCeilingY - 0.4, 0.14), walnutMat);
    slat.position.set(sx, lobbyCeilingY * 0.5, lobbyMinZ + 0.12);
    group.add(slat);
  }

  // Two decorative flanking brushed-steel elevator bays (B-02 & B-03)
  const addStaticElevatorBay = (bx: number, tex: THREE.CanvasTexture) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.3, 0.24), obsidianMat);
    frame.position.set(bx, groundY + 2.15, lobbyMinZ + 0.1);
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.52, 3.65, 0.12), stainlessMat);
    doorL.position.set(bx - 0.78, groundY + 1.84, lobbyMinZ + 0.18);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.52, 3.65, 0.12), stainlessMat);
    doorR.position.set(bx + 0.78, groundY + 1.84, lobbyMinZ + 0.18);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.16), brassTrimMat);
    trim.position.set(bx, groundY + 3.72, lobbyMinZ + 0.2);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.54),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: true })
    );
    sign.position.set(bx, groundY + 4.32, lobbyMinZ + 0.26);
    group.add(frame, doorL, doorR, trim, sign);
  };
  addStaticElevatorBay(74.2, dummyElevTex1);
  addStaticElevatorBay(89.8, dummyElevTex2);

  // Directory screen (west) & Concierge backlit wall sign (east)
  const dirScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.5),
    new THREE.MeshBasicMaterial({ map: lobbyDirTex, toneMapped: true })
  );
  dirScreen.position.set(69.2, groundY + 2.55, lobbyMinZ + 0.22);
  const concSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.35),
    new THREE.MeshBasicMaterial({ map: lobbyConciergeTex, toneMapped: true })
  );
  concSign.position.set(97.0, groundY + 3.45, lobbyMinZ + 0.22);
  group.add(dirScreen, concSign);

  // Helper: Mullioned floor-to-ceiling curtain wall segment
  const addCurtainWallZ = (wx: number, zStart: number, zEnd: number) => {
    const len = zEnd - zStart;
    const midZ = (zStart + zEnd) * 0.5;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.18, lobbyCeilingY - 0.9, len), lobbyGlassMat);
    glass.position.set(wx, groundY + 0.85 + (lobbyCeilingY - 0.9) * 0.5, midZ);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, len), obsidianMat);
    base.position.set(wx, groundY + 0.44, midZ);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, len), obsidianMat);
    topBar.position.set(wx, lobbyCeilingY - 0.2, midZ);
    group.add(glass, base, topBar);
    const segs = Math.max(2, Math.round(len / 4.6));
    for (let i = 0; i <= segs; i++) {
      const mz = zStart + (i / segs) * len;
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.32, lobbyCeilingY, 0.24), obsidianMat);
      mull.position.set(wx, lobbyCeilingY * 0.5, mz);
      group.add(mull);
    }
  };
  const addCurtainWallX = (wz: number, xStart: number, xEnd: number) => {
    const len = xEnd - xStart;
    const midX = (xStart + xEnd) * 0.5;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(len, lobbyCeilingY - 0.9, 0.18), lobbyGlassMat);
    glass.position.set(midX, groundY + 0.85 + (lobbyCeilingY - 0.9) * 0.5, wz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.88, 0.42), obsidianMat);
    base.position.set(midX, groundY + 0.44, wz);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.35, 0.42), obsidianMat);
    topBar.position.set(midX, lobbyCeilingY - 0.2, wz);
    group.add(glass, base, topBar);
    const segs = Math.max(2, Math.round(len / 4.2));
    for (let i = 0; i <= segs; i++) {
      const mx = xStart + (i / segs) * len;
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.24, lobbyCeilingY, 0.32), obsidianMat);
      mull.position.set(mx, lobbyCeilingY * 0.5, wz);
      group.add(mull);
    }
  };

  // Enclose West, East & South walls (leaving 7.6m central South portal open for automatic sliding glass doors!)
  addCurtainWallZ(lobbyMinX, lobbyMinZ, lobbyMaxZ);
  addCurtainWallZ(lobbyMaxX, lobbyMinZ, lobbyMaxZ);
  addCurtainWallX(lobbyMaxZ, lobbyMinX, lobbyDoorCenterX - lobbyDoorOpenW * 0.5); // 66.0 .. 78.2
  addCurtainWallX(lobbyMaxZ, lobbyDoorCenterX + lobbyDoorOpenW * 0.5, lobbyMaxX); // 85.8 .. 106.0

  // Entrance Portal Frame, Exterior Canopy & Automatic Sliding Glass Doors
  const portalHeader = new THREE.Mesh(new THREE.BoxGeometry(lobbyDoorOpenW + 1.8, 1.55, 0.72), obsidianMat);
  portalHeader.position.set(lobbyDoorCenterX, lobbyCeilingY - 0.78, lobbyMaxZ);
  const portalCanopy = new THREE.Mesh(new THREE.BoxGeometry(lobbyDoorOpenW + 5.2, 0.36, 3.8), obsidianMat);
  portalCanopy.position.set(lobbyDoorCenterX, 4.45, lobbyMaxZ + 1.9);
  const canopyLed = new THREE.Mesh(new THREE.BoxGeometry(lobbyDoorOpenW + 4.8, 0.08, 0.14), warmLedMat);
  canopyLed.position.set(lobbyDoorCenterX, 4.24, lobbyMaxZ + 3.65);
  const portalJambL = new THREE.Mesh(new THREE.BoxGeometry(0.68, lobbyCeilingY, 0.68), obsidianMat);
  portalJambL.position.set(lobbyDoorCenterX - lobbyDoorOpenW * 0.5 - 0.15, lobbyCeilingY * 0.5, lobbyMaxZ);
  const portalJambR = portalJambL.clone();
  portalJambR.position.x = lobbyDoorCenterX + lobbyDoorOpenW * 0.5 + 0.15;
  const plazaArchSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 1.1),
    new THREE.MeshBasicMaterial({ map: elevPlazaTex, toneMapped: false })
  );
  plazaArchSign.position.set(lobbyDoorCenterX, 5.05, lobbyMaxZ + 0.42);
  const lobbyExitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.96),
    new THREE.MeshBasicMaterial({ map: elevPlazaTex, toneMapped: false })
  );
  lobbyExitSign.position.set(lobbyDoorCenterX, 4.85, lobbyMaxZ - 0.42);
  lobbyExitSign.rotation.y = Math.PI;
  group.add(portalHeader, portalCanopy, canopyLed, portalJambL, portalJambR, plazaArchSign, lobbyExitSign);

  const buildLobbySlideLeaf = (side: -1 | 1) => {
    const leaf = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.9, 0.14), elevDoorGlassMat);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.18, 0.2), obsidianMat);
    topRail.position.y = 1.92;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.22, 0.2), obsidianMat);
    botRail.position.y = -1.86;
    const leadEdge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.82, 0.18), cyanGlowMat);
    leadEdge.position.x = side * -1.86;
    leaf.add(pane, topRail, botRail, leadEdge);
    leaf.position.set(lobbyDoorCenterX + side * 1.9, groundY + 1.98, lobbyMaxZ);
    return leaf;
  };
  const lobbyDoorLeft = buildLobbySlideLeaf(-1);
  const lobbyDoorRight = buildLobbySlideLeaf(1);
  group.add(lobbyDoorLeft, lobbyDoorRight);

  // Security Scanner Stanchions & Security Guard Podium inside front door
  for (const sx of [78.8, 85.2]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.55, 0.85), stainlessMat);
    pylon.position.set(sx, groundY + 0.78, 102.6);
    const pGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.7), cyanGlowMat);
    pGlow.position.set(sx, groundY + 1.48, 102.6);
    group.add(pylon, pGlow);
  }
  const secPodium = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.18, 0.85), obsidianMat);
  secPodium.position.set(87.8, groundY + 0.59, 101.8);
  const secScr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.44),
    new THREE.MeshBasicMaterial({ map: secPodiumTex, toneMapped: false })
  );
  secScr.position.set(87.8, groundY + 1.32, 101.55);
  secScr.rotation.set(0.38, Math.PI, 0);
  group.add(secPodium, secScr);

  // Curved-feel Luxury Concierge Reception Desk (East-North side, clear of center corridor)
  const recBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.05, 1.95), walnutMat);
  recBase.position.set(96.8, groundY + 0.53, 88.8);
  const recTop = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 2.25), marbleMat);
  recTop.position.set(96.8, groundY + 1.12, 88.8);
  const recLed = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.08, 0.08), warmLedMat);
  recLed.position.set(96.8, groundY + 0.96, 89.8);
  group.add(recBase, recTop, recLed);
  for (const mx of [94.6, 99.0]) {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.08), obsidianMat);
    mon.position.set(mx, groundY + 1.5, 89.05);
    const monScr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.44),
      new THREE.MeshBasicMaterial({ map: lobbyDirTex, toneMapped: false })
    );
    monScr.position.set(mx, groundY + 1.5, 89.0);
    monScr.rotation.y = Math.PI;
    group.add(mon, monScr);
  }
  const recLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.25, 10), brassTrimMat);
  recLampBase.position.set(96.8, groundY + 1.32, 89.2);
  const recLampShade = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), warmLedMat);
  recLampShade.position.set(96.8, groundY + 1.56, 89.2);
  group.add(recLampBase, recLampShade);

  // Helper: Lobby plush sofa
  const addLobbySofa = (sx: number, sz: number, length: number, alongX: boolean, backDir: 1 | -1, mat: THREE.Material) => {
    const w = alongX ? length : 1.35;
    const d = alongX ? 1.35 : length;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, d), mat);
    seat.position.set(sx, groundY + 0.26, sz);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? length : 0.28, 0.94, alongX ? 0.28 : length),
      mat
    );
    back.position.set(
      sx + (alongX ? 0 : backDir * 0.54),
      groundY + 0.52,
      sz + (alongX ? backDir * 0.54 : 0)
    );
    const armOffset = length * 0.5 - 0.15;
    const armA = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? 0.3 : 1.35, 0.72, alongX ? 1.35 : 0.3),
      mat
    );
    armA.position.set(sx + (alongX ? -armOffset : 0), groundY + 0.4, sz + (alongX ? 0 : -armOffset));
    const armB = armA.clone();
    if (alongX) armB.position.x = sx + armOffset;
    else armB.position.z = sz + armOffset;
    group.add(seat, back, armA, armB);
  };

  // West Waiting Lounge (Rugs, 2 sofas, 1 armchair, coffee table, lamp, plants)
  const wRug = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.04, 11.2), rugMat);
  wRug.position.set(72.6, groundY + 0.04, 94.0);
  group.add(wRug);
  addLobbySofa(72.6, 90.0, 5.2, true, -1, lobbyLeatherMat); // north sofa faces South (+Z)
  addLobbySofa(72.6, 98.0, 5.2, true, 1, lobbyLeatherMat);  // south sofa faces North (-Z)
  addLobbySofa(68.8, 94.0, 1.9, false, -1, lobbySofaMat);   // west armchair faces East (+X)
  const wTable = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.46, 1.7), walnutMat);
  wTable.position.set(72.6, groundY + 0.25, 94.0);
  const wTableTop = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 1.8), marbleMat);
  wTableTop.position.set(72.6, groundY + 0.5, 94.0);
  const wVase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.36, 10), porcelainMat);
  wVase.position.set(72.6, groundY + 0.72, 94.0);
  const wFoliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), foliageLightMat);
  wFoliage.position.set(72.6, groundY + 1.0, 94.0);
  group.add(wTable, wTableTop, wVase, wFoliage);

  // East Waiting Lounge (Rug, sofa, armchair, coffee table, plants)
  const eRug = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.04, 7.6), rugMat);
  eRug.position.set(97.2, groundY + 0.04, 97.8);
  group.add(eRug);
  addLobbySofa(97.2, 100.6, 5.6, true, 1, lobbySofaMat); // faces North (-Z) toward reception
  addLobbySofa(101.6, 97.4, 1.9, false, 1, lobbyLeatherMat); // faces West (-X)
  const eTable = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.46, 1.5), walnutMat);
  eTable.position.set(97.2, groundY + 0.25, 97.0);
  const eTableTop = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 1.6), marbleMat);
  eTableTop.position.set(97.2, groundY + 0.5, 97.0);
  group.add(eTable, eTableTop);

  // Tall lobby indoor trees framing corners
  addIndoorTree(68.2, groundY + 0.04, 85.4, 0.92);
  addIndoorTree(68.2, groundY + 0.04, 103.2, 0.92);
  addIndoorTree(103.8, groundY + 0.04, 84.8, 0.92);
  addIndoorTree(103.8, groundY + 0.04, 103.2, 0.92);

  // Build & mount animated Lobby NPCs (security, receptionists, seated guests, walkers)
  const lobbyNpcs = buildLobbyNpcs(groundY + 0.04);
  group.add(lobbyNpcs.group);

  // Open-Sky South Plaza outside the automatic sliding doors (z: 106.5..123)
  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 17), slateFloorMat);
  plazaPad.position.set(elevX, groundY - 0.02, 114.8);
  plazaPad.receiveShadow = true;
  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(4.0, 4.35, 36),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, side: THREE.DoubleSide, toneMapped: false })
  );
  plazaRing.rotation.x = -Math.PI * 0.5;
  plazaRing.position.set(elevX, groundY + 0.04, 115.6);
  // Decorative plaza planters flanking the entrance canopy
  for (const px of [72.4, 91.6]) {
    const pBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 1.4), obsidianMat);
    pBox.position.set(px, groundY + 0.36, 108.4);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), foliageDarkMat);
    bush.scale.set(1.5, 0.65, 0.8);
    bush.position.set(px, groundY + 1.0, 108.4);
    group.add(pBox, bush);
  }
  group.add(plazaPad, plazaRing);

  // Vertical glowing elevator guide rails running full tower height
  const railHeight = elevFloorPH + elevH - groundY;
  for (const rx of [-elevW * 0.5 + 0.14, elevW * 0.5 - 0.14]) {
    for (const rz of [-elevD * 0.5 + 0.14, elevD * 0.5 - 0.14]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, railHeight, 0.18), elevMetalMat);
      rail.position.set(elevX + rx, groundY + railHeight * 0.5, elevZ + rz);
      group.add(rail);
    }
  }
  // Vertical cyan shaft beacon strip visible inside the ground lobby
  const shaftGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, lobbyCeilingY - 0.4, 0.1),
    cyanGlowMat
  );
  shaftGlowStrip.position.set(elevX - elevW * 0.5 - 0.1, lobbyCeilingY * 0.5, elevDoorZ + 0.1);
  const shaftGlowStripR = shaftGlowStrip.clone();
  shaftGlowStripR.position.x = elevX + elevW * 0.5 + 0.1;
  group.add(shaftGlowStrip, shaftGlowStripR);

  // Helper to build landing enclosure + sliding doors + indicator sign at PH or G
  const buildElevatorLanding = (baseY: number, signTex: THREE.CanvasTexture, accentHex: number) => {
    const landing = new THREE.Group();
    // Recessed side/back housing walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(elevW + 0.36, elevH + 0.5, 0.32), obsidianMat);
    backWall.position.set(elevX, baseY + (elevH + 0.5) * 0.5, elevZ - elevD * 0.5 - 0.08);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, elevH + 0.5, elevD + 0.2), obsidianMat);
    leftWall.position.set(elevX - elevW * 0.5 - 0.08, baseY + (elevH + 0.5) * 0.5, elevZ);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, elevH + 0.5, elevD + 0.2), obsidianMat);
    rightWall.position.set(elevX + elevW * 0.5 + 0.08, baseY + (elevH + 0.5) * 0.5, elevZ);
    // Front doorway jambs & header
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.68, elevH + 0.5, 0.36), elevMetalMat);
    jambL.position.set(elevX - elevW * 0.5 + 0.24, baseY + (elevH + 0.5) * 0.5, elevDoorZ);
    const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.68, elevH + 0.5, 0.36), elevMetalMat);
    jambR.position.set(elevX + elevW * 0.5 - 0.24, baseY + (elevH + 0.5) * 0.5, elevDoorZ);
    const header = new THREE.Mesh(new THREE.BoxGeometry(elevW + 0.44, 0.72, 0.42), obsidianMat);
    header.position.set(elevX, baseY + elevH + 0.22, elevDoorZ);
    // Floor indicator strip above door (capped emissive, tone-mapped so Night stays crisp)
    const stripMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.32,
      toneMapped: true,
    });
    const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.1), stripMat);
    statusStrip.position.set(elevX, baseY + elevH - 0.12, elevDoorZ + 0.22);
    // Overhead illuminated sign
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 0.62),
      new THREE.MeshBasicMaterial({ map: signTex, toneMapped: true })
    );
    sign.position.set(elevX, baseY + elevH + 0.48, elevDoorZ + 0.24);
    // Subtle threshold beacon ring on the floor outside the doors
    const floorRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.04, 6, 28),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.52,
        toneMapped: true,
      })
    );
    floorRing.rotation.x = Math.PI * 0.5;
    floorRing.position.set(elevX, baseY + 0.04, elevDoorZ + 1.4);

    // Sliding door leaves (split at elevX, slide apart ±1.48m)
    const leafGeo = new THREE.BoxGeometry(1.66, elevH - 0.22, 0.12);
    const doorL = new THREE.Group();
    const paneL = new THREE.Mesh(leafGeo, elevDoorGlassMat);
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, elevH - 0.22, 0.15), stripMat);
    trimL.position.x = 0.8;
    doorL.add(paneL, trimL);
    doorL.position.set(elevX - 0.83, baseY + (elevH - 0.22) * 0.5, elevDoorZ);

    const doorR = new THREE.Group();
    const paneR = new THREE.Mesh(leafGeo, elevDoorGlassMat);
    const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.08, elevH - 0.22, 0.15), stripMat);
    trimR.position.x = -0.8;
    doorR.add(paneR, trimR);
    doorR.position.set(elevX + 0.83, baseY + (elevH - 0.22) * 0.5, elevDoorZ);

    landing.add(backWall, leftWall, rightWall, jambL, jambR, header, statusStrip, sign, floorRing, doorL, doorR);
    group.add(landing);
    return { doorL, doorR, stripMat, floorRing };
  };

  const landPH = buildElevatorLanding(elevFloorPH, elevIndicatorPhTex, 0x38bdf8);
  const landG = buildElevatorLanding(elevFloorG, elevIndicatorGTex, 0x34d399);

  // Moving Elevator Cab (floor, ceiling, warm light, back/side walls with viewing windows)
  const elevCab = new THREE.Group();
  elevCab.position.set(elevX, elevFloorPH, elevZ);
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(elevW - 0.36, 0.16, elevD - 0.36), darkTileMat);
  cabFloor.position.y = -0.06;
  const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(elevW - 0.36, 0.18, elevD - 0.36), obsidianMat);
  cabCeil.position.y = elevH - 0.18;
  const cabLight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 2.2), warmLedMat);
  cabLight.position.y = elevH - 0.29;
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(elevW - 0.42, elevH - 0.2, 0.12), elevMetalMat);
  cabBack.position.set(0, (elevH - 0.2) * 0.5, -elevD * 0.5 + 0.24);
  const cabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, elevH - 0.2, elevD - 0.42), elevMetalMat);
  cabLeft.position.set(-elevW * 0.5 + 0.24, (elevH - 0.2) * 0.5, 0);
  const cabRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, elevH - 0.2, elevD - 0.42), elevMetalMat);
  cabRight.position.set(elevW * 0.5 - 0.24, (elevH - 0.2) * 0.5, 0);
  const cabRail = new THREE.Mesh(new THREE.BoxGeometry(elevW - 0.9, 0.06, 0.06), chromeMat);
  cabRail.position.set(0, 1.15, -elevD * 0.5 + 0.42);
  const cabBaseTrim = new THREE.Mesh(new THREE.BoxGeometry(elevW - 0.56, 0.06, 0.08), cyanGlowMat);
  cabBaseTrim.position.set(0, 0.05, -elevD * 0.5 + 0.34);
  elevCab.add(cabFloor, cabCeil, cabLight, cabBack, cabLeft, cabRight, cabRail, cabBaseTrim);
  group.add(elevCab);

  // Elevator two-stop state machine
  let elevFloor: 'penthouse' | 'ground' = 'penthouse';
  let elevState: ElevatorState = 'idle_ph';
  let elevCabY = elevFloorPH;
  let elevTransitTimer = 0;
  let elevDoorPHOpen = 0;
  let elevDoorGOpen = 0;
  let elevTargetFloor: 'penthouse' | 'ground' = 'ground';
  const ELEV_CLOSE_DUR = 0.28;
  const ELEV_TRANSIT_DUR = 2.5;
  const ELEV_OPEN_DUR = 0.35;

  const isInsideElevatorShaft: SafeHouseRig['isInsideElevatorShaft'] = (x, z) =>
    x >= elevX - elevW * 0.5 + 0.1 &&
    x <= elevX + elevW * 0.5 - 0.1 &&
    z >= elevZ - elevD * 0.5 + 0.1 &&
    z <= elevZ + elevD * 0.5 + 0.15;

  const isUnderGroundLobby: SafeHouseRig['isUnderGroundLobby'] = (x, y, z) =>
    y < 14 && x >= 58 && x <= 114 && z >= 58 && z <= 107.6;

  const rideElevator: SafeHouseRig['rideElevator'] = (target) => {
    if (elevState !== 'idle_ph' && elevState !== 'idle_ground') return false;
    const desired = target ?? (elevFloor === 'penthouse' ? 'ground' : 'penthouse');
    if (desired === elevFloor) return false;
    elevTargetFloor = desired;
    elevState = 'closing';
    elevTransitTimer = 0;
    return true;
  };

  const getElevatorSnapshot: SafeHouseRig['getElevatorSnapshot'] = () => ({
    floor: elevFloor,
    state: elevState,
    cabY: elevCabY,
    doorOpen: elevFloor === 'penthouse' ? elevDoorPHOpen : elevDoorGOpen,
  });

  scene.add(group);

  let doorOpenAmount = 0;
  let wasOpen = false;

  let lobbyDoorOpenAmount = 0;
  let lobbyDoorWasOpen = false;

  // ------------------------------------------------------------------
  // 12. Solid On-Foot AABB Colliders
  // ------------------------------------------------------------------
  interface OnFootBox {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minY: number;
    maxY: number;
    doorKind?: 'terrace' | 'elevPH' | 'elevG' | 'lobbyDoor';
  }
  const footBoxes: OnFootBox[] = [];
  const addBox = (
    cxBox: number,
    czBox: number,
    w: number,
    d: number,
    minY: number,
    maxY: number,
    doorKind?: 'terrace' | 'elevPH' | 'elevG' | 'lobbyDoor'
  ) => {
    footBoxes.push({
      minX: cxBox - w * 0.5,
      maxX: cxBox + w * 0.5,
      minZ: czBox - d * 0.5,
      maxZ: czBox + d * 0.5,
      minY,
      maxY,
      doorKind,
    });
  };

  // Landing terrace safety railings
  addBox(60, 111.6, 32, 0.55, roofY, roofY + 2.5);
  addBox(44.4, 95, 0.55, 34, roofY, roofY + 2.5);

  // Hangar walls & tool racks
  addBox(62, 56.4, 30.5, 1.1, roofY, roofY + 7.5);
  addBox(47.4, 67, 1.1, 22.5, roofY, roofY + 7.5);
  addBox(51, 60.2, 2.0, 4.4, roofY, roofY + 3.0);
  addBox(73, 60.2, 2.0, 4.4, roofY, roofY + 3.0);

  // Penthouse exterior walls
  addBox(phX, 54.2, phW + 0.4, 0.85, roofY, roofY + phH);
  addBox(phX, 111.6, phW + 0.4, 0.7, roofY, roofY + phH);
  addBox(121.6, 68.0, 0.65, 27.6, roofY, roofY + phH);
  addBox(121.6, 108.9, 0.65, 5.4, roofY, roofY + phH);

  // Outdoor overlook balcony glass safety railings
  addBox(130.1, 94, 0.55, 28.0, roofY, roofY + 2.5);
  addBox(125.9, 107.9, 8.8, 0.55, roofY, roofY + 2.5);
  addBox(125.9, 80.1, 8.8, 0.55, roofY, roofY + 2.5);

  // West wall dividing penthouse from landing pad & hangar (leaving sliding door z: 90.2..97.8 OPEN!)
  addBox(frontX, 66.0, 0.7, 24.0, roofY, roofY + phH);
  addBox(frontX, 84.1, 0.6, 12.2, roofY, roofY + phH);
  addBox(frontX, 104.8, 0.6, 14.0, roofY, roofY + phH);
  addBox(frontX, doorCenterZ, 0.5, 7.6, roofY, roofY + 5.6, 'terrace');

  // Grand staircase side guard rails ONLY at x=88.1 and x=93.9 (south entry & north landing 100% OPEN!)
  addBox(88.0, 74.0, 0.36, 12.0, roofY, mezzY + 1.5);
  addBox(94.0, 74.0, 0.36, 12.0, roofY, mezzY + 1.5);

  // Bathroom frosted-glass partition walls (open doorway x: 81.6..85.2, z=69.0!)
  addBox(87.8, 61.7, 0.42, 14.6, roofY, roofY + 4.1);
  addBox(80.1, 69.0, 3.0, 0.42, roofY, roofY + 4.1);
  addBox(86.5, 69.0, 2.6, 0.42, roofY, roofY + 4.1);
  addBox(80.6, 57.4, 1.8, 1.4, roofY, roofY + 2.0); // toilet
  addBox(79.6, 63.4, 1.6, 3.9, roofY, roofY + 2.2); // vanity
  addBox(84.35, 56.5, 0.25, 3.4, roofY, roofY + 3.4); // shower glass screen
  addBox(85.85, 64.2, 2.05, 3.3, roofY, roofY + 1.2); // soaking bathtub

  // Ground floor living room furniture
  addBox(99.0, 98.5, 2.8, 10.8, roofY, roofY + 1.8);
  addBox(93.5, 102.6, 9.8, 2.6, roofY, roofY + 1.8);
  addBox(88.4, 99.8, 2.6, 5.6, roofY, roofY + 1.8);
  addBox(93.5, 97.2, 4.4, 2.9, roofY, roofY + 1.8);
  addBox(93.5, 110.2, 8.6, 1.6, roofY, roofY + 3.5);
  addBox(loungeConsolePos.x, loungeConsolePos.z, 4.6, 1.7, roofY, roofY + 2.6);
  addBox(81.6, 108.4, 1.8, 1.8, roofY, roofY + 3.0);

  // Kitchen & dining colliders
  addBox(114.3, 109.6, 12.1, 2.2, roofY, roofY + 2.2);
  addBox(106.4, 109.6, 2.7, 2.4, roofY, roofY + 3.7); // fridge
  addBox(113.0, 103.5, 10.2, 2.85, roofY, roofY + 2.0); // island
  addBox(112.5, 92.5, 3.4, 7.4, roofY, roofY + 1.8); // dining table

  // Office nook colliders
  addBox(112.5, 58.6, 4.8, 2.2, roofY, roofY + 2.0);
  addBox(120.5, 65.5, 1.3, 8.8, roofY, roofY + 3.6);

  // Upper Mezzanine railings, bed & wardrobe (active only when upstairs!)
  addBox(107.9, 77.1, 27.6, 0.55, mezzY - 0.2, mezzY + 2.4);
  addBox(94.2, 72.7, 0.55, 9.2, mezzY - 0.2, mezzY + 2.4);
  addBox(88.2, 61.3, 0.55, 13.8, mezzY - 0.2, mezzY + 2.4);
  addBox(bedPos.x, bedPos.z, 6.4, 7.4, mezzY - 0.2, mezzY + 2.2);
  addBox(wardrobeCenter.x, wardrobeCenter.z, wardW + 0.2, wardD + 0.15, mezzY - 0.2, mezzY + wardH);

  // Elevator shaft interior/exterior AABB walls (Penthouse & Ground — no phasing into empty shaft!)
  const addElevatorWalls = (baseY: number, topY: number, doorKind: 'elevPH' | 'elevG') => {
    addBox(elevX, elevZ - elevD * 0.5 - 0.08, elevW + 0.4, 0.36, baseY, topY); // back (north)
    addBox(elevX - elevW * 0.5 - 0.08, elevZ, 0.36, elevD + 0.3, baseY, topY); // left (west)
    addBox(elevX + elevW * 0.5 + 0.08, elevZ, 0.36, elevD + 0.3, baseY, topY); // right (east)
    addBox(elevX - elevW * 0.5 + 0.24, elevDoorZ, 0.68, 0.38, baseY, topY); // front left jamb
    addBox(elevX + elevW * 0.5 - 0.24, elevDoorZ, 0.68, 0.38, baseY, topY); // front right jamb
    addBox(elevX, elevDoorZ, 3.4, 0.36, baseY, topY, doorKind); // sliding door barrier
  };
  addElevatorWalls(roofY, roofY + elevH + 0.5, 'elevPH');
  addElevatorWalls(0, lobbyCeilingY, 'elevG');

  // Ground-floor outer tower structural piers
  [
    [61.2, 61.2], [110.8, 61.2], [61.2, 104.8], [110.8, 104.8],
  ].forEach(([px, pz]) => {
    addBox(px, pz, 2.3, 2.3, 0, lobbyCeilingY);
  });

  // Enclosed Ground-Floor Lobby Hall walls & automatic sliding door gate
  addBox(lobbyMinX, lobbyCenterZ, 0.5, lobbyD, 0, lobbyCeilingY); // west glass curtain wall
  addBox(lobbyMaxX, lobbyCenterZ, 0.5, lobbyD, 0, lobbyCeilingY); // east glass curtain wall
  addBox(72.8, lobbyMinZ - 0.16, 13.6, 0.55, 0, lobbyCeilingY); // north wall left of elevator
  addBox(95.2, lobbyMinZ - 0.16, 21.6, 0.55, 0, lobbyCeilingY); // north wall right of elevator
  addBox(72.1, lobbyMaxZ, 12.2, 0.55, 0, lobbyCeilingY); // south facade west
  addBox(95.9, lobbyMaxZ, 20.2, 0.55, 0, lobbyCeilingY); // south facade east
  addBox(lobbyDoorCenterX, lobbyMaxZ, lobbyDoorOpenW, 0.5, 0, lobbyCeilingY, 'lobbyDoor');

  // Lobby interior furniture colliders (reception, security podium, sofas, coffee tables)
  addBox(96.8, 88.8, 8.6, 2.25, 0, 1.8); // reception desk
  addBox(87.8, 101.8, 1.3, 1.0, 0, 1.6); // security podium
  addBox(72.6, 90.0, 5.3, 1.45, 0, 1.4); // west lounge north sofa
  addBox(72.6, 98.0, 5.3, 1.45, 0, 1.4); // west lounge south sofa
  addBox(68.8, 94.0, 1.45, 2.0, 0, 1.4); // west lounge armchair
  addBox(72.6, 94.0, 3.7, 1.8, 0, 1.0); // west coffee table
  addBox(97.2, 100.6, 5.7, 1.45, 0, 1.4); // east lounge sofa
  addBox(101.6, 97.4, 1.45, 2.0, 0, 1.4); // east lounge armchair
  addBox(97.2, 97.0, 3.7, 1.6, 0, 1.0); // east coffee table

  const resolveOnFootCollision: SafeHouseRig['resolveOnFootCollision'] = (pos, radius = 0.72) => {
    const feetY = pos.y - 2.25;
    for (let i = 0; i < footBoxes.length; i++) {
      const b = footBoxes[i];
      if (b.doorKind === 'terrace' && doorOpenAmount > 0.55) continue;
      if (b.doorKind === 'lobbyDoor' && lobbyDoorOpenAmount > 0.45) continue;
      if (b.doorKind === 'elevPH' && elevFloor === 'penthouse' && elevState === 'idle_ph' && elevDoorPHOpen > 0.55) continue;
      if (b.doorKind === 'elevG' && elevFloor === 'ground' && elevState === 'idle_ground' && elevDoorGOpen > 0.55) continue;
      if (feetY + 1.8 < b.minY || feetY > b.maxY - 0.15) continue;

      const minX = b.minX - radius;
      const maxX = b.maxX + radius;
      const minZ = b.minZ - radius;
      const maxZ = b.maxZ + radius;
      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        const pushL = pos.x - minX;
        const pushR = maxX - pos.x;
        const pushB = pos.z - minZ;
        const pushF = maxZ - pos.z;
        const m = Math.min(pushL, pushR, pushB, pushF);
        if (m === pushL) pos.x = minX;
        else if (m === pushR) pos.x = maxX;
        else if (m === pushB) pos.z = minZ;
        else pos.z = maxZ;
      }
    }
  };

  // Walkable floor elevation covering terrace, lounge, kitchen, bathroom, balcony, north-climbing stairs & mezzanine!
  const getFloorHeight: SafeHouseRig['getFloorHeight'] = (x, z, currentY) => {
    if (currentY < 14) return groundY;
    // Grand staircase ramp: x: [87.6..94.4], z: 80 (ground) -> 68 (mezzY)
    if (x >= 87.6 && x <= 94.4 && z >= 67.4 && z <= 80.6) {
      const t = THREE.MathUtils.clamp((80 - z) / 12, 0, 1);
      return roofY + 0.24 + t * 4.16;
    }
    // Upper Mezzanine L-deck when already elevated near top of stairs
    if (currentY > roofY + 3.2) {
      if (x >= 88.0 && x <= 121.6 && z >= 54.4 && z <= 68.4) return mezzY;
      if (x >= 94.0 && x <= 121.6 && z >= 68.0 && z <= 77.2) return mezzY;
    }
    if (x >= 78.2) return roofY + 0.24;
    if (x >= 74.1 && z >= 87 && z <= 101) return roofY + 0.24;
    return roofY + 0.1;
  };

  const update: SafeHouseRig['update'] = (dt, elapsed, playerPos, onFoot, approaching, autoLanded) => {
    const distToDoor = Math.hypot(playerPos.x - frontX, playerPos.z - doorCenterZ);
    const shouldOpen = onFoot && distToDoor < 9.5 && Math.abs(playerPos.y - roofY) < 6;
    const phDoorOpenedJustNow = shouldOpen && !wasOpen;
    wasOpen = shouldOpen;

    doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, shouldOpen ? 1 : 0, 7, dt);
    const slideOffset = doorOpenAmount * 3.1;
    doorLeft.position.z = doorCenterZ - 1.8 - slideOffset;
    doorRight.position.z = doorCenterZ + 1.8 + slideOffset;

    // Ground lobby automatic sliding entrance doors (open for player OR walking NPCs!)
    const distToLobbyDoor = Math.hypot(playerPos.x - lobbyDoorCenterX, playerPos.z - lobbyMaxZ);
    const playerNearLobbyDoor = onFoot && playerPos.y < 14 && distToLobbyDoor < 8.5;
    const npcNearLobbyDoor = lobbyNpcs.hasWalkerNear(lobbyDoorCenterX, lobbyMaxZ, 4.6);
    const lobbyDoorOpenedJustNow = playerNearLobbyDoor && !lobbyDoorWasOpen;
    lobbyDoorWasOpen = playerNearLobbyDoor;
    const wantLobbyOpen = playerNearLobbyDoor || npcNearLobbyDoor;
    lobbyDoorOpenAmount = THREE.MathUtils.damp(lobbyDoorOpenAmount, wantLobbyOpen ? 1 : 0, 7.5, dt);
    const lobbySlide = lobbyDoorOpenAmount * 3.45;
    lobbyDoorLeft.position.x = lobbyDoorCenterX - 1.9 - lobbySlide;
    lobbyDoorRight.position.x = lobbyDoorCenterX + 1.9 + lobbySlide;

    lobbyNpcs.update(dt, elapsed);

    const doorOpenedJustNow = phDoorOpenedJustNow || lobbyDoorOpenedJustNow;

    // Two-stop elevator state machine (~2.5s smooth ease-in/out transit)
    let elevatorArrivedJustNow = false;
    if (elevState === 'closing') {
      elevTransitTimer += dt;
      elevDoorPHOpen = Math.max(0, 1 - elevTransitTimer / ELEV_CLOSE_DUR);
      elevDoorGOpen = Math.max(0, 1 - elevTransitTimer / ELEV_CLOSE_DUR);
      if (elevTransitTimer >= ELEV_CLOSE_DUR) {
        elevDoorPHOpen = 0;
        elevDoorGOpen = 0;
        elevTransitTimer = 0;
        elevState = elevTargetFloor === 'ground' ? 'transit_down' : 'transit_up';
      }
    } else if (elevState === 'transit_down' || elevState === 'transit_up') {
      elevTransitTimer += dt;
      const raw = THREE.MathUtils.clamp(elevTransitTimer / ELEV_TRANSIT_DUR, 0, 1);
      const eased = raw * raw * (3 - 2 * raw);
      const startY = elevState === 'transit_down' ? elevFloorPH : elevFloorG;
      const endY = elevState === 'transit_down' ? elevFloorG : elevFloorPH;
      elevCabY = THREE.MathUtils.lerp(startY, endY, eased);
      if (raw >= 1) {
        elevCabY = endY;
        elevFloor = elevTargetFloor;
        elevTransitTimer = 0;
        elevState = 'opening';
        elevatorArrivedJustNow = true;
      }
    } else if (elevState === 'opening') {
      elevTransitTimer += dt;
      const openFrac = THREE.MathUtils.clamp(elevTransitTimer / ELEV_OPEN_DUR, 0, 1);
      if (elevFloor === 'penthouse') {
        elevDoorPHOpen = openFrac;
        elevDoorGOpen = 0;
      } else {
        elevDoorGOpen = openFrac;
        elevDoorPHOpen = 0;
      }
      if (openFrac >= 1) {
        elevState = elevFloor === 'penthouse' ? 'idle_ph' : 'idle_ground';
      }
    } else {
      const distPH = Math.hypot(playerPos.x - elevX, playerPos.z - elevDoorZ);
      const nearPH = onFoot && distPH < 7.2 && Math.abs(playerPos.y - (elevFloorPH + 2.25)) < 4.5;
      const nearG = onFoot && distPH < 7.2 && Math.abs(playerPos.y - (elevFloorG + 2.25)) < 4.5;
      const wantPHOpen = elevState === 'idle_ph' && nearPH ? 1 : 0;
      const wantGOpen = elevState === 'idle_ground' && nearG ? 1 : 0;
      elevDoorPHOpen = THREE.MathUtils.damp(elevDoorPHOpen, wantPHOpen, 7.5, dt);
      elevDoorGOpen = THREE.MathUtils.damp(elevDoorGOpen, wantGOpen, 7.5, dt);
    }

    elevCab.position.y = elevCabY;
    const phSlide = elevDoorPHOpen * 1.48;
    landPH.doorL.position.x = elevX - 0.83 - phSlide;
    landPH.doorR.position.x = elevX + 0.83 + phSlide;
    const gSlide = elevDoorGOpen * 1.48;
    landG.doorL.position.x = elevX - 0.83 - gSlide;
    landG.doorR.position.x = elevX + 0.83 + gSlide;

    const moving = elevState === 'transit_down' || elevState === 'transit_up' || elevState === 'closing';
    const pulseColor = moving ? 0xfbbf24 : elevFloor === 'penthouse' ? 0x38bdf8 : 0x34d399;
    const phColor = moving ? 0xfbbf24 : elevFloor === 'penthouse' ? 0x38bdf8 : 0x475569;
    const gColor = moving ? 0xfbbf24 : elevFloor === 'ground' ? 0x34d399 : 0x475569;
    landPH.stripMat.color.setHex(phColor);
    landPH.stripMat.emissive.setHex(phColor);
    landG.stripMat.color.setHex(gColor);
    landG.stripMat.emissive.setHex(gColor);
    landPH.floorRing.rotation.z = elapsed * 0.45;
    landG.floorRing.rotation.z = -elapsed * 0.45;
    const phRingMat = landPH.floorRing.material as THREE.MeshStandardMaterial;
    phRingMat.color.setHex(pulseColor);
    phRingMat.emissive.setHex(pulseColor);
    plazaRing.rotation.z = elapsed * 0.28;

    termRing.rotation.z = elapsed * 0.65;
    holoCityHolo.rotation.y = elapsed * 0.55;
    holoDockRing.rotation.z = -elapsed * 0.45;
    holoRingMat.opacity = autoLanded ? 0.92 : 0.58 + Math.sin(elapsed * 3.2) * 0.18;

    const targetFunnelOpacity = approaching && !autoLanded ? 0.16 + Math.sin(elapsed * 4.0) * 0.05 : 0;
    funnelMat.opacity = THREE.MathUtils.damp(funnelMat.opacity, targetFunnelOpacity, 5, dt);
    holoFunnel.rotation.y = elapsed * 0.7;

    for (let i = 0; i < runwayBeacons.length; i++) {
      const pulse = Math.sin(elapsed * 5.0 - i * 0.65);
      if (autoLanded) runwayBeacons[i].color.setHex(0x34d399);
      else if (approaching) runwayBeacons[i].color.setHex(pulse > 0.2 ? 0x7dd3fc : 0x0284c7);
      else runwayBeacons[i].color.setHex(pulse > 0.45 ? 0x38bdf8 : 0x0c4a6e);
    }

    for (const m of displayRotors) {
      spinVehicleRotors(m, elapsed * 0.35);
    }

    for (let i = 0; i < wardrobeSpinItems.length; i++) {
      wardrobeSpinItems[i].rotation.y = elapsed * (i === 1 ? 0.65 : 0.45) + i * 0.7;
    }
    wardBeaconRing.rotation.z = elapsed * 0.5;
    bedBeaconRing.rotation.z = -elapsed * 0.4;
    fridgeBeaconRing.rotation.z = elapsed * 0.45;
    fridgeOpenAmt = THREE.MathUtils.damp(fridgeOpenAmt, fridgeTargetOpen ? 1 : 0, 7.5, dt);
    fridgeDoorLPivot.rotation.y = fridgeOpenAmt * 1.92;
    fridgeDoorRPivot.rotation.y = -fridgeOpenAmt * 1.92;
    fridgeInteriorLight.intensity = fridgeOpenAmt * 1.65;

    // Bathroom interactive animations (pee stream + tub fill & steam)
    peeStreamMesh.visible = toiletActive;
    if (toiletActive) {
      peeStreamMat.opacity = 0.45 + Math.sin(elapsed * 24) * 0.12;
      toiletWaterMat.color.setHex(0x6c8c68);
    } else {
      toiletWaterMat.color.setHex(0x3b6e8c);
    }
    toiletBeaconRing.rotation.z = elapsed * 0.5;
    bathBeaconRing.rotation.z = -elapsed * 0.45;
    bathWaterLevel = THREE.MathUtils.damp(bathWaterLevel, bathActive ? 0.8 : 0.34, bathActive ? 1.8 : 0.85, dt);
    bathWater.position.y = bathWaterLevel;
    steamMat.opacity = THREE.MathUtils.damp(steamMat.opacity, bathActive ? 0.34 : 0, 2.5, dt);
    if (bathActive || steamMat.opacity > 0.01) {
      for (let i = 0; i < steamPuffs.length; i++) {
        const p = steamPuffs[i];
        const phase = (elapsed * 0.65 + i * 0.37) % 1;
        p.position.y = 0.92 + phase * 1.5;
        p.scale.setScalar(0.7 + phase * 1.15);
      }
    }

    if (watchPickupGroup.visible) {
      wpRing.scale.setScalar(0.95 + Math.sin(elapsed * 3.8) * 0.14);
      wpRingMat.opacity = 0.45 + Math.sin(elapsed * 3.8) * 0.28;
      wpWatchModel.position.y = 0.09 + Math.sin(elapsed * 2.4) * 0.018;
      wpWatchModel.rotation.y = 0.55 + Math.sin(elapsed * 1.1) * 0.18;
      wpNoteChip.position.y = 0.19 + Math.sin(elapsed * 2.4 + 0.9) * 0.022;
    }

    const distToTerm = Math.hypot(playerPos.x - terminalPos.x, playerPos.z - terminalPos.z);
    const distToWardrobe = Math.hypot(playerPos.x - wardrobePos.x, playerPos.z - wardrobePos.z);
    const distToBed = Math.hypot(playerPos.x - bedPos.x, playerPos.z - bedPos.z);
    const distToFridge = Math.hypot(playerPos.x - fridgePos.x, playerPos.z - fridgePos.z);
    const distToToilet = Math.hypot(playerPos.x - toiletPos.x, playerPos.z - toiletPos.z);
    const distToBath = Math.hypot(playerPos.x - bathPos.x, playerPos.z - bathPos.z);
    const distToWatchPickup = Math.hypot(playerPos.x - watchPickupPos.x, playerPos.z - watchPickupPos.z);
    const distToElev = Math.hypot(playerPos.x - elevX, playerPos.z - elevZ);
    const onMezz = Math.abs(playerPos.y - (mezzY + 2.25)) < 2.6;
    const onPHFloor = Math.abs(playerPos.y - (elevFloorPH + 2.25)) < 3.6;
    const onGFloor = Math.abs(playerPos.y - (elevFloorG + 2.25)) < 3.6;
    const nearElevator =
      onFoot &&
      ((elevState === 'idle_ph' && onPHFloor && distToElev < 5.6) ||
        (elevState === 'idle_ground' && onGFloor && distToElev < 5.6));

    return {
      doorOpenedJustNow,
      nearTerminal: onFoot && distToTerm < 5.6 && Math.abs(playerPos.y - roofY) < 4.5,
      nearWardrobe: onFoot && onMezz && distToWardrobe < 3.8,
      nearBed: onFoot && onMezz && distToBed < 5.6,
      nearFridge: onFoot && distToFridge < 3.9 && Math.abs(playerPos.y - roofY) < 4.5,
      nearToilet: onFoot && distToToilet < 3.0 && Math.abs(playerPos.y - roofY) < 4.5,
      nearBath: onFoot && distToBath < 3.4 && Math.abs(playerPos.y - roofY) < 4.5,
      nearWatchPickup: onFoot && watchPickupGroup.visible && distToWatchPickup < 4.5 && Math.abs(playerPos.y - roofY) < 4.5,
      nearElevator,
      elevatorFloor: elevFloor,
      elevatorState: elevState,
      elevatorCabY: elevCabY,
      elevatorArrivedJustNow,
    };
  };

  const dispose = () => {
    lobbyNpcs.dispose();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    disposables.forEach((t) => t.dispose());
    scene.remove(group);
  };

  const colliders: BuildingCollider[] = [
    // Main tower shaft above ground-floor lobby
    {
      minX: shaftCenterX - shaftW * 0.5,
      maxX: shaftCenterX + shaftW * 0.5,
      minZ: shaftCenterZ - shaftD * 0.5,
      maxZ: shaftCenterZ + shaftD * 0.5,
      minY: lobbyCeilingY,
      maxY: roofY - 1.2,
    },
    // Upper greenery planter collars protruding outside shaft
    {
      minX: shaftCenterX - shaftW * 0.5 - 3.4,
      maxX: shaftCenterX + shaftW * 0.5 + 3.4,
      minZ: shaftCenterZ - shaftD * 0.5 - 3.4,
      maxZ: shaftCenterZ + shaftD * 0.5 + 3.4,
      minY: roofY - 14.5,
      maxY: roofY - 11.4,
    },
    {
      minX: shaftCenterX - shaftW * 0.5 - 3.4,
      maxX: shaftCenterX + shaftW * 0.5 + 3.4,
      minZ: shaftCenterZ - shaftD * 0.5 - 3.4,
      maxZ: shaftCenterZ + shaftD * 0.5 + 3.4,
      minY: roofY - 27.5,
      maxY: roofY - 24.4,
    },
    // Cantilevered landing terrace deck slab (keeps air above pad open!)
    {
      minX: 44,
      maxX: 80,
      minZ: 78,
      maxZ: 112,
      minY: roofY - 2.2,
      maxY: roofY - 0.1,
    },
    // Cantilevered main upper base deck slab
    {
      minX: 47,
      maxX: 123,
      minZ: 53,
      maxZ: 113,
      minY: roofY - 2.2,
      maxY: roofY - 0.1,
    },
    // East outdoor balcony slab
    {
      minX: 121.6,
      maxX: 130.5,
      minZ: 80,
      maxZ: 108,
      minY: roofY - 0.6,
      maxY: roofY + 0.3,
    },
    // Hangar bay roof slab
    {
      minX: 46.5,
      maxX: 78.2,
      minZ: 55.2,
      maxZ: 79.2,
      minY: roofY + 6.4,
      maxY: roofY + 8.1,
    },
    // Hangar bay north back wall
    {
      minX: 46.6,
      maxX: 78.2,
      minZ: 55.5,
      maxZ: 57.3,
      minY: roofY,
      maxY: roofY + 7.4,
    },
    // Hangar bay west wall
    {
      minX: 46.5,
      maxX: 48.2,
      minZ: 56,
      maxZ: 78.2,
      minY: roofY,
      maxY: roofY + 7.4,
    },
    // Penthouse wing exterior solid envelope (prevents flying through glass walls & roof)
    {
      minX: 77.9,
      maxX: 122.2,
      minZ: 53.8,
      maxZ: 112.1,
      minY: roofY,
      maxY: roofY + phH + 0.7,
    },
  ];

  return {
    group,
    collider: colliders[0],
    colliders,
    padInfo: {
      id: 99,
      name: 'AEGIS SAFE-01',
      position: padCenter.clone(),
      radius: 16,
      isSafeHouse: true,
    },
    roofY,
    mezzY,
    groundY,
    padCenter,
    terminalPos,
    bedPos,
    wardrobePos,
    fridgePos,
    toiletPos,
    bathPos,
    watchPickupPos,
    elevatorCenter,
    walkBounds: {
      minX: 46.2,
      maxX: 128.8,
      minZ: 55.4,
      maxZ: 110.6,
    },
    getFloorHeight,
    resolveOnFootCollision,
    isInsideElevatorShaft,
    isUnderGroundLobby,
    rideElevator,
    getElevatorSnapshot,
    syncOwnedVehicles,
    syncWardrobe,
    setFridgeOpen,
    syncFridgeItems,
    setToiletActive: (active: boolean) => {
      toiletActive = active;
    },
    setBathActive: (active: boolean) => {
      bathActive = active;
    },
    setWatchPickupVisible: (visible: boolean) => {
      watchPickupGroup.visible = visible;
    },
    update,
    getPcInteractables: () => ({
      powerMesh: pcPowerBtn,
      screenMesh: termScreen,
      secondaryScreenMesh: pcSecScr,
      focusEyePos: pcFocusEyePos,
      focusLookPos: pcFocusLookPos,
    }),
    setPcTexture: (tex: THREE.CanvasTexture) => {
      pcScreenMat.map = tex;
      pcScreenMat.needsUpdate = true;
    },
    setSecondaryPcTexture: (tex: THREE.CanvasTexture) => {
      pcSecScreenMat.map = tex;
      pcSecScreenMat.needsUpdate = true;
    },
    getLobbyNpcPositions: () => lobbyNpcs.getNpcPositions(),
    syncPcVisualState: (pcState: PcState) => {
      const hex = pcState === 'on' ? 0x34d399 : pcState === 'booting' ? 0x38bdf8 : 0xf59e0b;
      pcPowerMat.color.setHex(hex);
      pcPowerMat.emissive.setHex(hex);
      pcPowerMat.emissiveIntensity = pcState === 'off' ? 0.45 : 0.9;
      pcTowerLedMat.color.setHex(hex);
      pcTowerLedMat.emissive.setHex(hex);
      pcTowerLedMat.emissiveIntensity = pcState === 'off' ? 0.18 : 0.72;
    },
    dispose,
  };
}
