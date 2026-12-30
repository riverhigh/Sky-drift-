import * as THREE from 'three';
import type { MinimapBlip } from './types';

export type ScanTargetKind = 'enemy' | 'civ' | 'camera' | 'loot';
export type ScanSource = 'vehicle' | 'watch' | 'drone';

export interface ScanTarget {
  id: string;
  kind: ScanTargetKind;
  position: THREE.Vector3;
  label?: string;
}

export interface ScanCounts {
  enemies: number;
  civs: number;
  cameras: number;
  loot: number;
}

export interface ScanSummary {
  active: boolean;
  source: ScanSource;
  radius: number;
  counts: ScanCounts;
  remainingSec: number;
  cooldownSec: number;
}

interface TaggedEntry {
  id: string;
  kind: ScanTargetKind;
  position: THREE.Vector3;
  taggedUntil: number;
}

export interface PulseScanSystem {
  triggerScan: (
    origin: THREE.Vector3,
    radius: number,
    source: ScanSource,
    candidates: ScanTarget[],
    nowMs: number
  ) => boolean;
  update: (dt: number, nowMs: number, liveCandidates: ScanTarget[]) => void;
  getTaggedMinimapBlips: (nowMs: number) => MinimapBlip[];
  getSummary: (nowMs: number) => ScanSummary;
  dispose: () => void;
}

const KIND_HEX: Record<ScanTargetKind, number> = {
  enemy: 0xef4444,
  civ: 0x22d3ee,
  camera: 0xfbbf24,
  loot: 0x34d399,
};

const KIND_CSS: Record<ScanTargetKind, string> = {
  enemy: '#ef4444',
  civ: '#22d3ee',
  camera: '#fbbf24',
  loot: '#34d399',
};

const KIND_BLIP: Record<ScanTargetKind, MinimapBlip['kind']> = {
  enemy: 'scan_enemy',
  civ: 'scan_civ',
  camera: 'scan_camera',
  loot: 'scan_loot',
};

const TAG_DURATION_MS = 10000;
const PULSE_DURATION_SEC = 1.4;
const COOLDOWN_SEC = 4.0;
const MARKER_POOL_SIZE = 32;

