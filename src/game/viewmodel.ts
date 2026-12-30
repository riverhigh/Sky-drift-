import * as THREE from 'three';
import { WEAPON_SPECS, type SuitTierId, type WeaponId } from './types';
import { buildWeaponMesh, createPlayerHands, disposeObject3D } from './playerGear';
import { buildSmartWatchHardware, type HoloWatchState } from './holoWatch';

export { createPlayerHands } from './playerGear';

export function buildTacticalGlove(
  side: 'left' | 'right',
  pose: 'open' | 'grip',
  _accentColor?: number,
  suitTier: SuitTierId = 'standard'
): THREE.Group {
  return createPlayerHands(suitTier, side, pose);
}

export interface FirstPersonViewModel {
  group: THREE.Group;
  getMuzzleWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getWatchHitMesh: () => THREE.Object3D | null;
  getWatchWorldPos: (out: THREE.Vector3) => THREE.Vector3 | null;
  setSuitTier: (tier: SuitTierId) => void;
  setWeapon: (weaponId: WeaponId | null) => void;
  triggerFire: () => void;
  update: (params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    equipped: boolean;
    moveAmount: number;
    sprinting: boolean;
    ammoRatio: number;
    watchState: HoloWatchState;
  }) => void;
  dispose: () => void;
}

/**
 * First-Person On-Foot Human Hands, 3D Smartwatch-Phone & Centered Weapon ViewModel:
 * - Starts unarmed when `initialWeapon === null` (no gun shown until claimed & equipped).
 * - Natural warm sculpted human hands with athletic figure-8 running arm swing.
 * - Tactical centered weapon sightline (`x = 0.165`) — balanced inward, never blocking center reticle.
 * - Sleek 3D Smartwatch-Phone strapped to left wrist that lifts smoothly when the hologram deck opens.
 */
