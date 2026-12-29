import * as THREE from 'three';

export interface TargetDrone {
  id: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  homePos: THREE.Vector3;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
  alive: boolean;
  respawnTimer: number;
}

interface LaserBolt {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  fromCar: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface CombatSystem {
  group: THREE.Group;
  raycastTarget: (raycaster: THREE.Raycaster, maxDist?: number) => {
    id: number;
    distance: number;
    point: THREE.Vector3;
  } | null;
  spawnBolt: (origin: THREE.Vector3, dir: THREE.Vector3, fromCar: boolean) => void;
  update: (
    dt: number,
    elapsed: number,
    onDestroyTarget: (pos: THREE.Vector3) => void
  ) => void;
  getDestroyedCount: () => number;
  dispose: () => void;
}

/**
 * Shared Combat & Target Range System:
 * - 12 floating rogue security drones around the skyline & park avenue (aerial laser dogfights!)
 * - 10 glowing perimeter training targets around AEGIS SAFE-01 terrace (on-foot blaster shooting!)
 * - High-velocity cyan/crimson laser bolts with efficient pooled spark explosions
 */
export function createCombatSystem(scene: THREE.Scene, safeHouseRoofY: number): CombatSystem {
  const group = new THREE.Group();
  const drones: TargetDrone[] = [];
  const bolts: LaserBolt[] = [];
  const sparks: SparkParticle[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.78,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const droneBodyGeom = new THREE.OctahedronGeometry(1.15, 0);
  const ringGeom = new THREE.TorusGeometry(1.85, 0.14, 8, 20);
  const hitGeom = new THREE.SphereGeometry(2.65, 10, 10);

  const boltGeomCar = new THREE.CylinderGeometry(0.14, 0.14, 5.2, 6);
  boltGeomCar.rotateX(Math.PI * 0.5);
  const boltGeomPistol = new THREE.CylinderGeometry(0.065, 0.065, 2.6, 6);
  boltGeomPistol.rotateX(Math.PI * 0.5);
  const boltMatCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const boltMatRed = new THREE.MeshBasicMaterial({ color: 0xfb7185, toneMapped: false });

  const sparkGeom = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const sparkMatBlue = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const sparkMatAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });

  let nextId = 1;
  let destroyedCount = 0;