function createMarkerTexture(hexCss: string, shape: 'diamond' | 'ring' | 'tri'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  ctx.strokeStyle = hexCss;
  ctx.fillStyle = hexCss;
  ctx.lineWidth = 5;

  if (shape === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(56, 32);
    ctx.lineTo(32, 56);
    ctx.lineTo(8, 32);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 32, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'tri') {
    ctx.beginPath();
    ctx.moveTo(32, 10);
    ctx.lineTo(54, 50);
    ctx.lineTo(10, 50);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 36, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(32, 32, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 32, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared world Pulse-Scan engine used by:
 *  - Cockpit overhead SCAN switch (160m, driver-only)
 *  - 3D wrist-watch SCAN app (45m, on foot or driving)
 *  - FPV Mini-Drone SCAN payload (65m, silent)
 * Renders a subtle expanding sonar ring + wireframe sphere and lightweight
 * depthTest:false through-wall markers synced directly to the minimap.
 */
export function createPulseScanSystem(scene: THREE.Scene): PulseScanSystem {
  const group = new THREE.Group();
  scene.add(group);

  // Subtle low-emissive expanding wireframe sphere + ground ring (never blows out bloom)
  const sphereMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const pulseSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), sphereMat);
  pulseSphere.visible = false;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 48), ringMat);
  pulseRing.rotation.x = -Math.PI * 0.5;
  pulseRing.visible = false;
  group.add(pulseSphere, pulseRing);

  const texMap: Record<ScanTargetKind, THREE.CanvasTexture> = {
    enemy: createMarkerTexture(KIND_CSS.enemy, 'diamond'),
    civ: createMarkerTexture(KIND_CSS.civ, 'ring'),
    camera: createMarkerTexture(KIND_CSS.camera, 'tri'),
    loot: createMarkerTexture(KIND_CSS.loot, 'diamond'),
  };

  // Pre-allocated pool of through-wall sprite markers (depthTest: false, renderOrder: 999)
  const markers: THREE.Sprite[] = [];
  for (let i = 0; i < MARKER_POOL_SIZE; i++) {
    const mat = new THREE.SpriteMaterial({
      map: texMap.civ,
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.renderOrder = 999;
    markers.push(sp);
    group.add(sp);
  }

  let pulseActive = false;
  let pulseElapsed = 0;
  let pulseRadius = 45;
  let pulseSource: ScanSource = 'watch';
  let pulseOrigin = new THREE.Vector3();
  let cooldownUntilMs = 0;
  let activeUntilMs = 0;
  const tagged = new Map<string, TaggedEntry>();

  const computeCounts = (nowMs: number): ScanCounts => {
    const counts: ScanCounts = { enemies: 0, civs: 0, cameras: 0, loot: 0 };
    for (const entry of tagged.values()) {
      if (entry.taggedUntil <= nowMs) continue;
      if (entry.kind === 'enemy') counts.enemies += 1;
      else if (entry.kind === 'civ') counts.civs += 1;
      else if (entry.kind === 'camera') counts.cameras += 1;
      else counts.loot += 1;
    }
    return counts;
  };

  const triggerScan: PulseScanSystem['triggerScan'] = (origin, radius, source, candidates, nowMs) => {
    if (nowMs < cooldownUntilMs) return false;
    pulseActive = true;
    pulseElapsed = 0;
    pulseRadius = Math.max(10, radius);
    pulseSource = source;
    pulseOrigin.copy(origin);
    cooldownUntilMs = nowMs + COOLDOWN_SEC * 1000;
    activeUntilMs = nowMs + TAG_DURATION_MS;

    const col = source === 'vehicle' ? 0x22d3ee : source === 'drone' ? 0x34d399 : 0x38bdf8;
    sphereMat.color.setHex(col);
    ringMat.color.setHex(col);
    pulseSphere.position.copy(origin);
    pulseRing.position.set(origin.x, Math.max(0.45, origin.y - 0.6), origin.z);
    pulseSphere.scale.setScalar(1);
    pulseRing.scale.setScalar(1);
    pulseSphere.visible = true;
    pulseRing.visible = true;

    const rSq = pulseRadius * pulseRadius;
    for (const c of candidates) {
      if (c.position.distanceToSquared(origin) <= rSq) {
        tagged.set(c.id, {
          id: c.id,
          kind: c.kind,
          position: c.position.clone(),
          taggedUntil: activeUntilMs,
        });
      }
    }
    return true;
  };

  const update: PulseScanSystem['update'] = (dt, nowMs, liveCandidates) => {
    if (pulseActive) {
      pulseElapsed += dt;
      const t = Math.min(1, pulseElapsed / PULSE_DURATION_SEC);
      const eased = 1 - Math.pow(1 - t, 3);
      const curR = 1.5 + eased * pulseRadius;
      pulseSphere.scale.setScalar(curR);
      pulseRing.scale.setScalar(curR);
      // Bounded subtle opacity so bloom stays crisp
      sphereMat.opacity = (1 - t) * 0.14;
      ringMat.opacity = (1 - t) * 0.42;
      if (t >= 1) {
        pulseActive = false;
        pulseSphere.visible = false;
        pulseRing.visible = false;
      }
    }

    // Refresh live positions of currently tagged entities & expire old tags
    const liveById = new Map<string, THREE.Vector3>();
    for (const c of liveCandidates) liveById.set(c.id, c.position);

    let markerIdx = 0;
    for (const [id, entry] of tagged.entries()) {
      if (entry.taggedUntil <= nowMs) {
        tagged.delete(id);
        continue;
      }
      const livePos = liveById.get(id);
      if (livePos) entry.position.copy(livePos);
      if (markerIdx < markers.length) {
        const sp = markers[markerIdx++];
        const mat = sp.material as THREE.SpriteMaterial;
        mat.map = texMap[entry.kind];
        mat.color.setHex(KIND_HEX[entry.kind]);
        const remain = Math.min(1, (entry.taggedUntil - nowMs) / 2200);
        mat.opacity = 0.25 + remain * 0.65;
        sp.position.set(entry.position.x, entry.position.y + 1.45, entry.position.z);
        const s = entry.kind === 'enemy' ? 1.55 : entry.kind === 'loot' ? 1.65 : 1.3;
        sp.scale.set(s, s, 1);
        sp.visible = true;
      }
    }
    for (let i = markerIdx; i < markers.length; i++) {
      markers[i].visible = false;
    }
  };

  const getTaggedMinimapBlips: PulseScanSystem['getTaggedMinimapBlips'] = (nowMs) => {
    const out: MinimapBlip[] = [];
    for (const entry of tagged.values()) {
      if (entry.taggedUntil <= nowMs) continue;
      out.push({
        x: entry.position.x,
        z: entry.position.z,
        kind: KIND_BLIP[entry.kind],
        color: KIND_CSS[entry.kind],
      });
    }
    return out;
  };

  const getSummary: PulseScanSystem['getSummary'] = (nowMs) => {
    const remainingSec = Math.max(0, (activeUntilMs - nowMs) / 1000);
    const cooldownSec = Math.max(0, (cooldownUntilMs - nowMs) / 1000);
    return {
      active: remainingSec > 0,
      source: pulseSource,
      radius: pulseRadius,
      counts: computeCounts(nowMs),
      remainingSec,
      cooldownSec,
    };
  };

  const dispose = () => {
    pulseSphere.geometry.dispose();
    sphereMat.dispose();
    pulseRing.geometry.dispose();
    ringMat.dispose();
    Object.values(texMap).forEach((t) => t.dispose());
    for (const sp of markers) {
      (sp.material as THREE.SpriteMaterial).dispose();
    }
    scene.remove(group);
  };

  return {
    triggerScan,
    update,
    getTaggedMinimapBlips,
    getSummary,
    dispose,
  };
}
