import * as THREE from 'three';
import type { BuildingCollider, HeatState, MinimapBlip } from './types';

export interface InterceptorUnit {
  mesh: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  blueMat: THREE.MeshBasicMaterial;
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

function buildInterceptorMesh(
  hullMat: THREE.MeshStandardMaterial,
  canopyMat: THREE.MeshStandardMaterial,
  redMat: THREE.MeshBasicMaterial,
  blueMat: THREE.MeshBasicMaterial
): THREE.Group {
  const g = new THREE.Group();

  // Sleek tapered wedge fuselage
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 6.2), hullMat);
  g.add(hull);

  // Sloped nose cone
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.62, 2.2), hullMat);
  nose.position.set(0, -0.06, -3.5);
  nose.rotation.x = 0.12;
  g.add(nose);

  // Dark recessed cockpit canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 2.6), canopyMat);
  canopy.position.set(0, 0.55, -0.6);
  g.add(canopy);

  // Twin side thruster nacelles
  const nacelleGeo = new THREE.BoxGeometry(0.7, 0.55, 4.4);
  const nacL = new THREE.Mesh(nacelleGeo, hullMat);
  nacL.position.set(-1.68, -0.08, 0.35);
  const nacR = new THREE.Mesh(nacelleGeo, hullMat);
  nacR.position.set(1.68, -0.08, 0.35);
  g.add(nacL, nacR);

  // Red/Blue interceptor roof strobe bar
  const barRed = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.42), redMat);
  barRed.position.set(-0.56, 0.96, 0.2);
  const barBlue = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.42), blueMat);
  barBlue.position.set(0.56, 0.96, 0.2);
  g.add(barRed, barBlue);

  // Rear thruster glow strip
  const tail = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.16), blueMat);
  tail.position.set(0, 0.0, 3.12);
  g.add(tail);

  return g;
}

export function createInterceptorSystem(scene: THREE.Scene): InterceptorSystem {
  const group = new THREE.Group();
  scene.add(group);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.78,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.1,
    metalness: 0.9,
  });

  const units: InterceptorUnit[] = [];
  for (let i = 0; i < MAX_UNITS; i++) {
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const mesh = buildInterceptorMesh(hullMat, canopyMat, redMat, blueMat);
    mesh.visible = false;
    group.add(mesh);
    units.push({
      mesh,
      redMat,
      blueMat,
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
        u.redMat.color.setHex(strobe ? 0xff2244 : 0x450a0a);
        u.blueMat.color.setHex(!strobe ? 0x38bdf8 : 0x0c4a6e);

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
    canopyMat.dispose();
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
