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
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#334155';
  for (let x = 6; x < 250; x += 8) {
    ctx.fillRect(x, 6, 3, 52);
  }
  ctx.fillStyle = 'rgba(56,189,248,0.22)';
  ctx.fillRect(0, 28, 256, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper: rotates an ExtrudeGeometry built in the (X = -Z_front..+Z_rear, Y = height)
 * side-profile plane into vehicle space where -Z is forward and X is centered width.
 */
function buildSideExtrude(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.08,
  bevelSize = 0.06,
  bevelSegments = 4,
  curveSegments = 18
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });
  // Center extrusion thickness along Z first, then rotate around Y so Shape X maps to +Z (rear) / -Z (front)
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI * 0.5);
  return geo;
}

/**
 * Gently tapers vertices along X (width) based on their Z position (front nose / rear tail)
 * and optionally adds subtle automotive hip-haunch flare around the rear axle!
 */
function taperAndSculptGeometry(
  geo: THREE.BufferGeometry,
  options: {
    frontZ: number;
    rearZ: number;
    noseTaper: number; // e.g. 0.62 narrows nose to 62% width
    tailTaper: number; // e.g. 0.78 narrows rear diffuser
    haunchCenterZ?: number;
    haunchWidth?: number;
    haunchFlare?: number; // extra width over rear fenders
    tumblehome?: number; // narrows upper shoulder slightly for sleek automotive stance
    tumbleYMin?: number;
  }
): void {
  const pos = geo.attributes.position;
  const span = Math.max(0.001, options.rearZ - options.frontZ);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const norm = THREE.MathUtils.clamp((z - options.frontZ) / span, 0, 1);
    let widthScale = 1.0;

    // Smooth nose taper (front 38% of chassis)
    if (norm < 0.38) {
      const u = 1 - norm / 0.38;
      widthScale *= THREE.MathUtils.lerp(1.0, options.noseTaper, u * u);
    }
    // Smooth rear tail taper (rear 22% of chassis)
    if (norm > 0.78) {
      const u = (norm - 0.78) / 0.22;
      widthScale *= THREE.MathUtils.lerp(1.0, options.tailTaper, u * u);
    }
    // Muscular rear hip haunch flare
    if (options.haunchCenterZ !== undefined && options.haunchWidth && options.haunchFlare) {
      const dz = (z - options.haunchCenterZ) / options.haunchWidth;
      widthScale += Math.exp(-dz * dz) * options.haunchFlare;
    }
    // Automotive tumblehome (upper body narrows gently toward glasshouse)
    if (options.tumblehome && options.tumbleYMin !== undefined && y > options.tumbleYMin) {
      const yt = THREE.MathUtils.clamp((y - options.tumbleYMin) / 0.65, 0, 1);
      widthScale *= 1 - yt * options.tumblehome;
    }

    x *= widthScale;
    pos.setX(i, x);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Sleek tucked horizontal hover-nacelle / turbine shroud seated cleanly inside
 * sculpted fender wheel-well arches (NO protruding giant cylinders!).
 */
function addRecessedHoverNacelles(
  parent: THREE.Group,
  positions: [number, number, number][],
  radius: number,
  colorHex: number,
  shroudMat: THREE.Material,
  darkMat: THREE.Material
): void {
  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    toneMapped: false,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });

  positions.forEach(([x, y, z]) => {
    const pod = new THREE.Group();
    pod.position.set(x, y, z);

    // Low-profile beveled turbine duct shroud tucked into the wheel well
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.12, radius * 0.96, 0.2, 24),
      shroudMat
    );
    shroud.scale.set(0.86, 1.0, 1.18);
    pod.add(shroud);

    // Angled horizontal louver ring wrapping the recessed nacelle
    const outerRim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.98, 0.04, 10, 26),
      darkMat
    );
    outerRim.rotation.x = Math.PI * 0.5;
    outerRim.scale.set(0.86, 1.18, 1.0);
    outerRim.position.y = -0.05;
    pod.add(outerRim);

    // Recessed dark fan core
    const innerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.14, 18),
      darkMat
    );
    innerCore.scale.set(0.86, 1.0, 1.18);
    innerCore.position.y = -0.045;
    pod.add(innerCore);

    // Glowing cyan/accent downward emitter ring nestled cleanly underneath
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.82, 0.032, 8, 24),
      glowMat
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.scale.set(0.86, 1.18, 1.0);
    ring.position.y = -0.105;
    pod.add(ring);

    const aura = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.25, 22), auraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.scale.set(0.86, 1.18, 1.0);
    aura.position.y = -0.13;
    pod.add(aura);

    // Subtle outward tilt matching aggressive supercar aero stance
    pod.rotation.z = Math.sign(x) * -0.14;
    parent.add(pod);
  });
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
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  positions.forEach(([x, y, z]) => {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.12, radius * 1.02, 0.14, 18),
      housingMat
    );
    housing.position.set(x, y, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.042, 8, 22), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(x, y - 0.075, z);
    const aura = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.38, 18), discMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.set(x, y - 0.11, z);
    parent.add(housing, ring, aura);
  });
}

