import * as THREE from 'three';
import type { LandingPadInfo, MissionBanner, MissionKind, MissionStateHUD } from './types';

export interface MissionSystem {
  group: THREE.Group;
  startMission: (kind: MissionKind, playerPos: THREE.Vector3) => void;
  cancelMission: () => void;
  triggerSonarPulse: (origin: THREE.Vector3) => void;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerForward: THREE.Vector3,
    callbacks: {
      onComplete: (reward: number, kind: MissionKind, label: string) => void;
      onFail: (label: string) => void;
      onCheckpoint: (stepIndex: number) => void;
      onShard: (reward: number, collected: number, total: number) => void;
    }
  ) => void;
  getHudState: (playerPos: THREE.Vector3, playerForward: THREE.Vector3) => MissionStateHUD;
  getTargetWorldPos: (out: THREE.Vector3) => boolean;
  getTargetColor: () => 'cyan' | 'gold' | 'emerald';
  isCarryingContraband: () => boolean;
  getShardCounts: () => { collected: number; total: number };
  getRemainingShardPositions: () => THREE.Vector3[];
  popBanner: () => MissionBanner | null;
  dispose: () => void;
}

const _toTarget = new THREE.Vector3();
const _flatFwd = new THREE.Vector3();
const _flatTo = new THREE.Vector3();

function computeBearingDeg(playerForward: THREE.Vector3, toTarget: THREE.Vector3): number {
  _flatFwd.set(playerForward.x, 0, playerForward.z);
  _flatTo.set(toTarget.x, 0, toTarget.z);
  if (_flatFwd.lengthSq() < 1e-4 || _flatTo.lengthSq() < 1e-4) return 0;
  _flatFwd.normalize();
  _flatTo.normalize();
  const dot = THREE.MathUtils.clamp(_flatFwd.dot(_flatTo), -1, 1);
  const crossY = _flatFwd.x * _flatTo.z - _flatFwd.z * _flatTo.x;
  return THREE.MathUtils.radToDeg(Math.atan2(-crossY, dot));
}

