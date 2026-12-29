import * as THREE from 'three';
import type { CockpitAccent, SuitTierId, SwitchId, SwitchStates, VehicleId } from './types';
import { ACCENT_PRESETS } from './types';
import { createPlayerHands, disposeObject3D } from './playerGear';

export interface CockpitRig {
  group: THREE.Group;
  setAccent: (accent: CockpitAccent) => void;
  setSuitTier: (tier: SuitTierId) => void;
  setVehicleView: (view: VehicleId | 'taxi') => void;
  raycastSwitch: (raycaster: THREE.Raycaster) => SwitchId | null;
  raycastThrottle: (raycaster: THREE.Raycaster) => boolean;
  setThrottleGrabbed: (grabbed: boolean) => void;
  triggerCannonFlash: () => void;
  update: (params: {
    dt: number;
    elapsed: number;
    steerInput: number;
    throttleInput: number;
    speedKmh: number;
    altitudeM: number;
    headingDeg?: number;
    boostCharge: number;
    boosting: boolean;
    hasTarget: boolean;
    targetLocalDir: THREE.Vector3;
    targetDistance: number;
    targetIsGold: boolean;
    switches: SwitchStates;
    isStealth: boolean;
    autopilotEngaged: boolean;
    autopilotLabel: string;
    showDriverHands?: boolean;
    rainIntensity?: number;
  }) => void;
  dispose: () => void;
}

interface SwitchVisual {
  id: SwitchId;
  hitMesh: THREE.Mesh;
  lever: THREE.Object3D;
  ledMat: THREE.MeshBasicMaterial;
  guard?: THREE.Object3D;
  currentAngle: number;
  baseColor: number;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Crisp UI screens, keypad, carbon weave, mats)
// ---------------------------------------------------------------------------

function makeSwitchLabelTexture(label: string, colorHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, 160, 56);
  ctx.strokeStyle = 'rgba(125,211,252,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 156, 52);
  ctx.fillStyle = colorHex;
  ctx.font = '700 22px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 80, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCarbonWeaveTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#11151e';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#1b2230';
  for (let y = 0; y < s; y += 16) {
    for (let x = 0; x < s; x += 16) {
      if (((x + y) / 16) % 2 === 0) {
        ctx.fillRect(x, y, 8, 8);
      } else {
        ctx.fillRect(x + 8, y + 8, 8, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFloorMatTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#1f2736';
  for (let y = 10; y < s - 10; y += 18) {
    ctx.fillRect(14, y, s - 28, 7);
  }
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, s - 12, s - 12);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeKeypadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 184);

  const rowColors = ['#38bdf8', '#818cf8', '#34d399', '#c084fc', '#fbbf24'];
  const rows = 5;
  const cols = 14;
  const padX = 16;
  const padY = 16;
  const gap = 6;
  const kw = (512 - padX * 2 - gap * (cols - 1)) / cols;
  const kh = (192 - padY * 2 - gap * (rows - 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      // Spacebar span on bottom row
      if (r === 4 && k >= 4 && k <= 9) {
        if (k === 4) {
          const sx = padX + k * (kw + gap);
          const sy = padY + r * (kh + gap);
          const sw = kw * 6 + gap * 5;
          ctx.fillStyle = '#141c2b';
          ctx.fillRect(sx, sy, sw, kh);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(sx + 1, sy + 1, sw - 2, kh - 2);
        }
        continue;
      }
      const x = padX + k * (kw + gap);
      const y = padY + r * (kh + gap);
      const hueColor = rowColors[(r + Math.floor(k / 4)) % rowColors.length];
      ctx.fillStyle = '#121826';
      ctx.fillRect(x, y, kw, kh);
      ctx.strokeStyle = hueColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, kw - 2, kh - 2);
      ctx.fillStyle = hueColor;
      ctx.fillRect(x + kw * 0.25, y + kh * 0.42, kw * 0.5, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDoorClusterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0a0f1a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 92);

  const colors = ['#38bdf8', '#fb7185', '#34d399', '#fbbf24', '#818cf8', '#38bdf8'];
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 18 + col * 76;
    const y = 14 + row * 38;
    ctx.fillStyle = '#141d2e';
    ctx.fillRect(x, y, 64, 28);
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, 64, 28);
    ctx.fillStyle = colors[i];
    ctx.fillRect(x + 14, y + 11, 36, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeYokePodTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 160, 96);

  // Subtle backlit crisp white directional/control icons
  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = 'rgba(241,245,249,0.8)';
  ctx.lineWidth = 2.5;

  const dcx = side === 'left' ? 54 : 106;
  const dcy = 48;
  // Tiny D-pad chevrons
  ctx.beginPath();
  ctx.moveTo(dcx, dcy - 22);
  ctx.lineTo(dcx - 6, dcy - 13);
  ctx.lineTo(dcx + 6, dcy - 13);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dcx, dcy + 22);
  ctx.lineTo(dcx - 6, dcy + 13);
  ctx.lineTo(dcx + 6, dcy + 13);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dcx - 22, dcy);
  ctx.lineTo(dcx - 13, dcy - 6);
  ctx.lineTo(dcx - 13, dcy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dcx + 22, dcy);
  ctx.lineTo(dcx + 13, dcy - 6);
  ctx.lineTo(dcx + 13, dcy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dcx, dcy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Secondary micro action dots
  const bx = side === 'left' ? 116 : 44;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(bx - 12, 26, 24, 5);
  ctx.beginPath();
  ctx.arc(bx, 50, 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(bx - 10, 66, 20, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeThrottleTrackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#070c15';
  ctx.fillRect(0, 0, 128, 384);
  ctx.strokeStyle = 'rgba(148,163,184,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 120, 376);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px Oxanium, system-ui, sans-serif';
  ctx.fillStyle = '#34d399';
  ctx.fillText('FWD', 64, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('0', 64, 192);
  ctx.fillStyle = '#fb7185';
  ctx.fillText('REV', 64, 350);

  // Subtle horizontal tick lines along the track
  for (let i = 1; i <= 9; i++) {
    if (i === 5) continue;
    const y = 44 + i * 29.5;
    ctx.fillStyle = i < 5 ? 'rgba(52,211,153,0.45)' : 'rgba(251,113,133,0.45)';
    ctx.fillRect(28, y, 72, 3);
  }
  ctx.fillStyle = 'rgba(226,232,240,0.75)';
  ctx.fillRect(18, 191, 24, 3);
  ctx.fillRect(86, 191, 24, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Twin-Seat Sci-Fi Racing Bucket Seat & HOTAS Joystick Builders
// ---------------------------------------------------------------------------

function buildInterceptorSeat(
  fabricMat: THREE.Material,
  leatherMat: THREE.Material,
  aluminumMat: THREE.Material,
  ledStripMat: THREE.Material
): THREE.Group {
  const seat = new THREE.Group();

  // Floor mounting rails
  const railGeom = new THREE.BoxGeometry(0.05, 0.05, 0.66);
  const railL = new THREE.Mesh(railGeom, aluminumMat);
  railL.position.set(-0.21, -0.82, 0.04);
  const railR = railL.clone();
  railR.position.x = 0.21;
  seat.add(railL, railR);

  // Lower sculpted cushion + angled thigh bolsters
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.56), fabricMat);
  base.position.set(0, -0.72, 0.02);
  const bolL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.56), leatherMat);
  bolL.position.set(-0.24, -0.66, 0.02);
  bolL.rotation.z = 0.24;
  const bolR = bolL.clone();
  bolR.position.x = 0.24;
  bolR.rotation.z = -0.24;
  seat.add(base, bolL, bolR);

  // High-back armored shell + lumbar cushion
  const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.86, 0.11), leatherMat);
  backShell.position.set(0, -0.26, 0.29);
  backShell.rotation.x = -0.17;
  const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.72, 0.08), fabricMat);
  backPad.position.set(0, -0.29, 0.25);
  backPad.rotation.x = -0.17;
  seat.add(backShell, backPad);

  // Wrap-around shoulder wing bolsters
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.17), leatherMat);
  wingL.position.set(-0.25, -0.27, 0.23);
  wingL.rotation.set(-0.17, 0.28, 0.08);
  const wingR = wingL.clone();
  wingR.position.x = 0.25;
  wingR.rotation.set(-0.17, -0.28, -0.08);
  seat.add(wingL, wingR);

  // Integrated sci-fi winged headrest
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.12), leatherMat);
  headrest.position.set(0, 0.24, 0.37);
  headrest.rotation.x = -0.12;
  const hrAccent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.018), ledStripMat);
  hrAccent.position.set(0, 0.18, 0.31);
  seat.add(headrest, hrAccent);

  // Thin vertical glowing edge piping along shoulders
  const pipeL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.56, 0.014), ledStripMat);
  pipeL.position.set(-0.21, -0.2, 0.16);
  pipeL.rotation.x = -0.17;
  const pipeR = pipeL.clone();
  pipeR.position.x = 0.21;
  seat.add(pipeL, pipeR);

  return seat;
}

