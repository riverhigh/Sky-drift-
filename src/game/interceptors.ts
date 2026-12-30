import * as THREE from 'three';
import type { BuildingCollider, HeatState, MinimapBlip } from './types';

export interface InterceptorUnit {
  mesh: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  blueMat: THREE.MeshBasicMaterial;
  beaconLeft: THREE.PointLight | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  orbitPhase: number;
  active: boolean;
}

export interface InterceptorSystem {
  group: THREE.Group;
  units: InterceptorUnit[];
  update: (
    dt: number,
    elapsed: number,
    heatLevel: number,
    playerPos: THREE.Vector3,
    isStealth: boolean,
    colliders: BuildingCollider[]
  ) => {
    hasLineOfSight: boolean;
    nearestDist: number;
    activeCount: number;
  };
  getMinimapBlips: () => MinimapBlip[];
  getLastKnownPos: () => THREE.Vector3;
  reset: () => void;
  dispose: () => void;
}

const MAX_UNITS = 5;
const _toPlayer = new THREE.Vector3();
const _step = new THREE.Vector3();
const _desired = new THREE.Vector3();

function pointHitsColliderQuick(
  px: number,
  py: number,
  pz: number,
  b: BuildingCollider,
  pad: number
): boolean {
  const minY = b.minY ?? 0;
  if (py > b.maxY + pad || py < minY - pad) return false;
  if (b.obb) {
    const o = b.obb;
    const dx = px - o.cx;
    const dy = py - o.cy;
    const dz = pz - o.cz;
    const lx = dx * o.cos - dz * o.sin;
    const lz = dx * o.sin + dz * o.cos;
    return Math.abs(lx) <= o.hx + pad && Math.abs(dy) <= o.hy + pad && Math.abs(lz) <= o.hz + pad;
  }
  if (b.cx !== undefined && b.cz !== undefined && b.radius !== undefined) {
    const r = b.radius + pad;
    const dx = px - b.cx;
    const dz = pz - b.cz;
    return dx * dx + dz * dz < r * r;
  }
  return px >= b.minX - pad && px <= b.maxX + pad && pz >= b.minZ - pad && pz <= b.maxZ + pad;
}