export function createMissionSystem(
  scene: THREE.Scene,
  landingPads: LandingPadInfo[],
  checkpointRoutes: THREE.Vector3[][],
  shardPositions: THREE.Vector3[]
): MissionSystem {
  const group = new THREE.Group();
  scene.add(group);

  let active = false;
  let kind: MissionKind | null = null;
  let phase: MissionStateHUD['phase'] = 'idle';
  let label = 'Free Roam';
  let timeRemaining = 0;
  let timeLimit = 0;
  let stepCurrent = 0;
  let stepTotal = 0;

  let pickupPadIdx = 0;
  let destPadIdx = 1;
  let activeRoute: THREE.Vector3[] = [];
  let routeCursor = 0;
  let idlePadIdx = 0;
  let bannerId = 1;
  let pendingBanner: MissionBanner | null = null;

  // Target Ring & Sky Beacon Visuals
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beaconPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(5.0, 9.0, 220, 20, 1, true),
    beaconMat
  );
  beaconPillar.position.y = 110;

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.3,
  });
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const targetMarker = new THREE.Group();
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.9, 12, 42), ringMat);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(10.5, 0.28, 8, 36), innerRingMat);
  targetMarker.add(outerRing, innerRing, beaconPillar);
  group.add(targetMarker);

  // Next-ring preview during Checkpoint Dash
  const previewMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const previewRing = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.42, 8, 32), previewMat);
  previewRing.visible = false;
  group.add(previewRing);

  // Sweeping Sonar Pulse Ring (triggered by overhead SCAN switch!)
  const sonarMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonarRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 48), sonarMat);
  sonarRing.rotation.x = Math.PI * 0.5;
  sonarRing.visible = false;
  group.add(sonarRing);
  let sonarAge = 99;

  // Free-Roam Collectible Energy Shards
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.25,
    roughness: 0.15,
    metalness: 0.8,
  });
  const shardHaloMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const shardGeom = new THREE.OctahedronGeometry(2.6, 0);
  const shardHaloGeom = new THREE.TorusGeometry(4.2, 0.18, 6, 20);

  const shards = shardPositions.map((pos) => {
    const sg = new THREE.Group();
    const crystal = new THREE.Mesh(shardGeom, shardMat);
    const halo = new THREE.Mesh(shardHaloGeom, shardHaloMat);
    sg.add(crystal, halo);
    sg.position.copy(pos);
    group.add(sg);
    return { mesh: sg, basePos: pos.clone(), collected: false };
  });

  const targetWorld = new THREE.Vector3();

  const applyMarkerStyle = (colorMode: 'cyan' | 'gold' | 'emerald', horizontalPad: boolean) => {
    const hex = colorMode === 'gold' ? 0xfbbf24 : colorMode === 'emerald' ? 0x34d399 : 0x38bdf8;
    ringMat.color.setHex(hex);
    ringMat.emissive.setHex(hex);
    beaconMat.color.setHex(hex);
    if (horizontalPad) {
      outerRing.rotation.x = Math.PI * 0.5;
      innerRing.rotation.x = Math.PI * 0.5;
      beaconPillar.visible = true;
    } else {
      outerRing.rotation.x = 0;
      innerRing.rotation.x = 0;
      beaconPillar.visible = false;
    }
  };

  const pickNearestPad = (playerPos: THREE.Vector3, excludeIdx = -1): number => {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < landingPads.length; i++) {
      if (i === excludeIdx || landingPads[i].isSafeHouse) continue;
      const d = landingPads[i].position.distanceToSquared(playerPos);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  const getPublicPadIndices = (): number[] => {
    const out: number[] = [];
    for (let i = 0; i < landingPads.length; i++) {
      if (!landingPads[i].isSafeHouse) out.push(i);
    }
    return out.length > 0 ? out : [0];
  };

  const startMission = (requestedKind: MissionKind, playerPos: THREE.Vector3) => {
    active = true;
    kind = requestedKind;

    if (
      requestedKind === 'courier' ||
      requestedKind === 'taxi' ||
      requestedKind === 'contraband' ||
      requestedKind === 'boost'
    ) {
      const publicPads = getPublicPadIndices();
      pickupPadIdx =
        requestedKind === 'taxi' || requestedKind === 'contraband' || requestedKind === 'boost'
          ? publicPads[Math.floor(Math.random() * publicPads.length)]
          : pickNearestPad(playerPos);
      let farthest = publicPads.find((idx) => idx !== pickupPadIdx) ?? pickupPadIdx;
      let bestDist = 0;
      for (const i of publicPads) {
        if (i === pickupPadIdx) continue;
        const d = landingPads[i].position.distanceTo(landingPads[pickupPadIdx].position);
        if (d > bestDist && d < 1040) {
          bestDist = d;
          farthest = i;
        }
      }
      destPadIdx = farthest;
      phase = 'pickup';
      label =
        requestedKind === 'taxi'
          ? `Fare Hail · ${landingPads[pickupPadIdx].name}`
          : requestedKind === 'contraband'
            ? `Contraband Pickup · ${landingPads[pickupPadIdx].name}`
            : requestedKind === 'boost'
              ? `Boost Target · ${landingPads[pickupPadIdx].name}`
              : `Courier · ${landingPads[pickupPadIdx].name}`;
      timeLimit = requestedKind === 'contraband' || requestedKind === 'boost' ? 95 : 85;
      timeRemaining = timeLimit;
      stepCurrent = 0;
      stepTotal = 2;
      targetWorld.copy(landingPads[pickupPadIdx].position).add(new THREE.Vector3(0, 6, 0));
      applyMarkerStyle(
        requestedKind === 'taxi' ? 'emerald' : requestedKind === 'contraband' || requestedKind === 'boost' ? 'gold' : 'cyan',
        true
      );
      previewRing.visible = false;
    } else {
      routeCursor = (routeCursor + 1) % checkpointRoutes.length;
      activeRoute = checkpointRoutes[routeCursor];
      phase = 'rings';
      label = requestedKind === 'heist' ? 'Data Heist Relays' : 'Checkpoint Dash';
      timeLimit = requestedKind === 'heist' ? 70 : 75;
      timeRemaining = timeLimit;
      stepCurrent = 0;
      stepTotal = activeRoute.length;
      targetWorld.copy(activeRoute[0]);
      applyMarkerStyle(requestedKind === 'heist' ? 'gold' : 'cyan', false);
      if (activeRoute.length > 1) {
        previewRing.visible = true;
        previewRing.position.copy(activeRoute[1]);
        previewRing.lookAt(activeRoute[0]);
      }
    }
  };

  const cancelMission = () => {
    active = false;
    kind = null;
    phase = 'idle';
    label = 'Free Roam';
    timeRemaining = 0;
    previewRing.visible = false;
  };

  const triggerSonarPulse = (origin: THREE.Vector3) => {
    sonarAge = 0;
    sonarRing.visible = true;
    sonarRing.position.copy(origin);
    sonarRing.scale.setScalar(8);
  };

  const getTargetColor = (): 'cyan' | 'gold' | 'emerald' => {
    if (!active) return 'cyan';
    if (kind === 'taxi' && phase === 'pickup') return 'emerald';
    if (phase === 'deliver' || (phase === 'rings' && stepCurrent === stepTotal - 1)) return 'gold';
    return 'cyan';
  };

  const update: MissionSystem['update'] = (dt, elapsed, playerPos, playerForward, callbacks) => {
    // Animate sweeping sonar wave from SCAN switch
    if (sonarAge < 2.2) {
      sonarAge += dt;
      const p = sonarAge / 2.2;
      sonarRing.scale.setScalar(10 + p * 340);
      sonarMat.opacity = (1 - p) * 0.55;
      if (sonarAge >= 2.2) sonarRing.visible = false;
    }

    // Animate free-roam energy shards & check pickup
    let collectedCount = 0;
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      if (s.collected) {
        collectedCount++;
        continue;
      }
      s.mesh.position.y = s.basePos.y + Math.sin(elapsed * 2.2 + i) * 1.4;
      s.mesh.rotation.y = elapsed * 1.4 + i * 0.7;
      s.mesh.children[1].rotation.x = elapsed * 2.0;

      // Boost halo scale subtly when sonar pulse washes past
      if (sonarAge < 2.2) {
        s.mesh.children[1].scale.setScalar(1.55);
      } else {
        s.mesh.children[1].scale.setScalar(1.0);
      }

      if (s.mesh.position.distanceToSquared(playerPos) < 12 * 12) {
        s.collected = true;
        s.mesh.visible = false;
        collectedCount++;
        pendingBanner = {
          id: bannerId++,
          kind: 'shard',
          title: 'Energy Shard Collected',
          detail: `${collectedCount} of ${shards.length} · Boost recharged`,
          reward: 120,
        };
        callbacks.onShard(120, collectedCount, shards.length);
      }
    }

    if (!active) {
      idlePadIdx = pickNearestPad(playerPos);
      const pad = landingPads[idlePadIdx];
      targetWorld.copy(pad.position).add(new THREE.Vector3(0, 6, 0));
      targetMarker.position.copy(targetWorld);
      applyMarkerStyle('cyan', true);
      beaconMat.opacity = 0.1 + Math.sin(elapsed * 2.0) * 0.03;
      innerRing.rotation.z = elapsed * 0.9;
      previewRing.visible = false;
      return;
    }

    timeRemaining -= dt;
    if (timeRemaining <= 0) {
      const failedLabel = label;
      cancelMission();
      pendingBanner = {
        id: bannerId++,
        kind: 'fail',
        title: 'Time Expired',
        detail: `${failedLabel} aborted`,
      };
      callbacks.onFail(failedLabel);
      return;
    }

    targetMarker.position.copy(targetWorld);
    if (phase === 'rings') {
      outerRing.lookAt(playerPos);
      innerRing.lookAt(playerPos);
      innerRing.rotation.z += dt * 1.4;
      if (previewRing.visible) previewRing.rotation.z -= dt * 0.8;
    } else {
      outerRing.rotation.z = elapsed * 0.6;
      innerRing.rotation.z = -elapsed * 1.2;
      beaconMat.opacity = 0.18 + Math.sin(elapsed * 3.2) * 0.05;
    }

    const triggerRadius = phase === 'rings' ? 20 : 22;
    const dist = playerPos.distanceTo(targetWorld);
    if (dist <= triggerRadius) {
      if (kind === 'courier' || kind === 'taxi' || kind === 'contraband' || kind === 'boost') {
        if (phase === 'pickup') {
          phase = 'deliver';
          stepCurrent = 1;
          label =
            kind === 'taxi'
              ? `Drop-off · ${landingPads[destPadIdx].name}`
              : kind === 'contraband'
                ? `Smuggle → ${landingPads[destPadIdx].name}`
                : kind === 'boost'
                  ? `Chop-Drop → ${landingPads[destPadIdx].name}`
                  : `Deliver · ${landingPads[destPadIdx].name}`;
          timeRemaining = Math.max(timeRemaining, kind === 'contraband' || kind === 'boost' ? 62 : 52);
          targetWorld.copy(landingPads[destPadIdx].position).add(new THREE.Vector3(0, 6, 0));
          applyMarkerStyle('gold', true);
          callbacks.onCheckpoint(1);
        } else {
          const base =
            kind === 'taxi'
              ? 320
              : kind === 'contraband'
                ? 760
                : kind === 'boost'
                  ? 920
                  : 450;
          const reward = base + Math.round(timeRemaining * (kind === 'contraband' || kind === 'boost' ? 11 : 8));
          const doneName = landingPads[destPadIdx].name;
          const doneKind = kind;
          const title =
            doneKind === 'taxi'
              ? 'Fare Dropped Off'
              : doneKind === 'contraband'
                ? 'Contraband Delivered (HOT)'
                : doneKind === 'boost'
                  ? 'Hot Car Stashed (HOT)'
                  : 'Delivery Complete';
          cancelMission();
          pendingBanner = {
            id: bannerId++,
            kind: 'complete',
            title,
            detail:
              doneKind === 'contraband' || doneKind === 'boost'
                ? `${doneName} · Launder at Safe-01 PC`
                : `Arrived at ${doneName}`,
            reward,
          };
          callbacks.onComplete(reward, doneKind, doneName);
        }
      } else if (kind === 'checkpoint' || kind === 'heist') {
        stepCurrent++;
        if (stepCurrent >= stepTotal) {
          const doneKind = kind;
          const base = doneKind === 'heist' ? 1050 : 520;
          const reward = base + Math.round(timeRemaining * (doneKind === 'heist' ? 12 : 10));
          cancelMission();
          pendingBanner = {
            id: bannerId++,
            kind: 'complete',
            title: doneKind === 'heist' ? 'Data Heist Extracted (HOT)' : 'Checkpoint Dash Cleared',
            detail:
              doneKind === 'heist'
                ? 'All relay nodes cracked · Launder at PC'
                : `All ${stepTotal} aerial rings passed`,
            reward,
          };
          callbacks.onComplete(reward, doneKind, doneKind === 'heist' ? 'Data Heist' : 'Checkpoint Dash');
        } else {
          targetWorld.copy(activeRoute[stepCurrent]);
          applyMarkerStyle(kind === 'heist' || stepCurrent === stepTotal - 1 ? 'gold' : 'cyan', false);
          if (stepCurrent + 1 < stepTotal) {
            previewRing.visible = true;
            previewRing.position.copy(activeRoute[stepCurrent + 1]);
            previewRing.lookAt(activeRoute[stepCurrent]);
          } else {
            previewRing.visible = false;
          }
          callbacks.onCheckpoint(stepCurrent);
        }
      }
    }

    void playerForward;
  };

  const getHudState = (playerPos: THREE.Vector3, playerForward: THREE.Vector3): MissionStateHUD => {
    _toTarget.subVectors(targetWorld, playerPos);
    const dist = _toTarget.length();
    const bearing = computeBearingDeg(playerForward, _toTarget);
    return {
      active,
      kind,
      phase,
      label: active ? label : `Nearest Pad · ${landingPads[idlePadIdx].name}`,
      timeRemaining: Math.max(0, timeRemaining),
      timeLimit,
      stepCurrent,
      stepTotal,
      targetDistance: dist,
      targetBearingDeg: bearing,
      targetColor: getTargetColor(),
    };
  };

  const getTargetWorldPos = (out: THREE.Vector3): boolean => {
    out.copy(targetWorld);
    return true;
  };

  const getShardCounts = () => ({
    collected: shards.filter((s) => s.collected).length,
    total: shards.length,
  });

  const getRemainingShardPositions = () =>
    shards.filter((s) => !s.collected).map((s) => s.basePos);

  const popBanner = () => {
    const b = pendingBanner;
    pendingBanner = null;
    return b;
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
    startMission,
    cancelMission,
    triggerSonarPulse,
    update,
    getHudState,
    getTargetWorldPos,
    getTargetColor,
    isCarryingContraband: () => active && (kind === 'contraband' || kind === 'boost' || kind === 'heist') && phase !== 'pickup',
    getShardCounts,
    getRemainingShardPositions,
    popBanner,
    dispose,
  };
}
