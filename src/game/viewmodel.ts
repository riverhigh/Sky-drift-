import * as THREE from 'three';
import { WEAPON_SPECS, type SuitTierId, type WeaponId } from './types';
import { buildWeaponMesh, createPlayerHands, disposeObject3D } from './playerGear';

export { createPlayerHands } from './playerGear';

/**
 * Legacy alias preserved so any external references resolve to the exact shared hand builder.
 */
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
  setSuitTier: (tier: SuitTierId) => void;
  setWeapon: (weaponId: WeaponId) => void;
  triggerFire: () => void;
  update: (params: {
    dt: number;
    elapsed: number;
    visible: boolean;
    equipped: boolean;
    moveAmount: number;
    sprinting: boolean;
    ammoRatio: number;
  }) => void;
  dispose: () => void;
}

/**
 * First-Person On-Foot Hands & Weapon ViewModel:
 * Strictly reuses `createPlayerHands(equippedSuitTier, ...)` and `buildWeaponMesh(weaponId)`
 * so the player sees the EXACT same cybernetic/tactical robotic-glove rig on foot as on the
 * steering yoke, dynamically reflecting Wardrobe equip changes.
 */
export function createFirstPersonViewModel(
  initialSuit: SuitTierId = 'standard',
  initialWeapon: WeaponId = 'pistol'
): FirstPersonViewModel {
  const group = new THREE.Group();

  let currentSuit: SuitTierId = initialSuit;
  let currentWeapon: WeaponId = initialWeapon;

  const leftMount = new THREE.Group();
  leftMount.position.set(-0.37, -0.34, -0.42);
  leftMount.rotation.set(0.24, 0.36, -0.26);
  group.add(leftMount);

  const rightRig = new THREE.Group();
  rightRig.position.set(0.31, -0.24, -0.45);
  group.add(rightRig);

  const weaponPivot = new THREE.Group();
  rightRig.add(weaponPivot);

  const holsterHandMount = new THREE.Group();
  holsterHandMount.position.set(0.36, -0.34, -0.42);
  holsterHandMount.rotation.set(0.24, -0.36, 0.26);
  group.add(holsterHandMount);

  let leftHandMesh: THREE.Group | null = null;
  let leftSprintHandMesh: THREE.Group | null = null;
  let rightHolsterMesh: THREE.Group | null = null;
  let rightGripGlove: THREE.Group | null = null;
  let weaponBuild: ReturnType<typeof buildWeaponMesh> | null = null;
  const muzzleAnchor = new THREE.Object3D();

  const rebuildLeftHands = () => {
    if (leftHandMesh) {
      disposeObject3D(leftHandMesh);
      leftMount.remove(leftHandMesh);
    }
    if (leftSprintHandMesh) {
      disposeObject3D(leftSprintHandMesh);
      leftMount.remove(leftSprintHandMesh);
    }
    leftHandMesh = createPlayerHands(currentSuit, 'left', 'open');
    leftSprintHandMesh = createPlayerHands(currentSuit, 'left', 'sprint');
    leftSprintHandMesh.visible = false;
    leftMount.add(leftHandMesh, leftSprintHandMesh);
  };

  const rebuildRightHolster = () => {
    if (rightHolsterMesh) {
      disposeObject3D(rightHolsterMesh);
      holsterHandMount.remove(rightHolsterMesh);
    }
    rightHolsterMesh = createPlayerHands(currentSuit, 'right', 'open');
    holsterHandMount.add(rightHolsterMesh);
  };

  const rebuildWeaponAndGrip = () => {
    if (weaponBuild) {
      disposeObject3D(weaponBuild.group);
      weaponPivot.remove(weaponBuild.group);
      weaponBuild = null;
    }
    if (rightGripGlove) {
      disposeObject3D(rightGripGlove);
      weaponPivot.remove(rightGripGlove);
      rightGripGlove = null;
    }

    const built = buildWeaponMesh(currentWeapon);
    weaponBuild = built;
    muzzleAnchor.position.copy(built.muzzleLocalPos);
    built.group.add(muzzleAnchor);

    rightGripGlove = createPlayerHands(currentSuit, 'right', 'grip');
    rightGripGlove.position.set(0.008, -0.072, 0.095);
    rightGripGlove.rotation.set(-0.08, -0.06, -0.16);

    weaponPivot.add(built.group, rightGripGlove);
  };

  rebuildLeftHands();
  rebuildRightHolster();
  rebuildWeaponAndGrip();

  let equipProgress = 0;
  let recoilKick = 0;
  let flashTimer = 0;

  const getMuzzleWorldPos: FirstPersonViewModel['getMuzzleWorldPos'] = (out) => {
    muzzleAnchor.getWorldPosition(out);
    return out;
  };

  const setSuitTier = (tier: SuitTierId) => {
    if (tier === currentSuit) return;
    currentSuit = tier;
    rebuildLeftHands();
    rebuildRightHolster();
    rebuildWeaponAndGrip();
  };

  const setWeapon = (weaponId: WeaponId) => {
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
  }) => {
    group.visible = visible;
    if (!visible) {
      equipProgress = 0;
      return;
    }

    equipProgress = THREE.MathUtils.damp(equipProgress, equipped ? 1 : 0, 9.5, dt);
    recoilKick = THREE.MathUtils.damp(recoilKick, 0, 14, dt);
    flashTimer = Math.max(0, flashTimer - dt);

    const bobFreq = sprinting ? 11.5 : 7.0;
    const bobAmp = moveAmount * (sprinting ? 0.02 : 0.01);
    const swayX = Math.cos(elapsed * (bobFreq * 0.5)) * bobAmp + Math.sin(elapsed * 1.4) * 0.0035;
    const swayY = Math.sin(elapsed * bobFreq) * bobAmp + Math.cos(elapsed * 2.0) * 0.0028;

    const holsterDrop = (1 - equipProgress) * -0.45;
    rightRig.position.set(
      0.30 + swayX,
      -0.235 + swayY + holsterDrop,
      -0.44 + recoilKick * 0.052
    );
    const sprintTiltX = sprinting && moveAmount > 0.2 ? -0.34 : 0;
    const sprintTiltY = sprinting && moveAmount > 0.2 ? 0.22 : 0;
    rightRig.rotation.set(
      sprintTiltX + recoilKick * 0.17 - (1 - equipProgress) * 0.5,
      sprintTiltY,
      -recoilKick * 0.03
    );

    // Show relaxed right robotic hand resting when weapon is holstered
    holsterHandMount.visible = equipProgress < 0.25;
    rightRig.visible = equipProgress >= 0.08;
    if (holsterHandMount.visible) {
      holsterHandMount.position.set(
        0.37 - swayX * 0.85,
        -0.335 + Math.sin(elapsed * bobFreq) * bobAmp * 1.15 - equipProgress * 0.25,
        -0.42 + (sprinting ? -0.02 : 0)
      );
      holsterHandMount.rotation.x =
        0.24 + Math.sin(elapsed * bobFreq) * moveAmount * (sprinting ? 0.24 : 0.08);
    }

    // Left robotic hand counter-swing (swaps seamlessly to braced open fingers while sprinting)
    const sprintBrace = sprinting && moveAmount > 0.2;
    if (leftHandMesh && leftSprintHandMesh) {
      leftHandMesh.visible = !sprintBrace;
      leftSprintHandMesh.visible = sprintBrace;
    }
    leftMount.position.set(
      -0.37 - swayX * 0.85,
      -0.335 + Math.sin(elapsed * bobFreq + Math.PI) * bobAmp * 1.15,
      -0.42 + (sprintBrace ? -0.03 : 0)
    );
    leftMount.rotation.x =
      (sprintBrace ? 0.34 : 0.24) +
      Math.sin(elapsed * bobFreq + Math.PI) * moveAmount * (sprintBrace ? 0.26 : 0.08);

    // Update rear vertical ammo/charge bar LEDs
    if (weaponBuild) {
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
    disposeObject3D(group);
  };

  return { group, getMuzzleWorldPos, setSuitTier, setWeapon, triggerFire, update, dispose };
}