function hasClearSightline(
  from: THREE.Vector3,
  to: THREE.Vector3,
  colliders: BuildingCollider[]
): boolean {
  const dist = from.distanceTo(to);
  if (dist < 10) return true;
  const steps = Math.min(10, Math.max(3, Math.ceil(dist / 28)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    _step.lerpVectors(from, to, t);
    for (let c = 0; c < colliders.length; c++) {
      if (pointHitsColliderQuick(_step.x, _step.y, _step.z, colliders[c], 0.5)) {
        return false;
      }
    }
  }
  return true;
}

function createPoliceLiveryTexture(unitIndex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // Crisp tactical white door panel with obsidian border
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(6, 10, 500, 108);

  // Diagonal blue/red pursuit stripes
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(6, 86, 500, 18);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(6, 104, 500, 10);

  // Bold police side badge & unit callsign
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 50px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('AEGIS PD', 32, 50);

  ctx.fillStyle = '#0369a1';
  ctx.font = '700 28px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`INT-0${unitIndex + 1}`, 478, 52);

  // Subtle star/shield emblem
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(318, 28);
  ctx.lineTo(340, 36);
  ctx.lineTo(336, 62);
  ctx.lineTo(318, 74);
  ctx.lineTo(300, 62);
  ctx.lineTo(296, 36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(318, 48, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSideExtrude(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.08,
  bevelSize = 0.06,
  bevelSegments = 4,
  curveSegments = 18
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI * 0.5);
  return geo;
}

function taperChassis(
  geo: THREE.BufferGeometry,
  frontZ: number,
  rearZ: number,
  noseTaper: number,
  tailTaper: number,
  haunchZ: number,
  haunchFlare: number
): void {
  const pos = geo.attributes.position;
  const span = Math.max(0.001, rearZ - frontZ);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const norm = THREE.MathUtils.clamp((z - frontZ) / span, 0, 1);
    let s = 1.0;
    if (norm < 0.36) {
      const u = 1 - norm / 0.36;
      s *= THREE.MathUtils.lerp(1.0, noseTaper, u * u);
    }
    if (norm > 0.78) {
      const u = (norm - 0.78) / 0.22;
      s *= THREE.MathUtils.lerp(1.0, tailTaper, u * u);
    }
    const dz = (z - haunchZ) / 0.9;
    s += Math.exp(-dz * dz) * haunchFlare;
    if (y > 0.65) {
      s *= 1 - THREE.MathUtils.clamp((y - 0.65) / 0.7, 0, 1) * 0.12;
    }
    x *= s;
    pos.setX(i, x);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Sculpted aerodynamic AEGIS PD Interceptor hover-cruiser:
 * - Beveled wedge fuselage with flared rear haunches & recessed hover-turbine arches
 * - High-contrast obsidian & tactical white police livery panels ("AEGIS PD · INT-0X")
 * - Heavy-duty front push-bar bull bumper & razor LED headlight visor
 * - Dark tinted panoramic canopy with glowing blue tactical HUD silhouette inside
 * - Sculpted aerodynamic rooftop lightbar wing with alternating red/blue strobe pods
 * - Split rear pursuit wing, diffuser fins & twin glowing afterburner cones
 */
function buildSculptedInterceptorMesh(
  hullMat: THREE.MeshPhysicalMaterial,
  whiteMat: THREE.MeshPhysicalMaterial,
  darkTrimMat: THREE.MeshStandardMaterial,
  metalMat: THREE.MeshStandardMaterial,
  canopyMat: THREE.MeshPhysicalMaterial,
  liveryTex: THREE.CanvasTexture,
  redMat: THREE.MeshBasicMaterial,
  blueMat: THREE.MeshBasicMaterial
): THREE.Group {
  const g = new THREE.Group();
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const tailRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const liveryMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.34,
    metalness: 0.45,
  });

  // 1. Primary sculpted wedge fuselage (+X in Shape maps to -Z front)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.78, 0.56); // rear diffuser edge
  bodyShape.lineTo(-2.62, 1.02); // raised tail deck
  bodyShape.quadraticCurveTo(-2.1, 1.24, -1.35, 1.26); // rear haunch crest
  bodyShape.quadraticCurveTo(-0.3, 1.2, 0.55, 1.06); // beltline toward hood
  bodyShape.quadraticCurveTo(1.55, 1.02, 2.38, 0.78); // aggressive sloped cruiser hood
  bodyShape.quadraticCurveTo(2.85, 0.62, 2.88, 0.42); // blunt tactical nose
  bodyShape.lineTo(2.45, 0.3); // under-chin splitter
  bodyShape.quadraticCurveTo(1.2, 0.28, -1.7, 0.28); // flat ground-effect belly
  bodyShape.lineTo(-2.75, 0.4); // rear diffuser kick-up
  bodyShape.closePath();

  const bodyGeo = buildSideExtrude(bodyShape, 2.02, 0.14, 0.09, 4, 22);
  taperChassis(bodyGeo, -2.92, 2.84, 0.76, 0.85, 1.48, 0.14);
  const bodyMesh = new THREE.Mesh(bodyGeo, hullMat);
  g.add(bodyMesh);

  // Tactical white hood center cap & roof contrast panels (classic police cruiser silhouette!)
  const hoodCap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.72), whiteMat);
  hoodCap.position.set(0, 0.99, -1.62);
  hoodCap.rotation.x = 0.14;
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 1.42), whiteMat);
  roofCap.position.set(0, 1.66, 0.18);
  g.add(hoodCap, roofCap);

  // 2. Muscular sculpted side fenders & arched hover-nacelle cutouts
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(-2.72, 0.52);
  fenderShape.quadraticCurveTo(-2.55, 1.18, -1.72, 1.32);
  fenderShape.quadraticCurveTo(-1.02, 1.34, -0.45, 1.08);
  fenderShape.quadraticCurveTo(0.28, 0.96, 0.92, 1.08);
  fenderShape.quadraticCurveTo(1.58, 1.24, 2.22, 1.0);
  fenderShape.quadraticCurveTo(2.74, 0.82, 2.78, 0.5);
  fenderShape.lineTo(2.26, 0.42);
  fenderShape.absarc(1.58, 0.44, 0.58, 0.1, Math.PI - 0.1, false);
  fenderShape.lineTo(-0.88, 0.36);
  fenderShape.absarc(-1.54, 0.44, 0.62, 0.1, Math.PI - 0.1, false);
  fenderShape.lineTo(-2.72, 0.42);
  fenderShape.closePath();

  const fenderGeo = buildSideExtrude(fenderShape, 0.42, 0.08, 0.06, 4, 20);
  taperChassis(fenderGeo, -2.8, 2.76, 0.82, 0.88, 1.5, 0.08);

  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(fenderGeo, hullMat);
    fender.position.set(side * 1.06, 0.02, 0);
    fender.rotation.z = side * 0.05;
    g.add(fender);

    // Side tactical police door livery panel
    const doorDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.44), liveryMat);
    doorDecal.position.set(side * 1.28, 0.72, -0.04);
    doorDecal.rotation.y = side * Math.PI * 0.5;
    g.add(doorDecal);

    // Heavy armored side skirt with blue pursuit trim strip
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.88), darkTrimMat);
    skirt.position.set(side * 1.24, 0.34, -0.02);
    const skirtLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 1.72), blueMat);
    skirtLed.position.set(side * 1.335, 0.36, -0.02);
    g.add(skirt, skirtLed);

    // Recessed downward hover emitter nacelles (front & rear)
    for (const nz of [-1.58, 1.54]) {
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.22, 20), metalMat);
      shroud.scale.set(0.82, 1.0, 1.18);
      shroud.position.set(side * 1.08, 0.4, nz);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 16), darkTrimMat);
      core.scale.set(0.82, 1.0, 1.18);
      core.position.set(side * 1.08, 0.34, nz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.038, 8, 22), cyanGlowMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.scale.set(0.82, 1.18, 1.0);
      ring.position.set(side * 1.08, 0.27, nz);
      g.add(shroud, core, ring);
    }

    // Twin tactical front bull-bar vertical uprights
    const barUpright = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.14), darkTrimMat);
    barUpright.position.set(side * 0.54, 0.56, -2.96);
    barUpright.rotation.x = 0.14;
    g.add(barUpright);

    // Rear angled interceptor exhaust afterburners
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 18), metalMat);
    nozzle.rotation.x = Math.PI * 0.5;
    nozzle.scale.set(1.25, 1.0, 0.72);
    nozzle.position.set(side * 0.58, 0.68, 2.74);
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 16), cyanGlowMat);
    burner.rotation.x = Math.PI * 0.5;
    burner.scale.set(1.22, 1.0, 0.68);
    burner.position.set(side * 0.58, 0.68, 2.94);
    g.add(nozzle, burner);
  }

  // Front push-bar cross-beams & LED grille strobes
  const pushTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.12), darkTrimMat);
  pushTop.position.set(0, 0.72, -3.0);
  const pushBot = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 0.16), darkTrimMat);
  pushBot.position.set(0, 0.42, -2.94);
  const grilleRed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.06), redMat);
  grilleRed.position.set(-0.28, 0.58, -2.86);
  const grilleBlue = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.06), blueMat);
  grilleBlue.position.set(0.28, 0.58, -2.86);
  g.add(pushTop, pushBot, grilleRed, grilleBlue);

  // Full-width aggressive front LED headlight visor
  const headCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.98, 0.68, -2.56),
    new THREE.Vector3(-0.46, 0.64, -2.82),
    new THREE.Vector3(0, 0.62, -2.89),
    new THREE.Vector3(0.46, 0.64, -2.82),
    new THREE.Vector3(0.98, 0.68, -2.56),
  ]);
  const headLed = new THREE.Mesh(
    new THREE.TubeGeometry(headCurve, 22, 0.038, 8, false),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, toneMapped: false })
  );
  g.add(headLed);

  // 3. Dark tinted fastback panoramic cockpit canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.86, 1.18);
  canopyShape.quadraticCurveTo(-0.95, 1.64, -0.1, 1.68);
  canopyShape.quadraticCurveTo(0.68, 1.62, 1.44, 1.04);
  canopyShape.lineTo(1.26, 0.94);
  canopyShape.lineTo(-1.74, 1.04);
  canopyShape.closePath();

  const canopyGeo = buildSideExtrude(canopyShape, 1.54, 0.14, 0.09, 4, 22);
  taperChassis(canopyGeo, -1.52, 1.92, 0.8, 0.72, 0.4, 0);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  g.add(canopy);

  // Subtle glowing blue cockpit visor dash faintly seen inside windshield
  const dashGlow = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.04), cyanGlowMat);
  dashGlow.position.set(0, 1.12, -0.78);
  g.add(dashGlow);

  // Sculpted armored A/C-pillars framing the glasshouse
  for (const side of [-1, 1]) {
    const pillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.8, 1.06, -1.32),
      new THREE.Vector3(side * 0.68, 1.48, -0.74),
      new THREE.Vector3(side * 0.6, 1.68, -0.02),
      new THREE.Vector3(side * 0.56, 1.54, 0.96),
      new THREE.Vector3(side * 0.62, 1.24, 1.76),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(pillarCurve, 20, 0.048, 8, false), darkTrimMat));
  }

  // 4. Sculpted Aerodynamic Rooftop Strobe Lightbar Wing
  const barMount = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 0.44), darkTrimMat);
  barMount.position.set(0, 1.76, 0.08);
  const podRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.3), redMat);
  podRed.position.set(-0.4, 1.82, 0.08);
  const podCenter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.32), whiteMat);
  podCenter.position.set(0, 1.82, 0.08);
  const podBlue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.3), blueMat);
  podBlue.position.set(0.4, 1.82, 0.08);
  g.add(barMount, podRed, podCenter, podBlue);

  // Dual rooftop tactical blade antennas
  for (const side of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.12), darkTrimMat);
    ant.position.set(side * 0.42, 1.84, 0.88);
    ant.rotation.x = -0.35;
    g.add(ant);
  }

  // 5. Rear Continuous Crimson/Blue Lightbar, Diffuser & Pursuit Wing
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.08, 0.94, 2.54),
    new THREE.Vector3(-0.5, 0.96, 2.78),
    new THREE.Vector3(0, 0.96, 2.84),
    new THREE.Vector3(0.5, 0.96, 2.78),
    new THREE.Vector3(1.08, 0.94, 2.54),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.04, 8, false), tailRedMat));

  // Diffuser vertical fins
  for (const fx of [-0.62, -0.31, 0, 0.31, 0.62]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.38), darkTrimMat);
    fin.position.set(fx, 0.44, 2.66);
    fin.rotation.x = -0.22;
    g.add(fin);
  }

  // High-downforce police pursuit rear wing + angled endplates
  const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 0.56), darkTrimMat);
  wingDeck.position.set(0, 1.56, 2.38);
  wingDeck.rotation.x = -0.14;
  g.add(wingDeck);
  for (const side of [-1, 1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.66), whiteMat);
    endplate.position.set(side * 1.19, 1.58, 2.38);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.36), metalMat);
    pylon.position.set(side * 0.58, 1.32, 2.28);
    pylon.rotation.x = -0.26;
    g.add(endplate, pylon);
  }

  g.scale.setScalar(1.32);
  return g;
}

