import * as THREE from 'three';
import {
  SUIT_TIERS,
  TECH_MODULES,
  WEAPON_SPECS,
  type SuitTierId,
  type TechModuleId,
  type WeaponId,
} from './types';

/**
 * SINGLE SHARED HAND FACTORY:
 * Produces the exact same cybernetic/tactical robotic-glove & forearm rig
 * for BOTH the cockpit steering yoke, on-foot viewmodel, 3D Wardrobe bay,
 * and Wardrobe UI rotating live preview.
 */
export function createPlayerHands(
  equippedSuitTier: SuitTierId,
  side: 'left' | 'right',
  pose: 'open' | 'grip' | 'sprint' = 'open'
): THREE.Group {
  const spec = SUIT_TIERS.find((t) => t.id === equippedSuitTier) ?? SUIT_TIERS[0];
  const s = side === 'left' ? -1 : 1;
  const hand = new THREE.Group();

  const fabricMat = new THREE.MeshStandardMaterial({
    color: spec.fabricHex,
    roughness: 0.78,
    metalness: 0.16,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: spec.sleeveHex,
    roughness: 0.86,
    metalness: 0.12,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: spec.armorHex,
    roughness: spec.armorRoughness,
    metalness: spec.armorMetalness,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: spec.trimHex,
    roughness: 0.3,
    metalness: 0.85,
  });
  const seamMat = new THREE.MeshBasicMaterial({
    color: spec.seamHex,
    toneMapped: false,
  });

  // Contoured armored forearm sleeve tapering into the mechanical wrist cuff
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.049, 0.28, 12), sleeveMat);
  forearm.rotation.x = Math.PI * 0.5;
  forearm.scale.set(1.06, 1.0, 0.78);
  forearm.position.set(0, -0.008, 0.21);
  hand.add(forearm);

  // Dorsal cybernetic forearm exo-plate + dual rail ribs
  const armPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.015, 0.19), armorMat);
  armPlate.position.set(0, 0.025, 0.19);
  hand.add(armPlate);

  // Subtle glowing seam piping running down outer edge of forearm
  const armPiping = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.0065, 0.24), seamMat);
  armPiping.position.set(s * 0.039, 0.009, 0.2);
  hand.add(armPiping);

  // Fitted tactical robotic wrist cuff with servo collar rings & LED strip
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.041, 0.048, 12), armorMat);
  cuff.rotation.x = Math.PI * 0.5;
  cuff.scale.set(1.09, 1.0, 0.76);
  cuff.position.set(0, -0.004, 0.072);
  const cuffServoRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0045, 6, 16), jointMat);
  cuffServoRing.scale.set(1.12, 0.78, 1);
  cuffServoRing.position.set(0, -0.002, 0.048);
  const cuffLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.011), seamMat);
  cuffLed.position.set(0, 0.026, 0.068);
  hand.add(cuff, cuffServoRing, cuffLed);

  // Sculpted carbon palm / metacarpal chassis
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.088), fabricMat);
  palm.position.set(0, 0, 0.008);
  const palmBevel = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.04, 0.086, 10), fabricMat);
  palmBevel.rotation.x = Math.PI * 0.5;
  palmBevel.scale.set(1.04, 1.0, 0.36);
  palmBevel.position.set(0, 0.004, 0.006);
  hand.add(palm, palmBevel);

  // Segmented armored dorsal backplate & raised cybernetic knuckle guard
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.058), armorMat);
  backPlate.position.set(0, 0.018, 0.009);
  const knuckleRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.08, 8), armorMat);
  knuckleRidge.rotation.z = Math.PI * 0.5;
  knuckleRidge.position.set(0, 0.018, -0.028);
  const knuckleSeam = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.005, 0.0065), seamMat);
  knuckleSeam.position.set(0, 0.026, -0.016);
  const dorsalAccent = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.024), jointMat);
  dorsalAccent.position.set(0, 0.026, 0.014);
  hand.add(backPlate, knuckleRidge, knuckleSeam, dorsalAccent);

  // Four articulated robotic multi-segment fingers with metallic joint pins
  const fingerLens = [0.036, 0.042, 0.039, 0.031];
  const fingerXs = side === 'left' ? [-0.03, -0.01, 0.01, 0.029] : [0.03, 0.01, -0.01, -0.029];
  const proxCurl = pose === 'grip' ? 1.18 : pose === 'sprint' ? 0.16 : 0.36;
  const distCurl = pose === 'grip' ? 1.12 : pose === 'sprint' ? 0.22 : 0.42;

  for (let i = 0; i < 4; i++) {
    const fRoot = new THREE.Group();
    fRoot.position.set(fingerXs[i], 0.006, -0.034);
    fRoot.rotation.x = proxCurl + (i === 3 ? 0.08 : 0);
    fRoot.rotation.z = (i - 1.5) * (side === 'left' ? -0.045 : 0.045);

    const kPin = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 7, 7), jointMat);
    fRoot.add(kPin);

    const seg1Len = fingerLens[i];
    const seg1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0072, 0.0086, seg1Len, 7),
      i === 0 || i === 1 ? armorMat : fabricMat
    );
    seg1.rotation.x = Math.PI * 0.5;
    seg1.position.z = -seg1Len * 0.5;
    fRoot.add(seg1);

    const joint = new THREE.Group();
    joint.position.z = -seg1Len;
    joint.rotation.x = distCurl;

    const midPin = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 6, 6), jointMat);
    const seg2Len = seg1Len * 0.72;
    const seg2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0056, 0.007, seg2Len, 7),
      fabricMat
    );
    seg2.rotation.x = Math.PI * 0.5;
    seg2.position.z = -seg2Len * 0.5;
    const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), armorMat);
    tipCap.position.z = -seg2Len;
    joint.add(midPin, seg2, tipCap);
    fRoot.add(joint);
    hand.add(fRoot);
  }

  // Opposable articulated cybernetic thumb on inner side of hand
  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(-s * 0.043, -0.002, 0.012);
  thumbRoot.rotation.set(pose === 'grip' ? 0.55 : 0.18, s * (pose === 'grip' ? -0.68 : -0.45), -s * 0.32);
  const tSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0102, 0.036, 7), fabricMat);
  tSeg1.rotation.x = Math.PI * 0.5;
  tSeg1.position.z = -0.018;
  const tJoint = new THREE.Group();
  tJoint.position.z = -0.036;
  tJoint.rotation.x = pose === 'grip' ? 0.7 : 0.25;
  const tPin = new THREE.Mesh(new THREE.SphereGeometry(0.0074, 6, 6), jointMat);
  const tSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.008, 0.026, 7), armorMat);
  tSeg2.rotation.x = Math.PI * 0.5;
  tSeg2.position.z = -0.013;
  tJoint.add(tPin, tSeg2);
  thumbRoot.add(tSeg1, tJoint);
  hand.add(thumbRoot);

  return hand;
}

