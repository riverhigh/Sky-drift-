import * as THREE from 'three';

export interface JetpackStallInfo {
  id: string;
  label: string;
  subtitle: string;
  costCr: number;
  position: { x: number; y: number; z: number };
  interactRadius: number;
}

export interface JetpackStallRuntime extends JetpackStallInfo {
  queuePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  displayGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  aabb: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };
}

export interface JetpackSystem {
  group: THREE.Group;
  stalls: JetpackStallInfo[];
  getNearestStall: (pos: THREE.Vector3) => JetpackStallInfo | null;
  resolveCollision: (pos: THREE.Vector3, radius: number) => void;
  spawnExhaustPuff: (worldPos: THREE.Vector3, colorHex?: number, scale?: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const JETPACK_RENT_COST = 50;

/**
 * Retro-futuristic Ray Gunn sci-fi cartoon twin-nozzle jetpack prop.
 * Bulbous brushed-chrome tanks, red/cyan fins, central gauge bridge, dual flared thrusters.
 */
export function createJetpackProp(scale = 1): THREE.Group {
  const pack = new THREE.Group();
  pack.scale.setScalar(scale);

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.24,
    metalness: 0.86,
  });
  const tealMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    roughness: 0.34,
    metalness: 0.45,
  });
  const redFinMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.32,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const cyanGlowMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    toneMapped: false,
  });
  const amberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    toneMapped: false,
  });

  // Central manifold bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.16), tealMat);
  bridge.position.set(0, 0.04, 0);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), cyanGlowMat);
  dial.rotation.x = Math.PI * 0.5;
  dial.position.set(0, 0.08, 0.08);
  pack.add(bridge, dial);

  for (const side of [-1, 1]) {
    const tx = side * 0.16;
    // Bulbous chrome rocket tank
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.52, 14), chromeMat);
    tank.position.set(tx, 0.02, 0);
    const domeTop = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), redFinMat);
    domeTop.scale.set(1, 1.15, 1);
    domeTop.position.set(tx, 0.28, 0);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.018, 8, 16), tealMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(tx, 0.08, 0);

    // Swept retro Ray Gunn fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.3, 0.22), redFinMat);
    fin.position.set(side * 0.29, -0.06, -0.02);
    fin.rotation.set(0.18, 0, side * -0.22);

    // Flared thruster bell nozzle + glowing core
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.115, 0.18, 12), darkMat);
    nozzle.position.set(tx, -0.3, 0);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), amberGlowMat);
    glow.rotation.x = Math.PI * 0.5;
    glow.position.set(tx, -0.392, 0);

    // Shoulder harness strap curving forward
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI), darkMat);
    strap.rotation.y = Math.PI * 0.5;
    strap.position.set(side * 0.11, 0.18, -0.14);

    pack.add(tank, domeTop, band, fin, nozzle, glow, strap);
  }

  return pack;
}

function createSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  // Retro teal/cream mid-century sci-fi marquee
  ctx.fillStyle = '#082f35';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 120);

  // Retro starburst dots
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(54, 80, 12, 0, Math.PI * 2);
  ctx.arc(458, 80, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px Oxanium, system-ui, sans-serif';
  ctx.fillText(title, 256, 66);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 28px Oxanium, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PuffParticle {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  baseScale: number;
  active: boolean;
}

interface NpcRenter {
  group: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  jetpack: THREE.Group;
  state: 'walk' | 'pay' | 'launch' | 'cruise' | 'land' | 'cooldown';
  timer: number;
  stallIdx: number;
  destIdx: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  phase: number;
  cruiseHeight: number;
  puffAccum: number;
}

const STALL_SPECS: Array<{
  id: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
}> = [
  {
    id: 'aegis-plaza',
    label: 'JET-RENT // AEGIS',
    subtitle: 'Safe House Plaza',
    x: 84,
    y: 0.28,
    z: 117.5,
    rotY: 0,
  },
  {
    id: 'hangar-club',
    label: 'JET-RENT // CLUB',
    subtitle: 'The Hangar Entrance',
    x: -112,
    y: 0.28,
    z: 118,
    rotY: 0,
  },
  {
    id: 'central-park',
    label: 'JET-RENT // PARK',
    subtitle: 'Central Avenue',
    x: 18,
    y: 0.28,
    z: 124,
    rotY: -Math.PI * 0.5,
  },
  {
    id: 'downtown-spire',
    label: 'JET-RENT // SPIRE',
    subtitle: 'Holo Globe Plaza',
    x: -24,
    y: 0.28,
    z: -272,
    rotY: Math.PI * 0.25,
  },
  {
    id: 'aegis-roof',
    label: 'JET-RENT // ROOF',
    subtitle: 'AEGIS Pad Connector',
    x: 96,
    y: 204.24,
    z: 103.5,
    rotY: Math.PI,
  },
];

export function buildJetpackSystem(scene: THREE.Scene): JetpackSystem {
  const group = new THREE.Group();
  scene.add(group);

  const stallsRuntime: JetpackStallRuntime[] = [];
  const stallInfos: JetpackStallInfo[] = [];

  const tealBodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.34,
    metalness: 0.42,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.22,
    metalness: 0.88,
  });
  const redTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.3,
    metalness: 0.42,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x16202e,
    roughness: 0.62,
    metalness: 0.45,
  });
  const tubeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const signTex = createSignTexture('JET-RENT', '50 CR · RAY GUNN AIR');
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.52,
    roughness: 0.38,
    toneMapped: true,
  });
  const cyanStripMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    toneMapped: true,
  });
  const amberPadMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.5,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.58,
    toneMapped: true,
  });

  // Build all 5 retro-sci-fi JET-RENT kiosks
  STALL_SPECS.forEach((sp) => {
    const kiosk = new THREE.Group();
    kiosk.position.set(sp.x, sp.y, sp.z);
    kiosk.rotation.y = sp.rotY;

    // Beveled base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 2.2), darkBaseMat);
    plinth.position.set(0, 0.14, 0);
    const chromeLip = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.08, 2.32), chromeMat);
    chromeLip.position.set(0, 0.28, 0);

    // Rounded anodized-teal main cabinet
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 1.5), tealBodyMat);
    body.position.set(0, 1.7, -0.1);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.65, 0.55, 16), chromeMat);
    canopy.scale.set(1.22, 1, 0.85);
    canopy.position.set(0, 3.35, -0.05);

    // Curved retro Ray Gunn tail fins flanking the cabinet
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.92), redTrimMat);
      fin.position.set(s * 1.76, 1.52, -0.15);
      fin.rotation.z = s * -0.12;
      const finTip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), chromeMat);
      finTip.position.set(s * 1.9, 2.6, -0.15);
      kiosk.add(fin, finTip);
    }

    // Glowing acrylic display tube holding 2 spinning retro jetpacks
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.2, 18), tubeGlassMat);
    tube.position.set(-0.55, 1.65, 0.52);
    const tubeCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.14, 18), chromeMat);
    tubeCapTop.position.set(-0.55, 2.78, 0.52);
    const tubeCapBot = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.14, 18), chromeMat);
    tubeCapBot.position.set(-0.55, 0.52, 0.52);
    const tubeGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.035, 8, 20), cyanStripMat);
    tubeGlowRing.rotation.x = Math.PI * 0.5;
    tubeGlowRing.position.set(-0.55, 0.62, 0.52);

    const displayGroup = new THREE.Group();
    displayGroup.position.set(-0.55, 1.65, 0.52);
    const dispPackA = createJetpackProp(0.88);
    dispPackA.position.set(0, 0.34, 0);
    const dispPackB = createJetpackProp(0.78);
    dispPackB.position.set(0, -0.42, 0);
    dispPackB.rotation.y = Math.PI;
    displayGroup.add(dispPackA, dispPackB);

    // Side nozzle rack & pay console
    const rackBack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.9, 0.16), darkBaseMat);
    rackBack.position.set(0.88, 1.48, 0.66);
    const sparePack = createJetpackProp(0.72);
    sparePack.position.set(0.88, 1.72, 0.84);
    const payScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, toneMapped: true })
    );
    payScreen.position.set(0.88, 1.0, 0.76);

    // Crisp marquee signboard & spinning overhead halo
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.22), darkBaseMat);
    signBack.position.set(0, 4.18, 0.08);
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), signMat);
    signF.position.set(0, 4.18, 0.2);
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.0), signMat);
    signB.position.set(0, 4.18, -0.04);
    signB.rotation.y = Math.PI;

    const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.055, 8, 28), chromeMat);
    haloMesh.position.set(0, 4.98, 0.08);
    haloMesh.rotation.x = Math.PI * 0.42;

    // Subtle bounded kiosk interact ring flush on pavement
    const interactRing = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.25, 28), amberPadMat);
    interactRing.rotation.x = -Math.PI * 0.5;
    interactRing.position.set(0, 0.04, 2.45);

    kiosk.add(
      plinth,
      chromeLip,
      body,
      canopy,
      tube,
      tubeCapTop,
      tubeCapBot,
      tubeGlowRing,
      displayGroup,
      rackBack,
      sparePack,
      payScreen,
      signBack,
      signF,
      signB,
      haloMesh,
      interactRing
    );
    group.add(kiosk);

    // Compute world-space queue spot in front of kiosk (+Z local)
    const queueLocal = new THREE.Vector3(0, 0, 2.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), sp.rotY);
    const queuePos = new THREE.Vector3(sp.x + queueLocal.x, sp.y, sp.z + queueLocal.z);
    const info: JetpackStallInfo = {
      id: sp.id,
      label: sp.label,
      subtitle: sp.subtitle,
      costCr: JETPACK_RENT_COST,
      position: { x: queuePos.x, y: queuePos.y, z: queuePos.z },
      interactRadius: 5.5,
    };
    stallInfos.push(info);
    stallsRuntime.push({
      ...info,
      queuePos,
      targetPos: new THREE.Vector3(sp.x, sp.y, sp.z),
      displayGroup,
      haloMesh,
      aabb: {
        minX: sp.x - 2.1,
        maxX: sp.x + 2.1,
        minZ: sp.z - 1.4,
        maxZ: sp.z + 1.4,
        minY: sp.y,
        maxY: sp.y + 5.2,
      },
    });
  });

  // Cartoon Ray Gunn Exhaust Puff Pool (expanding cyan/amber rings + soft spheres)
  const PUFF_COUNT = 64;
  const puffSphereGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const puffRingGeo = new THREE.TorusGeometry(0.32, 0.065, 6, 16);
  const puffs: PuffParticle[] = [];
  for (let i = 0; i < PUFF_COUNT; i++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const rMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(puffSphereGeo, sMat);
    const ring = new THREE.Mesh(puffRingGeo, rMat);
    ring.rotation.x = Math.PI * 0.5;
    mesh.visible = false;
    ring.visible = false;
    group.add(mesh, ring);
    puffs.push({
      mesh,
      ring,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.7,
      baseScale: 1,
      active: false,
    });
  }
  let puffCursor = 0;

  const spawnExhaustPuff = (worldPos: THREE.Vector3, colorHex = 0x22d3ee, scale = 1) => {
    const p = puffs[puffCursor];
    puffCursor = (puffCursor + 1) % PUFF_COUNT;
    p.active = true;
    p.age = 0;
    p.life = 0.55 + Math.random() * 0.28;
    p.baseScale = scale;
    p.mesh.position.copy(worldPos);
    p.ring.position.set(worldPos.x, worldPos.y - 0.08, worldPos.z);
    p.vel.set((Math.random() - 0.5) * 1.4, -3.2 - Math.random() * 2.0, (Math.random() - 0.5) * 1.4);
    (p.ring.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    p.mesh.visible = true;
    p.ring.visible = true;
  };

  // Living City NPC Jetpack Renters (6 articulated citizens using the stalls!)
  const npcShirtColors = [0x0ea5e9, 0xe11d48, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xec4899];
  const npcSkinMat = new THREE.MeshStandardMaterial({ color: 0xd8a987, roughness: 0.65 });
  const npcPantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.76 });
  const npcTorsoGeo = new THREE.CapsuleGeometry(0.17, 0.36, 4, 8);
  const npcHeadGeo = new THREE.SphereGeometry(0.125, 10, 8);
  const npcLimbGeo = new THREE.CapsuleGeometry(0.055, 0.44, 4, 6).translate(0, -0.22, 0);

  const renters: NpcRenter[] = [];
  for (let i = 0; i < 6; i++) {
    const stallIdx = i % stallsRuntime.length;
    const destIdx = (stallIdx + 1 + (i % (stallsRuntime.length - 1))) % stallsRuntime.length;
    const shirtMat = new THREE.MeshStandardMaterial({ color: npcShirtColors[i % npcShirtColors.length], roughness: 0.65 });

    const g = new THREE.Group();
    const torso = new THREE.Mesh(npcTorsoGeo, shirtMat);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(npcHeadGeo, npcSkinMat);
    head.position.y = 1.63;
    const legL = new THREE.Mesh(npcLimbGeo, npcPantsMat);
    legL.position.set(-0.1, 0.78, 0);
    const legR = new THREE.Mesh(npcLimbGeo, npcPantsMat);
    legR.position.set(0.1, 0.78, 0);
    const armL = new THREE.Mesh(npcLimbGeo, shirtMat);
    armL.position.set(-0.23, 1.35, 0);
    const armR = new THREE.Mesh(npcLimbGeo, shirtMat);
    armR.position.set(0.23, 1.35, 0);

    const jetpack = createJetpackProp(0.95);
    jetpack.position.set(0, 1.18, -0.22);
    jetpack.visible = false;

    g.add(torso, head, legL, legR, armL, armR, jetpack);

    const st = stallsRuntime[stallIdx];
    const startPos = st.queuePos.clone().add(new THREE.Vector3((i % 2 === 0 ? -1 : 1) * 14, 0, 1.5));
    g.position.copy(startPos);
    group.add(g);

    renters.push({
      group: g,
      armL,
      armR,
      legL,
      legR,
      jetpack,
      state: 'walk',
      timer: i * 1.4,
      stallIdx,
      destIdx,
      startPos,
      endPos: st.queuePos.clone(),
      phase: i * 1.1,
      cruiseHeight: Math.max(st.queuePos.y, stallsRuntime[destIdx].queuePos.y) + 65 + (i % 3) * 18,
      puffAccum: 0,
    });
  }

  const _tmpPos = new THREE.Vector3();

  const update = (dt: number, elapsed: number) => {
    // Animate kiosk spinning jetpacks & overhead chrome halos
    for (let i = 0; i < stallsRuntime.length; i++) {
      const s = stallsRuntime[i];
      s.displayGroup.rotation.y = elapsed * 1.15 + i * 0.7;
      s.displayGroup.position.y = 1.65 + Math.sin(elapsed * 2.2 + i) * 0.08;
      s.haloMesh.rotation.z = elapsed * 0.85;
    }

    // Update cartoon exhaust puff pool
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        p.ring.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.ring.position.addScaledVector(p.vel, dt * 0.55);
      const sSphere = p.baseScale * (0.7 + t * 2.3);
      const sRing = p.baseScale * (0.65 + t * 2.8);
      p.mesh.scale.setScalar(sSphere);
      p.ring.scale.setScalar(sRing);
      const alpha = (1 - t) * (1 - t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha * 0.55;
      (p.ring.material as THREE.MeshBasicMaterial).opacity = alpha * 0.8;
    }

    // Living City NPC Jetpack Renters Loop
    for (let i = 0; i < renters.length; i++) {
      const r = renters[i];
      const st = stallsRuntime[r.stallIdx];
      const dest = stallsRuntime[r.destIdx];
      r.timer += dt;

      if (r.state === 'walk') {
        const dur = 5.5;
        const t = Math.min(1, r.timer / dur);
        r.group.position.lerpVectors(r.startPos, st.queuePos, t);
        const dx = st.queuePos.x - r.startPos.x;
        const dz = st.queuePos.z - r.startPos.z;
        r.group.rotation.y = Math.atan2(dx, dz);
        const swing = Math.sin(elapsed * 7.5 + r.phase);
        r.legL.rotation.x = swing * 0.5;
        r.legR.rotation.x = -swing * 0.5;
        r.armL.rotation.x = -swing * 0.4;
        r.armR.rotation.x = swing * 0.4;
        r.jetpack.visible = false;
        if (t >= 1) {
          r.state = 'pay';
          r.timer = 0;
          r.legL.rotation.x = 0;
          r.legR.rotation.x = 0;
        }
      } else if (r.state === 'pay') {
        // Face kiosk and tap wrist watch to pay
        const dx = st.targetPos.x - r.group.position.x;
        const dz = st.targetPos.z - r.group.position.z;
        r.group.rotation.y = Math.atan2(dx, dz);
        r.armL.rotation.x = -1.1 + Math.sin(elapsed * 5.0) * 0.1;
        r.armR.rotation.x = -0.5;
        if (r.timer >= 2.0) {
          r.state = 'launch';
          r.timer = 0;
          r.jetpack.visible = true;
          r.startPos.copy(st.queuePos);
          r.endPos.copy(dest.queuePos);
          r.armL.rotation.x = -0.25;
          r.armR.rotation.x = -0.25;
          r.cruiseHeight = Math.max(st.queuePos.y, dest.queuePos.y) + 68 + (i % 3) * 20;
        }
      } else if (r.state === 'launch' || r.state === 'cruise') {
        const dur = 7.5;
        const t = Math.min(1, r.timer / dur);
        const smooth = t * t * (3 - 2 * t);
        r.group.position.x = THREE.MathUtils.lerp(r.startPos.x, r.endPos.x, smooth);
        r.group.position.z = THREE.MathUtils.lerp(r.startPos.z, r.endPos.z, smooth);
        const baseY = THREE.MathUtils.lerp(r.startPos.y, r.endPos.y, smooth);
        const arc = Math.sin(t * Math.PI) * (r.cruiseHeight - Math.min(r.startPos.y, r.endPos.y));
        r.group.position.y = baseY + arc;
        const dx = r.endPos.x - r.startPos.x;
        const dz = r.endPos.z - r.startPos.z;
        r.group.rotation.y = Math.atan2(dx, dz);
        r.legL.rotation.x = 0.28;
        r.legR.rotation.x = 0.22;

        r.puffAccum += dt;
        if (r.puffAccum >= 0.14) {
          r.puffAccum = 0;
          _tmpPos.set(r.group.position.x, r.group.position.y + 0.72, r.group.position.z);
          spawnExhaustPuff(_tmpPos, i % 2 === 0 ? 0x22d3ee : 0xfbbf24, 0.9);
        }

        if (t >= 1) {
          r.state = 'cooldown';
          r.timer = 0;
          r.jetpack.visible = false;
          r.stallIdx = r.destIdx;
          r.destIdx = (r.stallIdx + 1 + ((i + 1) % (stallsRuntime.length - 1))) % stallsRuntime.length;
          r.startPos.copy(dest.queuePos).add(new THREE.Vector3((i % 2 === 0 ? 1 : -1) * 12, 0, 1.5));
          r.group.position.copy(r.startPos);
          r.legL.rotation.x = 0;
          r.legR.rotation.x = 0;
        }
      } else {
        if (r.timer >= 2.2) {
          r.state = 'walk';
          r.timer = 0;
        }
      }
    }
  };

  const getNearestStall = (pos: THREE.Vector3): JetpackStallInfo | null => {
    let best: JetpackStallInfo | null = null;
    let bestD = Infinity;
    for (const s of stallsRuntime) {
      if (Math.abs(pos.y - (s.queuePos.y + 2.25)) > 4.2) continue;
      const d = Math.hypot(pos.x - s.queuePos.x, pos.z - s.queuePos.z);
      if (d < s.interactRadius && d < bestD) {
        bestD = d;
        best = {
          id: s.id,
          label: s.label,
          subtitle: s.subtitle,
          costCr: s.costCr,
          position: s.position,
          interactRadius: s.interactRadius,
        };
      }
    }
    return best;
  };

  const resolveCollision = (pos: THREE.Vector3, radius: number) => {
    for (const s of stallsRuntime) {
      const b = s.aabb;
      if (pos.y - 2.25 > b.maxY || pos.y < b.minY - 0.5) continue;
      const cx = Math.max(b.minX, Math.min(b.maxX, pos.x));
      const cz = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        pos.x = cx + (dx / d) * radius;
        pos.z = cz + (dz / d) * radius;
      }
    }
  };

  const dispose = () => {
    signTex.dispose();
    scene.remove(group);
  };

  return {
    group,
    stalls: stallInfos,
    getNearestStall,
    resolveCollision,
    spawnExhaustPuff,
    update,
    dispose,
  };
}
