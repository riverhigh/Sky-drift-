import * as THREE from 'three';
import type { VehicleId } from './types';

function createTaxiSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(6, 6, 244, 52);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 40px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGrilleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#475569';
  for (let x = 8; x < 248; x += 8) {
    ctx.fillRect(x, 8, 4, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addHoverThrusterRings(
  parent: THREE.Group,
  positions: [number, number, number][],
  radius: number,
  colorHex: number
): void {
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.8,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    toneMapped: false,
  });
  const discMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  positions.forEach(([x, y, z]) => {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.16, radius * 1.05, 0.14, 16),
      housingMat
    );
    housing.position.set(x, y, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 8, 20), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(x, y - 0.075, z);
    const aura = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.45, 18), discMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.set(x, y - 0.11, z);
    parent.add(housing, ring, aura);
  });
}

/**
 * Spins any ducted rotor blades attached to Aero-Taxis or drones.
 */
export function spinVehicleRotors(root: THREE.Object3D, elapsed: number): void {
  const rotors = root.userData.rotors as THREE.Object3D[] | undefined;
  if (!rotors) return;
  for (let i = 0; i < rotors.length; i++) {
    rotors[i].rotation.z = elapsed * (i % 2 === 0 ? 18 : -18);
  }
}

/**
 * Upgraded composite multi-part exterior models for all player vehicles and AI Aero-Taxis:
 * 1) SPECTRE V1 (Tactical Enforcer): Rounded matte-charcoal fuselage, twin split front nose pods,
 *    sloped dark canopy, side skirts, low rooftop lightbar strip, curved rear spoiler wing.
 * 2) PHANTOM-GT (Wedge Speeder): Low angular cyberpunk wedge, sharply raised curving side fenders,
 *    wide recessed louvered intake grille, wraparound glass canopy, twin wide rear thruster shrouds.
 * 3) VIPER-X (Hoverbike): Open-air agile bike with twin outrigger hover pods.
 * 4) AERO-TAXI (Heavy Industrial Drone): Gunmetal chassis + yellow/gold industrial trim, bubble-glass
 *    canopy, twin side-mounted rear ducted rotor turbines with spinning blades, rear stabilizer winglets.
 */