function buildHotasStick(
  chassisMat: THREE.Material,
  gripMat: THREE.Material,
  aluminumMat: THREE.Material,
  ledRingMat: THREE.Material,
  accentDotMat: THREE.Material
): { root: THREE.Group; stickPivot: THREE.Group } {
  const root = new THREE.Group();

  // Heavy sculpted octagonal base housing
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.055, 8), chassisMat);
  base.rotation.y = Math.PI / 8;
  root.add(base);

  // Glowing RGB/cyan octagonal base collar ring
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.0085, 8, 8), ledRingMat);
  glowRing.rotation.x = Math.PI * 0.5;
  glowRing.position.y = 0.029;
  root.add(glowRing);

  // Rubber bellows boot
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.06, 10), gripMat);
  boot.position.y = 0.05;
  root.add(boot);

  // Articulated joystick grip pivot
  const stickPivot = new THREE.Group();
  stickPivot.position.y = 0.065;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.19, 10), gripMat);
  shaft.position.set(0, 0.095, -0.006);
  shaft.rotation.x = -0.14;
  stickPivot.add(shaft);

  // Ergonomic palm rest wing
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.05), chassisMat);
  palm.position.set(0, 0.04, 0.014);
  stickPivot.add(palm);

  // Combat head / thumb hat cluster
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.066, 0.068), chassisMat);
  head.position.set(0, 0.19, -0.022);
  head.rotation.x = -0.22;
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.048, 0.024), aluminumMat);
  trigger.position.set(0, 0.145, -0.042);
  const hatLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), accentDotMat);
  hatLed.position.set(0, 0.225, -0.016);
  const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.02, 0.02), ledRingMat);
  sideBtn.position.set(0.028, 0.185, -0.018);
  stickPivot.add(head, trigger, hatLed, sideBtn);

  root.add(stickPivot);
  return { root, stickPivot };
}

/**
 * Twin-seat sci-fi interceptor cockpit matching the wraparound panoramic canopy style:
 * - 3-panel trapezoidal windshield + angled triangular side windows with thick A-pillars
 * - Electric-blue/violet ambient LED edge strips + exposed curved conduit cables
 * - Sculpted tri-screen recessed command dash (Left radar/alt graph, Center wide status, Right power)
 * - Sloping center console deck with auxiliary mini-screen, animated throttle quadrant, buttons & RGB keypad
 * - Twin HOTAS flight sticks on glowing octagonal bases (driver stick animates with steering & Autopilot!)
 * - Fully sealed cabin: carbon floor pan, rubber mats, aluminum pedals, racing bucket seats, rear bench/bulkhead
 * - Overhead roof console rail with 6 directly clickable toggle switches
 */
