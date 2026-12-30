import * as THREE from 'three';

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

function makeBoardTexture(text: string, sub: string, borderHex: string, textHex: string): THREE.CanvasTexture {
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

/**
 * Builds the ground-only PROLOGUE_CAR, rendezvous bay outside the south city border,
 * VEX friend NPC, illegal tech crate, 3D Border Checkpoint scanner arch with lifting gate
 * and bribeable Officer NPC, plus a 5-unit Tech Pirate ambush pool with tracer bolts.
 */
export function createPrologueSystem(scene: THREE.Scene): PrologueSystem {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const rendezvousPos = new THREE.Vector3(0, 0.28, 418);
  const borderZ = 356;
  const carPos = new THREE.Vector3(0, 0.28, 412);
  const cratePos = new THREE.Vector3(3.6, 0.28, 415.2);

  // Reusable low-glare materials (ACESFilmic safe)
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.88, metalness: 0.08 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.45, metalness: 0.72 });
  const rustySlateMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.56, metalness: 0.48 });
  const amberTrimMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });
  const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const redTrimMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const greenTrimMat = new THREE.MeshBasicMaterial({ color: 0x10b981, toneMapped: false });

  // Staging bay pad outside the south city gates
  const stagingPad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 22), asphaltMat);
  stagingPad.position.set(0, 0.12, 416);
  const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 18), amberTrimMat);
  stripL.position.set(-10.5, 0.13, 416);
  const stripR = stripL.clone();
  stripR.position.x = 10.5;
  const bayLight = new THREE.PointLight(0xf59e0b, 14, 28, 2);
  bayLight.position.set(0, 6.2, 416);
  group.add(stagingPad, stripL, stripR, bayLight);

  // Road extension linking rendezvous straight through the 3D Border Gate to city highway
  const approachRoad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.18, 120), asphaltMat);
  approachRoad.position.set(0, 0.09, 378);
  group.add(approachRoad);

  // Parked PROLOGUE_CAR visual shell (shown during on-foot rendezvous; hidden once player boards)
  const carShell = new THREE.Group();
  carShell.position.copy(carPos);
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.85, 5.2), rustySlateMat);
  chassis.position.y = 0.92;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.68, 2.55), steelMat);
  cabin.position.set(0, 1.56, -0.2);
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.1), amberTrimMat);
  headL.position.set(-0.85, 0.92, -2.62);
  const headR = headL.clone();
  headR.position.x = 0.85;
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.1), redTrimMat);
  tailBar.position.set(0, 1.0, 2.62);
  const trunkCrate = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.56, 0.92),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.4 })
  );
  trunkCrate.position.set(0, 1.16, 2.05);
  trunkCrate.visible = false;
  carShell.add(chassis, cabin, headL, headR, tailBar, trunkCrate);
  group.add(carShell);

  // Loose Illegal Tech Crate beside PROLOGUE_CAR at rendezvous
  const crateGroup = new THREE.Group();
  crateGroup.position.copy(cratePos);
  const crateBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.72, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf59e0b, emissiveIntensity: 0.55, roughness: 0.38, metalness: 0.5 })
  );
  crateBox.position.y = 0.45;
  const crateRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.18, 24),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.8, toneMapped: false })
  );
  crateRing.rotation.x = -Math.PI * 0.5;
  crateRing.position.y = 0.08;
  crateGroup.add(crateBox, crateRing);
  group.add(crateGroup);

  // Friend NPC: VEX (standing near the crate during rendezvous)
  const vexGroup = new THREE.Group();
  vexGroup.position.set(4.5, 0.28, 413.4);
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
  // 3D BORDER CHECKPOINT GATE & SCANNER ARCH (z = 356)
  // ==================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0.28, borderZ);

  const pylonGeo = new THREE.BoxGeometry(2.6, 11.5, 4.2);
  const pylonL = new THREE.Mesh(pylonGeo, steelMat);
  pylonL.position.set(-12.5, 5.75, 0);
  const pylonR = new THREE.Mesh(pylonGeo, steelMat);
  pylonR.position.set(12.5, 5.75, 0);
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(28.0, 2.2, 5.2), steelMat);
  gantry.position.set(0, 10.6, 0);

  // Border booth & Officer NPC on east side
  const booth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 5.4), steelMat);
  booth.position.set(15.2, 1.8, 1.5);
  const officer = new THREE.Group();
  officer.position.set(9.4, 0, 2.2);
  officer.rotation.y = -Math.PI * 0.5;
  const offTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.52, 5, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
  offTorso.position.y = 1.18;
  const offHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
  offHead.position.y = 1.75;
  const offCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), steelMat);
  offCap.position.y = 1.88;
  const offVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), amberTrimMat);
  offVisor.position.set(0, 1.76, 0.12);
  officer.add(offTorso, offHead, offCap, offVisor);

  // Lifting security barrier arm
  const barrierPivot = new THREE.Group();
  barrierPivot.position.set(10.8, 1.45, -2.0);
  const barrierArmMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
  const barrierArm = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.26, 0.26), barrierArmMat);
  barrierArm.position.set(-10.8, 0, 0);
  barrierPivot.add(barrierArm);

  // Overhead sweeping laser scanner beam
  const laserBeamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.PlaneGeometry(21.5, 9.2), laserBeamMat);
  laserBeam.position.set(0, 4.9, 0);

  // Dynamic Checkpoint Status Signboard
  const signTexIdle = makeBoardTexture('BORDER GATE 04', 'REDUCE SPEED · SCAN', '#22d3ee', '#e0f2fe');
  const signTexScan = makeBoardTexture('SCANNING CARGO', 'HOLD POSITION', '#f59e0b', '#fde68a');
  const signTexAlert = makeBoardTexture('ANOMALY DETECTED', 'UNREGISTERED TECH', '#ef4444', '#fecaca');
  const signTexClear = makeBoardTexture('CLEARANCE GRANTED', 'PROCEED INTO CITY', '#10b981', '#a7f3d0');
  const signMat = new THREE.MeshBasicMaterial({ map: signTexIdle, toneMapped: false });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 3.6), signMat);
  signMesh.position.set(0, 10.6, 2.66);

  const gateLight = new THREE.PointLight(0x22d3ee, 18, 34, 2);
  gateLight.position.set(0, 8.2, 1.5);

  gateGroup.add(pylonL, pylonR, gantry, booth, officer, barrierPivot, laserBeam, signMesh, gateLight);
  group.add(gateGroup);

  // ==================================================================
  // TECH PIRATE AMBUSH POOL (5 units max: Wave 1 = 2, Wave 2 = 3)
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
  let barrierOpenTarget = 0;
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
      gateLight.color.setHex(0x22d3ee);
      barrierArmMat.color.setHex(0xef4444);
      barrierOpenTarget = 0;
      laserBeamMat.opacity = 0;
    } else if (state === 'scanning') {
      signMat.map = signTexScan;
      gateLight.color.setHex(0xf59e0b);
      laserBeamMat.color.setHex(0x22d3ee);
      laserBeamMat.opacity = 0.42;
      barrierOpenTarget = 0;
    } else if (state === 'alert') {
      signMat.map = signTexAlert;
      gateLight.color.setHex(0xef4444);
      laserBeamMat.color.setHex(0xef4444);
      laserBeamMat.opacity = 0.36;
      barrierArmMat.color.setHex(0xef4444);
      barrierOpenTarget = 0;
    } else {
      signMat.map = signTexClear;
      gateLight.color.setHex(0x10b981);
      laserBeamMat.color.setHex(0x10b981);
      laserBeamMat.opacity = 0.12;
      barrierArmMat.color.setHex(0x10b981);
      barrierOpenTarget = Math.PI * 0.44;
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
      p.maxHp = wave === 1 ? 3 : 3;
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
    let bestScore = 0.92; // generous cinematic cone for moving highway combat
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

    // Show parked car shell & VEX on foot only during rendezvous phases
    const onFootRendezvous = phase === 'rendezvous_crate' || phase === 'rendezvous_board';
    carShell.visible = onFootRendezvous;
    vexGroup.visible = onFootRendezvous;

    if (onFootRendezvous) {
      vexHead.position.y = 1.74 + Math.sin(elapsed * 2.4) * 0.025;
      crateRing.rotation.z = elapsed * 1.4;
    }

    // Animate border barrier arm & laser scanner sweep
    barrierPivot.rotation.z = THREE.MathUtils.damp(barrierPivot.rotation.z, barrierOpenTarget, 4.5, dt);
    if (scanState === 'scanning') {
      laserBeam.position.z = Math.sin(elapsed * 4.5) * 4.2;
      laserBeamMat.opacity = 0.34 + Math.sin(elapsed * 12) * 0.1;
    } else if (scanState === 'alert') {
      laserBeamMat.opacity = 0.25 + Math.abs(Math.sin(elapsed * 8)) * 0.2;
    } else if (scanState === 'cleared') {
      laserBeamMat.opacity = THREE.MathUtils.damp(laserBeamMat.opacity, 0, 5, dt);
    }

    // Update pursuing Tech Pirate units ahead/beside the highway car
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
      if (p.hitFlash > 0) {
        p.hitFlash -= dt;
        p.mesh.scale.setScalar(1.08);
      } else {
        p.mesh.scale.setScalar(1.0);
      }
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
    signTexIdle.dispose();
    signTexScan.dispose();
    signTexAlert.dispose();
    signTexClear.dispose();
    scene.remove(group);
  };

  return {
    group,
    carPos,
    cratePos,
    borderZ,
    rendezvousPos,
    setActiveVisible: (v) => {
      group.visible = v;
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