export function createInterceptorSystem(scene: THREE.Scene): InterceptorSystem {
  const group = new THREE.Group();
  scene.add(group);

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.24,
    metalness: 0.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f18,
    roughness: 0.44,
    metalness: 0.62,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.26,
    metalness: 0.88,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x050e1c,
    roughness: 0.06,
    metalness: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.82,
  });

  const liveryTextures: THREE.CanvasTexture[] = [];
  const units: InterceptorUnit[] = [];
  for (let i = 0; i < MAX_UNITS; i++) {
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, toneMapped: false });
    const livTex = createPoliceLiveryTexture(i);
    liveryTextures.push(livTex);
    const mesh = buildSculptedInterceptorMesh(
      hullMat,
      whiteMat,
      darkTrimMat,
      metalMat,
      canopyMat,
      livTex,
      redMat,
      blueMat
    );
    // Keep only 2 subtle local strobe lights on lead interceptors for crisp reflections without blowing out perf
    let beaconLeft: THREE.PointLight | null = null;
    if (i < 2) {
      beaconLeft = new THREE.PointLight(0x38bdf8, 1.4, 18, 2);
      beaconLeft.position.set(0, 2.2, 0.1);
      mesh.add(beaconLeft);
    }
    mesh.visible = false;
    group.add(mesh);
    units.push({
      mesh,
      redMat,
      blueMat,
      beaconLeft,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      yaw: 0,
      orbitPhase: (i / MAX_UNITS) * Math.PI * 2,
      active: false,
    });
  }

  const lastKnownPos = new THREE.Vector3();
  let initializedLastKnown = false;

  const spawnUnit = (u: InterceptorUnit, playerPos: THREE.Vector3, idx: number) => {
    const angle = u.orbitPhase + Math.random() * 0.6;
    const dist = 165 + idx * 32;
    u.pos.set(
      playerPos.x + Math.cos(angle) * dist,
      Math.max(58, Math.min(245, playerPos.y + 38 + (idx % 3) * 14)),
      playerPos.z + Math.sin(angle) * dist
    );
    u.vel.set(0, 0, 0);
    u.active = true;
    u.mesh.visible = true;
    u.mesh.position.copy(u.pos);
  };

  const update: InterceptorSystem['update'] = (
    dt,
    elapsed,
    heatLevel,
    playerPos,
    isStealth,
    colliders
  ) => {
    const wantCount = Math.min(MAX_UNITS, Math.max(0, Math.floor(heatLevel)));
    if (wantCount === 0) {
      for (const u of units) {
        u.active = false;
        u.mesh.visible = false;
      }
      initializedLastKnown = false;
      return { hasLineOfSight: false, nearestDist: Infinity, activeCount: 0 };
    }

    if (!initializedLastKnown) {
      lastKnownPos.copy(playerPos);
      initializedLastKnown = true;
    }

    // Detection radius shrinks sharply when Stealth is active or when player dives low under bridges
    const lowCover = playerPos.y < 14;
    const detectRadius = (isStealth ? 95 : 210 + heatLevel * 22) * (lowCover ? 0.62 : 1.0);

    let hasLineOfSight = false;
    let nearestDist = Infinity;
    let activeCount = 0;

    for (let i = 0; i < MAX_UNITS; i++) {
      const u = units[i];
      if (i < wantCount) {
        if (!u.active) spawnUnit(u, playerPos, i);
        activeCount++;

        const dist = u.pos.distanceTo(playerPos);
        if (dist < nearestDist) nearestDist = dist;

        const seesPlayer = dist <= detectRadius && hasClearSightline(u.pos, playerPos, colliders);
        if (seesPlayer) {
          hasLineOfSight = true;
          lastKnownPos.copy(playerPos);
        }

        // Flash red/blue strobes
        const strobe = Math.sin(elapsed * 16 + i * 1.9) > 0;
        u.redMat.color.setHex(strobe ? 0xff2244 : 0x3b0a0a);
        u.blueMat.color.setHex(!strobe ? 0x38bdf8 : 0x0c4a6e);
        if (u.beaconLeft) {
          u.beaconLeft.color.setHex(strobe ? 0xff2244 : 0x38bdf8);
        }

        // Orbit around player when seeing them, or patrol around lastKnownPos when searching
        const anchor = seesPlayer ? playerPos : lastKnownPos;
        const orbitR = seesPlayer ? 36 + i * 12 : 64 + i * 18;
        const orbitSpeed = seesPlayer ? 0.55 : 0.35;
        const ang = elapsed * orbitSpeed + u.orbitPhase;
        _desired.set(
          anchor.x + Math.cos(ang) * orbitR,
          Math.max(42, Math.min(265, anchor.y + 18 + (i % 2) * 14)),
          anchor.z + Math.sin(ang) * orbitR
        );

        _toPlayer.subVectors(_desired, u.pos);
        const toDist = _toPlayer.length();
        if (toDist > 1) _toPlayer.divideScalar(toDist);
        const maxSpeed = seesPlayer ? 56 + heatLevel * 7 : 38;
        const targetVelX = _toPlayer.x * Math.min(maxSpeed, toDist * 1.2);
        const targetVelY = _toPlayer.y * Math.min(30, toDist * 1.1);
        const targetVelZ = _toPlayer.z * Math.min(maxSpeed, toDist * 1.2);

        const blend = 1 - Math.exp(-3.2 * dt);
        u.vel.x = THREE.MathUtils.lerp(u.vel.x, targetVelX, blend);
        u.vel.y = THREE.MathUtils.lerp(u.vel.y, targetVelY, blend);
        u.vel.z = THREE.MathUtils.lerp(u.vel.z, targetVelZ, blend);

        // Obstacle-aware step & vertical climb to prevent wall phasing
        const nx = u.pos.x + u.vel.x * dt;
        const ny = u.pos.y + u.vel.y * dt;
        const nz = u.pos.z + u.vel.z * dt;
        let blocked = false;
        for (let c = 0; c < colliders.length; c++) {
          if (pointHitsColliderQuick(nx, ny, nz, colliders[c], 5.5)) {
            blocked = true;
            break;
          }
        }
        if (blocked) {
          u.pos.y = Math.min(280, u.pos.y + 34 * dt);
          u.pos.x += -u.vel.z * 0.35 * dt;
          u.pos.z += u.vel.x * 0.35 * dt;
        } else {
          u.pos.set(nx, ny, nz);
        }

        // Smooth heading & slight roll bank
        if (u.vel.lengthSq() > 4) {
          u.yaw = Math.atan2(-u.vel.x, -u.vel.z);
        }
        u.mesh.position.copy(u.pos);
        u.mesh.rotation.y = u.yaw;
        u.mesh.rotation.z = THREE.MathUtils.clamp(Math.sin(elapsed * 2 + i) * 0.14, -0.25, 0.25);
        u.mesh.rotation.x = THREE.MathUtils.clamp(-u.vel.y * 0.008, -0.22, 0.22);
      } else if (u.active) {
        u.active = false;
        u.mesh.visible = false;
      }
    }

    return { hasLineOfSight, nearestDist, activeCount };
  };

  const getMinimapBlips = (): MinimapBlip[] => {
    const out: MinimapBlip[] = [];
    for (let i = 0; i < units.length; i++) {
      if (units[i].active) {
        out.push({
          x: units[i].pos.x,
          z: units[i].pos.z,
          kind: 'interceptor',
          color: '#ef4444',
        });
      }
    }
    return out;
  };

  const reset = () => {
    for (const u of units) {
      u.active = false;
      u.mesh.visible = false;
    }
    initializedLastKnown = false;
  };

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
      }
    });
    hullMat.dispose();
    whiteMat.dispose();
    darkTrimMat.dispose();
    metalMat.dispose();
    canopyMat.dispose();
    liveryTextures.forEach((t) => t.dispose());
    for (const u of units) {
      u.redMat.dispose();
      u.blueMat.dispose();
    }
    scene.remove(group);
  };

  return {
    group,
    units,
    update,
    getMinimapBlips,
    getLastKnownPos: () => lastKnownPos.clone(),
    reset,
    dispose,
  };
}

export function computeHeatState(heatLevel: number, hasLos: boolean): HeatState {
  if (heatLevel <= 0) return 'clear';
  return hasLos ? 'pursuit' : 'searching';
}
