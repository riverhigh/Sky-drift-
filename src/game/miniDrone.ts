import * as THREE from 'three';

export type DronePayloadId = 'recon' | 'drill' | 'dart' | 'smoke';

export interface DronePayloadSpec {
  id: DronePayloadId;
  label: string;
  shortDesc: string;
  unlockJobTitle?: string;
  accent: string;
}

export const DRONE_PAYLOADS: DronePayloadSpec[] = [
  { id: 'recon', label: 'SCAN', shortDesc: 'Silent pulse scan & thermal', accent: '#22d3ee' },
  { id: 'drill', label: 'DRILL', shortDesc: 'Breach locked vents', unlockJobTitle: 'TECH HEIST', accent: '#fbbf24' },
  { id: 'dart', label: 'STUN', shortDesc: 'Disable camera / stun guard', unlockJobTitle: 'HOT CAR BOOST', accent: '#fb7185' },
  { id: 'smoke', label: 'GAS', shortDesc: 'Knockout gas cloud', unlockJobTitle: 'BIKE SNATCH', accent: '#cbd5e1' },
];

export interface DroneHudState {
  active: boolean;
  fromVehicle?: boolean;
  battery: number; // 0..100
  signal: number; // 0..100
  payload: DronePayloadId;
  unlockedPayloads: DronePayloadId[];
  thermalOn: boolean;
  altitudeM: number;
  distanceM: number;
  drillProgress: number; // 0..1
  taggedCount: number;
  statusHint: string;
}

export interface MiniDroneSystem {
  mesh: THREE.Group;
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
  battery: number;
  signal: number;
  payload: DronePayloadId;
  thermalOn: boolean;
  drillProgress: number;
  taggedCount: number;
  statusHint: string;
  spawnAt: (origin: THREE.Vector3, yaw: number) => void;
  hide: () => void;
  setPayload: (p: DronePayloadId) => void;
  toggleThermal: () => void;
  spawnSmokeCloud: (pos: THREE.Vector3) => void;
  spawnDrillSpark: (pos: THREE.Vector3) => void;
  updateVisuals: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export const DRONE_MAX_RANGE = 240;

export function createMiniDroneSystem(scene: THREE.Scene): MiniDroneSystem {
  const mesh = new THREE.Group();
  mesh.visible = false;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.78 });
  const accentMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const rotorMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45, side: THREE.DoubleSide });

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.34), bodyMat);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), accentMat);
  lens.position.set(0, -0.02, -0.17);
  mesh.add(core, lens);

  const rotors: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.035), bodyMat);
      arm.position.set(sx * 0.19, 0.02, sz * 0.16);
      arm.rotation.y = sx * sz * -0.4;
      const rotor = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), rotorMat);
      rotor.rotation.x = -Math.PI * 0.5;
      rotor.position.set(sx * 0.25, 0.05, sz * 0.2);
      rotors.push(rotor);
      mesh.add(arm, rotor);
    }
  }
  scene.add(mesh);

  // Smoke cloud pool & drill spark pool
  const clouds: { mesh: THREE.Mesh; age: number; life: number; active: boolean }[] = [];
  const cloudGeo = new THREE.SphereGeometry(1.4, 12, 10);
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(
      cloudGeo,
      new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0, depthWrite: false })
    );
    m.visible = false;
    scene.add(m);
    clouds.push({ mesh: m, age: 0, life: 7.0, active: false });
  }
  let cloudIdx = 0;

  const sparks: { mesh: THREE.Mesh; vel: THREE.Vector3; age: number; active: boolean }[] = [];
  const sparkGeo = new THREE.SphereGeometry(0.08, 6, 6);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat);
    m.visible = false;
    scene.add(m);
    sparks.push({ mesh: m, vel: new THREE.Vector3(), age: 0, active: false });
  }
  let sparkIdx = 0;

  const position = new THREE.Vector3();

  const sys: MiniDroneSystem = {
    mesh,
    position,
    yaw: 0,
    pitch: 0,
    battery: 100,
    signal: 100,
    payload: 'recon',
    thermalOn: false,
    drillProgress: 0,
    taggedCount: 0,
    statusHint: 'RECON READY',
    spawnAt(origin, yaw) {
      position.copy(origin);
      this.yaw = yaw;
      this.pitch = 0;
      this.battery = 100;
      this.signal = 100;
      this.drillProgress = 0;
      this.statusHint = `${this.payload.toUpperCase()} READY`;
      mesh.position.copy(position);
      mesh.rotation.y = yaw;
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
    setPayload(p) {
      this.payload = p;
      this.drillProgress = 0;
      const spec = DRONE_PAYLOADS.find((x) => x.id === p);
      this.statusHint = spec ? `${spec.label}: ${spec.shortDesc}` : p.toUpperCase();
    },
    toggleThermal() {
      this.thermalOn = !this.thermalOn;
      this.statusHint = this.thermalOn ? 'THERMAL OPTICS ON' : 'STANDARD OPTICS';
    },
    spawnSmokeCloud(pos) {
      const c = clouds[cloudIdx];
      cloudIdx = (cloudIdx + 1) % clouds.length;
      c.active = true;
      c.age = 0;
      c.mesh.position.copy(pos);
      c.mesh.scale.setScalar(0.8);
      c.mesh.visible = true;
    },
    spawnDrillSpark(pos) {
      const s = sparks[sparkIdx];
      sparkIdx = (sparkIdx + 1) % sparks.length;
      s.active = true;
      s.age = 0;
      s.mesh.position.copy(pos);
      s.vel.set((Math.random() - 0.5) * 4, Math.random() * 2.5, (Math.random() - 0.5) * 4);
      s.mesh.visible = true;
    },
    updateVisuals(dt, elapsed) {
      if (mesh.visible) {
        mesh.position.copy(position);
        mesh.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        for (let i = 0; i < rotors.length; i++) {
          rotors[i].rotation.z = elapsed * 28 + i;
        }
      }
      for (const c of clouds) {
        if (!c.active) continue;
        c.age += dt;
        if (c.age >= c.life) {
          c.active = false;
          c.mesh.visible = false;
          continue;
        }
        const t = c.age / c.life;
        c.mesh.scale.setScalar(0.8 + t * 2.4);
        (c.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.42;
      }
      for (const s of sparks) {
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= 0.45) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        s.mesh.position.addScaledVector(s.vel, dt);
        s.vel.y -= 9 * dt;
      }
    },
    dispose() {
      scene.remove(mesh);
      clouds.forEach((c) => scene.remove(c.mesh));
      sparks.forEach((s) => scene.remove(s.mesh));
    },
  };

  return sys;
}
