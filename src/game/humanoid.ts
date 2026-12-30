import * as THREE from 'three';

export type HumanoidPreset = 'vex' | 'officer' | 'civilian';

export interface HumanoidRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  walkPhase: number;
  baseTorsoY: number;
}

export interface HumanoidOptions {
  preset: HumanoidPreset;
  seated?: boolean;
  scale?: number;
  /** Optional visor tint for border officers (e.g., cyan vs amber) */
  visorColor?: number;
  /** Optional face direction: default forward is -Z (matches vehicles/player) */
  facePositiveZ?: boolean;
}

/**
 * Shared articulated humanoid character builder.
 * - Realistic standing total height: ~1.77m at scale 1.0 (1.75m–1.80m target).
 * - Slim athletic torso/shoulders (zero bulky box/backpack slabs).
 * - Sculpted oval cranium + tapered jaw, ears, sclera/iris eyes, eyebrows,
 *   nose bridge, subtle mouth line, and fitted layered hair.
 * - Forward faces -Z by default; pass `facePositiveZ: true` to flip.
 */
export function buildSculptedHumanoid(opts: HumanoidOptions): HumanoidRig {
  const { preset, seated = false, scale = 1.0, visorColor, facePositiveZ = false } = opts;

  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  if (facePositiveZ) bodyRoot.rotation.y = Math.PI;
  bodyRoot.scale.setScalar(scale);
  group.add(bodyRoot);

  // Palette per preset
  const skinHex = preset === 'vex' ? 0xd2a482 : preset === 'officer' ? 0xc29778 : 0xcea383;
  const jacketHex =
    preset === 'vex'
      ? 0x4b5346 // Weathered slate-olive tactical desert jacket
      : preset === 'officer'
        ? 0x1e293b // Dark border enforcement armor
        : 0x3f4c5e;
  const innerHex = preset === 'vex' ? 0x20242a : 0x0f172a;
  const pantsHex = preset === 'vex' ? 0x1e232a : 0x171d26;
  const bootHex = 0x11151b;
  const strapHex = preset === 'vex' ? 0xd97706 : 0x475569; // Subtle amber leather/webbing strap
  const hairHex = preset === 'vex' ? 0x181512 : 0x1e1a18;
  const glowHex = visorColor ?? (preset === 'vex' ? 0x22d3ee : 0x38bdf8);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.65, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.74, metalness: 0.10 });
  const innerMat = new THREE.MeshStandardMaterial({ color: innerHex, roughness: 0.80, metalness: 0.10 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.80, metalness: 0.06 });
  const bootMat = new THREE.MeshStandardMaterial({ color: bootHex, roughness: 0.56, metalness: 0.20 });
  const strapMat = new THREE.MeshStandardMaterial({ color: strapHex, roughness: 0.62, metalness: 0.18 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.86, metalness: 0.04 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.72 });
  const glowMat = new THREE.MeshBasicMaterial({ color: glowHex, toneMapped: false });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.45, metalness: 0.0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.05 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7a4e40, roughness: 0.75, metalness: 0.0 });

  // Hip height: seated drops directly into vehicle cushion; standing feet rest cleanly at y = 0
  // Standing top-of-head = 0.88 + 0.11 + 0.52 + 0.26 = 1.77m
  const hipY = seated ? 0.06 : 0.88;

  // Slim contoured pelvis / hips
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.126, 0.14, 12), pantsMat);
  pelvis.scale.set(1.06, 1.0, 0.70);
  pelvis.position.set(0, hipY + 0.02, 0);
  bodyRoot.add(pelvis);

  // Slim utility belt + buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.136, 0.045, 12), bootMat);
  belt.scale.set(1.06, 1.0, 0.72);
  belt.position.set(0, hipY + 0.075, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.02), preset === 'vex' ? strapMat : metalMat);
  buckle.position.set(0, hipY + 0.075, -0.102);
  bodyRoot.add(belt, buckle);

  // Articulated legs (thigh + knee + shin + streamlined cargo boot)
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, hipY, 0);
    const shin = new THREE.Group();

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 5, 10), pantsMat);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), innerMat);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.27, 5, 10), pantsMat);
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.12, 10), bootMat);
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.068, 0.20), bootMat);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), bootMat);
    bootToe.scale.set(1.0, 0.65, 1.1);

    if (seated) {
      // Bent seated thigh going forward (-Z), lower leg tucked cleanly down into footwell
      thigh.rotation.x = Math.PI * 0.48;
      thigh.position.set(0, -0.02, -0.17);
      knee.position.set(0, -0.04, -0.33);
      shin.position.set(0, -0.04, -0.33);
      calf.position.set(0, -0.17, 0.02);
      bootShaft.position.set(0, -0.31, 0.02);
      bootFoot.position.set(0, -0.365, -0.03);
      bootToe.position.set(0, -0.375, -0.12);
    } else {
      thigh.position.set(0, -0.19, 0);
      knee.position.set(0, -0.39, -0.01);
      shin.position.set(0, -0.39, 0);
      calf.position.set(0, -0.20, 0.01);
      bootShaft.position.set(0, -0.39, 0.01);
      bootFoot.position.set(0, -0.445, -0.04);
      bootToe.position.set(0, -0.455, -0.13);
    }

    shin.add(calf, bootShaft, bootFoot, bootToe);
    leg.add(thigh, knee, shin);
    return { leg, shin };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyRoot.add(leftLeg.leg, rightLeg.leg);

  // Slim athletic torso / tactical jacket (never boxy!)
  const baseTorsoY = hipY + 0.11;
  const torso = new THREE.Group();
  torso.position.set(0, baseTorsoY, 0);

  const chestMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.128, 0.44, 14), jacketMat);
  chestMesh.scale.set(1.08, 1.0, 0.64);
  chestMesh.position.set(0, 0.24, 0);
  torso.add(chestMesh);

  // Smooth natural shoulder slope (not wide square shoulders)
  const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.23, 5, 12), jacketMat);
  yoke.rotation.z = Math.PI * 0.5;
  yoke.scale.set(0.84, 1.0, 0.86);
  yoke.position.set(0, 0.44, 0);
  torso.add(yoke);

  if (preset === 'vex') {
    // Fitted high tactical collar wrapping neatly around neck
    const collarMat = jacketMat.clone();
    collarMat.side = THREE.DoubleSide;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.102, 0.085, 12, 1, true), collarMat);
    collar.position.set(0, 0.50, 0.004);
    torso.add(collar);

    // Inner dark shirt placket along front chest
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.34, 0.018), innerMat);
    shirtFront.position.set(0, 0.29, -0.105);
    torso.add(shirtFront);

    // Slim contoured diagonal amber webbing strap (NO thick box slab protruding off back/shoulder!)
    const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.012), strapMat);
    frontStrap.position.set(0.01, 0.27, -0.112);
    frontStrap.rotation.z = -0.46;
    const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.012), strapMat);
    backStrap.position.set(0.01, 0.27, 0.106);
    backStrap.rotation.z = -0.46;
    const shoulderBridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.175), strapMat);
    shoulderBridge.position.set(0.115, 0.468, -0.004);
    shoulderBridge.rotation.z = -0.18;
    const strapBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.038, 0.02), metalMat);
    strapBuckle.position.set(-0.028, 0.31, -0.12);
    const pip = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.016, 0.012),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false })
    );
    pip.position.set(0.08, 0.37, -0.118);
    // Cropped fitted hem
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.132, 0.036, 14), innerMat);
    hem.scale.set(1.08, 1.0, 0.66);
    hem.position.set(0, 0.03, 0);
    torso.add(frontStrap, backStrap, shoulderBridge, strapBuckle, pip, hem);
  } else if (preset === 'officer') {
    // Sleek contoured ballistic vest + compact badge & radio
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.145, 0.31, 12), innerMat);
    vest.scale.set(1.04, 1.0, 0.68);
    vest.position.set(0, 0.28, -0.006);
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.022), metalMat);
    chestPlate.position.set(0, 0.33, -0.116);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.014), glowMat);
    badge.position.set(-0.072, 0.365, -0.13);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.082, 0.026), bootMat);
    radio.position.set(0.11, 0.40, -0.095);
    const padGeo = new THREE.SphereGeometry(0.068, 10, 8);
    const padL = new THREE.Mesh(padGeo, innerMat);
    padL.scale.set(0.95, 0.56, 1.05);
    padL.position.set(-0.20, 0.445, 0);
    const padR = padL.clone();
    padR.position.x = 0.20;
    torso.add(vest, chestPlate, badge, radio, padL, padR);
  }
  bodyRoot.add(torso);

  // Slim sculpted articulated arms (upper arm + elbow + forearm + hand)
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.205, 0.42, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.21, 4, 10), jacketMat);
    upper.position.set(0, -0.13, 0);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), innerMat);
    elbow.position.set(0, -0.255, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.255, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.19, 4, 10), jacketMat);
    lower.position.set(0, -0.125, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.036, 0.038, 8), innerMat);
    cuff.position.set(0, -0.22, 0);
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 8, 8),
      preset === 'officer' ? bootMat : skinMat
    );
    hand.scale.set(0.84, 1.12, 0.68);
    hand.position.set(0, -0.27, -0.004);
    forearm.add(lower, cuff, hand);
    arm.add(upper, elbow, forearm);

    if (seated) {
      arm.rotation.set(0.72, side * 0.14, side * -0.12);
      forearm.rotation.set(0.72, side * -0.24, 0);
    } else {
      arm.rotation.z = side * -0.07;
      forearm.rotation.x = 0.16;
    }

    torso.add(arm);
    return { arm, forearm };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Sculpted neck + tapered oval head + subtle ears + crisp facial features
  const head = new THREE.Group();
  head.position.set(0, 0.52, -0.01);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.058, 0.105, 12), skinMat);
  neck.position.set(0, 0.025, 0.008);
  head.add(neck);

  // Smooth oval cranium + tapered jaw/chin (natural human proportions)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 16), skinMat);
  cranium.scale.set(0.89, 1.04, 0.96);
  cranium.position.set(0, 0.152, 0);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), skinMat);
  jaw.scale.set(0.86, 1.04, 0.92);
  jaw.position.set(0, 0.095, -0.016);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
  chin.scale.set(1.1, 0.72, 0.92);
  chin.position.set(0, 0.048, -0.055);
  // Subtle left & right ears
  const earGeo = new THREE.SphereGeometry(0.024, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.45, 1.2, 0.78);
  earL.position.set(-0.092, 0.132, 0.004);
  const earR = earL.clone();
  earR.position.x = 0.092;
  head.add(cranium, jaw, chin, earL, earR);

  if (preset === 'officer') {
    // Sleek tactical riot helmet with glowing visor slit
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
      innerMat
    );
    helmet.scale.set(0.94, 1.02, 1.0);
    helmet.position.set(0, 0.158, 0.006);
    const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.056, 0.09), innerMat);
    chinGuard.position.set(0, 0.086, -0.068);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.046, 0.07), glowMat);
    visor.position.set(0, 0.148, -0.088);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.194, 0.018, 0.05), metalMat);
    brim.position.set(0, 0.182, -0.105);
    head.add(helmet, chinGuard, visor, brim);
  } else {
    // Crisp sculpted nose bridge, understated mouth, eyebrows, and eyes (sclera + dark iris)
    const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.046, 6), skinMat);
    noseBridge.scale.set(0.85, 1.0, 0.85);
    noseBridge.rotation.x = -Math.PI * 0.42;
    noseBridge.position.set(0, 0.122, -0.098);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.007, 0.010), mouthMat);
    mouth.position.set(0, 0.082, -0.084);
    head.add(noseBridge, mouth);

    // Eyes & eyebrows (facing -Z: left eye is -X, right eye is +X)
    const addNaturalEye = (ex: number, tilt: number) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 10, 8), scleraMat);
      sclera.scale.set(1.18, 0.68, 0.45);
      sclera.position.set(ex, 0.146, -0.091);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 8, 8), irisMat);
      iris.scale.set(1.0, 1.0, 0.45);
      iris.position.set(ex, 0.146, -0.096);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairMat);
      brow.position.set(ex, 0.168, -0.090);
      brow.rotation.z = tilt;
      head.add(sclera, iris, brow);
    };

    if (preset === 'vex') {
      // Natural right eye (+X) + subtle brow on both sides
      addNaturalEye(0.038, 0.07);
      const browL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairMat);
      browL.position.set(-0.038, 0.168, -0.090);
      browL.rotation.z = -0.08;
      // Compact glowing cyan cybernetic lens/visor over Vex's LEFT eye (-X)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.022), metalMat);
      frame.position.set(-0.039, 0.146, -0.092);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.016, 0.014), glowMat);
      lens.position.set(-0.039, 0.146, -0.100);
      const templeBand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.098), metalMat);
      templeBand.position.set(-0.088, 0.149, -0.044);
      head.add(browL, frame, lens, templeBand);
    } else {
      addNaturalEye(-0.038, -0.06);
      addNaturalEye(0.038, 0.06);
    }

    // Fitted layered sculpted hair cap (no boxy slab hair!)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.111, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairCap.scale.set(0.92, 1.04, 1.00);
    hairCap.position.set(0, 0.164, 0.008);
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), hairMat);
    hairCrown.scale.set(1.02, 0.52, 1.18);
    hairCrown.position.set(0.008, 0.242, -0.012);
    hairCrown.rotation.x = 0.18;
    const hairNape = new THREE.Mesh(new THREE.SphereGeometry(0.090, 12, 10), hairMat);
    hairNape.scale.set(0.92, 0.88, 0.62);
    hairNape.position.set(0, 0.132, 0.064);
    const sideBurnL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), hairMat);
    sideBurnL.scale.set(0.45, 1.65, 0.85);
    sideBurnL.position.set(-0.088, 0.146, -0.012);
    const sideBurnR = sideBurnL.clone();
    sideBurnR.position.x = 0.088;
    head.add(hairCap, hairCrown, hairNape, sideBurnL, sideBurnR);
  }

  torso.add(head);

  return {
    group,
    torso,
    head,
    armL: leftArm.arm,
    armR: rightArm.arm,
    forearmL: leftArm.forearm,
    forearmR: rightArm.forearm,
    legL: leftLeg.leg,
    legR: rightLeg.leg,
    shinL: leftLeg.shin,
    shinR: rightLeg.shin,
    walkPhase: 0,
    baseTorsoY,
  };
}