/**
 * Shared 3D weapon model builder used by on-foot viewmodel, Safe House Wardrobe bays,
 * and Wardrobe UI live 3D preview.
 */
export function buildWeaponMesh(weaponId: WeaponId): {
  group: THREE.Group;
  muzzleLocalPos: THREE.Vector3;
  chargeLeds: THREE.MeshBasicMaterial[];
  flashMat: THREE.MeshBasicMaterial;
  muzzleStar: THREE.Mesh;
  muzzleLight: THREE.PointLight;
} {
  const spec = WEAPON_SPECS.find((w) => w.id === weaponId) ?? WEAPON_SPECS[0];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2531,
    roughness: 0.34,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x5d708a,
    roughness: 0.26,
    metalness: 0.86,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.82,
    metalness: 0.14,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    toneMapped: false,
  });
  const lensMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const muzzleLocalPos = new THREE.Vector3(0, 0.032, -0.18);

  if (weaponId === 'pistol') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.066, 0.295), bodyMat);
    const upperSlide = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.044, 0.268), trimMat);
    upperSlide.position.set(0, 0.045, -0.005);
    const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.135), bodyMat);
    underRail.position.set(0, -0.04, -0.068);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.138, 0.07), gripMat);
    grip.position.set(0, -0.088, 0.086);
    grip.rotation.x = 0.22;
    const batteryL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.082), glowMat);
    batteryL.position.set(-0.033, 0.015, -0.02);
    const batteryR = batteryL.clone();
    batteryR.position.x = 0.033;
    group.add(receiver, upperSlide, underRail, grip, batteryL, batteryR);
    muzzleLocalPos.set(0, 0.032, -0.18);
  } else if (weaponId === 'pulseRifle') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.44), bodyMat);
    receiver.position.set(0, 0.01, -0.07);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.048, 0.34), trimMat);
    shroud.position.set(0, 0.052, -0.11);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.26, 10), trimMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.028, -0.34);
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 12), glowMat);
    coil1.position.set(0, 0.028, -0.25);
    const coil2 = coil1.clone();
    coil2.position.z = -0.32;
    const coil3 = coil1.clone();
    coil3.position.z = -0.39;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.145, 0.07), gripMat);
    grip.position.set(0, -0.088, 0.086);
    grip.rotation.x = 0.22;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.068), gripMat);
    mag.position.set(0, -0.08, -0.11);
    const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.016, 0.26), glowMat);
    sideRailL.position.set(-0.038, 0.02, -0.11);
    const sideRailR = sideRailL.clone();
    sideRailR.position.x = 0.038;
    group.add(receiver, shroud, barrel, coil1, coil2, coil3, grip, mag, sideRailL, sideRailR);
    muzzleLocalPos.set(0, 0.028, -0.49);
  } else {
    // Dual-Shot Blaster: wide twin barrels + bright amber energy capacitor
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.076, 0.3), bodyMat);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.028, 0.25), trimMat);
    topCap.position.set(0, 0.048, -0.01);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.16, 10), trimMat);
    barrelL.rotation.x = Math.PI * 0.5;
    barrelL.position.set(-0.034, 0.012, -0.2);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.034;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10), glowMat);
    core.rotation.x = Math.PI * 0.5;
    core.position.set(0, 0.012, -0.11);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.072), gripMat);
    grip.position.set(0, -0.088, 0.086);
    grip.rotation.x = 0.22;
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.19), glowMat);
    trimL.position.set(-0.062, 0.014, -0.04);
    const trimR = trimL.clone();
    trimR.position.x = 0.062;
    group.add(receiver, topCap, barrelL, barrelR, core, grip, trimL, trimR);
    muzzleLocalPos.set(0, 0.014, -0.3);
  }

  // Rear vertical glowing charge LED strip facing the player
  const chargeLeds: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: spec.accentHex, toneMapped: false });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.006), mat);
    led.position.set(0, 0.024 + i * 0.011, 0.146);
    group.add(led);
    chargeLeds.push(mat);
  }

  // Upper rail holographic reflex sight
  const sightFrame = new THREE.Group();
  sightFrame.position.set(0, weaponId === 'pulseRifle' ? 0.098 : 0.09, 0.045);
  const sBase = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.056), bodyMat);
  const sLeft = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.044, 0.014), trimMat);
  sLeft.position.set(-0.022, 0.024, 0);
  const sRight = sLeft.clone();
  sRight.position.x = 0.022;
  const sTop = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.0055, 0.014), trimMat);
  sTop.position.set(0, 0.046, 0);
  const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.038), lensMat);
  sGlass.position.set(0, 0.024, 0);
  const sDot = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 6), glowMat);
  sDot.position.set(0, 0.024, 0.002);
  sightFrame.add(sBase, sLeft, sRight, sTop, sGlass, sDot);
  group.add(sightFrame);

  // Muzzle flash star & point light
  const flashMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });
  const muzzleStar = new THREE.Mesh(new THREE.OctahedronGeometry(weaponId === 'dualBlaster' ? 0.068 : 0.054, 0), flashMat);
  muzzleStar.position.copy(muzzleLocalPos);
  const muzzleLight = new THREE.PointLight(spec.accentHex, 0, 6);
  muzzleLight.position.copy(muzzleLocalPos).add(new THREE.Vector3(0, 0.01, -0.06));
  group.add(muzzleStar, muzzleLight);

  return { group, muzzleLocalPos, chargeLeds, flashMat, muzzleStar, muzzleLight };
}

