import * as THREE from 'three';
import type {
  BuildingCollider,
  CockpitAccent,
  LandingPadInfo,
  SuitTierId,
  TechModuleId,
  VehicleId,
  WeaponId,
} from './types';
import { ACCENT_PRESETS, SUIT_TIERS, TECH_MODULES } from './types';
import type { CityTextures } from './textures';
import { buildExteriorVehicleMesh, spinVehicleRotors } from './vehicles';
import { buildTechModuleMesh, buildWeaponMesh, createPlayerHands, disposeObject3D } from './playerGear';

export interface SafeHouseRig {
  group: THREE.Group;
  collider: BuildingCollider;
  padInfo: LandingPadInfo;
  roofY: number;
  mezzY: number;
  padCenter: THREE.Vector3;
  terminalPos: THREE.Vector3;
  bedPos: THREE.Vector3;
  wardrobePos: THREE.Vector3;
  walkBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  getFloorHeight: (x: number, z: number, currentY: number) => number;
  resolveOnFootCollision: (pos: THREE.Vector3, radius?: number) => void;
  syncOwnedVehicles: (owned: VehicleId[], active: VehicleId, accent: CockpitAccent) => void;
  syncWardrobe: (
    ownedWeapons: WeaponId[],
    equippedWeapon: WeaponId,
    ownedSuits: SuitTierId[],
    equippedSuit: SuitTierId,
    ownedTechModules: TechModuleId[]
  ) => void;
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
  };
  dispose: () => void;
}

function makeMonitorTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#071521';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  // Subtle diagnostic graph bars
  ctx.fillStyle = 'rgba(56,189,248,0.28)';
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

/**
 * AEGIS SAFE-01 — Iconic High-Altitude Sky-Penthouse Base (~204m cloud boundary).
 * Features:
 * - Cantilevered matte-carbon landing terrace on angled steel trusses
 * - Cyan approach guide strips, flashing runway lights & holographic "H / SAFE-01" guidance funnel
 * - Covered drive-in Hangar Bay with cyan lights, tool racks, monitors & lit vehicle display pads
 * - Split-level glass penthouse loft with warm indoor light, hanging greenery/vines & overlook balcony
 * - Automatic sliding glass airlock doors, modular sofa, holotable coffee display & mission terminal
 * - Walkable internal stairs leading to Upper Mezzanine observation deck, recharging pod & skylight
 */
