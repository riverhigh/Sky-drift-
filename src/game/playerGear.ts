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
 * Produces sculpted, anatomically proportioned, organic human hands
 * emerging from a tailored cyber-jacket sleeve & slim smartwatch band.
 * - `standard`: Natural warm skin hand with sculpted knuckles, tapered 3-phalanx fingers,
 *   rounded fingernails, thenar thumb pad, and sleek dark-slate jacket sleeve.
 * - `stealth`: Ultra-slim contoured matte obsidian leather driving glove (still organic & sculpted).
 * - `gold`: Natural sculpted fingers (fingerless tailored driving glove) with obsidian & brushed-gold wrist cuff.
 */
export interface HandBuildOptions {
  omitSleeve?: boolean;
  cockpitGlove?: boolean;
  watchMount?: boolean;
}

/**
 * Natural organic human hand builder:
 * Sculpted anatomical palm (ExtrudeGeometry with soft curved bevels), realistic
 * thenar/hypothenar pads, smooth rounded metacarpal knuckles, 4 tapered curved
 * 3-phalanx human fingers with soft rounded fingertip pads & fingernails,
 * opposable thumb emerging from the lower side of the palm, and a natural human
 * wrist & forearm. Zero robotic plates, zero metal ball joints, zero glowing seams.
 */