/**
 * Composite 3D tech module hardware model displayed inside the Safe House Wardrobe bay
 * and live preview stand.
 */
export function buildTechModuleMesh(id: TechModuleId): THREE.Group {
  const spec = TECH_MODULES.find((m) => m.id === id) ?? TECH_MODULES[0];
  const grp = new THREE.Group();

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1a2230,
    roughness: 0.35,
    metalness: 0.78,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x7b8ea8,
    roughness: 0.24,
    metalness: 0.88,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    toneMapped: false,
  });

  if (id === 'overdriveCore') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12), glowMat);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 20), trimMat);
    ring1.rotation.x = Math.PI * 0.5;
    ring1.position.y = 0.09;
    const ring2 = ring1.clone();
    ring2.position.y = -0.09;
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 8), housingMat);
    capT.position.y = 0.15;
    const capB = capT.clone();
    capB.position.y = -0.15;
    grp.add(core, ring1, ring2, capT, capB);
  } else if (id === 'enhancedRadar') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 10), housingMat);
    base.position.y = -0.12;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 16, 1, true), trimMat);
    dish.rotation.x = Math.PI * 0.65;
    dish.position.y = 0.04;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 24), glowMat);
    ring.rotation.x = Math.PI * 0.15;
    ring.position.y = 0.05;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.18, 8), glowMat);
    spire.position.set(0, 0.08, 0.05);
    spire.rotation.x = -0.45;
    grp.add(base, dish, ring, spire);
  } else {
    // Extended Battery dual power cell rack
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.14), housingMat);
    const cellL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), glowMat);
    cellL.position.x = -0.075;
    const cellR = cellL.clone();
    cellR.position.x = 0.075;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 0.16), trimMat);
    bridge.position.y = 0.12;
    const bridgeB = bridge.clone();
    bridgeB.position.y = -0.12;
    grp.add(frame, cellL, cellR, bridge, bridgeB);
  }

  return grp;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else m.material?.dispose();
    }
  });
}