export function buildSafeHouse(scene: THREE.Scene, textures: CityTextures): SafeHouseRig {
  const group = new THREE.Group();
  const cx = 76;
  const cz = 84;
  const roofY = 204; // Right below the 228m cloud deck!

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
    roughness: 0.56,
    metalness: 0.28,
  });
  const woodFloorMat = new THREE.MeshStandardMaterial({
    color: 0x4b382a,
    roughness: 0.64,
    metalness: 0.08,
  });
  const warmWallMat = new THREE.MeshStandardMaterial({
    color: 0x2b2420,
    roughness: 0.74,
    metalness: 0.08,
  });
  const cyanGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    toneMapped: false,
  });
  const warmLedMat = new THREE.MeshBasicMaterial({
    color: 0xfcd34d,
    toneMapped: false,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.06,
    metalness: 0.14,
    transparent: true,
    opacity: 0.22,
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
  // 1. High-Altitude Tower Shaft & Cascading Exterior Planter Wings
  // ------------------------------------------------------------------
  const shaftW = 42;
  const shaftD = 40;
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(shaftW, roofY - 1.5, shaftD),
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
  shaft.position.set(cx + 4, (roofY - 1.5) * 0.5, cz - 2);
  shaft.receiveShadow = true;
  group.add(shaft);

  // Glowing cyan vertical edge spines rising up the tower so SAFE-01 reads unmistakably from far away
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.65, roofY - 2, 0.65), cyanGlowMat);
      spine.position.set(cx + 4 + sx * (shaftW * 0.5 + 0.2), (roofY - 2) * 0.5, cz - 2 + sz * (shaftD * 0.5 + 0.2));
      group.add(spine);
    }
  }

  // Helper: cascading hanging greenery / vines draped off exterior ledges
  const addHangingGreenery = (x: number, y: number, z: number, length: number, alongX: boolean) => {
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? length : 1.5, 0.9, alongX ? 1.5 : length),
      obsidianMat
    );
    planter.position.set(x, y, z);
    group.add(planter);

    const count = Math.max(3, Math.floor(length / 2.6));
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

      // Trailing hanging vine clusters below the ledge
      const vineLen = 2.6 + (i % 3) * 1.65;
      const vine = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, vineLen, 0.45),
        i % 2 === 0 ? foliageDarkMat : foliageLightMat
      );
      vine.position.set(x + ox, y - vineLen * 0.5 - 0.1, z + oz + (alongX ? 0.65 : 0));
      group.add(vine);
    }
  };

  // Cascading exterior terraces wrapped around the upper shaft below roofY
  for (const lvl of [1, 2]) {
    const ly = roofY - lvl * 13;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 6.5, 1.6, shaftD + 6.5), obsidianMat);
    collar.position.set(cx + 4, ly, cz - 2);
    const collarLed = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 6.8, 0.22, shaftD + 6.8), warmLedMat);
    collarLed.position.set(cx + 4, ly - 0.6, cz - 2);
    group.add(collar, collarLed);

    addHangingGreenery(cx - 19, ly + 0.6, cz - 2, 24, false);
    addHangingGreenery(cx + 4, ly + 0.6, cz + 21, 30, true);
    addHangingGreenery(cx + 27, ly + 0.6, cz - 2, 24, false);
  }

  // ------------------------------------------------------------------
  // 2. Massive Cantilevered Landing Terrace + Support Trusses
  //    Main Terrace spans x: [45..107], z: [55..112]
  // ------------------------------------------------------------------
  const padCenter = new THREE.Vector3(60, roofY + 0.16, 94);

  // Cantilevered deck slab under the landing pad (juts boldly West & South over city canyons!)
  const padDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.9, 34), obsidianMat);
  padDeck.position.set(62, roofY - 0.95, 95);
  padDeck.receiveShadow = true;
  group.add(padDeck);

  // Diagonal structural under-trusses bracing the cantilever back to the tower shaft
  const trussXs = [50, 62, 74];
  trussXs.forEach((tx) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.6), trussMat);
    brace.position.set(tx, roofY - 10, 99);
    brace.rotation.x = 0.62;
    group.add(brace);
  });
  const westBrace = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 1.8), trussMat);
  westBrace.position.set(55, roofY - 8.5, 95);
  westBrace.rotation.z = 0.62;
  group.add(westBrace);

  // Main upper deck connecting Hangar Bay & Penthouse wing
  const upperBase = new THREE.Mesh(new THREE.BoxGeometry(62, 2.0, 52), obsidianMat);
  upperBase.position.set(78, roofY - 1.0, 82);
  upperBase.receiveShadow = true;
  group.add(upperBase);

  // Matte-carbon H / SAFE-01 Landing Pad surface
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

  // Subtle glowing cyan perimeter edge trim + flashing runway beacons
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

  // Glass safety railings with steel handrails along cantilevered west/south edges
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
  addGlassRail(60, 111.6, 31, true);
  addGlassRail(44.4, 95, 33, false);

  // Subtle stepped entry terrace platform leading from landing pad east to sliding penthouse doors
  const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 14), slateFloorMat);
  stepMesh.position.set(76.2, roofY + 0.12, 94);
  group.add(stepMesh);

  // Central Holographic Docking Ring & Approach Guidance Funnel (activates inside ~44m!)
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

  // Tall subtle city-wide sky beacon rising above SAFE-01 so players spot home from anywhere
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
  // 3. Covered Drive-In Hangar Bay (x: [48..77], z: [56..78])
  //    Displays your other owned vehicles on glowing cyan platforms!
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

  // Cool cyan hangar bay ceiling lighting + soft point light
  const hangarLight = new THREE.PointLight(0x7dd3fc, 2.6, 26);
  hangarLight.position.set(62, roofY + 5.8, 67);
  group.add(hangarLight);
  for (const hx of [54, 62, 70]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 16), cyanGlowMat);
    strip.position.set(hx, roofY + 6.45, 67);
    group.add(strip);
  }

  // Hangar arched framing beam facing the landing pad
  const bayHeader = new THREE.Mesh(new THREE.BoxGeometry(28, 1.0, 1.4), obsidianMat);
  bayHeader.position.set(62, roofY + 6.4, 78);
  const bayLed = new THREE.Mesh(new THREE.BoxGeometry(26, 0.18, 0.2), cyanGlowMat);
  bayLed.position.set(62, roofY + 5.88, 78.6);
  group.add(bayHeader, bayLed);

  // Diagnostic wall monitors & illuminated service tool racks inside the hangar
  const diagTex1 = makeMonitorTexture('AEGIS BAY', 'SYSTEMS ONLINE', '#38bdf8');
  const diagTex2 = makeMonitorTexture('TELEMETRY', 'HOVER CELLS 100%', '#34d399');
  disposables.push(diagTex1, diagTex2);
  const mon1 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), new THREE.MeshBasicMaterial({ map: diagTex1, toneMapped: false }));
  mon1.position.set(55, roofY + 3.8, 57.0);
  const mon2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), new THREE.MeshBasicMaterial({ map: diagTex2, toneMapped: false }));
  mon2.position.set(69, roofY + 3.8, 57.0);
  group.add(mon1, mon2);

  // Service tool cabinets
  for (const rx of [51, 73]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 4.2), obsidianMat);
    rack.position.set(rx, roofY + 1.4, 60.2);
    const rLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.12), cyanGlowMat);
    rLed.position.set(rx + (rx < 60 ? 0.92 : -0.92), roofY + 1.4, 61.6);
    group.add(rack, rLed);
  }

  // Two lit display platforms inside the hangar holding your other owned vehicles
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

  const syncOwnedVehicles: SafeHouseRig['syncOwnedVehicles'] = (owned, active, accent) => {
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

    // Only display the player's own reserve vehicles inside the Safe House hangar (never an AI taxi!)
    const showList: VehicleId[] = parkedInHangar.slice(0, 2);

    showList.forEach((vid, idx) => {
      if (!displaySlots[idx]) return;
      const mesh = buildExteriorVehicleMesh(vid, accentHex);
      mesh.position.copy(displaySlots[idx]);
      mesh.scale.setScalar(1.18);
      mesh.rotation.y = Math.PI * 0.08 * (idx === 0 ? 1 : -1);
      displayVehicleGroup.add(mesh);
    });
  };

  // Cascading vines flanking the hangar bay roof edge
  addHangingGreenery(62, roofY + 7.2, 78.6, 28, true);

  // ------------------------------------------------------------------
  // 4. Split-Level Glass Penthouse Wing (x: [78..106], z: [60..105])
  //    Warm amber interior, lounge, holotable, balcony & Upper Mezzanine!
  // ------------------------------------------------------------------
  const phX = 92;
  const phW = 28; // x: 78 .. 106
  const phD = 45; // z: 60 .. 105
  const phH = 9.0; // Tall double-height loft accommodating the Upper Mezzanine!

  // Lower level warm wood floor
  const phFloor = new THREE.Mesh(new THREE.BoxGeometry(phW, 0.24, phD), woodFloorMat);
  phFloor.position.set(phX, roofY + 0.12, 82.5);
  phFloor.receiveShadow = true;
  group.add(phFloor);

  // Warm indoor ambient ceiling lights
  const warmLight1 = new THREE.PointLight(0xffd28a, 3.2, 28);
  warmLight1.position.set(92, roofY + 6.5, 92);
  const warmLight2 = new THREE.PointLight(0xffcf7d, 2.4, 24);
  warmLight2.position.set(95, roofY + 7.6, 70);
  group.add(warmLight1, warmLight2);

  // Exterior cantilevered penthouse roof with angled glass skylight over the mezzanine!
  const phRoof = new THREE.Mesh(new THREE.BoxGeometry(phW + 4, 0.9, phD + 3), obsidianMat);
  phRoof.position.set(phX + 0.5, roofY + phH, 82.5);
  group.add(phRoof);

  // Angled glowing skylight frame over upper mezzanine
  const skylightFrame = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 18), trussMat);
  skylightFrame.position.set(95, roofY + phH + 0.5, 72);
  const skylightGlass = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.12, 16.5), glassMat);
  skylightGlass.position.set(95, roofY + phH + 0.72, 72);
  group.add(skylightFrame, skylightGlass);

  // Exterior cascading greenery wrapping penthouse roofline & balconies
  addHangingGreenery(106.5, roofY + phH, 82.5, 36, false);
  addHangingGreenery(92, roofY + phH, 105.5, 24, true);

  // Structural corner & mid columns
  const colGeom = new THREE.BoxGeometry(0.65, phH, 0.65);
  [
    [78.4, 60.4], [105.6, 60.4], [78.4, 104.6], [105.6, 104.6],
    [105.6, 82.5], [78.4, 78.0],
  ].forEach(([x, z]) => {
    const col = new THREE.Mesh(colGeom, obsidianMat);
    col.position.set(x, roofY + phH * 0.5, z);
    group.add(col);
  });

  // North back wall & floor-to-ceiling panoramic glass walls (East & South)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, 0.55), warmWallMat);
  northWall.position.set(phX, roofY + phH * 0.5, 60.2);
  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, phD - 1), glassMat);
  eastGlass.position.set(105.6, roofY + phH * 0.5, 82.5);
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(phW - 1, phH - 0.5, 0.18), glassMat);
  southGlass.position.set(phX, roofY + phH * 0.5, 104.6);
  group.add(northWall, eastGlass, southGlass);

  // Outdoor Overlook Glass Balcony extending east beyond the south lounge
  const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 20), slateFloorMat);
  balcFloor.position.set(109.2, roofY + 0.12, 92);
  group.add(balcFloor);
  addGlassRail(112.7, 92, 19.6, false);
  addGlassRail(109.2, 101.8, 7.2, true);
  addGlassRail(109.2, 82.2, 7.2, true);
  // Two sleek overlook lounge chairs
  for (const czOff of [88, 96]) {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 1.5), obsidianMat);
    chair.position.set(110.2, roofY + 0.55, czOff);
    group.add(chair);
  }

  // West glass wall between terrace & lounge with Automatic Sliding Airlock Doors!
  const frontX = 78.2;
  const doorCenterZ = 94;
  const westGlassSouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 6.2), glassMat);
  westGlassSouth.position.set(frontX, roofY + phH * 0.5, 101.4);
  const westGlassMid = new THREE.Mesh(new THREE.BoxGeometry(0.18, phH - 0.5, 10.6), glassMat);
  westGlassMid.position.set(frontX, roofY + phH * 0.5, 84.5);
  group.add(westGlassSouth, westGlassMid);

  // Automatic Sliding Glass Airlock Doors (warm entry frame + glowing edges)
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

  // Lower-Level Lounge Furniture: Rug, Modular L-Sofa & Glowing Holographic Coffee Table
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.88, metalness: 0.04 });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.05, 11.5), new THREE.MeshStandardMaterial({ color: 0x262f3e, roughness: 0.95 }));
  rug.position.set(96.5, roofY + 0.26, 94.5);
  const sofaLong = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 9.2), sofaMat);
  sofaLong.position.set(100.8, roofY + 0.62, 94.5);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 9.2), sofaMat);
  sofaBack.position.set(101.9, roofY + 1.05, 94.5);
  const sofaReturn = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 2.4), sofaMat);
  sofaReturn.position.set(97.2, roofY + 0.62, 98.2);
  group.add(rug, sofaLong, sofaBack, sofaReturn);

  // Glowing cyan central holographic coffee table display
  const holoTableBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 5.2), obsidianMat);
  holoTableBase.position.set(94.6, roofY + 0.54, 93.4);
  const holoTableTop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 4.8), cyanGlowMat);
  holoTableTop.position.set(94.6, roofY + 0.86, 93.4);
  const holoCityHolo = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 1.1, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, wireframe: true, toneMapped: false })
  );
  holoCityHolo.position.set(94.6, roofY + 1.45, 93.4);
  group.add(holoTableBase, holoTableTop, holoCityHolo);

  // Warm indoor ceiling chandelier bars over lounge
  for (const lz of [88, 94, 100]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 0.24), warmLedMat);
    bar.position.set(96, roofY + phH - 0.55, lz);
    group.add(bar);
  }

  // Indoor architectural corner planter tree
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.68, 1.0, 10), obsidianMat);
  pot.position.set(84.2, roofY + 0.7, 101.6);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
  trunk.position.set(84.2, roofY + 2.4, 101.6);
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1.85, 1), foliageLightMat);
  leaves.position.set(84.2, roofY + 4.1, 101.6);
  group.add(pot, trunk, leaves);

  // Interactive Tactical Mission & Garage Terminal Desk (between lounge & stairs)
  const terminalPos = new THREE.Vector3(86.2, roofY + 0.24, 83.2);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 4.4), obsidianMat);
  desk.position.set(terminalPos.x, roofY + 0.82, terminalPos.z);
  const termTex = makeMonitorTexture('SAFE - 01', 'GARAGE · MISSIONS · HOME', '#34d399');
  disposables.push(termTex);
  const termScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.65),
    new THREE.MeshBasicMaterial({ map: termTex, side: THREE.DoubleSide, toneMapped: false })
  );
  termScreen.position.set(terminalPos.x - 0.1, roofY + 2.55, terminalPos.z);
  termScreen.rotation.y = -Math.PI * 0.5;
  const termRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.065, 6, 32), cyanGlowMat);
  termRing.rotation.x = Math.PI * 0.5;
  termRing.position.set(terminalPos.x, roofY + 0.28, terminalPos.z);
  group.add(desk, termScreen, termRing);

  // ------------------------------------------------------------------
  // 5. Internal Walkable Stairs + Upper Mezzanine Observation Deck
  //    Stairs climb smoothly east from x=79 (roofY) to x=91 (roofY + 4.4)
  //    along z: [68..73]
  // ------------------------------------------------------------------
  const mezzY = roofY + 4.4;
  const stepCount = 12;
  for (let i = 0; i < stepCount; i++) {
    const t = (i + 0.5) / stepCount;
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 4.2), obsidianMat);
    step.position.set(79 + t * 12, roofY + 0.24 + t * 4.16, 70.5);
    const treadLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 3.8), warmLedMat);
    treadLed.position.set(79 + t * 12 - 0.46, roofY + 0.38 + t * 4.16, 70.5);
    group.add(step, treadLed);
  }

  // Upper Mezzanine Slab (x: [91..105.6], z: [60.6..79.5])
  const mezzSlab = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.42, 19.0), woodFloorMat);
  mezzSlab.position.set(98.3, mezzY - 0.21, 70.0);
  mezzSlab.receiveShadow = true;
  group.add(mezzSlab);

  // Mezzanine glass railing overlooking the lower lounge & holotable
  addGlassRail(98.3, 79.3, 14.4, true, mezzY);
  addGlassRail(91.1, 64.2, 6.8, false, mezzY);
  addGlassRail(91.1, 76.2, 6.4, false, mezzY);

  // Futuristic Bed / Recharging Pod on the Upper Mezzanine
  const bedPos = new THREE.Vector3(101.2, mezzY, 66.2);
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 6.8), obsidianMat);
  bedBase.position.set(bedPos.x, mezzY + 0.28, bedPos.z);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, 6.1), sofaMat);
  mattress.position.set(bedPos.x, mezzY + 0.72, bedPos.z);
  const podHead = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.5, 6.8), trussMat);
  podHead.position.set(103.8, mezzY + 0.9, bedPos.z);
  const podLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 6.2), cyanGlowMat);
  podLed.position.set(103.3, mezzY + 1.45, bedPos.z);
  const bedPillow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 3.8), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }));
  bedPillow.position.set(102.7, mezzY + 0.98, bedPos.z);
  const bedSignTex = makeMonitorTexture('REST POD', 'SLEEP · ADVANCE +6H', '#fbbf24');
  disposables.push(bedSignTex);
  const bedSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.85),
    new THREE.MeshBasicMaterial({ map: bedSignTex, toneMapped: false })
  );
  bedSign.position.set(103.36, mezzY + 2.35, bedPos.z);
  bedSign.rotation.y = -Math.PI * 0.5;
  const bedBeaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.04, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65, toneMapped: false })
  );
  bedBeaconRing.rotation.x = Math.PI * 0.5;
  bedBeaconRing.position.set(97.3, mezzY + 0.05, bedPos.z);
  group.add(bedBase, mattress, podHead, podLed, bedPillow, bedSign, bedBeaconRing);

  // Illuminated 3D Tech-Stack Wardrobe / Gear Locker on Upper Mezzanine North Wall
  const wardrobeCenter = new THREE.Vector3(94.6, mezzY, 61.3);
  const wardrobePos = new THREE.Vector3(94.6, mezzY, 62.6);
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

  // 3 lit recessed glass display bays: Weapons (left), Suits/Gloves (center), Tech Modules (right)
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

  const wardrobeLight = new THREE.PointLight(0x7dd3fc, 2.1, 10);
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

    // Bay 0 (Left): Owned Weapons mounted inside left glass bay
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

    // Bay 1 (Center): Equipped Suit / Cybernetic Hands pair on pedestal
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

    // Subtle tier pips along center bay shelf reflecting owned suit count
    ownedSuits.forEach((sid, idx) => {
      const sSpec = SUIT_TIERS.find((t) => t.id === sid);
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.05, 0.1),
        new THREE.MeshBasicMaterial({ color: sSpec?.seamHex ?? 0x38bdf8, toneMapped: false })
      );
      pip.position.set(bayOffsetsX[1] + (idx - 1) * 0.34, 0.99, 0.34);
      wardrobeDisplayGroup.add(pip);
    });

    // Bay 2 (Right): Owned Tech Modules arranged on illuminated shelves
    TECH_MODULES.forEach((mod, idx) => {
      const owned = ownedTechModules.includes(mod.id);
      if (owned) {
        const mesh = buildTechModuleMesh(mod.id);
        mesh.scale.setScalar(1.18);
        mesh.position.set(bayOffsetsX[2], 1.24 + idx * 0.56, 0.16);
        wardrobeDisplayGroup.add(mesh);
        wardrobeSpinItems.push(mesh);
      } else {
        const slotPad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.24, 0.05, 12),
          trussMat
        );
        slotPad.position.set(bayOffsetsX[2], 1.12 + idx * 0.56, 0.16);
        wardrobeDisplayGroup.add(slotPad);
      }
    });
  };

  scene.add(group);

  let doorOpenAmount = 0;
  let wasOpen = false;

  // Solid AABB colliders for on-foot walking/running inside & around AEGIS SAFE-01
  // Each entry stores world [minX, maxX, minZ, maxZ, minY, maxY]
  interface OnFootBox {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minY: number;
    maxY: number;
    isDoor?: boolean;
  }
  const footBoxes: OnFootBox[] = [];
  const addBox = (
    cxBox: number,
    czBox: number,
    w: number,
    d: number,
    minY: number,
    maxY: number,
    isDoor = false
  ) => {
    footBoxes.push({
      minX: cxBox - w * 0.5,
      maxX: cxBox + w * 0.5,
      minZ: czBox - d * 0.5,
      maxZ: czBox + d * 0.5,
      minY,
      maxY,
      isDoor,
    });
  };

  // Cantilevered terrace glass safety railings (south & west perimeter)
  addBox(60, 111.6, 32, 0.55, roofY, roofY + 2.5);
  addBox(44.4, 95, 0.55, 34, roofY, roofY + 2.5);

  // Hangar back wall, west wall, and illuminated tool racks
  addBox(62, 56.4, 30.5, 1.1, roofY, roofY + 7.5);
  addBox(47.4, 67, 1.1, 22.5, roofY, roofY + 7.5);
  addBox(51, 60.2, 2.0, 4.4, roofY, roofY + 3.0);
  addBox(73, 60.2, 2.0, 4.4, roofY, roofY + 3.0);

  // Penthouse exterior walls: north, south, east (leaving overlook balcony doorway open around z: 83..101!)
  addBox(phX, 60.2, phW + 0.4, 0.9, roofY, roofY + phH);
  addBox(phX, 104.6, phW + 0.4, 0.7, roofY, roofY + phH);
  // East wall north section (north of balcony) & south section
  addBox(105.6, 71.2, 0.65, 22.0, roofY, roofY + phH);
  addBox(105.6, 103.3, 0.65, 3.0, roofY, roofY + phH);
  // Outdoor overlook balcony glass safety railings
  addBox(112.7, 92, 0.55, 20.0, roofY, roofY + 2.5);
  addBox(109.2, 101.8, 7.6, 0.55, roofY, roofY + 2.5);
  addBox(109.2, 82.2, 7.6, 0.55, roofY, roofY + 2.5);

  // Penthouse west front glass wall (north & south of sliding airlock doors z: 90.4..97.6)
  addBox(frontX, 101.4, 0.6, 6.6, roofY, roofY + phH);
  addBox(frontX, 84.5, 0.6, 11.2, roofY, roofY + phH);
  // Sliding airlock glass doors collider (active only while closed!)
  addBox(frontX, doorCenterZ, 0.5, 7.6, roofY, roofY + 5.6, true);
  // Divider between hangar east edge & stairs north side
  addBox(frontX, 64.0, 0.6, 7.5, roofY, roofY + phH);
  addBox(frontX, 75.8, 0.6, 4.2, roofY, roofY + phH);

  // Internal stairs side guard rails (keeps player cleanly on ramp z: 68.1..72.9)
  addBox(85, 68.0, 12.2, 0.38, roofY, mezzY + 1.5);
  addBox(85, 73.0, 12.2, 0.38, roofY, mezzY + 1.5);

  // Lower lounge modular L-sofa, holographic coffee table, corner planter pot & terminal desk
  addBox(100.8, 94.5, 2.9, 9.4, roofY, roofY + 1.8);
  addBox(97.2, 98.2, 5.8, 2.6, roofY, roofY + 1.8);
  addBox(94.6, 93.4, 3.6, 5.4, roofY, roofY + 2.0);
  addBox(84.2, 101.6, 1.9, 1.9, roofY, roofY + 3.0);
  addBox(terminalPos.x, terminalPos.z, 2.0, 4.6, roofY, roofY + 2.6);

  // Upper Mezzanine glass railings & recharging pod bed (active only when elevated on mezzanine!)
  addBox(98.3, 79.3, 14.8, 0.55, mezzY - 0.2, mezzY + 2.4);
  addBox(91.1, 64.2, 0.55, 7.0, mezzY - 0.2, mezzY + 2.4);
  addBox(91.1, 76.2, 0.55, 6.6, mezzY - 0.2, mezzY + 2.4);
  addBox(101.2, 66.2, 5.8, 7.0, mezzY - 0.2, mezzY + 2.0);
  // 3D Tech-Stack Wardrobe cabinet along north wall of mezzanine
  addBox(wardrobeCenter.x, wardrobeCenter.z, wardW + 0.2, wardD + 0.15, mezzY - 0.2, mezzY + wardH);

  const resolveOnFootCollision: SafeHouseRig['resolveOnFootCollision'] = (pos, radius = 0.72) => {
    const feetY = pos.y - 2.25;
    for (let i = 0; i < footBoxes.length; i++) {
      const b = footBoxes[i];
      if (b.isDoor && doorOpenAmount > 0.55) continue;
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

  // Walkable floor elevation helper covering terrace, lounge, balcony, stairs & mezzanine!
  const getFloorHeight: SafeHouseRig['getFloorHeight'] = (x, z, currentY) => {
    // On the internal staircase ramp (x: 79..91, z: 67.6..73.4)
    if (x >= 78.6 && x <= 91.4 && z >= 67.6 && z <= 73.4) {
      const t = THREE.MathUtils.clamp((x - 79) / 12, 0, 1);
      return roofY + 0.24 + t * 4.16;
    }
    // On the Upper Mezzanine observation deck if already elevated past mid-stair
    if (x >= 90.6 && x <= 105.4 && z >= 60.8 && z <= 79.6 && currentY > roofY + 3.4) {
      return mezzY;
    }
    // Slight step-up inside lounge vs outer landing pad
    if (x >= 78.2) return roofY + 0.24;
    if (x >= 74.1 && z >= 87 && z <= 101) return roofY + 0.24;
    return roofY + 0.1;
  };

  const update: SafeHouseRig['update'] = (dt, elapsed, playerPos, onFoot, approaching, autoLanded) => {
    const distToDoor = Math.hypot(playerPos.x - frontX, playerPos.z - doorCenterZ);
    const shouldOpen = onFoot && distToDoor < 9.5 && Math.abs(playerPos.y - roofY) < 6;
    const doorOpenedJustNow = shouldOpen && !wasOpen;
    wasOpen = shouldOpen;

    doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, shouldOpen ? 1 : 0, 7, dt);
    const slideOffset = doorOpenAmount * 3.1;
    doorLeft.position.z = doorCenterZ - 1.8 - slideOffset;
    doorRight.position.z = doorCenterZ + 1.8 + slideOffset;

    // Gentle holo animations
    termScreen.position.y = roofY + 2.55 + Math.sin(elapsed * 2.0) * 0.08;
    termRing.rotation.z = elapsed * 0.65;
    holoCityHolo.rotation.y = elapsed * 0.55;
    holoDockRing.rotation.z = -elapsed * 0.45;
    holoRingMat.opacity = autoLanded ? 0.92 : 0.58 + Math.sin(elapsed * 3.2) * 0.18;

    // Approach guidance funnel lights up when flying within ~44m!
    const targetFunnelOpacity = approaching && !autoLanded ? 0.16 + Math.sin(elapsed * 4.0) * 0.05 : 0;
    funnelMat.opacity = THREE.MathUtils.damp(funnelMat.opacity, targetFunnelOpacity, 5, dt);
    holoFunnel.rotation.y = elapsed * 0.7;

    // Sequential runway light chase animation
    for (let i = 0; i < runwayBeacons.length; i++) {
      const pulse = Math.sin(elapsed * 5.0 - i * 0.65);
      if (autoLanded) runwayBeacons[i].color.setHex(0x34d399);
      else if (approaching) runwayBeacons[i].color.setHex(pulse > 0.2 ? 0x7dd3fc : 0x0284c7);
      else runwayBeacons[i].color.setHex(pulse > 0.45 ? 0x38bdf8 : 0x0c4a6e);
    }

    // Idle spin on courtesy Aero-Taxi rotor inside the Hangar Bay
    for (const m of displayRotors) {
      spinVehicleRotors(m, elapsed * 0.35);
    }

    // Subtle rotation on active Tech Wardrobe glass bay showcases
    for (let i = 0; i < wardrobeSpinItems.length; i++) {
      wardrobeSpinItems[i].rotation.y = elapsed * (i === 1 ? 0.65 : 0.45) + i * 0.7;
    }
    wardBeaconRing.rotation.z = elapsed * 0.5;
    bedBeaconRing.rotation.z = -elapsed * 0.4;

    const distToTerm = Math.hypot(playerPos.x - terminalPos.x, playerPos.z - terminalPos.z);
    const distToWardrobe = Math.hypot(playerPos.x - wardrobePos.x, playerPos.z - wardrobePos.z);
    const distToBed = Math.hypot(playerPos.x - bedPos.x, playerPos.z - bedPos.z);
    const onMezz = Math.abs(playerPos.y - (mezzY + 2.25)) < 2.6;
    return {
      doorOpenedJustNow,
      nearTerminal: onFoot && distToTerm < 5.6 && Math.abs(playerPos.y - roofY) < 4.5,
      nearWardrobe: onFoot && onMezz && distToWardrobe < 3.8,
      nearBed: onFoot && onMezz && distToBed < 5.2,
    };
  };

  const dispose = () => {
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

  return {
    group,
    collider: {
      minX: cx + 4 - shaftW * 0.5,
      maxX: cx + 4 + shaftW * 0.5,
      minZ: cz - 2 - shaftD * 0.5,
      maxZ: cz - 2 + shaftD * 0.5,
      maxY: roofY - 1.2,
    },
    padInfo: {
      id: 99,
      name: 'AEGIS SAFE-01',
      position: padCenter.clone(),
      radius: 16,
      isSafeHouse: true,
    },
    roofY,
    mezzY,
    padCenter,
    terminalPos,
    bedPos,
    wardrobePos,
    walkBounds: {
      minX: 46.2,
      maxX: 111.4,
      minZ: 58.2,
      maxZ: 110.2,
    },
    getFloorHeight,
    resolveOnFootCollision,
    syncOwnedVehicles,
    syncWardrobe,
    update,
    dispose,
  };
}