export function createPlayerHands(
  equippedSuitTier: SuitTierId,
  side: 'left' | 'right',
  pose: 'open' | 'grip' | 'sprint' | 'watch' = 'open',
  options?: HandBuildOptions
): THREE.Group {
  const spec = SUIT_TIERS.find((t) => t.id === equippedSuitTier) ?? SUIT_TIERS[0];
  const s = side === 'left' ? -1 : 1;
  const hand = new THREE.Group();

  const omitSleeve = Boolean(options?.omitSleeve);
  // Subtle tailored leather driving glove ONLY for explicit stealth tier in cockpit;
  // default & on-foot always show warm, believable human hands!
  const isLeatherGlove = Boolean(options?.cockpitGlove && equippedSuitTier === 'stealth');

  // Natural warm human skin shading (multi-tone, matte-velvet subsurface feel, zero white blowout)
  const skinBaseMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99679,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xe6b59a),
  });
  const skinPalmMat = new THREE.MeshStandardMaterial({
    color: 0xd0a085,
    roughness: 0.76,
    metalness: 0.0,
  });
  const skinCreaseMat = new THREE.MeshStandardMaterial({
    color: 0xad7b62,
    roughness: 0.82,
    metalness: 0.0,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xe3cabd,
    roughness: 0.36,
    metalness: 0.0,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.68,
    metalness: 0.08,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: spec.sleeveHex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: spec.fabricHex,
    roughness: 0.8,
    metalness: 0.06,
  });

  const fleshMat = isLeatherGlove ? leatherMat : skinBaseMat;
  const innerMat = isLeatherGlove ? leatherMat : skinPalmMat;
  const shadeMat = isLeatherGlove ? leatherMat : skinCreaseMat;

  // 1. Optional tailored jacket sleeve + natural forearm emerging from behind the watch/wrist
  if (!omitSleeve) {
    const forearmPts = [
      new THREE.Vector2(0.0255, 0.0),
      new THREE.Vector2(0.0295, 0.045),
      new THREE.Vector2(0.0335, 0.105),
      new THREE.Vector2(0.037, 0.16),
    ];
    const forearmGeo = new THREE.LatheGeometry(forearmPts, 20);
    forearmGeo.rotateX(Math.PI * 0.5);
    const forearmMesh = new THREE.Mesh(forearmGeo, isLeatherGlove ? leatherMat : skinBaseMat);
    forearmMesh.scale.set(1.12, 0.78, 1.0);
    forearmMesh.position.set(0, -0.004, 0.046);
    hand.add(forearmMesh);

    const sleevePts = [
      new THREE.Vector2(0.036, 0.0),
      new THREE.Vector2(0.042, 0.04),
      new THREE.Vector2(0.047, 0.11),
      new THREE.Vector2(0.052, 0.19),
    ];
    const sleeveGeo = new THREE.LatheGeometry(sleevePts, 20);
    sleeveGeo.rotateX(Math.PI * 0.5);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeveMesh.scale.set(1.08, 0.8, 1.0);
    sleeveMesh.position.set(0, -0.005, 0.135);
    hand.add(sleeveMesh);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 10, 24), cuffMat);
    cuff.scale.set(1.1, 0.8, 1.0);
    cuff.position.set(0, -0.004, 0.132);
    hand.add(cuff);
  }

  // Smooth anatomical wrist taper blending cleanly into the palm heel
  const wristPts = [
    new THREE.Vector2(0.025, 0.0),
    new THREE.Vector2(0.028, 0.024),
    new THREE.Vector2(0.0315, 0.052),
  ];
  const wristGeo = new THREE.LatheGeometry(wristPts, 20);
  wristGeo.rotateX(Math.PI * 0.5);
  const wristMesh = new THREE.Mesh(wristGeo, fleshMat);
  wristMesh.scale.set(1.16, 0.72, 1.0);
  wristMesh.position.set(0, -0.003, 0.028);
  hand.add(wristMesh);

  // Subtle rounded wrist-bone bump (ulnar styloid on pinky side)
  const ulnarBump = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), fleshMat);
  ulnarBump.scale.set(1.0, 0.72, 1.25);
  ulnarBump.position.set(s * 0.027, 0.005, 0.052);
  hand.add(ulnarBump);

  // 2. Sculpted organic human palm (broad arched knuckles tapering softly to wrist)
  const palmShape = new THREE.Shape();
  if (side === 'right') {
    palmShape.moveTo(-0.025, 0.038);
    palmShape.bezierCurveTo(-0.037, 0.022, -0.038, -0.01, -0.034, -0.03);
    palmShape.bezierCurveTo(-0.031, -0.044, -0.016, -0.048, -0.003, -0.049);
    palmShape.bezierCurveTo(0.014, -0.05, 0.031, -0.045, 0.037, -0.031);
    palmShape.bezierCurveTo(0.043, -0.014, 0.042, 0.01, 0.031, 0.031);
    palmShape.bezierCurveTo(0.025, 0.038, 0.012, 0.041, 0, 0.041);
    palmShape.bezierCurveTo(-0.011, 0.041, -0.02, 0.04, -0.025, 0.038);
  } else {
    palmShape.moveTo(0.025, 0.038);
    palmShape.bezierCurveTo(0.037, 0.022, 0.038, -0.01, 0.034, -0.03);
    palmShape.bezierCurveTo(0.031, -0.044, 0.016, -0.048, 0.003, -0.049);
    palmShape.bezierCurveTo(-0.014, -0.05, -0.031, -0.045, -0.037, -0.031);
    palmShape.bezierCurveTo(-0.043, -0.014, -0.042, 0.01, -0.031, 0.031);
    palmShape.bezierCurveTo(-0.025, 0.038, -0.012, 0.041, 0, 0.041);
    palmShape.bezierCurveTo(0.011, 0.041, 0.02, 0.04, 0.025, 0.038);
  }

  const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.0095,
    bevelSize: 0.0045,
    bevelSegments: 6,
    curveSegments: 20,
  });
  palmGeo.rotateX(Math.PI * 0.5);
  const palmMesh = new THREE.Mesh(palmGeo, innerMat);
  palmMesh.position.set(0, 0.006, 0.003);
  hand.add(palmMesh);

  // Smooth fleshy palm pads (thenar thumb muscle + hypothenar pinky heel + soft knuckle cushion)
  const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.023, 16, 14), innerMat);
  thenarPad.scale.set(0.95, 0.58, 1.38);
  thenarPad.position.set(-s * 0.023, -0.006, 0.016);
  thenarPad.rotation.y = s * -0.32;

  const hypoPad = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), innerMat);
  hypoPad.scale.set(0.84, 0.52, 1.44);
  hypoPad.position.set(s * 0.023, -0.006, 0.01);

  const dorsalArch = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), fleshMat);
  dorsalArch.scale.set(1.04, 0.36, 1.15);
  dorsalArch.position.set(0, 0.0085, 0.002);

  // Soft palm skin web bridging between fingers
  const webBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.048, 8, 12), shadeMat);
  webBridge.rotation.z = Math.PI * 0.5;
  webBridge.scale.set(1.0, 1.0, 0.85);
  webBridge.position.set(0, 0.001, -0.039);
  hand.add(thenarPad, hypoPad, dorsalArch, webBridge);

  // Gold subtle ring band on ring finger if gold tier
  const hasGoldRing = equippedSuitTier === 'gold' && !isLeatherGlove;

  // 3. Four Anatomically Sculpted Human Fingers (index, middle, ring, pinky)
  // Minimal inward convergence (zero stiff plank/blade splay)
  const fingerSpecs = pose === 'watch' || pose === 'open'
    ? [
        { x: -s * 0.025, z: -0.041, l1: 0.036, l2: 0.025, l3: 0.019, rBase: 0.0086, splay: s * 0.014, curlOff: 0.0 },
        { x: -s * 0.0075, z: -0.046, l1: 0.040, l2: 0.028, l3: 0.021, rBase: 0.0090, splay: s * 0.004, curlOff: 0.09 },
        { x: s * 0.0105, z: -0.044, l1: 0.037, l2: 0.026, l3: 0.020, rBase: 0.0085, splay: -s * 0.016, curlOff: 0.18 },
        { x: s * 0.026, z: -0.037, l1: 0.029, l2: 0.021, l3: 0.016, rBase: 0.0073, splay: -s * 0.04, curlOff: 0.27 },
      ]
    : [
        { x: -s * 0.026, z: -0.041, l1: 0.036, l2: 0.025, l3: 0.019, rBase: 0.0086, splay: s * 0.02, curlOff: 0.0 },
        { x: -s * 0.008, z: -0.046, l1: 0.040, l2: 0.028, l3: 0.021, rBase: 0.0090, splay: s * 0.005, curlOff: 0.05 },
        { x: s * 0.0105, z: -0.044, l1: 0.037, l2: 0.026, l3: 0.020, rBase: 0.0085, splay: -s * 0.015, curlOff: 0.1 },
        { x: s * 0.027, z: -0.037, l1: 0.029, l2: 0.021, l3: 0.016, rBase: 0.0073, splay: -s * 0.04, curlOff: 0.15 },
      ];

  // Natural relaxed cupped curl (~28–42° staggered cascade) for 'watch'/'open'; firm wrap for 'grip'
  const pCurl = pose === 'grip' ? 1.02 : pose === 'sprint' ? 0.66 : pose === 'watch' ? 0.44 : 0.40;
  const mCurl = pose === 'grip' ? 1.12 : pose === 'sprint' ? 0.76 : pose === 'watch' ? 0.62 : 0.56;
  const dCurl = pose === 'grip' ? 0.78 : pose === 'sprint' ? 0.46 : pose === 'watch' ? 0.42 : 0.36;

  const makeHumanPhalanx = (rBottom: number, rTop: number, length: number, mat: THREE.Material) => {
    const pts = [
      new THREE.Vector2(rBottom * 0.96, 0),
      new THREE.Vector2(rBottom * 1.03, length * 0.16),
      new THREE.Vector2(rBottom * 0.94, length * 0.42),
      new THREE.Vector2((rBottom + rTop) * 0.48, length * 0.68),
      new THREE.Vector2(rTop * 1.02, length * 0.88),
      new THREE.Vector2(rTop * 0.95, length),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.rotateX(-Math.PI * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(0.96, 0.88, 1.0);
    return mesh;
  };

  fingerSpecs.forEach((f, idx) => {
    // Soft anatomical knuckle mound (smooth blended dome)
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(f.rBase * 1.16, 14, 12), fleshMat);
    knuckle.scale.set(1.04, 0.82, 1.12);
    knuckle.position.set(f.x, 0.0085, f.z + 0.007);
    hand.add(knuckle);

    // Subtle organic extensor tendon on back of hand
    if (!isLeatherGlove) {
      const tendon = new THREE.Mesh(new THREE.CapsuleGeometry(0.0024, 0.036, 5, 8), shadeMat);
      tendon.rotation.x = Math.PI * 0.5;
      tendon.position.set(f.x * 0.84, 0.0155, -0.008);
      hand.add(tendon);
    }

    const root = new THREE.Group();
    root.position.set(f.x, 0.0055, f.z + 0.004);
    root.rotation.x = -(pCurl + f.curlOff);
    root.rotation.y = f.splay;

    const r1 = f.rBase;
    const r2 = f.rBase * 0.88;
    const r3 = f.rBase * 0.76;
    const rTip = f.rBase * 0.64;

    const seg1 = makeHumanPhalanx(r1, r2, f.l1, fleshMat);
    root.add(seg1);

    // Optional subtle gold ring on ring finger
    if (hasGoldRing && idx === 2 && side === 'left') {
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.92, roughness: 0.2 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r1 * 0.94, 0.0018, 8, 18), ringMat);
      ring.position.z = -f.l1 * 0.42;
      root.add(ring);
    }

    // PIP joint (middle phalanx)
    const midJoint = new THREE.Group();
    midJoint.position.z = -f.l1 + 0.003;
    midJoint.rotation.x = -(mCurl + f.curlOff * 0.4);
    const pipBlend = new THREE.Mesh(new THREE.SphereGeometry(r2 * 0.98, 12, 10), fleshMat);
    pipBlend.scale.set(0.96, 0.88, 1.04);
    const seg2 = makeHumanPhalanx(r2, r3, f.l2, fleshMat);
    midJoint.add(pipBlend, seg2);

    // DIP joint (distal phalanx + soft fleshy fingertip + subtle rounded fingernail)
    const distJoint = new THREE.Group();
    distJoint.position.z = -f.l2 + 0.0025;
    distJoint.rotation.x = -dCurl;
    const dipBlend = new THREE.Mesh(new THREE.SphereGeometry(r3 * 0.95, 12, 10), fleshMat);
    dipBlend.scale.set(0.96, 0.86, 1.04);
    const seg3 = makeHumanPhalanx(r3, rTip, f.l3, fleshMat);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(rTip * 0.98, 14, 12), fleshMat);
    tip.scale.set(0.94, 0.82, 1.24);
    tip.position.set(0, -0.0006, -f.l3);
    distJoint.add(dipBlend, seg3, tip);

    if (!isLeatherGlove) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(rTip * 0.72, 12, 10), nailMat);
      nail.scale.set(0.86, 0.22, 1.32);
      nail.position.set(0, rTip * 0.58, -f.l3 * 0.74);
      distJoint.add(nail);
    }

    midJoint.add(distJoint);
    root.add(midJoint);
    hand.add(root);
  });

  // 4. Anatomically Opposable Human Thumb (tucked softly inward when relaxed/watch, wrapped firmly on grip)
  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(-s * 0.034, -0.008, 0.008);
  thumbRoot.rotation.set(
    pose === 'grip' ? -0.58 : pose === 'sprint' ? -0.34 : pose === 'watch' ? -0.36 : -0.30,
    s * (pose === 'grip' ? 0.68 : pose === 'sprint' ? 0.38 : pose === 'watch' ? 0.34 : 0.36),
    s * (pose === 'grip' ? 0.56 : 0.32)
  );

  const tMeta = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 12, 10), fleshMat);
  tMeta.scale.set(1.0, 0.85, 1.25);
  const tSeg1 = makeHumanPhalanx(0.0114, 0.0098, 0.034, fleshMat);
  thumbRoot.add(tMeta, tSeg1);

  const tJoint = new THREE.Group();
  tJoint.position.z = -0.031;
  tJoint.rotation.x = pose === 'grip' ? -0.68 : pose === 'sprint' ? -0.38 : pose === 'watch' ? -0.36 : -0.30;
  const tBlend = new THREE.Mesh(new THREE.SphereGeometry(0.0096, 12, 10), fleshMat);
  const tSeg2 = makeHumanPhalanx(0.0098, 0.0084, 0.026, fleshMat);
  const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.0084, 14, 12), fleshMat);
  tTip.scale.set(0.95, 0.78, 1.22);
  tTip.position.set(0, -0.0006, -0.026);
  tJoint.add(tBlend, tSeg2, tTip);

  if (!isLeatherGlove) {
    const tNail = new THREE.Mesh(new THREE.SphereGeometry(0.0066, 12, 10), nailMat);
    tNail.scale.set(0.9, 0.22, 1.25);
    tNail.position.set(0, 0.0056, -0.02);
    tJoint.add(tNail);
  }

  thumbRoot.add(tJoint);
  hand.add(thumbRoot);

  // Clean invisible wrist-watch mount anchor on left wrist (smartwatch-phone attaches cleanly here!)
  if (side === 'left') {
    const watchAnchor = new THREE.Object3D();
    watchAnchor.name = 'watchAnchor';
    watchAnchor.position.set(0, 0.02, 0.068);
    hand.add(watchAnchor);
  }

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
  } else if (id === 'fpvDrone') {
    // Compact quad-rotor FPV Mini-Drone hardware preview
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.22), housingMat);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), glowMat);
    lens.position.set(0, -0.005, -0.115);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.04), glowMat);
    topLed.position.set(0, 0.038, 0);
    grp.add(body, lens, topLed);
    const armGeo = new THREE.BoxGeometry(0.32, 0.02, 0.024);
    const arm1 = new THREE.Mesh(armGeo, trimMat);
    arm1.rotation.y = Math.PI * 0.25;
    const arm2 = new THREE.Mesh(armGeo, trimMat);
    arm2.rotation.y = -Math.PI * 0.25;
    grp.add(arm1, arm2);
    const ringGeo = new THREE.TorusGeometry(0.062, 0.009, 6, 16);
    for (const [rx, rz] of [
      [-0.125, -0.125],
      [0.125, -0.125],
      [-0.125, 0.125],
      [0.125, 0.125],
    ]) {
      const r = new THREE.Mesh(ringGeo, glowMat);
      r.rotation.x = Math.PI * 0.5;
      r.position.set(rx, 0.018, rz);
      grp.add(r);
    }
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