export function createCockpitRig(
  initialAccent: CockpitAccent,
  initialSuitTier: SuitTierId = 'standard'
): CockpitRig {
  const group = new THREE.Group();
  let currentSuitTier: SuitTierId = initialSuitTier;

  const carGroup = new THREE.Group();
  const bikeGroup = new THREE.Group();
  const taxiGroup = new THREE.Group();
  group.add(carGroup, bikeGroup, taxiGroup);

  const accentInfo = ACCENT_PRESETS.find((a) => a.id === initialAccent) ?? ACCENT_PRESETS[0];
  let accentHex = accentInfo.hex;
  let accentCss = accentInfo.css;

  const carbonTex = makeCarbonWeaveTexture();
  const matTex = makeFloorMatTexture();
  const keypadTex = makeKeypadTexture();
  const doorClusterTex = makeDoorClusterTexture();

  // Matte obsidian/charcoal PBR materials (balanced roughness so nothing blows out!)
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: carbonTex,
    roughness: 0.62,
    metalness: 0.25,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x151a24,
    roughness: 0.72,
    metalness: 0.14,
  });
  const armorTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1d2534,
    roughness: 0.42,
    metalness: 0.52,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x181e29,
    roughness: 0.78,
    metalness: 0.08,
  });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x222a38,
    roughness: 0.92,
    metalness: 0.02,
  });
  const headlinerMat = new THREE.MeshStandardMaterial({
    color: 0x111621,
    roughness: 0.88,
    metalness: 0.08,
  });
  const floorMatMat = new THREE.MeshStandardMaterial({
    map: matTex,
    roughness: 0.92,
    metalness: 0.05,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x8b98ab,
    roughness: 0.28,
    metalness: 0.88,
  });
  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x293242,
    roughness: 0.5,
    metalness: 0.62,
  });
  const pianoBlackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f18,
    roughness: 0.2,
    metalness: 0.62,
  });
  const dashBezelMat = new THREE.MeshStandardMaterial({
    color: 0x090e18,
    roughness: 0.45,
    metalness: 0.35,
  });

  // Electric blue / violet ambient edge LED strips (dimmed to emerald in Stealth mode)
  const accentStripMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.2,
  });
  const violetStripMat = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x6366f1,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.2,
  });
  const ledRingMat = new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false });
  const violetDotMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, toneMapped: false });

  // ==================================================================
  // SHARED DYNAMIC CANVAS DISPLAYS (Tri-Screen Dash + Auxiliary Screen)
  // ==================================================================
  const makeDisplay = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    return { canvas, ctx, tex, mat };
  };

  const leftDisp = makeDisplay(512, 256);   // Radar / Diagnostics / Altitude graph
  const centerDisp = makeDisplay(896, 336); // Enlarged clean Flight Status / Speed / ALT / Heading
  const rightDisp = makeDisplay(512, 256);  // Boost / Power cells / Systems
  const auxDisp = makeDisplay(256, 128);    // Console secondary status screen

  const switchDisposables: THREE.Texture[] = [];

  // ==================================================================
  // A. INTERCEPTOR TWIN-SEAT COCKPIT INTERIOR (Spectre V1 & Phantom-GT)
  // ==================================================================

  // 1. Interior Fill Lights (balanced cool cyan/indigo bounce — zero whiteout glare)
  const consoleFill = new THREE.PointLight(0x7dd3fc, 2.2, 4.6);
  consoleFill.position.set(0, -0.05, -0.35);
  const domeLight = new THREE.PointLight(0x818cf8, 1.55, 5.2);
  domeLight.position.set(0, 0.56, 0.18);
  const rearLight = new THREE.PointLight(0x60a5fa, 1.25, 4.8);
  rearLight.position.set(0, 0.35, 1.08);
  const footwellLight = new THREE.PointLight(0x38bdf8, 1.6, 3.6);
  footwellLight.position.set(-0.46, -0.58, -0.78);
  carGroup.add(consoleFill, domeLight, rearLight, footwellLight);

  // 2. Solid Carbon Floor Pan, Ribbed Floor Mats, Recessed Pedals & Footwell LEDs
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.12, 3.05), carbonMat);
  floorPan.position.set(0, -0.88, 0.16);
  carGroup.add(floorPan);

  const frontFirewall = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.92, 0.14), carbonMat);
  frontFirewall.position.set(0, -0.5, -1.24);
  carGroup.add(frontFirewall);

  const matL = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.84), floorMatMat);
  matL.rotation.x = -Math.PI * 0.5;
  matL.position.set(-0.56, -0.815, -0.34);
  const matR = matL.clone();
  matR.position.x = 0.56;
  carGroup.add(matL, matR);

  // Subtle glowing footwell LED strips under both sides of dash
  const footLedL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.014, 0.018), accentStripMat);
  footLedL.position.set(-0.54, -0.52, -0.98);
  const footLedR = footLedL.clone();
  footLedR.position.x = 0.54;
  carGroup.add(footLedL, footLedR);

  // Recessed brushed-aluminum pedals (driver side)
  const deadPedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.02), aluminumMat);
  deadPedal.position.set(-0.78, -0.7, -1.04);
  deadPedal.rotation.x = -0.55;
  const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.024), aluminumMat);
  brakePedal.position.set(-0.56, -0.68, -1.06);
  brakePedal.rotation.x = -0.45;
  const accelPedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.022), aluminumMat);
  accelPedal.position.set(-0.36, -0.7, -1.06);
  accelPedal.rotation.x = -0.52;
  carGroup.add(deadPedal, brakePedal, accelPedal);

  // 3. Three-Panel Panoramic Canopy Frame (Wide Trapezoid Center + Angled Triangular Side Windows)
  // Upper windshield header beam
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.28), headlinerMat);
  roofHeader.position.set(0, 0.68, -0.34);
  const headerLed = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.012, 0.016), accentStripMat);
  headerLed.position.set(0, 0.62, -0.42);
  carGroup.add(roofHeader, headerLed);

  // Thick sculpted inner A-pillars framing the wide central trapezoidal windshield
  const buildStrut = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(radius * 0.85, radius, len, 8);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  };

  const pillarSpecs: [THREE.Vector3, THREE.Vector3, number][] = [
    // Inner A-pillars (trapezoid center windshield)
    [new THREE.Vector3(-0.98, -0.22, -0.84), new THREE.Vector3(-0.68, 0.68, -0.34), 0.056],
    [new THREE.Vector3(0.98, -0.22, -0.84), new THREE.Vector3(0.68, 0.68, -0.34), 0.056],
    // Outer diagonal window frame bars (triangular side windows)
    [new THREE.Vector3(-1.18, -0.18, -0.18), new THREE.Vector3(-0.74, 0.66, -0.24), 0.048],
    [new THREE.Vector3(1.18, -0.18, -0.18), new THREE.Vector3(0.74, 0.66, -0.24), 0.048],
    // Roof side rails sweeping cleanly to rear bulkhead
    [new THREE.Vector3(-0.72, 0.68, -0.3), new THREE.Vector3(-0.88, 0.64, 1.5), 0.052],
    [new THREE.Vector3(0.72, 0.68, -0.3), new THREE.Vector3(0.88, 0.64, 1.5), 0.052],
    // B-pillars & rear C-pillars
    [new THREE.Vector3(-1.18, -0.22, 0.54), new THREE.Vector3(-0.82, 0.65, 0.62), 0.055],
    [new THREE.Vector3(1.18, -0.22, 0.54), new THREE.Vector3(0.82, 0.65, 0.62), 0.055],
    [new THREE.Vector3(-1.16, -0.22, 1.48), new THREE.Vector3(-0.86, 0.64, 1.5), 0.075],
    [new THREE.Vector3(1.16, -0.22, 1.48), new THREE.Vector3(0.86, 0.64, 1.5), 0.075],
  ];
  pillarSpecs.forEach(([p1, p2, r]) => {
    carGroup.add(buildStrut(p1, p2, r, armorTrimMat));
  });

  // Thin glowing electric-blue / violet canopy LED edge strips tracing inner window frames
  const ledEdgeSpecs: [THREE.Vector3, THREE.Vector3, THREE.Material][] = [
    [new THREE.Vector3(-0.92, -0.2, -0.82), new THREE.Vector3(-0.64, 0.64, -0.36), accentStripMat],
    [new THREE.Vector3(0.92, -0.2, -0.82), new THREE.Vector3(0.64, 0.64, -0.36), accentStripMat],
    [new THREE.Vector3(-1.12, -0.16, -0.18), new THREE.Vector3(-0.7, 0.62, -0.26), violetStripMat],
    [new THREE.Vector3(1.12, -0.16, -0.18), new THREE.Vector3(0.7, 0.62, -0.26), violetStripMat],
  ];
  ledEdgeSpecs.forEach(([p1, p2, m]) => {
    carGroup.add(buildStrut(p1, p2, 0.0085, m));
  });

  // Full solid roof headliner panel connecting front header to rear bulkhead (NO missing roof!)
  const roofMain = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 1.94), headlinerMat);
  roofMain.position.set(0, 0.71, 0.6);
  carGroup.add(roofMain);

  // Subtle recessed roof spine trim & dome strip
  const roofSpine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 1.48), armorTrimMat);
  roofSpine.position.set(0, 0.66, 0.68);
  const roofLedL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 1.24), violetStripMat);
  roofLedL.position.set(-0.2, 0.66, 0.68);
  const roofLedR = roofLedL.clone();
  roofLedR.position.x = 0.2;
  carGroup.add(roofSpine, roofLedL, roofLedR);

  // Exposed curved conduit cables sweeping along lower left & right door sills up into A-pillars
  for (const side of [-1, 1]) {
    for (let cIdx = 0; cIdx < 3; cIdx++) {
      const yOff = cIdx * 0.028;
      const xIn = side * (1.07 - cIdx * 0.016);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xIn, -0.34 + yOff, 0.28),
        new THREE.Vector3(xIn, -0.36 + yOff, -0.36),
        new THREE.Vector3(side * (0.98 - cIdx * 0.014), -0.26 + yOff, -0.78),
        new THREE.Vector3(side * (0.91 - cIdx * 0.012), -0.04 + yOff, -0.75),
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 18, 0.012, 6, false),
        cIdx === 1 ? aluminumMat : conduitMat
      );
      carGroup.add(tube);
    }
  }

  // 4. Sculpted Curved Command Dashboard + Enlarged Zero-Clip Tri-Screen Displays
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.36, 0.64), dashMat);
  dashBase.position.set(0, -0.45, -1.04);
  const dashLowerTrim = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.28, 0.34), carbonMat);
  dashLowerTrim.position.set(0, -0.66, -1.08);
  // Dash cowling brow lowered slightly for commanding downward view into the city below!
  const dashNoseLip = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.048, 0.24), armorTrimMat);
  dashNoseLip.position.set(0, -0.34, -0.89);
  dashNoseLip.rotation.x = 0.14;
  carGroup.add(dashBase, dashLowerTrim, dashNoseLip);

  // Thin ambient LED edge strip tucked neatly BELOW the display row
  const dashEdgeLed = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.012, 0.014), accentStripMat);
  dashEdgeLed.position.set(0, -0.342, -0.768);
  carGroup.add(dashEdgeLed);

  // Angled left & right outer dash cheeks wrapping smoothly into doors
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.56), dashMat);
  cheekL.position.set(-1.04, -0.38, -0.86);
  cheekL.rotation.y = 0.38;
  const cheekR = cheekL.clone();
  cheekR.position.x = 1.04;
  cheekR.rotation.y = -0.38;
  carGroup.add(cheekL, cheekR);

  // Left Screen: Radar / Diagnostics / Altitude graph (clean 8cm gap from center screen)
  const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.042), dashBezelMat);
  leftFrame.position.set(-0.77, -0.155, -0.8);
  leftFrame.rotation.set(-0.14, 0.24, 0);
  const leftScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.215), leftDisp.mat);
  leftScreen.position.z = 0.023;
  leftFrame.add(leftScreen);
  carGroup.add(leftFrame);

  // Enlarged BIG Center Flight Display: lowered slightly to open up panoramic city sightline
  const centerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.34, 0.05), dashBezelMat);
  centerFrame.position.set(0, -0.125, -0.89);
  centerFrame.rotation.x = -0.14;
  const centerScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.3), centerDisp.mat);
  centerScreen.position.z = 0.027;
  centerFrame.add(centerScreen);
  carGroup.add(centerFrame);

  // Mounting pedestal connecting center screen solidly down into the dash
  const screenStalk = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), armorTrimMat);
  screenStalk.position.set(0, -0.295, -0.92);
  carGroup.add(screenStalk);

  // Right Screen: Boost / Power levels / System readouts (clean 8cm gap from center screen)
  const rightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.042), dashBezelMat);
  rightFrame.position.set(0.77, -0.155, -0.8);
  rightFrame.rotation.set(-0.14, -0.24, 0);
  const rightScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.215), rightDisp.mat);
  rightScreen.position.z = 0.023;
  rightFrame.add(rightScreen);
  carGroup.add(rightFrame);

  // Auxiliary square button clusters positioned outside the screen row (zero overlap)
  const btnColors = [0x38bdf8, 0xfbbf24, 0x34d399, 0x818cf8];
  for (const side of [-1, 1]) {
    const cluster = new THREE.Group();
    cluster.position.set(side * 1.04, -0.22, -0.68);
    cluster.rotation.set(-0.12, side * -0.5, 0);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.024), pianoBlackMat);
    cluster.add(backing);
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.03, 0.015),
        new THREE.MeshBasicMaterial({ color: btnColors[i], toneMapped: false })
      );
      b.position.set((col - 0.5) * 0.042, (row - 0.5) * 0.048, 0.014);
      cluster.add(b);
    }
    carGroup.add(cluster);
  }

  // 5. Sloping Wide Center Console Command Deck (Aux Screen + Throttle + Buttons + RGB Keypad)
  const consoleSlope = new THREE.Group();
  consoleSlope.position.set(0, -0.5, -0.62);
  consoleSlope.rotation.x = 0.58;
  const slopeBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.44), dashMat);
  consoleSlope.add(slopeBody);

  // Small tilted secondary status mini-screen right below center wide display
  const auxFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.16), dashBezelMat);
  auxFrame.position.set(0, 0.048, -0.08);
  const auxScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.13), auxDisp.mat);
  auxScreen.rotation.x = -Math.PI * 0.5;
  auxScreen.position.y = 0.017;
  auxFrame.add(auxScreen);
  consoleSlope.add(auxFrame);

  // Row of illuminated square tactile buttons below aux screen
  const cmdColors = [0x38bdf8, 0x34d399, 0xfbbf24, 0xf43f5e, 0x818cf8];
  for (let i = 0; i < 5; i++) {
    const key = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.02, 0.044),
      new THREE.MeshBasicMaterial({ color: cmdColors[i], toneMapped: false })
    );
    key.position.set((i - 2) * 0.068, 0.046, 0.11);
    consoleSlope.add(key);
  }
  carGroup.add(consoleSlope);

  // Main horizontal center bridge tunnel running between the seats all the way to the rear
  const tunnelMain = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 1.98), dashMat);
  tunnelMain.position.set(0, -0.69, 0.48);
  const tunnelTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 1.94), armorTrimMat);
  tunnelTop.position.set(0, -0.47, 0.48);
  const tunnelLedL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1.88), accentStripMat);
  tunnelLedL.position.set(-0.225, -0.46, 0.48);
  const tunnelLedR = tunnelLedL.clone();
  tunnelLedR.position.x = 0.225;
  carGroup.add(tunnelMain, tunnelTop, tunnelLedL, tunnelLedR);

  // Chunky Interactive Physical 3D Accelerator / Throttle Lever
  // Dragging forward pushes up along track (green/cyan), pulling back slows/reverses (red/amber)
  const throttleTrackTex = makeThrottleTrackTexture();
  const throttleTrack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.38), pianoBlackMat);
  throttleTrack.position.set(-0.08, -0.435, -0.26);

  const throttleDeckPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.33),
    new THREE.MeshBasicMaterial({ map: throttleTrackTex, toneMapped: false })
  );
  throttleDeckPlate.rotation.x = -Math.PI * 0.5;
  throttleDeckPlate.position.set(-0.125, -0.409, -0.26);

  const trackSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.012, 0.3),
    new THREE.MeshBasicMaterial({ color: 0x050810 })
  );
  trackSlot.position.set(-0.055, -0.41, -0.26);

  // Dynamic glowing forward (green/cyan) & reverse (amber/red) track indicator rails
  const fwdTrackMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25, toneMapped: false });
  const fwdTrackBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.13), fwdTrackMat);
  fwdTrackBar.position.set(-0.032, -0.408, -0.33);

  const revTrackMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.25, toneMapped: false });
  const revTrackBar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.13), revTrackMat);
  revTrackBar.position.set(-0.032, -0.408, -0.19);

  const thKnobLedMat = new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false });
  const throttleLever = new THREE.Group();
  throttleLever.position.set(-0.055, -0.425, -0.26);
  const thArm = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.155, 0.044), aluminumMat);
  thArm.position.y = 0.075;
  const thGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.185, 14), leatherMat);
  thGrip.rotation.z = Math.PI * 0.5;
  thGrip.position.y = 0.148;
  const thEndCapL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 12), aluminumMat);
  thEndCapL.rotation.z = Math.PI * 0.5;
  thEndCapL.position.set(-0.092, 0.148, 0);
  const thEndCapR = thEndCapL.clone();
  thEndCapR.position.x = 0.092;
  const thLed = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.014, 0.02), thKnobLedMat);
  thLed.position.set(0, 0.165, -0.028);
  throttleLever.add(thArm, thGrip, thEndCapL, thEndCapR, thLed);

  // Generous invisible touch/pointer raycast grab target covering the lever + track
  const throttleHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 0.44),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  throttleHitMesh.position.set(-0.07, -0.32, -0.26);
  carGroup.add(throttleTrack, throttleDeckPlate, trackSlot, fwdTrackBar, revTrackBar, throttleLever, throttleHitMesh);

  // Secondary bank of glowing tactile buttons beside throttle
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.018, 0.036),
        new THREE.MeshBasicMaterial({
          color: (r + c) % 2 === 0 ? 0x38bdf8 : 0xfbbf24,
          toneMapped: false,
        })
      );
      btn.position.set(0.085 + c * 0.06, -0.435, -0.32 + r * 0.062);
      carGroup.add(btn);
    }
  }

  // Miniature Backlit RGB/Cyan Mechanical Keypad embedded on center bridge
  const keypadFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.16), pianoBlackMat);
  keypadFrame.position.set(0, -0.44, 0.02);
  const keypadPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.135),
    new THREE.MeshBasicMaterial({ map: keypadTex, toneMapped: false })
  );
  keypadPlane.rotation.x = -Math.PI * 0.5;
  keypadPlane.position.y = 0.012;
  keypadFrame.add(keypadPlane);
  carGroup.add(keypadFrame);

  // Padded center armrest behind the keypad
  const armrestPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.44), leatherMat);
  armrestPad.position.set(0, -0.41, 0.4);
  carGroup.add(armrestPad);

  // 6. Open-Top U-Shaped Aviation Steering Yoke (Raised higher into lower windshield frame!)
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.44, 12), armorTrimMat);
  steeringColumn.rotation.x = Math.PI * 0.5 - 0.14;
  steeringColumn.position.set(-0.46, -0.09, -0.66);
  carGroup.add(steeringColumn);

  const carWheel = new THREE.Group();
  carWheel.position.set(-0.46, -0.015, -0.49);
  carWheel.rotation.x = -0.20;

  // Contoured matte-black leather U-shaped open-top yoke rim (flat bottom, sweeping upward horns)
  const yokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.185, 0.088, 0.008),  // Left horn tip (open top!)
    new THREE.Vector3(-0.188, -0.012, 0.012), // Left flight grip middle
    new THREE.Vector3(-0.155, -0.105, 0.006), // Left lower bend
    new THREE.Vector3(-0.072, -0.132, 0.0),   // Flat bottom left
    new THREE.Vector3(0.072, -0.132, 0.0),    // Flat bottom right
    new THREE.Vector3(0.155, -0.105, 0.006),  // Right lower bend
    new THREE.Vector3(0.188, -0.012, 0.012),  // Right flight grip middle
    new THREE.Vector3(0.185, 0.088, 0.008),   // Right horn tip (open top!)
  ]);
  const yokeRim = new THREE.Mesh(new THREE.TubeGeometry(yokeCurve, 44, 0.021, 12, false), leatherMat);
  carWheel.add(yokeRim);

  // Sculpted rounded horn end-caps with subtle brushed metallic ring collars
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), leatherMat);
    cap.position.set(side * 0.185, 0.09, 0.008);
    cap.scale.set(0.95, 1.25, 1.05);
    const innerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 6, 16), aluminumMat);
    innerCollar.rotation.x = Math.PI * 0.5;
    innerCollar.position.set(side * 0.185, 0.076, 0.008);
    carWheel.add(cap, innerCollar);
  }

  // Brushed metallic/silver trim highlights tracing the inner lower bends
  for (const side of [-1, 1]) {
    const trimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.082, -0.116, 0.018),
      new THREE.Vector3(side * 0.142, -0.093, 0.022),
      new THREE.Vector3(side * 0.168, -0.044, 0.024),
    ]);
    const trimMesh = new THREE.Mesh(new THREE.TubeGeometry(trimCurve, 12, 0.0055, 6, false), aluminumMat);
    carWheel.add(trimMesh);
  }

  // Wide beveled matte-black trapezoid center hub bridging left & right horns
  const hubShape = new THREE.Shape();
  hubShape.moveTo(-0.088, 0.042);
  hubShape.lineTo(0.088, 0.042);
  hubShape.lineTo(0.068, -0.042);
  hubShape.lineTo(-0.068, -0.042);
  hubShape.closePath();
  const hubGeom = new THREE.ExtrudeGeometry(hubShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  hubGeom.translate(0, 0, -0.012);
  const yokeHub = new THREE.Mesh(hubGeom, dashMat);
  carWheel.add(yokeHub);

  // Subtle horizontal electric-blue LED accent strip along upper edge of the trapezoid hub
  const hubBlueLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.156, 0.009, 0.01),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  hubBlueLed.position.set(0, 0.035, 0.034);
  carWheel.add(hubBlueLed);

  // Crisp subtle horizontal emblem stripe inside hub face
  const hubEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.004), aluminumMat);
  hubEmblem.position.set(0, -0.002, 0.035);
  carWheel.add(hubEmblem);

  // Twin glossy-black angled spoke pods carrying tiny backlit white button icons
  const podTexL = makeYokePodTexture('left');
  const podTexR = makeYokePodTexture('right');
  switchDisposables.push(podTexL, podTexR, throttleTrackTex);

  for (const side of [-1, 1]) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 0.128, 0.004, 0.012);
    podGroup.rotation.z = side * -0.14;
    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.056, 0.028), pianoBlackMat);
    const podFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.078, 0.044),
      new THREE.MeshBasicMaterial({ map: side === -1 ? podTexL : podTexR, toneMapped: false })
    );
    podFace.position.z = 0.0155;
    podGroup.add(podBody, podFace);
    carWheel.add(podGroup);
  }

  // Metallic lower spoke bridging flat bottom into center hub
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.016, 0.02), aluminumMat);
  lowerTrim.position.set(0, -0.046, 0.008);
  carWheel.add(lowerTrim);

  // Shared cybernetic/tactical robotic hands gripping left & right yoke horns + throttle shift hand!
  let yokeLeftHand: THREE.Group = createPlayerHands(currentSuitTier, 'left', 'grip');
  let yokeRightHand: THREE.Group = createPlayerHands(currentSuitTier, 'right', 'grip');
  let throttleHand: THREE.Group = createPlayerHands(currentSuitTier, 'right', 'grip');

  const mountHandsOnYoke = () => {
    yokeLeftHand.position.set(-0.19, 0.012, 0.055);
    yokeLeftHand.rotation.set(0.18, 0.22, -Math.PI * 0.42);
    yokeLeftHand.scale.setScalar(0.92);
    carWheel.add(yokeLeftHand);

    yokeRightHand.position.set(0.19, 0.012, 0.055);
    yokeRightHand.rotation.set(0.18, -0.22, Math.PI * 0.42);
    yokeRightHand.scale.setScalar(0.92);
    carWheel.add(yokeRightHand);

    throttleHand.visible = false;
    throttleHand.scale.setScalar(0.92);
    carGroup.add(throttleHand);
  };
  mountHandsOnYoke();

  // Subtle dynamic rain streaks sheet layered gently over the panoramic windshield
  const rainCanvas = document.createElement('canvas');
  rainCanvas.width = 256;
  rainCanvas.height = 256;
  const rctx = rainCanvas.getContext('2d')!;
  rctx.clearRect(0, 0, 256, 256);
  rctx.strokeStyle = 'rgba(191, 228, 255, 0.55)';
  rctx.lineWidth = 1.6;
  for (let i = 0; i < 64; i++) {
    const rx = ((i * 73) % 256);
    const ry = ((i * 119) % 256);
    const len = 18 + (i % 5) * 9;
    rctx.beginPath();
    rctx.moveTo(rx, ry);
    rctx.lineTo(rx - 2, ry + len);
    rctx.stroke();
  }
  const windshieldRainTex = new THREE.CanvasTexture(rainCanvas);
  windshieldRainTex.wrapS = THREE.RepeatWrapping;
  windshieldRainTex.wrapT = THREE.RepeatWrapping;
  windshieldRainTex.repeat.set(2.4, 1.3);
  switchDisposables.push(windshieldRainTex);
  const windshieldRainMat = new THREE.MeshBasicMaterial({
    map: windshieldRainTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const windshieldRainPane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.92), windshieldRainMat);
  windshieldRainPane.position.set(0, 0.24, -0.62);
  windshieldRainPane.rotation.x = 0.55;
  carGroup.add(windshieldRainPane);

  carGroup.add(carWheel);

  // Clean passenger-side sculpted dash grab handle
  const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 10), aluminumMat);
  grabBar.rotation.z = Math.PI * 0.5;
  grabBar.position.set(0.54, -0.34, -0.68);
  const grabMountL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.12), armorTrimMat);
  grabMountL.position.set(0.35, -0.34, -0.74);
  const grabMountR = grabMountL.clone();
  grabMountR.position.x = 0.73;
  carGroup.add(grabBar, grabMountL, grabMountR);

  // 7. Twin High-Back Sci-Fi Racing Bucket Seats + Rear Bench & Solid Bulkhead
  const driverSeat = buildInterceptorSeat(fabricMat, leatherMat, aluminumMat, accentStripMat);
  driverSeat.position.set(-0.48, 0, 0.04);
  const passengerSeat = buildInterceptorSeat(fabricMat, leatherMat, aluminumMat, accentStripMat);
  passengerSeat.position.set(0.48, 0, 0.04);
  carGroup.add(driverSeat, passengerSeat);

  // Rear lounge bench & solid armored bulkhead panel
  const rearBase = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.56), fabricMat);
  rearBase.position.set(0, -0.68, 1.06);
  const rearBack = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.88, 0.16), fabricMat);
  rearBack.position.set(0, -0.24, 1.38);
  rearBack.rotation.x = -0.14;
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.66, 0.18), dashMat);
  rearBulkhead.position.set(0, -0.06, 1.56);
  const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.42), carbonMat);
  parcelShelf.position.set(0, 0.14, 1.44);
  const rearAccent = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.016, 0.016), violetStripMat);
  rearAccent.position.set(0, 0.2, 1.48);
  carGroup.add(rearBase, rearBack, rearBulkhead, parcelShelf, rearAccent);

  // 8. Solid Armored Left & Right Side Door Panels with Glowing Multi-Button Clusters
  const doorClusterMat = new THREE.MeshBasicMaterial({ map: doorClusterTex, toneMapped: false });
  for (const side of [-1, 1]) {
    const doorWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 2.54), dashMat);
    doorWall.position.set(side * 1.18, -0.52, 0.24);
    const sillTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 2.48), armorTrimMat);
    sillTop.position.set(side * 1.14, -0.16, 0.22);
    const sillLed = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 2.3), accentStripMat);
    sillLed.position.set(side * 1.03, -0.16, 0.2);
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 1.24), leatherMat);
    armrest.position.set(side * 1.04, -0.34, 0.16);

    // Recessed backlit door switch cluster panel
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.105), doorClusterMat);
    panel.rotation.x = -Math.PI * 0.5;
    panel.rotation.z = side * Math.PI * 0.5;
    panel.position.set(side * 1.05, -0.292, -0.24);

    carGroup.add(doorWall, sillTop, sillLed, armrest, panel);
  }

  // Real movable Left & Right sliding side window glass panes inside the door frames!
  const sideWinGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.14,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sideWindowPanes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const winGrp = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.72, 1.38), sideWinGlassMat);
    const topSeal = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 1.38), aluminumMat);
    topSeal.position.y = 0.36;
    winGrp.add(glass, topSeal);
    winGrp.position.set(side * 1.15, 0.22, 0.02);
    carGroup.add(winGrp);
    sideWindowPanes.push(winGrp);
  }

  // Twin Retractable Nose/Wing Laser Emitters (extend forward when WEAPONS ARM is active!)
  const cannonFlashMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0, toneMapped: false });
  const cannonGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const cg = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.56, 10), armorTrimMat);
    barrel.rotation.x = Math.PI * 0.5;
    const tipGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.14, 8), ledRingMat);
    tipGlow.rotation.x = Math.PI * 0.5;
    tipGlow.position.z = -0.26;
    const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), cannonFlashMat);
    muzzleFlash.position.z = -0.34;
    cg.add(barrel, tipGlow, muzzleFlash);
    cg.position.set(side * 0.94, -0.26, -1.16);
    carGroup.add(cg);
    cannonGroups.push(cg);
  }

  // 9. Overhead Roof Console Rail with 8 Directly Clickable Backlit Toggle Switches
  const overheadConsole = new THREE.Group();
  overheadConsole.position.set(0, 0.61, -0.26);
  overheadConsole.rotation.x = 0.58;
  const overheadBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 0.085), pianoBlackMat);
  const overheadTrim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.025, 0.095), aluminumMat);
  overheadTrim.position.y = -0.135;
  overheadConsole.add(overheadBody, overheadTrim);
  carGroup.add(overheadConsole);

  const switchSpecs: { id: SwitchId; label: string; color: string; hex: number; x: number; isRedGuard?: boolean }[] = [
    { id: 'lights', label: 'LIGHTS', color: '#fef08a', hex: 0xfde047, x: -0.62 },
    { id: 'hoverLock', label: 'HOVER', color: '#7dd3fc', hex: 0x38bdf8, x: -0.445 },
    { id: 'stealth', label: 'STEALTH', color: '#6ee7b7', hex: 0x34d399, x: -0.27 },
    { id: 'scanner', label: 'SCAN', color: '#c4b5fd', hex: 0xa78bfa, x: -0.095 },
    { id: 'windowsDown', label: 'WIN', color: '#67e8f9', hex: 0x22d3ee, x: 0.085 },
    { id: 'weaponsArmed', label: 'WPN', color: '#fca5a5', hex: 0xf43f5e, x: 0.265 },
    { id: 'boostArmed', label: 'BOOST', color: '#fda4af', hex: 0xfb7185, x: 0.445, isRedGuard: true },
    { id: 'autopilot', label: 'AUTO', color: '#fcd34d', hex: 0xfbbf24, x: 0.62 },
  ];

  const carSwitches: SwitchVisual[] = [];
  const hitMeshesCar: THREE.Mesh[] = [];

  switchSpecs.forEach((spec) => {
    const tex = makeSwitchLabelTexture(spec.label, spec.color);
    switchDisposables.push(tex);
    const holder = new THREE.Group();
    holder.position.set(spec.x, 0, 0.044);

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.145, 0.056),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    );
    plate.position.set(0, -0.078, 0.004);
    holder.add(plate);

    const ledMat = new THREE.MeshBasicMaterial({ color: spec.hex, toneMapped: false });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.012), ledMat);
    led.position.set(0, 0.088, 0.006);
    holder.add(led);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.022), aluminumMat);
    holder.add(bezel);

    const lever = new THREE.Group();
    lever.position.set(0, 0, 0.01);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.07, 8), aluminumMat);
    stick.rotation.x = Math.PI * 0.5;
    stick.position.set(0, 0, 0.035);
    lever.add(stick);
    holder.add(lever);

    let guard: THREE.Object3D | undefined;
    if (spec.isRedGuard) {
      guard = new THREE.Group();
      guard.position.set(0, 0.05, 0.01);
      const hood = new THREE.Mesh(
        new THREE.BoxGeometry(0.072, 0.088, 0.068),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4, transparent: true, opacity: 0.82 })
      );
      hood.position.set(0, -0.04, 0.034);
      guard.add(hood);
      holder.add(guard);
    }

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.22, 0.14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, 0, 0.05);
    hitMesh.userData.switchId = spec.id;
    holder.add(hitMesh);

    overheadConsole.add(holder);
    hitMeshesCar.push(hitMesh);
    carSwitches.push({
      id: spec.id,
      hitMesh,
      lever,
      ledMat,
      guard,
      currentAngle: 0,
      baseColor: spec.hex,
    });
  });

  // ==================================================================
  // B. VIPER-X OPEN-AIR HOVERBIKE VIEW
  // ==================================================================
  const bikeBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 2.2), carbonMat);
  bikeBody.position.set(0, -0.7, -0.2);
  const bikeNose = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.65), pianoBlackMat);
  bikeNose.position.set(0, -0.52, -0.96);
  bikeNose.rotation.x = 0.26;
  const bikeSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 1.05), leatherMat);
  bikeSeat.position.set(0, -0.5, 0.35);
  bikeGroup.add(bikeBody, bikeNose, bikeSeat);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.24, 0.02),
    new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.34, depthWrite: false })
  );
  visor.position.set(0, -0.31, -0.94);
  visor.rotation.x = -0.5;
  bikeGroup.add(visor);

  const bikeHudFrame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.03), dashBezelMat);
  bikeHudFrame.position.set(0, -0.36, -0.82);
  bikeHudFrame.rotation.x = -0.38;
  const bikeHudScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.19), centerDisp.mat);
  bikeHudScreen.position.z = 0.017;
  bikeHudFrame.add(bikeHudScreen);
  bikeGroup.add(bikeHudFrame);

  const bikeBars = new THREE.Group();
  bikeBars.position.set(0, -0.45, -0.62);
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 10), aluminumMat);
  crossBar.rotation.z = Math.PI * 0.5;
  const gripBL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 10), leatherMat);
  gripBL.rotation.z = Math.PI * 0.5;
  gripBL.position.set(-0.46, 0.02, 0.05);
  gripBL.rotation.y = 0.22;
  const gripBR = gripBL.clone();
  gripBR.position.x = 0.46;
  gripBR.rotation.y = -0.22;
  bikeBars.add(crossBar, gripBL, gripBR);
  bikeGroup.add(bikeBars);

  const bikeSwitches: SwitchVisual[] = [];
  const hitMeshesBike: THREE.Mesh[] = [];
  [
    { id: 'lights' as SwitchId, label: 'BEAM', color: '#fef08a', hex: 0xfde047, x: -0.26 },
    { id: 'boostArmed' as SwitchId, label: 'BOOST', color: '#fda4af', hex: 0xf43f5e, x: 0 },
    { id: 'autopilot' as SwitchId, label: 'AUTO', color: '#fcd34d', hex: 0xfbbf24, x: 0.26 },
  ].forEach((d) => {
    const tex = makeSwitchLabelTexture(d.label, d.color);
    switchDisposables.push(tex);
    const holder = new THREE.Group();
    holder.position.set(d.x, 0.055, 0.02);
    const ledMat = new THREE.MeshBasicMaterial({ color: d.hex, toneMapped: false });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.05), ledMat);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.042), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plate.rotation.x = -0.6;
    plate.position.set(0, 0.015, 0.045);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.switchId = d.id;
    holder.add(btn, plate, hit);
    bikeBars.add(holder);
    hitMeshesBike.push(hit);
    bikeSwitches.push({ id: d.id, hitMesh: hit, lever: btn, ledMat, currentAngle: 0, baseColor: d.hex });
  });

  // ==================================================================
  // C. AERO-TAXI SEALED PASSENGER CABIN
  // ==================================================================
  const taxiFloor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 2.6), carbonMat);
  taxiFloor.position.set(0, -0.84, 0.15);
  const taxiRoof = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.08, 2.2), headlinerMat);
  taxiRoof.position.set(0, 0.68, 0.15);
  const taxiRear = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.4, 0.16), leatherMat);
  taxiRear.position.set(0, -0.15, 1.38);
  const taxiDash = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.36, 0.56), leatherMat);
  taxiDash.position.set(0, -0.45, -1.0);
  const taxiBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.025, 0.03), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  taxiBar.position.set(0, -0.26, -0.72);
  const taxiLight = new THREE.PointLight(0xfde68a, 1.4, 4.5);
  taxiLight.position.set(0, 0.4, 0.2);
  const droidBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), aluminumMat);
  droidBody.position.set(-0.42, -0.28, -0.72);
  const droidHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), aluminumMat);
  droidHead.position.set(-0.42, 0.02, -0.72);
  const droidEye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.05), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  droidEye.position.set(-0.42, 0.03, -0.6);
  taxiGroup.add(taxiFloor, taxiRoof, taxiRear, taxiDash, taxiBar, taxiLight, droidBody, droidHead, droidEye);

  // Floating 3D Holographic Waypoint Chevron
  const waypointArrow = new THREE.Group();
  waypointArrow.position.set(0, 0.18, -1.05);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    toneMapped: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 4), arrowMat);
  cone.rotation.x = Math.PI * 0.5;
  cone.position.z = 0.035;
  const tailRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.005, 6, 16), arrowMat);
  tailRing.position.z = -0.018;
  waypointArrow.add(cone, tailRing);
  group.add(waypointArrow);

  // Peripheral speed streaks (boost sensation)
  const streakCount = 22;
  const streakGroup = new THREE.Group();
  const streakMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0, depthWrite: false });
  const streaks: { mesh: THREE.Mesh; speed: number; z: number }[] = [];
  const streakGeom = new THREE.BoxGeometry(0.006, 0.006, 0.45);
  for (let i = 0; i < streakCount; i++) {
    const angle = (i / streakCount) * Math.PI * 2;
    const dist = 0.82 + (i % 4) * 0.14;
    const z = -1.2 - Math.random() * 2.0;
    const mesh = new THREE.Mesh(streakGeom, streakMat);
    mesh.position.set(Math.cos(angle) * dist * 1.4, Math.sin(angle) * dist * 0.72, z);
    streakGroup.add(mesh);
    streaks.push({ mesh, speed: 6 + Math.random() * 5, z });
  }
  group.add(streakGroup);

  // ------------------------------------------------------------------
  // Tri-Screen + Console Aux Display Renderers
  // ------------------------------------------------------------------
  const altHistory: number[] = new Array(24).fill(48);
  let activeView: VehicleId | 'taxi' = 'spectre';
  let hudAccum = 0;
  let smoothSteer = 0;
  let smoothThrottle = 0;
  const _localTarget = new THREE.Vector3();

  const applyViewVisibility = () => {
    carGroup.visible = activeView === 'spectre' || activeView === 'phantomgt';
    bikeGroup.visible = activeView === 'viperx';
    taxiGroup.visible = activeView === 'taxi';
    waypointArrow.position.x = activeView === 'viperx' ? 0 : -0.44;
  };
  applyViewVisibility();

  const drawScreens = (
    elapsed: number,
    speedKmh: number,
    altitudeM: number,
    headingDeg: number,
    boostCharge: number,
    dist: number,
    hasTarget: boolean,
    isStealth: boolean,
    autopilotEngaged: boolean,
    autopilotLabel: string,
    switches: SwitchStates
  ) => {
    const primary = isStealth ? '#34d399' : accentCss;
    const secondary = isStealth ? '#10b981' : '#818cf8';
    const bg = isStealth ? '#040e0b' : '#060c18';

    // Update altitude sparkline ring buffer
    altHistory.shift();
    altHistory.push(altitudeM);

    // 1. LEFT SCREEN: Live Radar Sweep + Altitude Profile Graph
    {
      const { ctx, tex } = leftDisp;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 500, 244);

      // Circular radar scope
      const cx = 132;
      const cy = 128;
      const rad = 88;
      ctx.strokeStyle = 'rgba(125,211,252,0.28)';
      ctx.lineWidth = 2;
      for (const frac of [0.35, 0.68, 1]) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad * frac, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Crosshair lines
      ctx.beginPath();
      ctx.moveTo(cx - rad, cy);
      ctx.lineTo(cx + rad, cy);
      ctx.moveTo(cx, cy - rad);
      ctx.lineTo(cx, cy + rad);
      ctx.stroke();

      // Rotating radar sweep wedge
      const sweep = (elapsed * 2.2) % (Math.PI * 2);
      ctx.fillStyle = isStealth ? 'rgba(52,211,153,0.24)' : 'rgba(56,189,248,0.26)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rad, sweep - 0.55, sweep);
      ctx.closePath();
      ctx.fill();

      // Player dot
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();

      // Right side: Altitude graph & diagnostics
      ctx.fillStyle = primary;
      ctx.font = '700 20px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ALT PROFILE', 252, 42);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 32px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(altitudeM)} M`, 252, 80);

      // Altitude sparkline chart
      ctx.strokeStyle = secondary;
      ctx.fillStyle = isStealth ? 'rgba(16,185,129,0.2)' : 'rgba(129,140,248,0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const gx = 252;
      const gy = 196;
      const gw = 232;
      const gh = 86;
      ctx.moveTo(gx, gy);
      for (let i = 0; i < altHistory.length; i++) {
        const px = gx + (i / (altHistory.length - 1)) * gw;
        const py = gy - Math.min(1, altHistory[i] / 460) * gh;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(gx + gw, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(switches.hoverLock ? 'HOVER LOCK: ON' : 'HOVER LOCK: FREE', 252, 228);

      tex.needsUpdate = true;
    }

    // 2. ENLARGED CENTER WIDE SCREEN: Crisp Speed / Heading / Target / Altitude / Autopilot Active
    {
      const { ctx, tex } = centerDisp;
      const W = 896;
      const H = 336;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const borderCol = autopilotEngaged ? '#fbbf24' : primary;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, W - 16, H - 16);

      // Top status bar
      ctx.fillStyle = autopilotEngaged ? 'rgba(251,191,36,0.22)' : isStealth ? 'rgba(16,185,129,0.18)' : 'rgba(56,189,248,0.16)';
      ctx.fillRect(14, 14, W - 28, 60);
      ctx.fillStyle = autopilotEngaged ? '#fde68a' : '#e0f2fe';
      ctx.font = '700 30px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        autopilotEngaged
          ? `AUTOPILOT ACTIVE · ${(autopilotLabel || 'CRUISE').toUpperCase()}`
          : hasTarget
            ? 'NAV LOCKED · INTERCEPTOR ONLINE'
            : 'FLIGHT SYSTEMS NOMINAL',
        W * 0.5,
        45
      );

      // Crisp vertical dividers
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(298, 92);
      ctx.lineTo(298, 272);
      ctx.moveTo(598, 92);
      ctx.lineTo(598, 272);
      ctx.stroke();

      // Speed (Left third)
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 94px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(speedKmh)}`, 154, 168);
      ctx.fillStyle = primary;
      ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('KM/H', 154, 240);

      // Heading / Target (Middle third)
      if (hasTarget) {
        ctx.fillStyle = '#fde047';
        ctx.font = '700 72px Oxanium, system-ui, sans-serif';
        ctx.fillText(`${Math.round(dist)}m`, 448, 168);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`TARGET · ${String(Math.round(headingDeg)).padStart(3, '0')}°`, 448, 240);
      } else {
        ctx.fillStyle = primary;
        ctx.font = '700 78px Oxanium, system-ui, sans-serif';
        ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, 448, 168);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('HEADING', 448, 240);
      }

      // Altitude (Right third)
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 94px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(altitudeM)}`, 742, 168);
      ctx.fillStyle = primary;
      ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('ALT M', 742, 240);

      // Clean integrated boost bar inside screen bottom
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(36, 286, W - 72, 20);
      ctx.fillStyle = !switches.boostArmed ? '#64748b' : boostCharge < 0.25 ? '#fb7185' : borderCol;
      ctx.fillRect(36, 286, Math.max(10, (W - 72) * boostCharge), 20);

      tex.needsUpdate = true;
    }

    // 3. RIGHT SCREEN: Boost / Power Levels & System Readouts
    {
      const { ctx, tex } = rightDisp;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 500, 244);

      ctx.textAlign = 'left';
      ctx.fillStyle = primary;
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.fillText('THRUST & POWER', 28, 42);

      // Boost gauge
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 30px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(boostCharge * 100)}%`, 382, 42);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(28, 58, 452, 24);
      ctx.fillStyle = boostCharge < 0.25 ? '#fb7185' : switches.boostArmed ? primary : '#64748b';
      ctx.fillRect(28, 58, Math.max(6, 452 * boostCharge), 24);

      // Power cell bars
      const cells = [
        { label: 'DRIVE', val: Math.min(1, speedKmh / 340), col: '#38bdf8' },
        { label: 'SHIELD', val: 0.94, col: '#818cf8' },
        { label: 'BEAMS', val: switches.lights ? 1.0 : 0.08, col: '#fde047' },
        { label: 'STEALTH', val: switches.stealth ? 1.0 : 0.14, col: '#34d399' },
      ];
      cells.forEach((cell, idx) => {
        const y = 108 + idx * 34;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 16px Oxanium, system-ui, sans-serif';
        ctx.fillText(cell.label, 28, y + 14);
        ctx.fillStyle = '#162033';
        ctx.fillRect(136, y, 344, 18);
        ctx.fillStyle = isStealth ? '#34d399' : cell.col;
        ctx.fillRect(136, y, Math.max(6, 344 * cell.val), 18);
      });

      tex.needsUpdate = true;
    }

    // 4. CONSOLE AUXILIARY MINI-SCREEN
    {
      const { ctx, tex } = auxDisp;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 248, 120);

      // Compass arc dial
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(64, 68, 38, 0, Math.PI * 2);
      ctx.stroke();
      const rad = THREE.MathUtils.degToRad(headingDeg - 90);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(64, 68);
      ctx.lineTo(64 + Math.cos(rad) * 32, 68 + Math.sin(rad) * 32);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(autopilotEngaged ? 'AUTO' : 'MANL', 124, 52);
      ctx.fillStyle = switches.boostArmed ? '#34d399' : '#fb7185';
      ctx.font = '600 18px Oxanium, system-ui, sans-serif';
      ctx.fillText(switches.boostArmed ? 'BST ARMED' : 'BST SAFE', 124, 88);

      tex.needsUpdate = true;
    }
  };

  // Glowing clickable 3D Window Up/Down rocker switches on BOTH driver door armrest & center console!
  const winRockerLedMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false });
  const addWindowRocker = (x: number, y: number, z: number) => {
    const rGrp = new THREE.Group();
    rGrp.position.set(x, y, z);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 0.09), pianoBlackMat);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.024), winRockerLedMat);
    led.position.y = 0.012;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.15), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.switchId = 'windowsDown';
    rGrp.add(frame, led, hit);
    carGroup.add(rGrp);
    hitMeshesCar.push(hit);
  };
  addWindowRocker(-1.04, -0.285, -0.06); // Driver door armrest switch
  addWindowRocker(0.14, -0.425, -0.11);  // Center console switch

  drawScreens(0, 0, 48, 0, 1, 0, false, false, false, '', {
    lights: true,
    hoverLock: true,
    stealth: false,
    scanner: false,
    boostArmed: true,
    autopilot: false,
    windowsDown: false,
    weaponsArmed: true,
  });

  const setAccent = (accent: CockpitAccent) => {
    const found = ACCENT_PRESETS.find((a) => a.id === accent) ?? ACCENT_PRESETS[0];
    accentHex = found.hex;
    accentCss = found.css;
    accentStripMat.color.setHex(accentHex);
    accentStripMat.emissive.setHex(accentHex);
    ledRingMat.color.setHex(accentHex);
  };

  const setSuitTier = (tier: SuitTierId) => {
    if (tier === currentSuitTier) return;
    currentSuitTier = tier;
    disposeObject3D(yokeLeftHand);
    disposeObject3D(yokeRightHand);
    disposeObject3D(throttleHand);
    carWheel.remove(yokeLeftHand, yokeRightHand);
    carGroup.remove(throttleHand);
    yokeLeftHand = createPlayerHands(currentSuitTier, 'left', 'grip');
    yokeRightHand = createPlayerHands(currentSuitTier, 'right', 'grip');
    throttleHand = createPlayerHands(currentSuitTier, 'right', 'grip');
    mountHandsOnYoke();
  };

  const setVehicleView = (view: VehicleId | 'taxi') => {
    activeView = view;
    applyViewVisibility();
  };

  let throttleGrabbed = false;

  const raycastSwitch = (raycaster: THREE.Raycaster): SwitchId | null => {
    const list =
      activeView === 'viperx' ? hitMeshesBike : activeView === 'taxi' ? [] : hitMeshesCar;
    if (list.length === 0) return null;
    const hits = raycaster.intersectObjects(list, false);
    if (hits.length > 0 && hits[0].object.userData.switchId) {
      return hits[0].object.userData.switchId as SwitchId;
    }
    return null;
  };

  const raycastThrottle = (raycaster: THREE.Raycaster): boolean => {
    if (!carGroup.visible) return false;
    const hits = raycaster.intersectObject(throttleHitMesh, false);
    return hits.length > 0;
  };

  const setThrottleGrabbed = (grabbed: boolean): void => {
    throttleGrabbed = grabbed;
  };

  let cannonFlashTimer = 0;
  let windowSlide = 0;
  let weaponExtend = 1;
  let throttleHandHold = 0;
  let prevThrottleInput = 0;
  const _rightHandWorld = new THREE.Vector3();
  const triggerCannonFlash = (): void => {
    cannonFlashTimer = 0.09;
  };

  const update: CockpitRig['update'] = ({
    dt,
    elapsed,
    steerInput,
    throttleInput,
    speedKmh,
    altitudeM,
    headingDeg = 0,
    boostCharge,
    boosting,
    hasTarget,
    targetLocalDir,
    targetDistance,
    targetIsGold,
    switches,
    isStealth,
    autopilotEngaged,
    autopilotLabel,
    showDriverHands = true,
    rainIntensity = 0,
  }) => {
    smoothSteer = THREE.MathUtils.damp(smoothSteer, steerInput, 9, dt);
    smoothThrottle = THREE.MathUtils.damp(smoothThrottle, throttleInput, 7, dt);

    // Subtle rain streak shimmer on panoramic windshield
    windshieldRainMat.opacity = THREE.MathUtils.damp(
      windshieldRainMat.opacity,
      rainIntensity * (switches.windowsDown ? 0.14 : 0.34),
      4,
      dt
    );
    if (windshieldRainMat.opacity > 0.01) {
      windshieldRainTex.offset.y = (windshieldRainTex.offset.y + dt * (1.2 + speedKmh * 0.008)) % 1;
      windshieldRainTex.offset.x = Math.sin(elapsed * 0.9) * 0.04;
    }

    if (carGroup.visible) {
      // Animate real sliding side windows down into door sill or up cleanly
      windowSlide = THREE.MathUtils.damp(windowSlide, switches.windowsDown ? 1 : 0, 5.5, dt);
      for (let i = 0; i < sideWindowPanes.length; i++) {
        sideWindowPanes[i].position.y = 0.22 - windowSlide * 0.68;
      }
      winRockerLedMat.color.setHex(switches.windowsDown ? 0x34d399 : 0x22d3ee);

      // Animate twin retractable nose laser emitters + flash!
      weaponExtend = THREE.MathUtils.damp(weaponExtend, switches.weaponsArmed ? 1 : 0, 7, dt);
      for (let i = 0; i < cannonGroups.length; i++) {
        cannonGroups[i].position.z = -1.0 - weaponExtend * 0.34;
      }
      if (cannonFlashTimer > 0) {
        cannonFlashTimer = Math.max(0, cannonFlashTimer - dt);
        cannonFlashMat.opacity = 0.92;
      } else {
        cannonFlashMat.opacity = 0;
      }

      // Open-top aviation yoke rotates smoothly left/right and tilts gently with pitch/throttle
      carWheel.rotation.z = smoothSteer * 0.92;
      carWheel.rotation.x = -0.20 + smoothThrottle * 0.075;

      // Driver tactical gloved hands on yoke (+ smooth shift right hand to 3D throttle lever when adjusting!)
      const throttleChanging = throttleGrabbed || Math.abs(throttleInput - prevThrottleInput) > 0.08;
      prevThrottleInput = throttleInput;
      if (throttleChanging) throttleHandHold = 0.55;
      else throttleHandHold = Math.max(0, throttleHandHold - dt);

      const reachingThrottle = showDriverHands && (throttleGrabbed || throttleHandHold > 0.01);
      yokeLeftHand.visible = showDriverHands;
      yokeRightHand.visible = showDriverHands && !reachingThrottle;
      throttleHand.visible = reachingThrottle;
      if (reachingThrottle) {
        _rightHandWorld.set(
          throttleLever.position.x + 0.02,
          throttleLever.position.y + 0.165,
          throttleLever.position.z + 0.06
        );
        throttleHand.position.lerp(_rightHandWorld, 1 - Math.exp(-16 * dt));
        throttleHand.rotation.set(-0.28, 0.35, -0.08);
      }

      // Interactive physical 3D center-console throttle lever + dynamic track indicator LEDs
      const targetThZ = -0.26 - smoothThrottle * 0.115 - (boosting ? 0.025 : 0);
      throttleLever.position.z = THREE.MathUtils.damp(throttleLever.position.z, targetThZ, throttleGrabbed ? 22 : 12, dt);

      if (smoothThrottle > 0.06 || boosting) {
        const fwdBoost = boosting ? 1 : THREE.MathUtils.clamp(smoothThrottle, 0, 1);
        fwdTrackMat.color.setHex(boosting ? 0x38bdf8 : 0x34d399);
        fwdTrackMat.opacity = 0.35 + fwdBoost * 0.65;
        revTrackMat.opacity = 0.14;
        thKnobLedMat.color.setHex(boosting ? 0x38bdf8 : 0x34d399);
      } else if (smoothThrottle < -0.06) {
        const revAmt = THREE.MathUtils.clamp(-smoothThrottle, 0, 1);
        revTrackMat.color.setHex(revAmt > 0.5 ? 0xf43f5e : 0xfbbf24);
        revTrackMat.opacity = 0.35 + revAmt * 0.65;
        fwdTrackMat.opacity = 0.14;
        thKnobLedMat.color.setHex(revAmt > 0.5 ? 0xf43f5e : 0xfbbf24);
      } else {
        fwdTrackMat.opacity = throttleGrabbed ? 0.5 : 0.2;
        revTrackMat.opacity = throttleGrabbed ? 0.5 : 0.2;
        thKnobLedMat.color.setHex(throttleGrabbed ? 0xfef08a : isStealth ? 0x34d399 : accentHex);
      }

      // Stealth mode dims cabin lighting cleanly to tactical green
      accentStripMat.emissiveIntensity = isStealth ? 0.32 : 0.78;
      violetStripMat.emissiveIntensity = isStealth ? 0.22 : 0.68;
      consoleFill.intensity = isStealth ? 0.75 : 2.2;
      domeLight.intensity = isStealth ? 0.55 : 1.55;
      rearLight.intensity = isStealth ? 0.45 : 1.25;
      footwellLight.intensity = isStealth ? 0.55 : 1.6;

      if (isStealth) {
        accentStripMat.color.setHex(0x34d399);
        accentStripMat.emissive.setHex(0x10b981);
        violetStripMat.color.setHex(0x10b981);
        violetStripMat.emissive.setHex(0x059669);
        ledRingMat.color.setHex(0x34d399);
        consoleFill.color.setHex(0x34d399);
      } else {
        accentStripMat.color.setHex(accentHex);
        accentStripMat.emissive.setHex(accentHex);
        violetStripMat.color.setHex(0x818cf8);
        violetStripMat.emissive.setHex(0x6366f1);
        ledRingMat.color.setHex(autopilotEngaged ? 0xfbbf24 : accentHex);
        consoleFill.color.setHex(0x7dd3fc);
      }

      for (const sw of carSwitches) {
        const isOn = switches[sw.id];
        const targetAng = isOn ? -0.46 : 0.46;
        sw.currentAngle = THREE.MathUtils.damp(sw.currentAngle, targetAng, 14, dt);
        sw.lever.rotation.x = sw.currentAngle;
        sw.ledMat.color.setHex(isOn ? sw.baseColor : 0x263142);
        if (sw.guard) {
          sw.guard.rotation.x = THREE.MathUtils.damp(sw.guard.rotation.x, isOn ? -1.25 : 0, 10, dt);
        }
      }
    }

    if (bikeGroup.visible) {
      bikeBars.rotation.z = smoothSteer * 0.42;
      bikeBars.rotation.x = smoothThrottle * 0.08;
      for (const sw of bikeSwitches) {
        const isOn = switches[sw.id];
        sw.ledMat.color.setHex(isOn ? sw.baseColor : 0x263142);
      }
    }

    waypointArrow.visible = hasTarget && activeView !== 'taxi';
    if (waypointArrow.visible) {
      arrowMat.color.setHex(targetIsGold ? 0xfbbf24 : isStealth ? 0x34d399 : accentHex);
      _localTarget.copy(waypointArrow.position).add(targetLocalDir);
      waypointArrow.lookAt(_localTarget);
      waypointArrow.position.y = 0.18 + Math.sin(elapsed * 3.5) * 0.01;
    }

    const streakAlpha = boosting ? 0.34 : THREE.MathUtils.clamp((speedKmh - 210) / 140, 0, 0.14);
    streakMat.opacity = THREE.MathUtils.damp(streakMat.opacity, streakAlpha, 10, dt);
    if (streakMat.opacity > 0.01) {
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        s.z += s.speed * (boosting ? 2.2 : 1.0) * dt;
        if (s.z > -0.4) s.z = -3.2;
        s.mesh.position.z = s.z;
      }
    }

    hudAccum += dt;
    if (hudAccum >= 0.09) {
      hudAccum = 0;
      drawScreens(
        elapsed,
        speedKmh,
        altitudeM,
        headingDeg,
        boostCharge,
        targetDistance,
        hasTarget,
        isStealth,
        autopilotEngaged,
        autopilotLabel,
        switches
      );
    }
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
    leftDisp.tex.dispose();
    centerDisp.tex.dispose();
    rightDisp.tex.dispose();
    auxDisp.tex.dispose();
    carbonTex.dispose();
    matTex.dispose();
    keypadTex.dispose();
    doorClusterTex.dispose();
    switchDisposables.forEach((t) => t.dispose());
  };

  return {
    group,
    setAccent,
    setSuitTier,
    setVehicleView,
    raycastSwitch,
    raycastThrottle,
    setThrottleGrabbed,
    triggerCannonFlash,
    update,
    dispose,
  };
}