/**
 * Minimal interior silhouette (bucket seats + glowing blue dash strip) faintly
 * visible through the glossy dark-tinted panoramic glass canopy!
 */
function addVisibleCockpitInterior(parent: THREE.Group, accentHex: number, yBase: number, zOffset: number): void {
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
    roughness: 0.85,
    metalness: 0.08,
  });
  const dashGlowMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    toneMapped: false,
  });

  // Twin low-slung sculpted racing bucket seats
  for (const side of [-1, 1]) {
    const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 10), interiorMat);
    seatBack.scale.set(1.05, 1.0, 0.42);
    seatBack.position.set(side * 0.34, yBase + 0.16, zOffset + 0.24);
    seatBack.rotation.x = -0.26;
    const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), interiorMat);
    headrest.scale.set(1.0, 0.9, 0.6);
    headrest.position.set(side * 0.34, yBase + 0.4, zOffset + 0.32);
    parent.add(seatBack, headrest);
  }

  // Faintly glowing cockpit dashboard screen bar visible through windshield
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.26), interiorMat);
  dashBase.position.set(0, yBase + 0.12, zOffset - 0.62);
  const dashScreen = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.075, 0.025), dashGlowMat);
  dashScreen.position.set(0, yBase + 0.18, zOffset - 0.56);
  dashScreen.rotation.x = -0.28;
  parent.add(dashBase, dashScreen);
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
 * Sleek sculpted multi-part aerodynamic exterior models:
 * - SPECTRE V1: Low-slung beveled gunmetal hover-supercar with fastback glass canopy,
 *   tucked turbine nacelles, front LED blade, crimson taillight bar & split rear aero-wing.
 * - PHANTOM-GT: Even wider/sharper hypercar wedge with sculpted raised hip haunches,
 *   aggressive aero-splitter, louver intake grille & high-downforce split GT wing.
 * - VIPER-X: Sculpted cyber-superbike with beveled fairing, swooping beak cowl,
 *   bubble wind-deflector, tucked side hover-nacelles & dual exhaust cones.
 * - AERO-TAXI: Heavy industrial gunmetal/gold drone cab with spinning ducted rotors.
 */