/**
 * Smooth idle breathing + optional articulated walk swing animation.
 */
export function animateHumanoid(
  rig: HumanoidRig,
  dt: number,
  elapsed: number,
  walkSpeed = 0,
  seated = false
): void {
  const breath = Math.sin(elapsed * 2.1) * 0.006;
  rig.torso.position.y = rig.baseTorsoY + breath;

  if (seated) {
    rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.08;
    rig.head.rotation.x = Math.sin(elapsed * 1.4) * 0.022;
    return;
  }

  if (walkSpeed > 0.12) {
    rig.walkPhase += dt * walkSpeed * 3.1;
    const s = Math.sin(rig.walkPhase);
    const c = Math.cos(rig.walkPhase);
    const amp = THREE.MathUtils.clamp(walkSpeed / 2.2, 0.25, 1.0);

    rig.legL.rotation.x = s * 0.52 * amp;
    rig.legR.rotation.x = -s * 0.52 * amp;
    rig.shinL.rotation.x = -Math.max(0, -c) * 0.42 * amp;
    rig.shinR.rotation.x = -Math.max(0, c) * 0.42 * amp;

    rig.armL.rotation.x = -s * 0.42 * amp;
    rig.armR.rotation.x = s * 0.42 * amp;
    rig.forearmL.rotation.x = 0.24 + Math.max(0, s) * 0.22 * amp;
    rig.forearmR.rotation.x = 0.24 + Math.max(0, -s) * 0.22 * amp;

    rig.torso.position.y = rig.baseTorsoY + Math.abs(c) * 0.032 * amp;
    rig.torso.rotation.y = s * 0.07 * amp;
  } else {
    rig.legL.rotation.x = THREE.MathUtils.damp(rig.legL.rotation.x, 0, 8, dt);
    rig.legR.rotation.x = THREE.MathUtils.damp(rig.legR.rotation.x, 0, 8, dt);
    rig.shinL.rotation.x = THREE.MathUtils.damp(rig.shinL.rotation.x, 0, 8, dt);
    rig.shinR.rotation.x = THREE.MathUtils.damp(rig.shinR.rotation.x, 0, 8, dt);
    rig.armL.rotation.x = THREE.MathUtils.damp(rig.armL.rotation.x, Math.sin(elapsed * 1.4) * 0.035, 6, dt);
    rig.armR.rotation.x = THREE.MathUtils.damp(rig.armR.rotation.x, -Math.sin(elapsed * 1.4) * 0.035, 6, dt);
    rig.forearmL.rotation.x = THREE.MathUtils.damp(rig.forearmL.rotation.x, 0.22, 6, dt);
    rig.forearmR.rotation.x = THREE.MathUtils.damp(rig.forearmR.rotation.x, 0.22, 6, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, 0, 6, dt);
    rig.head.rotation.y = Math.sin(elapsed * 0.75) * 0.14;
  }
}
