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
 * Builds an articulated, sculpted humanoid character (no box-body + round-head primitives).
 * Forward faces -Z by default; pass `facePositiveZ: true` to flip.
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
  const innerHex = preset === 'vex' ? 0x26292e : 0x0f172a;
  const pantsHex = preset === 'vex' ? 0x20252c : 0x171d26;
  const bootHex = 0x11151b;
  const strapHex = preset === 'vex' ? 0xf59e0b : 0x475569; // Vex signature amber chest strap
  const hairHex = preset === 'vex' ? 0x181512 : 0x1e1a18;
  const glowHex = visorColor ?? (preset === 'vex' ? 0x22d3ee : 0x38bdf8);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.65, metalness: 0.04 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.72, metalness: 0.14 });
  const innerMat = new THREE.MeshStandardMaterial({ color: innerHex, roughness: 0.8, metalness: 0.12 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.78, metalness: 0.08 });
  const bootMat = new THREE.MeshStandardMaterial({ color: bootHex, roughness: 0.55, metalness: 0.25 });
  const strapMat = new THREE.MeshStandardMaterial({ color: strapHex, roughness: 0.48, metalness: 0.28 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.75 });
  const glowMat = new THREE.MeshBasicMaterial({ color: glowHex, toneMapped: false });

  // Hip height: seated sits cleanly inside a vehicle tub, standing feet rest at y = 0
  const hipY = seated ? 0.12 : 0.92;

  // Pelvis / hips (tapered rounded form, NOT a slab!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.15, 10), pantsMat);
  pelvis.scale.set(1.12, 1.0, 0.76);
  pelvis.position.set(0, hipY + 0.02, 0);
  bodyRoot.add(pelvis);

  // Utility belt + buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.16, 0.055, 12), bootMat);
  belt.scale.set(1.12, 1.0, 0.78);
  belt.position.set(0, hipY + 0.085, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), preset === 'vex' ? strapMat : metalMat);
  buckle.position.set(0, hipY + 0.085, -0.125);
  bodyRoot.add(belt, buckle);

  // Articulated legs (thigh + knee + shin + heavy cargo boot)
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.105, hipY, 0);
    const shin = new THREE.Group();

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.28, 5, 10), pantsMat);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), innerMat);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.29, 5, 10), pantsMat);
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.13, 10), bootMat);
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.075, 0.22), bootMat);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), bootMat);
    bootToe.scale.set(1.0, 0.65, 1.1);

    if (seated) {
      // Bent seated thigh going forward (-Z), lower leg tucked down
      thigh.rotation.x = Math.PI * 0.48;
      thigh.position.set(0, -0.02, -0.18);
      knee.position.set(0, -0.04, -0.35);
      shin.position.set(0, -0.04, -0.35);
      calf.position.set(0, -0.18, 0.02);
      bootShaft.position.set(0, -0.33, 0.02);
      bootFoot.position.set(0, -0.39, -0.03);
      bootToe.position.set(0, -0.40, -0.13);
    } else {
      thigh.position.set(0, -0.20, 0);
      knee.position.set(0, -0.41, -0.01);
      shin.position.set(0, -0.41, 0);
      calf.position.set(0, -0.21, 0.01);
      bootShaft.position.set(0, -0.41, 0.01);
      bootFoot.position.set(0, -0.47, -0.045);
      bootToe.position.set(0, -0.48, -0.145);
    }

    shin.add(calf, bootShaft, bootFoot, bootToe);
    leg.add(thigh, knee, shin);
    return { leg, shin };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyRoot.add(leftLeg.leg, rightLeg.leg);

  // Tapered athletic torso / tactical jacket
  const baseTorsoY = hipY + 0.11;
  const torso = new THREE.Group();
  torso.position.set(0, baseTorsoY, 0);

  // Lower torso (tapered waist up to broad chest)
  const chestMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.15, 0.46, 12), jacketMat);
  chestMesh.scale.set(1.12, 1.0, 0.72);
  chestMesh.position.set(0, 0.25, 0);
  torso.add(chestMesh);

  // Rounded shoulder yoke
  const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 5, 10), jacketMat);
  yoke.rotation.z = Math.PI * 0.5;
  yoke.scale.set(0.86, 1.0, 0.92);
  yoke.position.set(0, 0.46, 0);
  torso.add(yoke);

  if (preset === 'vex') {
    // High cropped tactical jacket collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.125, 0.11, 10, 1, true), jacketMat);
    collar.position.set(0, 0.525, 0.005);
    collar.material = jacketMat.clone();
    (collar.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    torso.add(collar);

    // Inner dark shirt V-opening
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.04), innerMat);
    shirtFront.position.set(0, 0.31, -0.13);
    torso.add(shirtFront);

    // Signature amber diagonal chest/shoulder strap + metal buckle
    const diagStrap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.54, 0.28), strapMat);
    diagStrap.position.set(0.01, 0.29, -0.005);
    diagStrap.rotation.z = -0.44;
    const strapBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.055, 0.04), metalMat);
    strapBuckle.position.set(-0.04, 0.32, -0.145);
    // Small glowing amber chest transceiver pip
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false }));
    pip.position.set(0.10, 0.39, -0.145);
    // Cropped jacket hem
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.156, 0.045, 12), innerMat);
    hem.scale.set(1.12, 1.0, 0.74);
    hem.position.set(0, 0.04, 0);
    torso.add(diagStrap, strapBuckle, pip, hem);
  } else if (preset === 'officer') {
    // Armored ballistic chest plate + shoulder pads + glowing badge
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.23), innerMat);
    vest.position.set(0, 0.30, -0.015);
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.05), metalMat);
    chestPlate.position.set(0, 0.35, -0.135);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.032, 0.02), glowMat);
    badge.position.set(-0.09, 0.39, -0.162);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.10, 0.04), bootMat);
    radio.position.set(0.14, 0.43, -0.11);
    const padGeo = new THREE.SphereGeometry(0.095, 10, 8);
    const padL = new THREE.Mesh(padGeo, innerMat);
    padL.scale.set(1.0, 0.65, 1.1);
    padL.position.set(-0.24, 0.47, 0);
    const padR = padL.clone();
    padR.position.x = 0.24;
    torso.add(vest, chestPlate, badge, radio, padL, padR);
  }
  bodyRoot.add(torso);

  // Sculpted articulated arms (upper arm + elbow + forearm + hand)
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.245, 0.44, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 4, 8), jacketMat);
    upper.position.set(0, -0.14, 0);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), innerMat);
    elbow.position.set(0, -0.27, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.27, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.20, 4, 8), jacketMat);
    lower.position.set(0, -0.13, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.045, 8), innerMat);
    cuff.position.set(0, -0.23, 0);
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 8, 8),
      preset === 'officer' ? bootMat : skinMat
    );
    hand.scale.set(0.88, 1.15, 0.72);
    hand.position.set(0, -0.285, -0.005);
    forearm.add(lower, cuff, hand);
    arm.add(upper, elbow, forearm);

    if (seated) {
      // Arms naturally reaching forward toward the steering wheel (-Z)
      arm.rotation.set(0.72, side * 0.14, side * -0.12);
      forearm.rotation.set(0.72, side * -0.24, 0);
    } else {
      arm.rotation.z = side * -0.08;
      forearm.rotation.x = 0.18;
    }

    torso.add(arm);
    return { arm, forearm };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Sculpted neck + jawline head + hair / helmet
  const head = new THREE.Group();
  head.position.set(0, 0.54, -0.01);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 10), skinMat);
  neck.position.set(0, 0.025, 0.01);
  head.add(neck);

  // Cranium + tapered jawline/chin for a human silhouette (not a ball!)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.108, 14, 12), skinMat);
  cranium.scale.set(0.90, 1.02, 0.96);
  cranium.position.set(0, 0.148, 0);
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.058, 0.10, 10), skinMat);
  jaw.scale.set(0.92, 1.0, 0.94);
  jaw.position.set(0, 0.085, -0.016);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.044, 5), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, 0.128, -0.108);
  head.add(cranium, jaw, nose);

  if (preset === 'officer') {
    // Full tactical riot helmet with glowing visor slit
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.134, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), innerMat);
    helmet.position.set(0, 0.165, 0.008);
    const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.065, 0.10), innerMat);
    chinGuard.position.set(0, 0.095, -0.075);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.056, 0.08), glowMat);
    visor.position.set(0, 0.155, -0.095);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.06), metalMat);
    brim.position.set(0, 0.195, -0.115);
    head.add(helmet, chinGuard, visor, brim);
  } else {
    // Sculpted short dark hair cap + swept crown
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.123, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
    hairCap.scale.set(0.94, 1.02, 1.02);
    hairCap.position.set(0, 0.172, 0.015);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.09), hairMat);
    hairBack.position.set(0, 0.135, 0.085);
    const hairFringe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.08), hairMat);
    hairFringe.position.set(0.01, 0.235, -0.065);
    hairFringe.rotation.x = 0.25;
    hairFringe.rotation.z = -0.08;
    head.add(hairCap, hairBack, hairFringe);

    if (preset === 'vex') {
      // VEX's iconic glowing cyan cybernetic lens/visor over his LEFT eye (+X facing -Z? wait: facing -Z, left eye is -X!)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.048, 0.04), metalMat);
      frame.position.set(-0.048, 0.152, -0.105);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.025), glowMat);
      lens.position.set(-0.048, 0.152, -0.12);
      const templeBand = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.13), metalMat);
      templeBand.position.set(-0.108, 0.156, -0.045);
      // Natural right eye
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), hairMat);
      rightEye.position.set(0.045, 0.152, -0.106);
      head.add(frame, lens, templeBand, rightEye);
    }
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
  const breath = Math.sin(elapsed * 2.1) * 0.008;
  rig.torso.position.y = rig.baseTorsoY + breath;

  if (seated) {
    rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.08;
    rig.head.rotation.x = Math.sin(elapsed * 1.4) * 0.025;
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