export function buildExteriorVehicleMesh(id: VehicleId, accentHex: number): THREE.Group {
  const group = new THREE.Group();

  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x071220,
    roughness: 0.07,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });

  // ==================================================================
  // 1. VIPER-X: Sculpted Aerodynamic Cyber-Hoverbike
  // ==================================================================
  if (id === 'viperx') {
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a2230,
      roughness: 0.22,
      metalness: 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0e131b,
      roughness: 0.44,
      metalness: 0.55,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.26,
      metalness: 0.88,
    });
    const seatLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      roughness: 0.86,
      metalness: 0.05,
    });
    const bikeAccent = accentHex === 0x38bdf8 ? 0xfbbf24 : accentHex;
    const glowMat = new THREE.MeshBasicMaterial({ color: bikeAccent, toneMapped: false });
    const tailRedMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: false });

    // Sculpted side-profile superbike fuselage (ExtrudeGeometry + smooth bevels)
    // Remember: after rotateY(PI/2), Shape X < 0 maps to -Z (front nose)
    // Wait: rotateY(+PI/2) maps (x, y, z) -> (z, y, -x), so +X maps to -Z (front)!
    // Let's write bike profile with +X = FRONT (-Z) and -X = REAR (+Z)!
    const bikeShape = new THREE.Shape();
    bikeShape.moveTo(-1.72, 0.96); // sharp rear tail tip
    bikeShape.quadraticCurveTo(-1.25, 1.04, -0.78, 0.86); // tail deck slope to seat
    bikeShape.quadraticCurveTo(-0.35, 0.78, 0.1, 0.98); // scooped seat valley rising into tank
    bikeShape.quadraticCurveTo(0.52, 1.24, 0.95, 1.14); // muscular fuel tank hump
    bikeShape.quadraticCurveTo(1.36, 1.02, 1.88, 0.68); // aggressive swooping front beak nose
    bikeShape.lineTo(1.74, 0.46); // under-beak chin
    bikeShape.quadraticCurveTo(1.18, 0.34, 0.55, 0.32); // sculpted belly pan
    bikeShape.quadraticCurveTo(-0.45, 0.3, -1.18, 0.46); // tapered rear swingarm sweep
    bikeShape.quadraticCurveTo(-1.55, 0.62, -1.72, 0.96);
    bikeShape.closePath();

    const bikeGeo = buildSideExtrude(bikeShape, 0.52, 0.09, 0.07, 4, 22);
    taperAndSculptGeometry(bikeGeo, {
      frontZ: -1.96,
      rearZ: 1.8,
      noseTaper: 0.42,
      tailTaper: 0.46,
      haunchCenterZ: -0.55,
      haunchWidth: 0.55,
      haunchFlare: 0.24,
    });
    const bikeBody = new THREE.Mesh(bikeGeo, paintMat);
    group.add(bikeBody);

    // Sculpted belly pan keel trim in matte carbon
    const keelShape = new THREE.Shape();
    keelShape.moveTo(-1.12, 0.42);
    keelShape.lineTo(1.22, 0.38);
    keelShape.lineTo(0.95, 0.24);
    keelShape.lineTo(-0.85, 0.26);
    keelShape.closePath();
    const keelGeo = buildSideExtrude(keelShape, 0.34, 0.04, 0.04, 2, 10);
    const keel = new THREE.Mesh(keelGeo, carbonMat);
    group.add(keel);

    // Contoured leather rider saddle nestled in the frame valley
    const saddleGeo = new THREE.CapsuleGeometry(0.18, 0.68, 8, 16);
    saddleGeo.rotateX(Math.PI * 0.5);
    const saddle = new THREE.Mesh(saddleGeo, seatLeatherMat);
    saddle.scale.set(1.25, 0.45, 1.0);
    saddle.position.set(0, 0.95, 0.42);
    saddle.rotation.x = -0.14;
    group.add(saddle);

    // Glossy bubble windscreen curving cleanly from the front fairing cowl
    const visorGeo = new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI, 0, Math.PI * 0.55);
    const visor = new THREE.Mesh(visorGeo, canopyGlassMat);
    visor.scale.set(0.76, 0.85, 1.5);
    visor.position.set(0, 1.15, -0.78);
    visor.rotation.x = -0.72;
    group.add(visor);

    // Swept-back cyber handlebars with brake levers & grips
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 1.12, -0.34),
      new THREE.Vector3(-0.34, 1.18, -0.58),
      new THREE.Vector3(0, 1.19, -0.64),
      new THREE.Vector3(0.34, 1.18, -0.58),
      new THREE.Vector3(0.56, 1.12, -0.34),
    ]);
    const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 24, 0.024, 8, false), metalMat);
    group.add(bar);

    // Sculpted side-mounted aerodynamic hover-nacelle fairings (ExtrudeGeometry, NO bare cylinders!)
    const nacShape = new THREE.Shape();
    nacShape.moveTo(-0.78, 0.42);
    nacShape.quadraticCurveTo(-0.18, 0.72, 0.72, 0.62);
    nacShape.quadraticCurveTo(1.06, 0.56, 0.96, 0.36);
    nacShape.quadraticCurveTo(0.28, 0.28, -0.72, 0.32);
    nacShape.closePath();
    const nacGeo = buildSideExtrude(nacShape, 0.24, 0.06, 0.05, 3, 14);
    taperAndSculptGeometry(nacGeo, {
      frontZ: -1.05,
      rearZ: 0.86,
      noseTaper: 0.52,
      tailTaper: 0.58,
    });

    for (const side of [-1, 1]) {
      const nac = new THREE.Mesh(nacGeo, paintMat);
      nac.position.set(side * 0.62, 0.08, -0.38);
      nac.rotation.z = side * -0.18;
      group.add(nac);

      // Glowing accent fairing blade sweeping along side pod
      const bladeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.75, 0.64, -1.16),
        new THREE.Vector3(side * 0.79, 0.68, -0.42),
        new THREE.Vector3(side * 0.68, 0.54, 0.32),
      ]);
      const blade = new THREE.Mesh(new THREE.TubeGeometry(bladeCurve, 18, 0.022, 6, false), glowMat);
      group.add(blade);

      // Rear twin tapered jet thruster cones
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.46, 16), carbonMat);
      exhaust.rotation.x = Math.PI * 0.5 - 0.12;
      exhaust.position.set(side * 0.24, 0.86, 1.56);
      const exhaustGlow = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 16), glowMat);
      exhaustGlow.position.set(side * 0.24, 0.89, 1.79);
      group.add(exhaust, exhaustGlow);
    }

    // Razor front LED light-blade across beak nose
    const noseLedCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.74, -1.58),
      new THREE.Vector3(0, 0.68, -1.94),
      new THREE.Vector3(0.34, 0.74, -1.58),
    ]);
    const noseLed = new THREE.Mesh(new THREE.TubeGeometry(noseLedCurve, 16, 0.026, 6, false), glowMat);
    group.add(noseLed);

    // Continuous crimson-red neon rear taillight strip wrapping tail tip
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28, 0.94, 1.66),
      new THREE.Vector3(0, 0.98, 1.82),
      new THREE.Vector3(0.28, 0.94, 1.66),
    ]);
    const tailStrip = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.024, 6, false), tailRedMat);
    group.add(tailStrip);

    // Integrated downward hover emitter rings tucked cleanly inside nacelles & rear belly
    addHoverThrusterRings(
      group,
      [
        [-0.64, 0.36, -0.45],
        [0.64, 0.36, -0.45],
        [0, 0.42, 0.95],
      ],
      0.28,
      bikeAccent
    );
    return group;
  }

  // ==================================================================
  // 2. PHANTOM-GT & SPECTRE V1 — Sculpted Sci-Fi Hover-Supercars
  // ==================================================================
  const isPhantom = id === 'phantomgt';

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: isPhantom ? 0x1a202b : 0x26303d, // obsidian metallic gunmetal
    metalness: 0.78,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const lowerAeroMat = new THREE.MeshStandardMaterial({
    color: 0x0e131b,
    metalness: 0.65,
    roughness: 0.36,
  });
  const trimMetalMat = new THREE.MeshStandardMaterial({
    color: 0x4b5b70,
    metalness: 0.88,
    roughness: 0.24,
  });
  const primaryGlowHex = isPhantom && accentHex === 0x38bdf8 ? 0x34d399 : accentHex;
  const frontLedMat = new THREE.MeshBasicMaterial({ color: primaryGlowHex, toneMapped: false });
  const tailNeonMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: false });
  const grilleTex = createGrilleTexture();
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.48,
    metalness: 0.65,
  });

  // Note: buildSideExtrude rotates Shape +X -> -Z (FRONT) and Shape -X -> +Z (REAR)!
  // A) Primary Sculpted Low-Slung Main Chassis Tub (ExtrudeGeometry + Bevel)
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-2.72, 0.54); // rear diffuser lower edge
  chassisShape.lineTo(-2.52, 0.94); // rear bumper lip
  chassisShape.quadraticCurveTo(-2.15, 1.18, -1.45, 1.24); // fastback deck curve
  chassisShape.quadraticCurveTo(-0.45, 1.18, 0.45, 1.02); // beltline dipping toward hood
  chassisShape.quadraticCurveTo(1.45, 0.98, 2.25, 0.72); // long sculpted hood curving to nose
  chassisShape.quadraticCurveTo(2.74, 0.56, 2.78, 0.42); // razor wedge front tip
  chassisShape.lineTo(2.42, 0.32); // front aero splitter chin
  chassisShape.quadraticCurveTo(1.42, 0.28, -1.55, 0.28); // flat ground-effect undertray
  chassisShape.lineTo(-2.68, 0.38); // rear diffuser kick-up
  chassisShape.closePath();

  const chassisGeo = buildSideExtrude(
    chassisShape,
    isPhantom ? 1.98 : 1.92,
    0.16,
    0.1,
    5,
    24
  );
  taperAndSculptGeometry(chassisGeo, {
    frontZ: -2.86,
    rearZ: 2.8,
    noseTaper: isPhantom ? 0.68 : 0.72,
    tailTaper: isPhantom ? 0.82 : 0.84,
    haunchCenterZ: 1.48,
    haunchWidth: 0.85,
    haunchFlare: isPhantom ? 0.16 : 0.12,
    tumblehome: 0.1,
    tumbleYMin: 0.68,
  });
  const chassis = new THREE.Mesh(chassisGeo, bodyPaintMat);
  group.add(chassis);

  // B) Sculpted Left & Right Arched Fender Haunches with Scooped Side Air Intakes
  const fenderShape = new THREE.Shape();
  fenderShape.moveTo(-2.66, 0.52);
  fenderShape.quadraticCurveTo(-2.54, 1.12, -1.78, isPhantom ? 1.28 : 1.22); // muscular rear hip arch
  fenderShape.quadraticCurveTo(-1.05, 1.32, -0.45, 1.04); // swooping waist behind door intake
  fenderShape.quadraticCurveTo(0.28, 0.9, 0.92, 1.02); // sweeping door shoulder
  fenderShape.quadraticCurveTo(1.52, isPhantom ? 1.18 : 1.12, 2.08, 0.96); // raised front fender arch
  fenderShape.quadraticCurveTo(2.6, 0.78, 2.7, 0.48); // tapered front fender tip
  // Lower cutout arches framing the recessed hover-nacelles at front (+1.55) & rear (-1.45)!
  fenderShape.lineTo(2.18, 0.42);
  fenderShape.absarc(1.56, 0.42, 0.56, 0.12, Math.PI - 0.12, false);
  fenderShape.lineTo(-0.88, 0.36);
  fenderShape.absarc(-1.5, 0.44, 0.6, 0.12, Math.PI - 0.12, false);
  fenderShape.lineTo(-2.66, 0.42);
  fenderShape.closePath();

  const fenderGeo = buildSideExtrude(fenderShape, isPhantom ? 0.38 : 0.34, 0.08, 0.06, 4, 20);
  taperAndSculptGeometry(fenderGeo, {
    frontZ: -2.76,
    rearZ: 2.7,
    noseTaper: 0.78,
    tailTaper: 0.86,
  });

  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(fenderGeo, bodyPaintMat);
    fender.position.set(side * (isPhantom ? 1.02 : 0.97), 0.02, 0);
    // Subtle camber tilt outward at base for aggressive planted stance
    fender.rotation.z = side * 0.05;
    group.add(fender);

    // Scooped dark matte carbon side air-intake vent behind door crease
    const intakeCurve = new THREE.Shape();
    intakeCurve.moveTo(-0.68, 0.52);
    intakeCurve.lineTo(0.28, 0.56);
    intakeCurve.lineTo(0.16, 0.88);
    intakeCurve.lineTo(-0.82, 0.82);
    intakeCurve.closePath();
    const sideIntakeGeo = buildSideExtrude(intakeCurve, 0.14, 0.02, 0.02, 2, 6);
    const sideIntake = new THREE.Mesh(sideIntakeGeo, lowerAeroMat);
    sideIntake.position.set(side * (isPhantom ? 1.16 : 1.1), 0.04, 0.18);
    group.add(sideIntake);

    // Sleek sculpted side-skirt running between front & rear nacelle arches
    const skirtShape = new THREE.Shape();
    skirtShape.moveTo(-0.9, 0.28);
    skirtShape.lineTo(0.98, 0.28);
    skirtShape.lineTo(0.9, 0.42);
    skirtShape.lineTo(-0.82, 0.42);
    skirtShape.closePath();
    const skirtGeo = buildSideExtrude(skirtShape, 0.22, 0.03, 0.03, 2, 6);
    const skirt = new THREE.Mesh(skirtGeo, lowerAeroMat);
    skirt.position.set(side * (isPhantom ? 1.14 : 1.09), 0, -0.02);
    group.add(skirt);

    // Thin glowing cyan/emerald accent trim blade running along the side skirt
    const skirtLed = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 1.72), frontLedMat);
    skirtLed.position.set(side * (isPhantom ? 1.25 : 1.2), 0.34, -0.04);
    group.add(skirtLed);

    // Sleek flush aerodynamic side mirror stalk
    const mirror = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 6, 10), bodyPaintMat);
    mirror.rotation.z = Math.PI * 0.5;
    mirror.scale.set(0.7, 1.0, 0.65);
    mirror.position.set(side * 1.08, 1.12, -0.78);
    group.add(mirror);
  }

  // C) Faintly Visible Cockpit Seats & Glowing Blue Dash Inside Glasshouse
  addVisibleCockpitInterior(group, primaryGlowHex, 0.92, -0.08);

  // D) Glossy Dark-Tinted Fastback Panoramic Glass Canopy (ExtrudeGeometry Bubble Profile!)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.82, 1.16); // fastback rear window tail
  canopyShape.quadraticCurveTo(-0.95, isPhantom ? 1.56 : 1.62, -0.18, isPhantom ? 1.58 : 1.66); // smooth roof peak
  canopyShape.quadraticCurveTo(0.62, isPhantom ? 1.54 : 1.58, 1.38, 1.02); // sweeping raked windshield
  canopyShape.lineTo(1.26, 0.94);
  canopyShape.lineTo(-1.74, 1.02);
  canopyShape.closePath();

  const canopyGeo = buildSideExtrude(canopyShape, isPhantom ? 1.44 : 1.48, 0.14, 0.09, 5, 24);
  taperAndSculptGeometry(canopyGeo, {
    frontZ: -1.48,
    rearZ: 1.9,
    noseTaper: 0.78,
    tailTaper: 0.68,
    tumblehome: 0.24,
    tumbleYMin: 1.05,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyGlassMat);
  canopy.renderOrder = 2;
  group.add(canopy);

  // Sleek sculpted A-pillars & subtle roof spine framing the glass canopy
  for (const side of [-1, 1]) {
    const aPillarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.76, 1.04, -1.32),
      new THREE.Vector3(side * 0.64, isPhantom ? 1.4 : 1.46, -0.78),
      new THREE.Vector3(side * 0.56, isPhantom ? 1.58 : 1.65, -0.1),
      new THREE.Vector3(side * 0.52, isPhantom ? 1.46 : 1.52, 0.85),
      new THREE.Vector3(side * 0.58, 1.2, 1.72),
    ]);
    const aPillar = new THREE.Mesh(
      new THREE.TubeGeometry(aPillarCurve, 22, 0.042, 8, false),
      lowerAeroMat
    );
    group.add(aPillar);
  }

  // Sculpted fastback rear deck spine / engine louvers
  const spineGeo = new THREE.CapsuleGeometry(0.06, 1.15, 6, 12);
  spineGeo.rotateX(Math.PI * 0.5);
  const spine = new THREE.Mesh(spineGeo, bodyPaintMat);
  spine.scale.set(2.2, 0.55, 1.0);
  spine.position.set(0, isPhantom ? 1.52 : 1.58, 0.68);
  spine.rotation.x = 0.22;
  group.add(spine);

  // Thin tactical interceptor roof sensor bar on Spectre V1 (ultra-low profile, sleek!)
  if (!isPhantom) {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.48, 1.67, 0.08),
      new THREE.Vector3(0, 1.7, 0.02),
      new THREE.Vector3(0.48, 1.67, 0.08),
    ]);
    const sensorBase = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 12, 0.028, 6, false), lowerAeroMat);
    const barLedL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.045), frontLedMat);
    barLedL.position.set(-0.22, 1.695, 0.01);
    const barLedR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.045), tailNeonMat);
    barLedR.position.set(0.22, 1.695, 0.01);
    group.add(sensorBase, barLedL, barLedR);
  }

  // E) Front Wedge Nose Details: Full-width LED Light-Blade, Splitter & Recessed Grille
  const noseBladeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 0.62, -2.54),
    new THREE.Vector3(-0.45, 0.58, -2.79),
    new THREE.Vector3(0, 0.56, -2.86),
    new THREE.Vector3(0.45, 0.58, -2.79),
    new THREE.Vector3(0.92, 0.62, -2.54),
  ]);
  const noseBlade = new THREE.Mesh(
    new THREE.TubeGeometry(noseBladeCurve, 28, 0.032, 8, false),
    frontLedMat
  );
  group.add(noseBlade);

  const frontIntake = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 0.12), grilleMat);
  frontIntake.position.set(0, 0.42, -2.68);
  const splitterLip = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.055, 0.24), lowerAeroMat);
  splitterLip.position.set(0, 0.31, -2.72);
  group.add(frontIntake, splitterLip);

  // Subtle hood aero-ducts
  for (const side of [-1, 1]) {
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.58), lowerAeroMat);
    duct.position.set(side * 0.48, 0.9, -1.78);
    duct.rotation.x = 0.22;
    duct.rotation.y = side * -0.14;
    group.add(duct);
  }

  // F) Rear Diffuser, Continuous Crimson Neon Taillight Bar, Twin Exhaust Thrusters & Split Aero-Wing
  const tailBarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.02, 0.92, 2.52),
    new THREE.Vector3(-0.52, 0.94, 2.74),
    new THREE.Vector3(0, 0.94, 2.79),
    new THREE.Vector3(0.52, 0.94, 2.74),
    new THREE.Vector3(1.02, 0.92, 2.52),
  ]);
  const tailBar = new THREE.Mesh(
    new THREE.TubeGeometry(tailBarCurve, 28, 0.034, 8, false),
    tailNeonMat
  );
  group.add(tailBar);

  // Sculpted matte carbon rear diffuser fins
  for (const fx of [-0.54, -0.27, 0, 0.27, 0.54]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.34), lowerAeroMat);
    fin.position.set(fx, 0.44, 2.66);
    fin.rotation.x = -0.2;
    group.add(fin);
  }

  // Twin glowing rear exhaust thruster vents sculpted into bumper
  for (const side of [-1, 1]) {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.32, 20), trimMetalMat);
    shroud.rotation.x = Math.PI * 0.5;
    shroud.scale.set(1.38, 1.0, 0.72);
    shroud.position.set(side * 0.54, 0.66, 2.68);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 18), frontLedMat);
    core.rotation.x = Math.PI * 0.5;
    core.scale.set(1.35, 1.0, 0.68);
    core.position.set(side * 0.54, 0.66, 2.81);
    group.add(shroud, core);
  }

  // Split Rear Aero-Wing / Spoiler with angled swan-neck uprights
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.22, 0);
  wingShape.quadraticCurveTo(0, 0.08, 0.26, 0.02);
  wingShape.quadraticCurveTo(0.04, -0.02, -0.22, 0);
  wingShape.closePath();

  const halfWingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: isPhantom ? 1.12 : 0.96,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  halfWingGeo.rotateY(Math.PI * 0.5);

  for (const side of [-1, 1]) {
    const wingHalf = new THREE.Mesh(halfWingGeo, lowerAeroMat);
    wingHalf.position.set(side === -1 ? (isPhantom ? -1.18 : -1.04) : 0.1, isPhantom ? 1.56 : 1.48, 2.38);
    wingHalf.rotation.x = -0.14;
    wingHalf.rotation.z = side * 0.07;
    group.add(wingHalf);

    // Sculpted angled endplate
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.52), bodyPaintMat);
    endplate.position.set(side * (isPhantom ? 1.2 : 1.05), isPhantom ? 1.58 : 1.5, 2.36);
    endplate.rotation.z = side * -0.12;
    group.add(endplate);

    // Swan-neck upright pylon
    const pylonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.42, 1.14, 2.08),
      new THREE.Vector3(side * 0.46, 1.4, 2.28),
      new THREE.Vector3(side * 0.48, isPhantom ? 1.56 : 1.48, 2.4),
    ]);
    const pylon = new THREE.Mesh(new THREE.TubeGeometry(pylonCurve, 10, 0.036, 6, false), trimMetalMat);
    group.add(pylon);
  }

  // G) Four Recessed Horizontal Hover-Nacelles neatly tucked inside sculpted wheel arches!
  addRecessedHoverNacelles(
    group,
    [
      [-1.02, 0.42, -1.56],
      [1.02, 0.42, -1.56],
      [-1.06, 0.44, 1.5],
      [1.06, 0.44, 1.5],
    ],
    0.42,
    primaryGlowHex,
    trimMetalMat,
    lowerAeroMat
  );

  // Preserve exact 1.42x scale & raycast landing offset so the car sits flush on AEGIS SAFE-01!
  group.scale.setScalar(1.42);
  return group;
}