  const addDrone = (x: number, y: number, z: number, orbitRadius: number, orbitSpeed: number, isRange: boolean) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(droneBodyGeom, bodyMat);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isRange ? 0xf59e0b : 0xf43f5e,
      toneMapped: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: isRange ? 0x38bdf8 : 0xfb7185,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), coreMat);
    eye.position.z = 0.72;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.5), bodyMat);
    wingL.position.x = -1.75;
    const wingR = wingL.clone();
    wingR.position.x = 1.75;
    const hitMesh = new THREE.Mesh(hitGeom, hitMat);
    hitMesh.userData.droneId = nextId;

    g.add(core, ring, eye, wingL, wingR, hitMesh);
    if (isRange) g.scale.setScalar(0.72);
    g.position.set(x, y, z);
    group.add(g);

    drones.push({
      id: nextId++,
      group: g,
      hitMesh,
      coreMat,
      ringMat,
      homePos: new THREE.Vector3(x, y, z),
      orbitRadius,
      orbitSpeed,
      phase: nextId * 1.37,
      alive: true,
      respawnTimer: 0,
    });
  };

  // 12 Skyline Rogue Security Drones (central park avenue, highway corridors & outer spires)
  const skylineCoords: [number, number, number, number][] = [
    [0, 56, 260, 14],
    [-148, 72, 160, 16],
    [148, 86, 0, 16],
    [0, 88, -148, 16],
    [148, 96, -240, 18],
    [0, 118, -296, 22],
    [-296, 128, -148, 18],
    [296, 142, -148, 18],
    [-148, 168, 220, 18],
    [296, 186, 148, 20],
    [0, 214, -220, 24],
    [-296, 224, 148, 18],
  ];
  skylineCoords.forEach(([x, y, z, r], i) => {
    addDrone(x, y, z, r, 0.35 + (i % 3) * 0.12, false);
  });

  // 10 Perimeter Shooting-Range Targets around AEGIS SAFE-01 Terrace (great on foot!)
  const rangeCoords: [number, number, number, number][] = [
    [32, safeHouseRoofY + 6.5, 94, 2.6],
    [30, safeHouseRoofY + 10.5, 78, 3.2],
    [35, safeHouseRoofY + 5.2, 112, 2.4],
    [54, safeHouseRoofY + 9.0, 130, 3.6],
    [76, safeHouseRoofY + 12.0, 128, 4.0],
    [104, safeHouseRoofY + 8.5, 124, 3.2],
    [126, safeHouseRoofY + 6.0, 94, 2.8],
    [128, safeHouseRoofY + 11.5, 72, 3.8],
    [18, safeHouseRoofY + 14.0, 104, 4.5],
    [60, safeHouseRoofY + 19.0, 140, 4.8],
  ];
  rangeCoords.forEach(([x, y, z, r], i) => {
    addDrone(x, y, z, r, 0.55 + (i % 3) * 0.18, true);
  });

  scene.add(group);

  const spawnExplosion = (origin: THREE.Vector3) => {
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(sparkGeom, i % 2 === 0 ? sparkMatAmber : sparkMatBlue);
      m.position.copy(origin);
      const speed = 6 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi) * speed,
        Math.sin(phi) * speed + 2,
        Math.sin(theta) * Math.cos(phi) * speed
      );
      group.add(m);
      sparks.push({ mesh: m, pos: origin.clone(), vel, life: 0.65, maxLife: 0.65 });
    }
  };

  const _up = new THREE.Vector3(0, 0, -1);
  const _dir = new THREE.Vector3();
  const spawnBolt: CombatSystem['spawnBolt'] = (origin, dir, fromCar) => {
    _dir.copy(dir).normalize();
    const mesh = new THREE.Mesh(
      fromCar ? boltGeomCar : boltGeomPistol,
      fromCar ? (bolts.length % 2 === 0 ? boltMatCyan : boltMatRed) : boltMatCyan
    );
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(_up, _dir);
    group.add(mesh);
    bolts.push({
      mesh,
      pos: origin.clone(),
      vel: _dir.clone().multiplyScalar(fromCar ? 245 : 165),
      life: fromCar ? 1.55 : 1.35,
      fromCar,
    });
  };

  const raycastTarget: CombatSystem['raycastTarget'] = (raycaster, maxDist = 260) => {
    const aliveHits: THREE.Object3D[] = [];
    for (let i = 0; i < drones.length; i++) {
      if (drones[i].alive) aliveHits.push(drones[i].hitMesh);
    }
    if (aliveHits.length === 0) return null;
    const hits = raycaster.intersectObjects(aliveHits, false);
    if (hits.length > 0 && hits[0].distance <= maxDist) {
      const id = hits[0].object.userData.droneId as number;
      return {
        id,
        distance: hits[0].distance,
        point: hits[0].point.clone(),
      };
    }
    return null;
  };

  const _worldTmp = new THREE.Vector3();
  const update: CombatSystem['update'] = (dt, elapsed, onDestroyTarget) => {
    // Animate alive drones & respawn timers
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      if (!d.alive) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.alive = true;
          d.group.visible = true;
        }
        continue;
      }
      const ang = elapsed * d.orbitSpeed + d.phase;
      d.group.position.set(
        d.homePos.x + Math.cos(ang) * d.orbitRadius,
        d.homePos.y + Math.sin(elapsed * 2.1 + d.phase) * 1.15,
        d.homePos.z + Math.sin(ang) * d.orbitRadius
      );
      d.group.rotation.y = -ang + Math.PI * 0.5;
      d.group.children[1].rotation.z = elapsed * 2.8;
    }

    // Move laser bolts & test collisions against target drones
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life -= dt;
      const stepX = b.vel.x * dt;
      const stepY = b.vel.y * dt;
      const stepZ = b.vel.z * dt;
      b.pos.x += stepX;
      b.pos.y += stepY;
      b.pos.z += stepZ;
      b.mesh.position.copy(b.pos);

      let hit = false;
      const hitRadius = b.fromCar ? 4.4 : 2.9;
      for (let j = 0; j < drones.length; j++) {
        const d = drones[j];
        if (!d.alive) continue;
        if (d.group.position.distanceToSquared(b.pos) < hitRadius * hitRadius) {
          d.alive = false;
          d.respawnTimer = 18;
          d.group.visible = false;
          _worldTmp.copy(d.group.position);
          spawnExplosion(_worldTmp);
          destroyedCount++;
          onDestroyTarget(_worldTmp);
          hit = true;
          break;
        }
      }

      if (hit || b.life <= 0) {
        group.remove(b.mesh);
        bolts.splice(i, 1);
      }
    }

    // Update explosion spark particles
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        group.remove(s.mesh);
        sparks.splice(i, 1);
        continue;
      }
      s.vel.y -= 14 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      s.mesh.rotation.x += 7 * dt;
      s.mesh.rotation.y += 5 * dt;
      const sc = Math.max(0.01, s.life / s.maxLife);
      s.mesh.scale.setScalar(sc);
    }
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
    scene.remove(group);
  };

  return {
    group,
    raycastTarget,
    spawnBolt,
    update,
    getDestroyedCount: () => destroyedCount,
    dispose,
  };
}
