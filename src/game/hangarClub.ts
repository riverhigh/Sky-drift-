import * as THREE from 'three';
import type { BuildingCollider, LandingPadInfo } from './types';
import type { ScanTarget } from './pulseScan';

export type BlackjackJobId = 'tech_heist' | 'car_boost' | 'bike_snatch' | 'drone_hijack';

export interface BlackjackJobSpec {
  id: BlackjackJobId;
  title: string;
  subtitle: string;
  rewardHotCr: number;
  heatSpike: number;
  unlocksTech?: string;
  accent: string;
}

export const BLACKJACK_JOBS: BlackjackJobSpec[] = [
  {
    id: 'tech_heist',
    title: 'TECH HEIST',
    subtitle: 'Steal prototype drive · return to Blackjack',
    rewardHotCr: 280,
    heatSpike: 1,
    unlocksTech: 'UNLOCKS DRILL',
    accent: '#22d3ee',
  },
  {
    id: 'car_boost',
    title: 'HOT CAR BOOST',
    subtitle: 'Steal Phantom-GT · fly to Hangar roof bay',
    rewardHotCr: 340,
    heatSpike: 2,
    unlocksTech: 'UNLOCKS STUN',
    accent: '#fb7185',
  },
  {
    id: 'bike_snatch',
    title: 'BIKE SNATCH',
    subtitle: 'Steal Viper-X bike · deliver to Hangar bay',
    rewardHotCr: 260,
    heatSpike: 1,
    unlocksTech: 'UNLOCKS GAS',
    accent: '#fbbf24',
  },
  {
    id: 'drone_hijack',
    title: 'DRONE HIJACK',
    subtitle: 'Disable cargo drone · bring core to club',
    rewardHotCr: 320,
    heatSpike: 2,
    unlocksTech: 'ALL DRONE TECH',
    accent: '#c084fc',
  },
];

export interface HangarClubRig {
  group: THREE.Group;
  collider: BuildingCollider;
  padInfo: LandingPadInfo;
  padCenter: THREE.Vector3;
  groundY: number;
  roofY: number;
  blackjackPos: THREE.Vector3;
  elevatorGroundPos: THREE.Vector3;
  elevatorRoofPos: THREE.Vector3;
  ventPos: THREE.Vector3;
  isInsideBounds: (pos: THREE.Vector3) => boolean;
  isInsideRoofHangar: (pos: THREE.Vector3) => boolean;
  resolveOnFootCollision: (pos: THREE.Vector3, radius: number) => void;
  getFloorHeight: (x: number, z: number, footY: number) => number;
  isNearBlackjack: (pos: THREE.Vector3) => boolean;
  isNearElevator: (pos: THREE.Vector3) => 'ground' | 'roof' | null;
  disableCameraNear: (pos: THREE.Vector3, radius: number, durationSec?: number) => boolean;
  incapacitateGuardNear: (pos: THREE.Vector3, radius: number, durationSec?: number) => boolean;
  isAnyCameraWatching: (pos: THREE.Vector3, radius: number) => boolean;
  getScanTargets: () => ScanTarget[];
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3, ventBreached: boolean) => void;
  dispose: () => void;
}

function makeNeonSignTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090612';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 120);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fdf2f8';
  ctx.font = '700 48px Oxanium, system-ui, sans-serif';
  ctx.fillText(title, 256, 66);
  ctx.fillStyle = '#fb7185';
  ctx.font = '700 22px Oxanium, system-ui, sans-serif';
  ctx.fillText(sub, 256, 114);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeNameplateTexture(label: string, role: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(10, 6, 20, 0.88)';
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 68);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff1f2';
  ctx.font = '700 26px Oxanium, system-ui, sans-serif';
  ctx.fillText(label, 128, 28);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 16px Oxanium, system-ui, sans-serif';
  ctx.fillText(role, 128, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * THE HANGAR CLUB — Dual-entry neon underworld nightclub & rooftop hangar bay.
 * Located inside reserved city block (-1, 0), centered at (-74, 0.28, 74).
 */
export function buildHangarClub(scene: THREE.Scene): HangarClubRig {
  const group = new THREE.Group();
  scene.add(group);

  const cx = -74;
  const cz = 74;
  const groundY = 0.28;
  const roofY = 26.0;
  const halfW = 28; // x: -102 .. -46
  const halfD = 26; // z: 48 .. 100
  const minX = cx - halfW;
  const maxX = cx + halfW;
  const minZ = cz - halfD;
  const maxZ = cz + halfD;
  const clubHeight = 10.5;

  // Bounded low-glare ACESFilmic materials (floor roughness >= 0.62!)
  const wallOuterMat = new THREE.MeshStandardMaterial({
    color: 0x161421,
    roughness: 0.62,
    metalness: 0.42,
  });
  const wallInnerMat = new THREE.MeshStandardMaterial({
    color: 0x1b162a,
    roughness: 0.72,
    metalness: 0.16,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x14121d,
    roughness: 0.76,
    metalness: 0.14,
  });
  const roofDeckMat = new THREE.MeshStandardMaterial({
    color: 0x1f2430,
    roughness: 0.68,
    metalness: 0.34,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.82,
  });
  const roseGlowMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: true });
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: true });
  const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: true });
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f1128,
    roughness: 0.14,
    metalness: 0.55,
    transparent: true,
    opacity: 0.65,
  });

  // Solid lower club building shell (with south entrance opening x ∈ [-79..-69])
  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.36, halfD * 2), floorMat);
  floorSlab.position.set(cx, groundY - 0.18, cz);
  group.add(floorSlab);

  // North, West, East outer walls (East wall has subtle drone vent cutout indicator)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, roofY, 1.2), wallOuterMat);
  northWall.position.set(cx, roofY * 0.5, minZ + 0.6);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, roofY, halfD * 2), wallOuterMat);
  westWall.position.set(minX + 0.6, roofY * 0.5, cz);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, roofY, halfD * 2), wallOuterMat);
  eastWall.position.set(maxX - 0.6, roofY * 0.5, cz);
  group.add(northWall, westWall, eastWall);

  // South facade split left & right around recessed sliding glass doors (x: [-79..-69])
  const southLeft = new THREE.Mesh(new THREE.BoxGeometry(23, roofY, 1.2), wallOuterMat);
  southLeft.position.set(-90.5, roofY * 0.5, maxZ - 0.6);
  const southRight = new THREE.Mesh(new THREE.BoxGeometry(23, roofY, 1.2), wallOuterMat);
  southRight.position.set(-57.5, roofY * 0.5, maxZ - 0.6);
  const southHeader = new THREE.Mesh(new THREE.BoxGeometry(10, roofY - 5.2, 1.2), wallOuterMat);
  southHeader.position.set(cx, 5.2 + (roofY - 5.2) * 0.5, maxZ - 0.6);
  group.add(southLeft, southRight, southHeader);

  // Sliding glass entrance doors (slide open when player approaches!)
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.0, 0.22), doorGlassMat);
  doorL.position.set(cx - 2.4, groundY + 2.5, maxZ - 0.6);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.0, 0.22), doorGlassMat);
  doorR.position.set(cx + 2.4, groundY + 2.5, maxZ - 0.6);
  group.add(doorL, doorR);

  // Facade neon marquee signboard + glowing canopy
  const signTex = makeNeonSignTexture('THE HANGAR', 'LOUNGE · FIXER · ROOF BAY');
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.65,
    roughness: 0.35,
    toneMapped: true,
  });
  const facadeSign = new THREE.Mesh(new THREE.PlaneGeometry(18, 5.4), signMat);
  facadeSign.position.set(cx, 12.2, maxZ + 0.16);
  const facadeAwning = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 4.2), wallInnerMat);
  facadeAwning.position.set(cx, 5.6, maxZ + 2.0);
  const awningEdge = new THREE.Mesh(new THREE.BoxGeometry(22.1, 0.18, 0.2), roseGlowMat);
  awningEdge.position.set(cx, 5.45, maxZ + 4.1);
  group.add(facadeSign, facadeAwning, awningEdge);

  // Subtle vertical neon accent strips on exterior corners (clamped bloom!)
  for (const sx of [minX + 0.2, maxX - 0.2]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, roofY - 1, 0.28), sx < cx ? cyanGlowMat : roseGlowMat);
    strip.position.set(sx, roofY * 0.5, maxZ + 0.08);
    group.add(strip);
  }

  // Interior club lounge: low ceiling slab, moody bar counter, booths, velvet carpet
  const loungeCeiling = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 2, 0.4, halfD * 2 - 2), wallInnerMat);
  loungeCeiling.position.set(cx, clubHeight, cz);
  const danceCarpet = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.06, 14),
    new THREE.MeshStandardMaterial({ color: 0x261229, roughness: 0.88, metalness: 0.05 })
  );
  danceCarpet.position.set(cx, groundY + 0.03, cz + 6);
  const carpetTrim = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.08, 0.25), roseGlowMat);
  carpetTrim.position.set(cx, groundY + 0.04, cz + 13.1);
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(14, 1.35, 2.2), wallInnerMat);
  barCounter.position.set(-59, groundY + 0.68, cz + 2);
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.14, 2.4), chromeMat);
  barTop.position.set(-59, groundY + 1.4, cz + 2);
  const barStrip = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.08, 0.12), cyanGlowMat);
  barStrip.position.set(-59, groundY + 1.15, cz + 3.15);
  group.add(loungeCeiling, danceCarpet, carpetTrim, barCounter, barTop, barStrip);

  // Bounded moody interior lights (decay = 2, short distance so zero blow-out!)
  const loungeLightA = new THREE.PointLight(0xf43f5e, 14, 28, 2);
  loungeLightA.position.set(cx, groundY + 7.2, cz + 8);
  const loungeLightB = new THREE.PointLight(0x22d3ee, 10, 22, 2);
  loungeLightB.position.set(-59, groundY + 5.8, cz + 2);
  const vipLight = new THREE.PointLight(0xfbbf24, 12, 16, 2);
  vipLight.position.set(cx, groundY + 5.4, 56);
  group.add(loungeLightA, loungeLightB, vipLight);

  // Security bouncer NPC prop outside entrance
  const bouncer = new THREE.Group();
  bouncer.position.set(cx + 6.4, groundY, maxZ + 2.2);
  const suitDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.65 });
  const bTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.54, 4, 8), suitDark);
  bTorso.position.y = 1.25;
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  bHead.position.y = 1.82;
  const bVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), roseGlowMat);
  bVisor.position.set(0, 1.83, 0.12);
  bouncer.add(bTorso, bHead, bVisor);
  group.add(bouncer);

  // Inside VIP Patrol Guard NPC (can be stunned by STUN dart or knocked out by GAS!)
  const guardState = {
    pos: new THREE.Vector3(cx - 10, groundY, cz - 8),
    downTimer: 0,
  };
  const guardGroup = new THREE.Group();
  guardGroup.position.copy(guardState.pos);
  const gTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.52, 4, 8), suitDark);
  gTorso.position.y = 1.24;
  const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  gHead.position.y = 1.82;
  const gVisorMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const gVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), gVisorMat);
  gVisor.position.set(0, 1.83, 0.12);
  guardGroup.add(gTorso, gHead, gVisor);
  group.add(guardGroup);

  // 2 Security Cameras (east vent interior + VIP lounge) targetable by SCAN and disabled by STUN
  interface ClubCam {
    id: string;
    pivot: THREE.Group;
    ledMat: THREE.MeshBasicMaterial;
    worldPos: THREE.Vector3;
    disabledTimer: number;
    baseYaw: number;
  }
  const cameras: ClubCam[] = [];
  const camDefs = [
    { id: 'club_cam_vent', x: maxX - 2.4, y: groundY + 5.6, z: cz + 4.8, yaw: -Math.PI * 0.72 },
    { id: 'club_cam_vip', x: cx + 10.5, y: groundY + 6.4, z: 58.2, yaw: -Math.PI * 0.35 },
  ];
  const camBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.8 });
  for (const cd of camDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(cd.x, cd.y, cd.z);
    pivot.rotation.y = cd.yaw;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.56), camBodyMat);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), ledMat);
    led.position.set(0, -0.02, 0.29);
    pivot.add(housing, led);
    group.add(pivot);
    cameras.push({
      id: cd.id,
      pivot,
      ledMat,
      worldPos: new THREE.Vector3(cd.x, cd.y, cd.z),
      disabledTimer: 0,
      baseYaw: cd.yaw,
    });
  }

  // ==================================================================
  // BLACKJACK NPC (VIP Booth / Back-Room Counter)
  // ==================================================================
  const blackjackPos = new THREE.Vector3(cx, groundY, 55.5);
  const vipDesk = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.25, 1.8), wallInnerMat);
  vipDesk.position.set(cx, groundY + 0.62, 57.6);
  const vipTop = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.1, 2.0), amberGlowMat);
  vipTop.position.set(cx, groundY + 1.28, 57.6);
  group.add(vipDesk, vipTop);

  const bjGroup = new THREE.Group();
  bjGroup.position.copy(blackjackPos);
  const bjCoatMat = new THREE.MeshStandardMaterial({ color: 0x450a1e, roughness: 0.55, metalness: 0.25 });
  const bjTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 6, 10), bjCoatMat);
  bjTorso.position.y = 1.22;
  const bjCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 6, 14), amberGlowMat);
  bjCollar.rotation.x = Math.PI * 0.5;
  bjCollar.position.y = 1.56;
  const bjHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc29572, roughness: 0.6 }));
  bjHead.position.y = 1.76;
  const bjShades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.08), roseGlowMat);
  bjShades.position.set(0, 1.78, 0.12);
  bjGroup.add(bjTorso, bjCollar, bjHead, bjShades);

  // Overhead nameplate shown ONLY when player is nearby
  const bjLabelTex = makeNameplateTexture('BLACKJACK', 'FIXER · [E] TALK');
  const bjSpriteMat = new THREE.SpriteMaterial({ map: bjLabelTex, transparent: true, opacity: 0, depthWrite: false });
  const bjSprite = new THREE.Sprite(bjSpriteMat);
  bjSprite.scale.set(2.8, 0.78, 1);
  bjSprite.position.set(0, 2.55, 0);
  bjGroup.add(bjSprite);
  group.add(bjGroup);

  // ==================================================================
  // INTERIOR ELEVATOR (Lounge y=0.28 <-> Rooftop Hangar y=26.0)
  // ==================================================================
  const elevatorGroundPos = new THREE.Vector3(-96, groundY, 74);
  const elevatorRoofPos = new THREE.Vector3(-96, roofY + 0.16, 74);
  const elevFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 });
  const elevPadG = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 4.6), cyanGlowMat);
  elevPadG.position.set(elevatorGroundPos.x, groundY + 0.06, elevatorGroundPos.z);
  const elevPadR = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 4.6), cyanGlowMat);
  elevPadR.position.set(elevatorRoofPos.x, roofY + 0.06, elevatorRoofPos.z);
  const elevShaft = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, roofY - groundY, 0.25),
    elevFrameMat
  );
  elevShaft.position.set(-98.4, (roofY + groundY) * 0.5, 74);
  group.add(elevPadG, elevPadR, elevShaft);

  // ==================================================================
  // ROOFTOP HANGAR BAY & OPEN LANDING DECK (y = 26.0)
  // ==================================================================
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.8, halfD * 2), roofDeckMat);
  roofSlab.position.set(cx, roofY - 0.4, cz);
  const padCenter = new THREE.Vector3(cx + 6, roofY + 0.16, cz); // (-68, 26.16, 74)
  const padRing = new THREE.Mesh(new THREE.RingGeometry(8.2, 9.0, 32), amberGlowMat);
  padRing.rotation.x = -Math.PI * 0.5;
  padRing.position.set(padCenter.x, roofY + 0.06, padCenter.z);
  const hangarCanopy = new THREE.Mesh(new THREE.BoxGeometry(36, 0.65, 22), wallOuterMat);
  hangarCanopy.position.set(cx + 4, roofY + 8.6, cz - 14);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.24, 0.3), roseGlowMat);
  canopyTrim.position.set(cx + 4, roofY + 8.3, cz - 3);
  const hangarBackW = new THREE.Mesh(new THREE.BoxGeometry(36, 8.6, 1.0), wallOuterMat);
  hangarBackW.position.set(cx + 4, roofY + 4.3, cz - 24.5);
  const roofLight = new THREE.PointLight(0xfbbf24, 18, 34, 2);
  roofLight.position.set(padCenter.x, roofY + 7.2, padCenter.z - 8);
  group.add(roofSlab, padRing, hangarCanopy, canopyTrim, hangarBackW, roofLight);

  // Side chevron approach guides on rooftop pad
  for (let i = -1; i <= 1; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 4.2), i === 0 ? roseGlowMat : amberGlowMat);
    strip.position.set(padCenter.x + i * 10, roofY + 0.05, cz + 18);
    group.add(strip);
  }

  // Cracked Ventilation Shaft Grate on East exterior wall (Drone access!)
  const ventPos = new THREE.Vector3(maxX + 0.15, groundY + 4.5, cz);
  const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.2, 2.2), chromeMat);
  ventFrame.position.copy(ventPos);
  const ventGrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 1.8, 1.8),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.48, wireframe: true })
  );
  ventGrate.position.copy(ventPos);
  group.add(ventFrame, ventGrate);

  // AABB walls for on-foot sliding (leaves South doorway x:[-79..-69] open!)
  const wallBoxes = [
    { minX: minX, maxX: maxX, minZ: minZ, maxZ: minZ + 1.5 }, // North
    { minX: minX, maxX: minX + 1.5, minZ: minZ, maxZ: maxZ }, // West
    { minX: maxX - 1.5, maxX: maxX, minZ: minZ, maxZ: maxZ }, // East
    { minX: minX, maxX: -79, minZ: maxZ - 1.5, maxZ: maxZ }, // South-Left
    { minX: -69, maxX: maxX, minZ: maxZ - 1.5, maxZ: maxZ }, // South-Right
    { minX: cx - 4.2, maxX: cx + 4.2, minZ: 56.6, maxZ: 58.6 }, // VIP desk
    { minX: -66.2, maxX: -51.8, minZ: cz + 0.8, maxZ: cz + 3.4 }, // Bar counter
  ];

  const collider: BuildingCollider = {
    minX,
    maxX,
    minZ,
    maxZ,
    maxY: roofY,
  };

  const padInfo: LandingPadInfo = {
    id: 99,
    name: 'THE HANGAR CLUB',
    position: padCenter.clone(),
    radius: 15,
  };

  const isInsideBounds = (pos: THREE.Vector3) =>
    pos.x >= minX && pos.x <= maxX && pos.z >= minZ && pos.z <= maxZ && pos.y < roofY + 12;

  const isInsideRoofHangar = (pos: THREE.Vector3) =>
    pos.x >= minX && pos.x <= maxX && pos.z >= minZ && pos.z <= maxZ && pos.y >= roofY - 1.0 && pos.y <= roofY + 12.0;

  const resolveOnFootCollision = (pos: THREE.Vector3, radius: number) => {
    if (pos.y - 2.25 > clubHeight + 1.5) {
      // Rooftop deck clamps softly at edges
      return;
    }
    for (const b of wallBoxes) {
      const cxp = Math.max(b.minX, Math.min(b.maxX, pos.x));
      const czp = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
      const dx = pos.x - cxp;
      const dz = pos.z - czp;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        pos.x = cxp + (dx / d) * radius;
        pos.z = czp + (dz / d) * radius;
      }
    }
  };

  const getFloorHeight = (x: number, z: number, footY: number): number => {
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      if (footY >= roofY - 4.0) return roofY + 0.1;
      return groundY;
    }
    return groundY;
  };

  const isNearBlackjack = (pos: THREE.Vector3) =>
    pos.y < 8 && Math.hypot(pos.x - blackjackPos.x, pos.z - (blackjackPos.z + 3.2)) < 5.5;

  const isNearElevator = (pos: THREE.Vector3): 'ground' | 'roof' | null => {
    if (pos.y < 8 && Math.hypot(pos.x - elevatorGroundPos.x, pos.z - elevatorGroundPos.z) < 4.2) return 'ground';
    if (pos.y >= roofY - 2 && Math.hypot(pos.x - elevatorRoofPos.x, pos.z - elevatorRoofPos.z) < 4.6) return 'roof';
    return null;
  };

  const disableCameraNear = (pos: THREE.Vector3, radius: number, durationSec = 25): boolean => {
    let hit = false;
    for (const c of cameras) {
      if (c.worldPos.distanceTo(pos) <= radius) {
        c.disabledTimer = Math.max(c.disabledTimer, durationSec);
        hit = true;
      }
    }
    return hit;
  };

  const incapacitateGuardNear = (pos: THREE.Vector3, radius: number, durationSec = 22): boolean => {
    let hit = false;
    if (guardState.pos.distanceTo(pos) <= radius) {
      guardState.downTimer = Math.max(guardState.downTimer, durationSec);
      hit = true;
    }
    if (bouncer.position.distanceTo(pos) <= radius) {
      bouncer.rotation.z = Math.PI * 0.48;
      hit = true;
    }
    return hit;
  };

  const isAnyCameraWatching = (pos: THREE.Vector3, radius: number): boolean => {
    for (const c of cameras) {
      if (c.disabledTimer <= 0 && c.worldPos.distanceTo(pos) <= radius) return true;
    }
    return false;
  };

  const getScanTargets = (): ScanTarget[] => {
    const out: ScanTarget[] = [
      { id: 'club_blackjack', kind: 'civ', position: blackjackPos.clone().add(new THREE.Vector3(0, 1.1, 0)), label: 'BLACKJACK' },
      { id: 'club_bouncer', kind: 'enemy', position: bouncer.position.clone().add(new THREE.Vector3(0, 1.1, 0)), label: 'BOUNCER' },
      { id: 'club_guard', kind: 'enemy', position: guardState.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), label: 'VIP GUARD' },
    ];
    for (const c of cameras) {
      out.push({ id: c.id, kind: 'camera', position: c.worldPos.clone(), label: c.disabledTimer > 0 ? 'CAM OFF' : 'CAMERA' });
    }
    return out;
  };

  let doorOpen = 0;
  const update = (dt: number, elapsed: number, playerPos: THREE.Vector3, ventBreached: boolean) => {
    // Smooth automatic sliding entrance doors
    const nearDoor = Math.hypot(playerPos.x - cx, playerPos.z - maxZ) < 10.5 && playerPos.y < 9;
    doorOpen = THREE.MathUtils.damp(doorOpen, nearDoor ? 1 : 0, 7, dt);
    doorL.position.x = cx - 2.4 - doorOpen * 4.2;
    doorR.position.x = cx + 2.4 + doorOpen * 4.2;

    // Subtle Blackjack idle breathing & nearby-only nameplate fade
    bjHead.position.y = 1.76 + Math.sin(elapsed * 2.2) * 0.025;
    bjGroup.rotation.y = Math.sin(elapsed * 0.7) * 0.14;
    const distBj = Math.hypot(playerPos.x - blackjackPos.x, playerPos.z - blackjackPos.z);
    const targetOp = playerPos.y < 9 && distBj < 11 ? 1 : 0;
    bjSpriteMat.opacity = THREE.MathUtils.damp(bjSpriteMat.opacity, targetOp, 8, dt);

    // Patrol / stunned guard visual state
    if (guardState.downTimer > 0) {
      guardState.downTimer = Math.max(0, guardState.downTimer - dt);
      guardGroup.rotation.x = THREE.MathUtils.damp(guardGroup.rotation.x, Math.PI * 0.46, 8, dt);
      gVisorMat.color.setHex(0x475569);
    } else {
      guardGroup.rotation.x = THREE.MathUtils.damp(guardGroup.rotation.x, 0, 6, dt);
      guardState.pos.x = cx - 10 + Math.sin(elapsed * 0.42) * 5.2;
      guardGroup.position.copy(guardState.pos);
      gVisorMat.color.setHex(0xef4444);
    }

    // Security camera sweep & LED status
    for (const c of cameras) {
      if (c.disabledTimer > 0) {
        c.disabledTimer = Math.max(0, c.disabledTimer - dt);
        c.ledMat.color.setHex(0x334155);
      } else {
        c.pivot.rotation.y = c.baseYaw + Math.sin(elapsed * 0.85) * 0.42;
        c.ledMat.color.setHex(0xfbbf24);
      }
    }

    // Drone vent grate visual state (turns invisible/open when breached with Mini-Drill!)
    ventGrate.visible = !ventBreached;
  };

  const dispose = () => {
    signTex.dispose();
    bjLabelTex.dispose();
    gVisorMat.dispose();
    for (const c of cameras) c.ledMat.dispose();
    scene.remove(group);
  };

  return {
    group,
    collider,
    padInfo,
    padCenter,
    groundY,
    roofY,
    blackjackPos,
    elevatorGroundPos,
    elevatorRoofPos,
    ventPos,
    isInsideBounds,
    isInsideRoofHangar,
    resolveOnFootCollision,
    getFloorHeight,
    isNearBlackjack,
    isNearElevator,
    disableCameraNear,
    incapacitateGuardNear,
    isAnyCameraWatching,
    getScanTargets,
    update,
    dispose,
  };
}