export function buildExteriorVehicleMesh(id: VehicleId, accentHex: number): THREE.Group {
  const group = new THREE.Group();

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1626,
    roughness: 0.08,
    metalness: 0.88,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  if (id === 'viperx') {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x161d2b, roughness: 0.3, metalness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.78 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 3.2), hullMat);
    chassis.position.set(0, 0.88, 0);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 1.1), trimMat);
    nose.position.set(0, 1.04, -1.52);
    nose.rotation.x = 0.26;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.34, 0.08), glassMat);
    visor.position.set(0, 1.38, -1.16);
    visor.rotation.x = -0.52;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), trimMat);
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 1.36, -0.78);
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    seat.position.set(0, 1.22, 0.38);
    group.add(chassis, nose, visor, bar, seat);

    const podGeom = new THREE.CylinderGeometry(0.28, 0.34, 1.72, 12);
    podGeom.rotateX(Math.PI * 0.5);
    const leftPod = new THREE.Mesh(podGeom, hullMat);
    leftPod.position.set(-0.78, 0.72, -0.55);
    const rightPod = new THREE.Mesh(podGeom, hullMat);
    rightPod.position.set(0.78, 0.72, -0.55);
    group.add(leftPod, rightPod);

    const ringGeom = new THREE.TorusGeometry(0.32, 0.045, 8, 18);
    const rl = new THREE.Mesh(ringGeom, glowMat);
    rl.position.set(-0.78, 0.72, -1.38);
    const rr = new THREE.Mesh(ringGeom, glowMat);
    rr.position.set(0.78, 0.72, -1.38);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
    tail.position.set(0, 0.96, 1.62);
    group.add(rl, rr, tail);

    addHoverThrusterRings(
      group,
      [
        [-0.78, 0.44, -0.55],
        [0.78, 0.44, -0.55],
        [0, 0.5, 1.05],
      ],
      0.34,
      accentHex
    );
    return group;
  }

  if (id === 'phantomgt') {
    // ------------------------------------------------------------------
    // PHANTOM-GT: Low Aggressive Cyberpunk Wedge Speeder (IMG_7614)
    // ------------------------------------------------------------------
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x181f2c,
      roughness: 0.24,
      metalness: 0.86,
    });
    const darkPlateMat = new THREE.MeshStandardMaterial({
      color: 0x0e131c,
      roughness: 0.34,
      metalness: 0.78,
    });
    const trimGlowHex = accentHex === 0x38bdf8 ? 0x34d399 : accentHex;
    const glowMat = new THREE.MeshBasicMaterial({ color: trimGlowHex, toneMapped: false });
    const grilleTex = createGrilleTexture();
    const grilleMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.5, metalness: 0.6 });

    // Low wedge central tub
    const core = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 5.15), darkPlateMat);
    core.position.set(0, 0.72, 0.05);
    group.add(core);

    // Tapered sloped front hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.34, 2.35), obsidianMat);
    hood.position.set(0, 0.9, -1.48);
    hood.rotation.x = 0.16;
    group.add(hood);

    // Wide recessed front louvered air-intake grille
    const intake = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.26, 0.18), grilleMat);
    intake.position.set(0, 0.72, -2.54);
    const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.09, 0.28), darkPlateMat);
    intakeLip.position.set(0, 0.56, -2.58);
    group.add(intake, intakeLip);

    // Sharply raised sweeping angular side fenders curving over the front & rear
    const fenderShape = new THREE.Shape();
    fenderShape.moveTo(-2.75, 0.12);
    fenderShape.lineTo(-2.25, 0.56);
    fenderShape.lineTo(-0.95, 0.78);
    fenderShape.lineTo(0.25, 0.62);
    fenderShape.lineTo(1.85, 0.9);
    fenderShape.lineTo(2.75, 0.84);
    fenderShape.lineTo(2.65, 0.18);
    fenderShape.lineTo(1.4, 0.1);
    fenderShape.lineTo(-1.8, 0.08);
    fenderShape.closePath();

    const fenderGeom = new THREE.ExtrudeGeometry(fenderShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    fenderGeom.rotateY(Math.PI * 0.5);

    for (const side of [-1, 1]) {
      const fender = new THREE.Mesh(fenderGeom, obsidianMat);
      fender.position.set(side * 1.18 - 0.22, 0.42, 0);
      group.add(fender);

      // Emerald/cyan glowing fender edge line
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 4.95), glowMat);
      led.position.set(side * 1.44, 0.96, 0.02);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.12), glowMat);
      head.position.set(side * 1.16, 0.72, -2.76);
      group.add(led, head);
    }

    // Sleek low wraparound glass canopy
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.48, 2.35), glassMat);
    canopy.position.set(0, 1.24, -0.05);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.5, 0.85), glassMat);
    windshield.position.set(0, 1.18, -1.24);
    windshield.rotation.x = 0.56;
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.85), obsidianMat);
    roofCap.position.set(0, 1.46, 0.22);
    group.add(canopy, windshield, roofCap);

    // Twin wide rear thruster shrouds & turbine vents
    for (const side of [-1, 1]) {
      const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.54, 1.15), darkPlateMat);
      shroud.position.set(side * 0.74, 0.98, 2.35);
      const vent = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.3, 0.08),
        new THREE.MeshBasicMaterial({ color: trimGlowHex, toneMapped: false })
      );
      vent.position.set(side * 0.74, 0.98, 2.94);
      const tailRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 0.07, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: false })
      );
      tailRed.position.set(side * 0.74, 1.26, 2.92);
      group.add(shroud, vent, tailRed);
    }

    addHoverThrusterRings(
      group,
      [
        [-1.08, 0.42, -1.65],
        [1.08, 0.42, -1.65],
        [-1.08, 0.42, 1.65],
        [1.08, 0.42, 1.65],
      ],
      0.42,
      trimGlowHex
    );
    group.scale.setScalar(1.42);
    return group;
  }

  // ------------------------------------------------------------------
  // SPECTRE V1: Rounded Tactical Enforcer Hovercar (IMG_7615)
  // ------------------------------------------------------------------
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x262f3d,
    roughness: 0.58,
    metalness: 0.42,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    roughness: 0.48,
    metalness: 0.65,
  });
  const cyanLedMat = new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false });
  const redLedMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, toneMapped: false });

  // Rounded central armored fuselage
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.78, 4.4), charcoalMat);
  body.position.set(0, 0.9, 0.05);
  const noseCone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 1.15, 16), charcoalMat);
  noseCone.rotation.x = Math.PI * 0.5;
  noseCone.scale.set(1.35, 1.0, 0.62);
  noseCone.position.set(0, 0.84, -2.08);
  group.add(body, noseCone);

  // Twin split armored front nose pods framing the central nose cone
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 1.95), charcoalMat);
    pod.position.set(side * 0.96, 0.82, -1.35);
    const podTip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.75, 12), armorMat);
    podTip.rotation.x = Math.PI * 0.5;
    podTip.position.set(side * 0.96, 0.76, -2.28);
    // Glowing twin front LED headlight bar
    const headLed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.1), cyanLedMat);
    headLed.position.set(side * 0.96, 0.86, -2.66);
    // Armored side skirts running front-to-back
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 4.2), armorMat);
    skirt.position.set(side * 1.24, 0.56, 0.15);
    // Sculpted rear shoulder haunch
    const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 1.45), charcoalMat);
    haunch.position.set(side * 1.02, 1.08, 1.55);
    group.add(pod, podTip, headLed, skirt, haunch);
  }

  // Sloped dark-tinted wraparound canopy + roof
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.52, 1.95), glassMat);
  canopy.position.set(0, 1.42, -0.2);
  const frontGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.92, 0.72, 14, 1, false, -Math.PI * 0.5, Math.PI), glassMat);
  frontGlass.scale.set(1, 0.72, 1.1);
  frontGlass.position.set(0, 1.28, -1.05);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.65), charcoalMat);
  roof.position.set(0, 1.72, 0.28);
  group.add(canopy, frontGlass, roof);

  // Low tactical rooftop lightbar strip
  const lightBarBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.22), armorMat);
  lightBarBase.position.set(0, 1.82, 0.08);
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.24), cyanLedMat);
  barL.position.set(-0.39, 1.82, 0.08);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.24), redLedMat);
  barR.position.set(0.39, 1.82, 0.08);
  group.add(lightBarBase, barL, barR);

  // Curved rear spoiler wing on twin pylons
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.1, 0.44), armorMat);
  wing.position.set(0, 1.78, 2.15);
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.34), armorMat);
    pylon.position.set(side * 0.98, 1.54, 2.02);
    // Thin red/cyan rear thruster vents
    const thrustRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.08), redLedMat);
    thrustRed.position.set(side * 0.68, 1.06, 2.28);
    const thrustCyan = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.1), cyanLedMat);
    thrustCyan.position.set(side * 0.68, 0.84, 2.28);
    group.add(pylon, thrustRed, thrustCyan);
  }
  group.add(wing);

  addHoverThrusterRings(
    group,
    [
      [-0.95, 0.42, -1.35],
      [0.95, 0.42, -1.35],
      [-0.98, 0.42, 1.45],
      [0.98, 0.42, 1.45],
    ],
    0.4,
    accentHex
  );
  group.scale.setScalar(1.42);
  return group;
}