/**
 * AERO-TAXI / HEAVY INDUSTRIAL DRONE:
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

  // Sculpted beveled industrial lower hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.45, 0.52);
  hullShape.lineTo(-2.45, 1.15);
  hullShape.quadraticCurveTo(-1.8, 1.28, 1.5, 1.2);
  hullShape.quadraticCurveTo(2.4, 1.08, 2.52, 0.72);
  hullShape.lineTo(2.38, 0.46);
  hullShape.lineTo(-2.35, 0.42);
  hullShape.closePath();
  const hullGeo = buildSideExtrude(hullShape, 2.5, 0.14, 0.1, 3, 14);
  const hull = new THREE.Mesh(hullGeo, gunmetalMat);
  taxi.add(hull);

  // Large rounded bubble-glass panoramic canopy up front
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.32, 22, 16), bubbleGlassMat);
  bubble.scale.set(0.95, 0.64, 1.38);
  bubble.position.set(0, 1.24, -0.58);
  const roofSpine = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.32, 2.35), gunmetalMat);
  roofSpine.position.set(0, 1.78, 0.92);
  taxi.add(bubble, roofSpine);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 3.85), goldTrimMat);
    rail.position.set(side * 1.32, 1.12, 0.32);
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.75), goldTrimMat);
    arch.position.set(side * 1.02, 1.62, 1.1);
    arch.rotation.x = -0.18;
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.72), darkMetalMat);
    winglet.position.set(side * 1.75, 1.02, 2.18);
    winglet.rotation.z = side * -0.14;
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

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false })
  );
  head.position.set(0, 0.88, -2.56);
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.14, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false })
  );
  tail.position.set(0, 0.92, 2.55);
  taxi.add(head, tail);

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