export function createFirstPersonViewModel(
  initialSuit: SuitTierId = 'standard',
  initialWeapon: WeaponId | null = null
): FirstPersonViewModel {
  const group = new THREE.Group();

  let currentSuit: SuitTierId = initialSuit;
  let currentWeapon: WeaponId | null = initialWeapon;

  const leftMount = new THREE.Group();
  leftMount.rotation.order = 'YXZ';
  leftMount.position.set(-0.32, -0.34, -0.40);
  leftMount.rotation.set(0.24, -0.32, 0.14);
  group.add(leftMount);

  const rightRig = new THREE.Group();
  rightRig.position.set(0.165, -0.205, -0.42);
  group.add(rightRig);

  const weaponPivot = new THREE.Group();
  rightRig.add(weaponPivot);

  const holsterHandMount = new THREE.Group();
  holsterHandMount.position.set(0.32, -0.34, -0.40);
  holsterHandMount.rotation.set(0.24, -0.34, 0.22);
  group.add(holsterHandMount);

  let leftHandMesh: THREE.Group | null = null;
  let leftSprintHandMesh: THREE.Group | null = null;
  let rightHolsterMesh: THREE.Group | null = null;
  let rightSprintHandMesh: THREE.Group | null = null;
  let rightGripHand: THREE.Group | null = null;
  let weaponBuild: ReturnType<typeof buildWeaponMesh> | null = null;
  const muzzleAnchor = new THREE.Object3D();

  const watchOpenHW = buildSmartWatchHardware('cyan');
  const watchSprintHW = buildSmartWatchHardware('cyan');

  const attachWatchToHand = (hand: THREE.Group, hw: ReturnType<typeof buildSmartWatchHardware>) => {
    const anchor = hand.getObjectByName('watchAnchor');
    if (anchor) {
      hw.group.position.set(0, 0, 0);
      hw.group.rotation.set(0, 0, 0);
      anchor.add(hw.group);
    } else {
      hw.group.position.set(0, 0.02, 0.068);
      hand.add(hw.group);
    }
  };

  const rebuildLeftHands = () => {
    if (leftHandMesh) {
      if (watchOpenHW.group.parent) watchOpenHW.group.parent.remove(watchOpenHW.group);
      disposeObject3D(leftHandMesh);
      leftMount.remove(leftHandMesh);
    }
    if (leftSprintHandMesh) {
      if (watchSprintHW.group.parent) watchSprintHW.group.parent.remove(watchSprintHW.group);
      disposeObject3D(leftSprintHandMesh);
      leftMount.remove(leftSprintHandMesh);
    }
    leftHandMesh = createPlayerHands(currentSuit, 'left', 'watch');
    leftSprintHandMesh = createPlayerHands(currentSuit, 'left', 'sprint');
    attachWatchToHand(leftHandMesh, watchOpenHW);
    attachWatchToHand(leftSprintHandMesh, watchSprintHW);
    leftSprintHandMesh.visible = false;
    leftMount.add(leftHandMesh, leftSprintHandMesh);
  };

  const rebuildRightHolster = () => {
    if (rightHolsterMesh) {
      disposeObject3D(rightHolsterMesh);
      holsterHandMount.remove(rightHolsterMesh);
    }
    if (rightSprintHandMesh) {
      disposeObject3D(rightSprintHandMesh);
      holsterHandMount.remove(rightSprintHandMesh);
    }
    rightHolsterMesh = createPlayerHands(currentSuit, 'right', 'open');
    rightSprintHandMesh = createPlayerHands(currentSuit, 'right', 'sprint');
    rightSprintHandMesh.visible = false;
    holsterHandMount.add(rightHolsterMesh, rightSprintHandMesh);
  };

  const rebuildWeaponAndGrip = () => {
    if (weaponBuild) {
      disposeObject3D(weaponBuild.group);
      weaponPivot.remove(weaponBuild.group);
      weaponBuild = null;
    }
    if (rightGripHand) {
      disposeObject3D(rightGripHand);
      weaponPivot.remove(rightGripHand);
      rightGripHand = null;
    }
    if (!currentWeapon) return;

    const built = buildWeaponMesh(currentWeapon);
    weaponBuild = built;
    muzzleAnchor.position.copy(built.muzzleLocalPos);
    built.group.add(muzzleAnchor);

    rightGripHand = createPlayerHands(currentSuit, 'right', 'grip');
    rightGripHand.position.set(0.008, -0.072, 0.095);
    rightGripHand.rotation.set(-0.08, -0.06, -0.14);

    weaponPivot.add(built.group, rightGripHand);
  };

  rebuildLeftHands();
  rebuildRightHolster();
  rebuildWeaponAndGrip();

  let equipProgress = 0;
  let watchLift = 0;
  let recoilKick = 0;
  let flashTimer = 0;
  let runPhase = 0;

  const getMuzzleWorldPos: FirstPersonViewModel['getMuzzleWorldPos'] = (out) => {
    muzzleAnchor.getWorldPosition(out);
    return out;
  };

  const getWatchHitMesh = (): THREE.Object3D | null => {
    if (!group.visible) return null;
    return leftSprintHandMesh?.visible ? watchSprintHW.hitMesh : watchOpenHW.hitMesh;
  };

  const getWatchWorldPos: FirstPersonViewModel['getWatchWorldPos'] = (out) => {
    if (!group.visible) return null;
    const target = leftSprintHandMesh?.visible ? watchSprintHW.hitMesh : watchOpenHW.hitMesh;
    target.updateWorldMatrix(true, false);
    target.getWorldPosition(out);
    return out;
  };

  const setSuitTier = (tier: SuitTierId) => {
    if (tier === currentSuit) return;
    currentSuit = tier;
    rebuildLeftHands();
    rebuildRightHolster();
    rebuildWeaponAndGrip();
  };

  const setWeapon = (weaponId: WeaponId | null) => {
    if (weaponId === currentWeapon) return;
    currentWeapon = weaponId;
    rebuildWeaponAndGrip();
  };

  const triggerFire = () => {
    recoilKick = 1.0;
    flashTimer = 0.075;
  };

  const update: FirstPersonViewModel['update'] = ({
    dt,
    elapsed,
    visible,
    equipped,
    moveAmount,
    sprinting,
    ammoRatio,
    watchState,
  }) => {
    group.visible = visible;
    if (!visible) {
      equipProgress = 0;
      watchLift = 0;
      return;
    }

    const activeEquipped = equipped && currentWeapon !== null;
    equipProgress = THREE.MathUtils.damp(equipProgress, activeEquipped ? 1 : 0, 10.0, dt);
    watchLift = THREE.MathUtils.damp(watchLift, watchState.open ? 1 : 0, 10.5, dt);
    recoilKick = THREE.MathUtils.damp(recoilKick, 0, 14, dt);
    flashTimer = Math.max(0, flashTimer - dt);

    watchOpenHW.updateFace(watchState);
    watchSprintHW.updateFace(watchState);

    // Smooth continuous athletic arm swing phase (zero sudden jumps when starting/stopping!)
    const strideFreq = sprinting ? 10.6 : 6.4;
    if (moveAmount > 0.05) {
      runPhase += dt * strideFreq * Math.min(1.1, moveAmount);
    } else {
      // Gently breathe
      runPhase += dt * 1.4;
    }
    const swingSin = Math.sin(runPhase);
    const swingCos = Math.cos(runPhase);
    const swingAmp = THREE.MathUtils.clamp(moveAmount, 0, 1) * (sprinting ? 1.0 : 0.48);

    // Subtle idle breathing bob
    const breathX = Math.sin(elapsed * 1.35) * 0.004;
    const breathY = Math.cos(elapsed * 2.1) * 0.0035;

    // ------------------------------------------------------------------
    // CENTERED WEAPON RIG (x = 0.165 — natural sightline inward, not extreme right!)
    // ------------------------------------------------------------------
    const holsterDrop = (1 - equipProgress) * -0.44;
    const gunSprintX = sprinting && moveAmount > 0.2 ? -0.045 : 0;
    const gunSprintY = sprinting && moveAmount > 0.2 ? -0.028 : 0;
    const gunBobX = swingCos * 0.012 * swingAmp + breathX;
    const gunBobY = Math.abs(swingSin) * -0.018 * swingAmp + breathY;
    rightRig.position.set(
      0.165 + gunSprintX + gunBobX,
      -0.205 + gunSprintY + gunBobY + holsterDrop,
      -0.42 + recoilKick * 0.048 + swingSin * 0.018 * swingAmp
    );
    const sprintTiltX = sprinting && moveAmount > 0.2 ? -0.26 : 0;
    const sprintTiltY = sprinting && moveAmount > 0.2 ? 0.34 : 0.045;
    const sprintTiltZ = sprinting && moveAmount > 0.2 ? 0.16 : 0;
    rightRig.rotation.set(
      sprintTiltX + recoilKick * 0.15 - (1 - equipProgress) * 0.45 + swingSin * 0.03 * swingAmp,
      sprintTiltY + swingCos * 0.025 * swingAmp,
      sprintTiltZ - recoilKick * 0.028
    );

    const sprintBrace = sprinting && moveAmount > 0.22 && !watchState.open;
    holsterHandMount.visible = equipProgress < 0.28 || currentWeapon === null;
    rightRig.visible = currentWeapon !== null && equipProgress >= 0.06;

    // ------------------------------------------------------------------
    // NATURAL HUMAN RUNNING ARM MOTION (Right Hand when Unarmed/Holstered)
    // Opposite phase from left arm with realistic inward figure-8 chest arc!
    // ------------------------------------------------------------------
    if (holsterHandMount.visible) {
      if (rightHolsterMesh && rightSprintHandMesh) {
        rightHolsterMesh.visible = !sprintBrace;
        rightSprintHandMesh.visible = sprintBrace;
      }
      const rPump = swingSin; // opposite left
      const rLift = Math.max(0, rPump) * 0.125 + Math.min(0, rPump) * 0.045;
      const rInward = Math.max(0, rPump) * -0.09; // arcs naturally across torso on forward swing
      const rFwd = -rPump * 0.135;
      holsterHandMount.position.set(
        0.31 - breathX + rInward * swingAmp,
        -0.345 + breathY + rLift * swingAmp - equipProgress * 0.22,
        -0.39 + rFwd * swingAmp
      );
      holsterHandMount.rotation.set(
        (sprintBrace ? 0.62 : 0.26) + rPump * 0.46 * swingAmp,
        -0.32 - rPump * 0.22 * swingAmp,
        0.22 + Math.max(0, rPump) * 0.24 * swingAmp
      );
    }

    // ------------------------------------------------------------------
    // LEFT HUMAN ARM + 3D SMARTWATCH-PHONE (smoothly lifts to eye-level when hologram opens!)
    // ------------------------------------------------------------------
    if (leftHandMesh && leftSprintHandMesh) {
      leftHandMesh.visible = !sprintBrace;
      leftSprintHandMesh.visible = sprintBrace;
    }
    const lPump = -swingSin; // natural counter-swing to right arm
    const lLift = Math.max(0, lPump) * 0.125 + Math.min(0, lPump) * 0.045;
    const lInward = Math.max(0, lPump) * 0.09;
    const lFwd = -lPump * 0.135;

    // Lowered idle position stays cleanly below the left WALK thumbstick zone!
    const runLX = -0.30 + breathX + lInward * swingAmp;
    const runLY = -0.40 + breathY + lLift * swingAmp;
    const runLZ = -0.41 + lFwd * swingAmp;
    const runLRX = (sprintBrace ? 0.56 : 0.24) + lPump * 0.42 * swingAmp;
    // Negative Y rotation angles left fingertips INWARD (+X) from the lower-left forearm edge!
    const runLRY = -0.30 + lPump * 0.18 * swingAmp;
    const runLRZ = 0.16 + Math.max(0, lPump) * 0.18 * swingAmp;

    // Active wrist-cast hologram pose: wrist watch sits centered right below the hologram bottom-edge,
    // dorsal watch screen facing cleanly upward into the hologram cone and tilted toward the player eye.
    leftMount.rotation.order = 'YXZ';
    leftMount.position.set(
      THREE.MathUtils.lerp(runLX, 0.062, watchLift),
      THREE.MathUtils.lerp(runLY, -0.258, watchLift),
      THREE.MathUtils.lerp(runLZ, -0.495, watchLift)
    );
    leftMount.rotation.set(
      THREE.MathUtils.lerp(runLRX, 0.06, watchLift),
      THREE.MathUtils.lerp(runLRY, -1.48, watchLift),
      THREE.MathUtils.lerp(runLRZ, -0.28, watchLift)
    );

    // Update rear vertical ammo/charge LEDs on equipped weapon
    if (weaponBuild && currentWeapon) {
      const wSpec = WEAPON_SPECS.find((w) => w.id === currentWeapon) ?? WEAPON_SPECS[0];
      const litCount = Math.ceil(ammoRatio * weaponBuild.chargeLeds.length);
      for (let i = 0; i < weaponBuild.chargeLeds.length; i++) {
        if (i < litCount) {
          weaponBuild.chargeLeds[i].color.setHex(ammoRatio < 0.25 ? 0xfb7185 : wSpec.accentHex);
        } else {
          weaponBuild.chargeLeds[i].color.setHex(0x1e293b);
        }
      }

      if (flashTimer > 0) {
        weaponBuild.flashMat.opacity = 0.9;
        weaponBuild.muzzleStar.rotation.z = elapsed * 40;
        weaponBuild.muzzleStar.scale.setScalar(0.8 + (flashTimer / 0.075) * 0.9);
        weaponBuild.muzzleLight.intensity = 3.8;
      } else {
        weaponBuild.flashMat.opacity = 0;
        weaponBuild.muzzleLight.intensity = 0;
      }
    }
  };

  const dispose = () => {
    watchOpenHW.dispose();
    watchSprintHW.dispose();
    disposeObject3D(group);
  };

  return { group, getMuzzleWorldPos, getWatchHitMesh, getWatchWorldPos, setSuitTier, setWeapon, triggerFire, update, dispose };
}