/**
 * AERO-TAXI / HEAVY INDUSTRIAL DRONE (IMG_7616):
 * Wide gunmetal/dark-grey chassis with bold yellow/gold industrial trim,
 * large rounded bubble-glass panoramic canopy, twin side-mounted rear ducted rotor turbines
 * with spinning inner blades, stubby horizontal stabilizer winglets, and glowing "TAXI" roof sign.
 */
export function buildAeroTaxiMesh(): THREE.Group {
  const taxi = new THREE.Group();
  const rotors: THREE.Object3D[] = [];

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4250,
    roughness: 0.42,
    metalness: 0.68,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.36,
    metalness: 0.82,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.55,
  });
  const bubbleGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1a2b,
    roughness: 0.06,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.88,
  });

  // Wide gunmetal industrial lower chassis + yellow side bumpers
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.72, 4.9), gunmetalMat);
  hull.position.set(0, 0.86, 0.08);
  const underPan = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.28, 4.5), darkMetalMat);
  underPan.position.set(0, 0.54, 0.05);
  taxi.add(hull, underPan);

  // Large rounded bubble-glass panoramic canopy up front
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.32, 20, 14), bubbleGlassMat);
  bubble.scale.set(0.95, 0.64, 1.38);
  bubble.position.set(0, 1.24, -0.58);
  const roofSpine = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.32, 2.35), gunmetalMat);
  roofSpine.position.set(0, 1.78, 0.92);
  const noseRim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.45), darkMetalMat);
  noseRim.position.set(0, 0.92, -2.32);
  taxi.add(bubble, roofSpine, noseRim);

  // Bold yellow/gold industrial accent trim ribs curving along upper & side haunches
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 3.85), goldTrimMat);
    rail.position.set(side * 1.32, 1.12, 0.32);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.75), goldTrimMat);
    arch.position.set(side * 1.02, 1.62, 1.1);
    arch.rotation.x = -0.18;
    // Stubby horizontal rear stabilizer winglets
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.72), darkMetalMat);
    winglet.position.set(side * 1.75, 1.02, 2.18);
    winglet.rotation.z = side * -0.14;
    // Twin side-mounted rear ducted rotor turbines with spinning inner blades!
    const ductOuter = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.12, 10, 20), goldTrimMat);
    ductOuter.position.set(side * 1.56, 1.12, 1.48);
    const ductBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.64, 16, 1, true),
      darkMetalMat
    );
    ductBarrel.rotation.x = Math.PI * 0.5;
    ductBarrel.position.set(side * 1.56, 1.12, 1.48);

    const bladeHub = new THREE.Group();
    bladeHub.position.set(side * 1.56, 1.12, 1.48);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.04), gunmetalMat);
      blade.rotation.z = (b / 4) * Math.PI;
      bladeHub.add(blade);
    }
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 10), goldTrimMat);
    hubCap.rotation.x = Math.PI * 0.5;
    bladeHub.add(hubCap);
    rotors.push(bladeHub);

    taxi.add(rail, arch, winglet, ductOuter, ductBarrel, bladeHub);
  }

  // Crisp illuminated "TAXI" roof beacon bar
  const signTex = createTaxiSignTexture();
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
  const beaconBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.3, 0.38), darkMetalMat);
  beaconBox.position.set(0, 2.08, 0.35);
  const signF = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.24), signMat);
  signF.position.set(0, 0, 0.2);
  const signB = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.24), signMat);
  signB.position.set(0, 0, -0.2);
  signB.rotation.y = Math.PI;
  beaconBox.add(signF, signB);
  taxi.add(beaconBox);

  // Front headlights & rear brake lights
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false })
  );
  head.position.set(0, 0.88, -2.54);
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false })
  );
  tail.position.set(0, 0.92, 2.55);
  taxi.add(head, tail);

  // Subtle amber/gold downward hover-thruster rings
  addHoverThrusterRings(
    taxi,
    [
      [-1.02, 0.4, -1.55],
      [1.02, 0.4, -1.55],
      [-1.02, 0.4, 1.55],
      [1.02, 0.4, 1.55],
    ],
    0.4,
    0xfbbf24
  );

  taxi.userData.rotors = rotors;
  return taxi;
}
