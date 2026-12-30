import * as THREE from 'three';
import type { AutopilotPhase, CockpitAccent, SuitTierId, SwitchId, SwitchStates, VehicleId } from './types';
import { ACCENT_PRESETS } from './types';
import { createPlayerHands, disposeObject3D } from './playerGear';
import { buildSmartWatchHardware, type HoloWatchState } from './holoWatch';
import { animateHumanoid, buildSculptedHumanoid } from './humanoid';

export interface CockpitRig {
  group: THREE.Group;
  setAccent: (accent: CockpitAccent) => void;
  setSuitTier: (tier: SuitTierId) => void;
  setVehicleView: (view: VehicleId | 'taxi' | 'prologue') => void;
  raycastSwitch: (raycaster: THREE.Raycaster) => SwitchId | null;
  raycastThrottle: (raycaster: THREE.Raycaster) => boolean;
  getWatchHitMesh: () => THREE.Object3D | null;
  getWatchWorldPos: (out: THREE.Vector3) => THREE.Vector3 | null;
  setWatchVisible: (visible: boolean) => void;
  setThrottleGrabbed: (grabbed: boolean) => void;
  triggerCannonFlash: () => void;
  update: (params: {
    dt: number;
    elapsed: number;
    steerInput: number;
    throttleInput: number;
    verticalInput?: number;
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
    autopilotPhase?: AutopilotPhase;
    autopilotDestName?: string;
    autopilotDestDist?: number;
    autopilotEtaSec?: number;
    watchState?: HoloWatchState;
    showDriverHands?: boolean;
    camLocalPos?: THREE.Vector3;
    camLocalQuat?: THREE.Quaternion;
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
  ctx.fillStyle = '#0c121d';
  ctx.fillRect(0, 0, 160, 56);
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 2;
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

function makeStartButtonTexture(isOn: boolean): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.42, 16, s * 0.5, s * 0.5, 128);
  if (isOn) {
    grad.addColorStop(0, '#b91c1c');
    grad.addColorStop(0.72, '#7f1d1d');
    grad.addColorStop(1, '#450a0a');
  } else {
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.72, '#b91c1c');
    grad.addColorStop(1, '#580c0c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Crisp inner status ring (emerald when running, bright white/red when stopped)
  ctx.strokeStyle = isOn ? '#6ee7b7' : '#fecaca';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, 96, 0, Math.PI * 2);
  ctx.stroke();

  // Power symbol at top
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(s * 0.5, 82, 21, -Math.PI * 0.25, Math.PI * 1.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.5, 55);
  ctx.lineTo(s * 0.5, 80);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 28px Oxanium, system-ui, sans-serif';
  ctx.fillText('ENGINE', s * 0.5, 134);
  ctx.fillStyle = isOn ? '#6ee7b7' : '#fef2f2';
  ctx.font = '700 34px Oxanium, system-ui, sans-serif';
  ctx.fillText(isOn ? 'STOP' : 'START', s * 0.5, 174);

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

  // 1. Interior Fill Lights (toned down & positioned away from hands so gloves NEVER blow out white!)
  const consoleFill = new THREE.PointLight(0x7dd3fc, 0.55, 4.2, 1.5);
  consoleFill.position.set(0, -0.34, -0.72);
  const domeLight = new THREE.PointLight(0x818cf8, 0.68, 5.2, 1.4);
  domeLight.position.set(0, 0.58, 0.28);
  const rearLight = new THREE.PointLight(0x60a5fa, 0.55, 4.8, 1.4);
  rearLight.position.set(0, 0.35, 1.12);
  const footwellLight = new THREE.PointLight(0x38bdf8, 0.62, 3.2, 1.6);
  footwellLight.position.set(-0.46, -0.62, -0.84);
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
  // Upper windshield header beam (tucked forward so the driver ceiling switch grid sits completely clear!)
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.16), headlinerMat);
  roofHeader.position.set(0, 0.69, -0.42);
  const headerLed = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.01, 0.014), accentStripMat);
  headerLed.position.set(0, 0.64, -0.45);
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

  const spectreYokeVisuals = new THREE.Group();
  carWheel.add(spectreYokeVisuals);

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
  spectreYokeVisuals.add(yokeRim);

  // Sculpted rounded horn end-caps with subtle brushed metallic ring collars
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), leatherMat);
    cap.position.set(side * 0.185, 0.09, 0.008);
    cap.scale.set(0.95, 1.25, 1.05);
    const innerCollar = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 6, 16), aluminumMat);
    innerCollar.rotation.x = Math.PI * 0.5;
    innerCollar.position.set(side * 0.185, 0.076, 0.008);
    spectreYokeVisuals.add(cap, innerCollar);
  }

  // Brushed metallic/silver trim highlights tracing the inner lower bends
  for (const side of [-1, 1]) {
    const trimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.082, -0.116, 0.018),
      new THREE.Vector3(side * 0.142, -0.093, 0.022),
      new THREE.Vector3(side * 0.168, -0.044, 0.024),
    ]);
    const trimMesh = new THREE.Mesh(new THREE.TubeGeometry(trimCurve, 12, 0.0055, 6, false), aluminumMat);
    spectreYokeVisuals.add(trimMesh);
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
  spectreYokeVisuals.add(yokeHub);

  // Subtle horizontal electric-blue LED accent strip along upper edge of the trapezoid hub
  const hubBlueLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.156, 0.009, 0.01),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  hubBlueLed.position.set(0, 0.035, 0.034);
  spectreYokeVisuals.add(hubBlueLed);

  // Crisp subtle horizontal emblem stripe inside hub face
  const hubEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.004), aluminumMat);
  hubEmblem.position.set(0, -0.002, 0.035);
  spectreYokeVisuals.add(hubEmblem);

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
    spectreYokeVisuals.add(podGroup);
  }

  // Metallic lower spoke bridging flat bottom into center hub
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.016, 0.02), aluminumMat);
  lowerTrim.position.set(0, -0.046, 0.008);
  spectreYokeVisuals.add(lowerTrim);

  // --- PHANTOM-GT: Luxury Flat-Bottom D-Ring Grand-Tourer Steering Wheel ---
  const phantomGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a442,
    roughness: 0.24,
    metalness: 0.9,
  });
  const phantomWalnutMat = new THREE.MeshStandardMaterial({
    color: 0x4e321e,
    roughness: 0.36,
    metalness: 0.12,
  });
  const phantomWheelVisuals = new THREE.Group();
  phantomWheelVisuals.visible = false;
  const gtRingCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.165, 0),
    new THREE.Vector3(0.135, 0.125, 0.004),
    new THREE.Vector3(0.185, 0, 0.006),
    new THREE.Vector3(0.135, -0.115, 0.004),
    new THREE.Vector3(0, -0.132, 0.0),
    new THREE.Vector3(-0.135, -0.115, 0.004),
    new THREE.Vector3(-0.185, 0, 0.006),
    new THREE.Vector3(-0.135, 0.125, 0.004),
  ], true);
  const gtRim = new THREE.Mesh(new THREE.TubeGeometry(gtRingCurve, 48, 0.02, 12, true), leatherMat);
  const gtTopMarker = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), phantomGoldMat);
  gtTopMarker.rotation.y = Math.PI * 0.5;
  gtTopMarker.position.set(0, 0.165, 0);
  const gtHub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.045, 20), leatherMat);
  gtHub.rotation.x = Math.PI * 0.5;
  gtHub.position.z = 0.012;
  const gtCrest = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 20), phantomGoldMat);
  gtCrest.position.z = 0.036;
  const gtSpokeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.018), phantomGoldMat);
  gtSpokeL.position.set(-0.11, 0.006, 0.006);
  const gtSpokeR = gtSpokeL.clone();
  gtSpokeR.position.x = 0.11;
  const gtSpokeBot = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.092, 0.018), phantomWalnutMat);
  gtSpokeBot.position.set(0, -0.088, 0.005);
  phantomWheelVisuals.add(gtRim, gtTopMarker, gtHub, gtCrest, gtSpokeL, gtSpokeR, gtSpokeBot);
  carWheel.add(phantomWheelVisuals);

  // --- PROLOGUE_CAR: Rugged 3-Spoke Deep-Dish Smuggler Steering Wheel ---
  const smugglerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x525b68,
    roughness: 0.42,
    metalness: 0.82,
  });
  const hazardOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  const prologueWheelVisuals = new THREE.Group();
  prologueWheelVisuals.visible = false;
  const prRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.019, 12, 36), leatherMat);
  const prStripe = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.007, 8, 14), hazardOrangeMat);
  prStripe.rotation.y = Math.PI * 0.5;
  prStripe.position.set(0, 0.175, 0);
  const prHub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.058, 14), smugglerSteelMat);
  prHub.rotation.x = Math.PI * 0.5;
  prHub.position.z = 0.015;
  const prCap = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), hazardOrangeMat);
  prCap.position.z = 0.046;
  const prSpokeL = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.032, 0.016), smugglerSteelMat);
  prSpokeL.position.set(-0.1, -0.012, 0.002);
  prSpokeL.rotation.z = 0.14;
  const prSpokeR = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.032, 0.016), smugglerSteelMat);
  prSpokeR.position.set(0.1, -0.012, 0.002);
  prSpokeR.rotation.z = -0.14;
  const prSpokeBot = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.138, 0.016), smugglerSteelMat);
  prSpokeBot.position.set(0, -0.105, 0.002);
  prologueWheelVisuals.add(prRim, prStripe, prHub, prCap, prSpokeL, prSpokeR, prSpokeBot);
  // Explicit 9-and-3 grip sockets inside the rotating/pitching steering wheel
  const prologueLeftGripSocket = new THREE.Object3D();
  prologueLeftGripSocket.position.set(-0.172, 0.012, 0.008);
  const prologueRightGripSocket = new THREE.Object3D();
  prologueRightGripSocket.position.set(0.172, 0.012, 0.008);
  prologueWheelVisuals.add(prologueLeftGripSocket, prologueRightGripSocket);
  carWheel.add(prologueWheelVisuals);

  // Sculpted VEX driver raised +0.16m in bucket seat so shoulders align naturally with dash & eyes sit just below passenger cam
  const vexDriverRig = buildSculptedHumanoid({ preset: 'vex', seated: true, scale: 0.84 });
  const vexDriverFigure = vexDriverRig.group;
  vexDriverFigure.position.set(-0.48, -0.37, -0.02);
  vexDriverFigure.visible = false;
  carGroup.add(vexDriverFigure);

  // Preallocated zero-GC scratch math for Vex's per-frame 2-bone hands-on-wheel IK
  const _vexNegY = new THREE.Vector3(0, -1, 0);
  const _vexGripWorld = new THREE.Vector3();
  const _vexWristLocal = new THREE.Vector3();
  const _vexDiff = new THREE.Vector3();
  const _vexFwd = new THREE.Vector3();
  const _vexPerp = new THREE.Vector3();
  const _vexPole = new THREE.Vector3();
  const _vexElbow = new THREE.Vector3();
  const _vexArmDir = new THREE.Vector3();
  const _vexForeDir = new THREE.Vector3();
  const _vexInvArmQ = new THREE.Quaternion();

  const solveVexArmIK = (
    torso: THREE.Group,
    arm: THREE.Group,
    forearm: THREE.Group,
    gripSocket: THREE.Object3D,
    side: -1 | 1
  ) => {
    const l1 = 0.255;
    const l2 = 0.270;
    gripSocket.getWorldPosition(_vexGripWorld);
    _vexWristLocal.copy(_vexGripWorld);
    torso.worldToLocal(_vexWristLocal);

    _vexDiff.subVectors(_vexWristLocal, arm.position);
    const maxReach = l1 + l2 - 0.004;
    const dist = THREE.MathUtils.clamp(_vexDiff.length(), 0.08, maxReach);
    _vexFwd.copy(_vexDiff).normalize();

    const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    // Natural outward & downward elbow bend
    _vexPole.set(side * 0.56, -0.82, 0.16);
    const dot = _vexPole.dot(_vexFwd);
    _vexPerp.copy(_vexPole).addScaledVector(_vexFwd, -dot);
    if (_vexPerp.lengthSq() < 1e-5) _vexPerp.set(side, -1, 0).normalize();
    else _vexPerp.normalize();

    _vexElbow.copy(arm.position).addScaledVector(_vexFwd, l1 * cosA).addScaledVector(_vexPerp, l1 * sinA);

    _vexArmDir.subVectors(_vexElbow, arm.position).normalize();
    arm.quaternion.setFromUnitVectors(_vexNegY, _vexArmDir);

    _vexInvArmQ.copy(arm.quaternion).invert();
    _vexForeDir.subVectors(_vexWristLocal, _vexElbow);
    if (_vexForeDir.lengthSq() > 1e-6) {
      _vexForeDir.normalize().applyQuaternion(_vexInvArmQ);
      forearm.quaternion.setFromUnitVectors(_vexNegY, _vexForeDir);
    }
  };

  // Natural sculpted human hands on the yoke with sleek 3D Smartwatch-Phone permanently anchored to left wrist
  const carWatchHW = buildSmartWatchHardware(initialAccent);
  const bikeWatchHW = buildSmartWatchHardware(initialAccent);
  const yokeLeftHand = new THREE.Group();
  let leftGripMesh: THREE.Group = createPlayerHands(currentSuitTier, 'left', 'grip', { omitSleeve: true, cockpitGlove: false });
  let leftWatchMesh: THREE.Group = createPlayerHands(currentSuitTier, 'left', 'watch', { omitSleeve: true, cockpitGlove: false });
  let yokeRightHand: THREE.Group = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });
  let throttleHand: THREE.Group = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });

  let watchVisible = false;
  const attachCockpitWatch = (target: THREE.Group, hw: ReturnType<typeof buildSmartWatchHardware>) => {
    hw.group.visible = watchVisible;
    const anchor = target.getObjectByName('watchAnchor');
    if (anchor) {
      hw.group.position.set(0, 0, 0);
      hw.group.rotation.set(0, 0, 0);
      anchor.add(hw.group);
    } else {
      hw.group.position.set(0, 0.02, 0.068);
      hw.group.rotation.set(0, 0, 0);
      target.add(hw.group);
    }
  };

  // Explicit yoke hand orientation matching exact vertical horn bar at (±0.188, -0.012, 0.012, r=0.021):
  // Local +Z = wrist, -Z = curled fingers wrapping forward around front of grip, +Y = knuckles outward, -Y = palm flush on tube.
  const yokeLeftSocket = new THREE.Object3D();
  yokeLeftSocket.position.set(-0.204, -0.008, 0.026);
  yokeLeftSocket.rotation.set(-0.08, -0.10, Math.PI * 0.46);
  carWheel.add(yokeLeftSocket);

  // Raised watch-inspection pose held slightly closer & above the steering yoke rim
  // so it never clips the wheel and stays aligned below the floating hologram bottom-edge.
  const leftWatchSocket = new THREE.Object3D();
  leftWatchSocket.rotation.order = 'YXZ';
  leftWatchSocket.position.set(-0.402, 0.068, -0.455);
  leftWatchSocket.rotation.set(0.08, -1.48, -0.28);
  carGroup.add(leftWatchSocket);

  const mountHandsOnYoke = () => {
    yokeLeftHand.position.set(-0.204, -0.008, 0.026);
    yokeLeftHand.rotation.set(-0.08, -0.10, Math.PI * 0.46);
    yokeLeftHand.scale.setScalar(0.92);
    leftWatchMesh.visible = false;
    leftGripMesh.visible = true;
    yokeLeftHand.add(leftGripMesh, leftWatchMesh);
    attachCockpitWatch(yokeLeftHand, carWatchHW);
    // Mounted on carGroup so it smoothly detaches from the rotating yoke to lift the watch!
    carGroup.add(yokeLeftHand);

    yokeRightHand.position.set(0.204, -0.008, 0.026);
    yokeRightHand.rotation.set(-0.08, 0.10, -Math.PI * 0.46);
    yokeRightHand.scale.setScalar(0.92);
    carWheel.add(yokeRightHand);

    throttleHand.visible = false;
    throttleHand.scale.setScalar(0.92);
    carGroup.add(throttleHand);
  };
  mountHandsOnYoke();

  // Connected First-Person Seated Character Upper Body (matte-carbon torso, shoulders, articulated IK arms!)
  // Seated flush against the driver seat backrest (-0.48, 0, 0.04) — NO head/neck above y=0.06 so camera never clips!
  const suitTorsoMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.84,
    metalness: 0.14,
  });
  const suitArmorMat = new THREE.MeshStandardMaterial({
    color: 0x1f2633,
    roughness: 0.62,
    metalness: 0.28,
  });
  const suitSeamMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.42,
    roughness: 0.35,
    metalness: 0.1,
  });

  const pilotBody = new THREE.Group();
  // Torso seated snugly in driver bucket seat (slightly behind driver eye at x=-0.46, y=0.30, z=-0.04)
  const torsoMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.38, 10, 18), suitTorsoMat);
  torsoMain.scale.set(1.18, 1.0, 0.68);
  torsoMain.position.set(-0.48, -0.34, 0.18);
  torsoMain.rotation.x = -0.14;
  pilotBody.add(torsoMain);

  // Sculpted matte-carbon chest armor panel & subtle thin cyan collar seam
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.08), suitArmorMat);
  chestPlate.position.set(-0.48, -0.22, 0.06);
  chestPlate.rotation.x = -0.18;
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 10, 22), suitArmorMat);
  collarRing.rotation.x = Math.PI * 0.5 - 0.14;
  collarRing.position.set(-0.48, -0.055, 0.16);
  const chestSeamL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.18, 0.01), suitSeamMat);
  chestSeamL.position.set(-0.56, -0.22, 0.02);
  chestSeamL.rotation.set(-0.18, 0, -0.18);
  const chestSeamR = chestSeamL.clone();
  chestSeamR.position.x = -0.40;
  chestSeamR.rotation.z = 0.18;
  pilotBody.add(chestPlate, collarRing, chestSeamL, chestSeamR);

  // Seated thigh bolsters resting naturally on the seat cushion toward pedals
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.34, 8, 14), suitTorsoMat);
    thigh.rotation.x = Math.PI * 0.5 - 0.08;
    thigh.position.set(-0.48 + side * 0.11, -0.60, -0.08);
    pilotBody.add(thigh);
  }

  // Helper: 2-bone articulated arm segment builder (tapered organic flight-suit sleeves + elbow armor pad)
  const makeArmSegment = (rNear: number, rFar: number) => {
    const pts = [
      new THREE.Vector2(rNear * 0.9, 0.0),
      new THREE.Vector2(rNear, 0.18),
      new THREE.Vector2((rNear + rFar) * 0.52, 0.55),
      new THREE.Vector2(rFar, 0.9),
      new THREE.Vector2(rFar * 0.92, 1.0),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.rotateX(Math.PI * 0.5); // points along +Z for easy lookAt!
    const grp = new THREE.Group();
    const mesh = new THREE.Mesh(geo, suitTorsoMat);
    mesh.scale.set(1.0, 0.88, 1.0);
    grp.add(mesh);
    return grp;
  };

  interface ArticulatedArmRig {
    shoulderPos: THREE.Vector3;
    poleHint: THREE.Vector3;
    l1: number;
    l2: number;
    shoulderCap: THREE.Mesh;
    upper: THREE.Group;
    elbowPad: THREE.Mesh;
    forearm: THREE.Group;
  }

  const buildArmRig = (parent: THREE.Group, sx: number, sy: number, sz: number, side: -1 | 1): ArticulatedArmRig => {
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 12), suitArmorMat);
    shoulderCap.scale.set(1.05, 0.92, 1.05);
    shoulderCap.position.set(sx, sy, sz);
    const upper = makeArmSegment(0.066, 0.052);
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), suitTorsoMat);
    elbowPad.scale.set(1.0, 0.9, 1.12);
    const forearm = makeArmSegment(0.052, 0.036);
    parent.add(shoulderCap, upper, elbowPad, forearm);
    return {
      shoulderPos: new THREE.Vector3(sx, sy, sz),
      poleHint: new THREE.Vector3(side * 0.42, -0.58, 0.16),
      l1: 0.34,
      l2: 0.36,
      shoulderCap,
      upper,
      elbowPad,
      forearm,
    };
  };

  const carArmL = buildArmRig(pilotBody, -0.71, -0.10, 0.14, -1);
  const carArmR = buildArmRig(pilotBody, -0.25, -0.10, 0.14, 1);
  carGroup.add(pilotBody);

  // Preallocated vectors for zero-GC analytical 2-bone IK solver
  const _ikDiff = new THREE.Vector3();
  const _ikFwd = new THREE.Vector3();
  const _ikPerp = new THREE.Vector3();
  const _ikElbow = new THREE.Vector3();
  const _ikTarget = new THREE.Vector3();
  const _ikWristAnchor = new THREE.Vector3();

  const solveArmIK = (rig: ArticulatedArmRig, wristTarget: THREE.Vector3) => {
    _ikDiff.subVectors(wristTarget, rig.shoulderPos);
    const maxReach = rig.l1 + rig.l2 - 0.01;
    const dist = THREE.MathUtils.clamp(_ikDiff.length(), 0.1, maxReach);
    _ikFwd.copy(_ikDiff).normalize();

    const cosA = THREE.MathUtils.clamp(
      (rig.l1 * rig.l1 + dist * dist - rig.l2 * rig.l2) / (2 * rig.l1 * dist),
      -1,
      1
    );
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    // Orthogonal elbow pole projection
    const dot = rig.poleHint.dot(_ikFwd);
    _ikPerp.copy(rig.poleHint).addScaledVector(_ikFwd, -dot);
    if (_ikPerp.lengthSq() < 1e-5) _ikPerp.set(0, -1, 0);
    else _ikPerp.normalize();

    _ikElbow.copy(rig.shoulderPos)
      .addScaledVector(_ikFwd, rig.l1 * cosA)
      .addScaledVector(_ikPerp, rig.l1 * sinA);

    rig.upper.position.copy(rig.shoulderPos);
    rig.upper.lookAt(rig.upper.parent ? rig.upper.parent.localToWorld(_ikTarget.copy(_ikElbow)) : _ikElbow);
    rig.upper.scale.set(1, 1, rig.l1);

    rig.elbowPad.position.copy(_ikElbow);

    rig.forearm.position.copy(_ikElbow);
    rig.forearm.lookAt(rig.forearm.parent ? rig.forearm.parent.localToWorld(_ikTarget.copy(wristTarget)) : wristTarget);
    const foreLen = _ikElbow.distanceTo(wristTarget);
    rig.forearm.scale.set(1, 1, Math.max(0.08, foreLen));
  };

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

  // Sculpted 2+2 Luxury Rear Lounge Seating & Armored Bulkhead
  const rearGroup = new THREE.Group();

  // Solid armored bulkhead & rear parcel shelf with recessed speaker grilles
  const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.66, 0.18), dashMat);
  rearBulkhead.position.set(0, -0.06, 1.56);
  const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.42), carbonMat);
  parcelShelf.position.set(0, 0.14, 1.44);
  const rearAccent = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.016, 0.016), violetStripMat);
  rearAccent.position.set(0, 0.2, 1.48);
  rearGroup.add(rearBulkhead, parcelShelf, rearAccent);

  // Twin parcel shelf audio subwoofer grilles
  for (const sx of [-0.56, 0.56]) {
    const grilleRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.009, 8, 22), aluminumMat);
    grilleRing.rotation.x = Math.PI * 0.5;
    grilleRing.position.set(sx, 0.184, 1.42);
    const grilleCore = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.008, 18), pianoBlackMat);
    grilleCore.position.set(sx, 0.182, 1.42);
    rearGroup.add(grilleRing, grilleCore);
  }

  // Sculpted lower floor plinth / heel riser with subtle rear footwell LED strip
  const rearRiser = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.22, 0.56), leatherMat);
  rearRiser.position.set(0, -0.76, 1.12);
  const rearFrontLip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.16, 12), leatherMat);
  rearFrontLip.rotation.z = Math.PI * 0.5;
  rearFrontLip.position.set(0, -0.64, 0.84);
  const rearFootLed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.012, 0.016), violetStripMat);
  rearFootLed.position.set(0, -0.76, 0.82);
  rearGroup.add(rearRiser, rearFrontLip, rearFootLed);

  // Twin Contoured Rear Bucket Seats (left & right passengers)
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.08 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4, metalness: 0.25 });

  for (const side of [-1, 1]) {
    const rSeat = new THREE.Group();
    rSeat.position.set(side * 0.56, 0, 0);

    // Ergonomic angled seat pan cushion + rounded front thigh bolster
    const panPad = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.13, 0.5), fabricMat);
    panPad.position.set(0, -0.59, 1.07);
    panPad.rotation.x = 0.09;
    const thighLip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 12), fabricMat);
    thighLip.rotation.z = Math.PI * 0.5;
    thighLip.position.set(0, -0.565, 0.84);
    rSeat.add(panPad, thighLip);

    // Stitched horizontal upholstery ribs on seat cushion
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8), leatherMat);
      rib.rotation.z = Math.PI * 0.5;
      rib.position.set(0, -0.525 + r * 0.008, 0.95 + r * 0.105);
      rSeat.add(rib);
    }

    // Raised left & right lower thigh bolsters framing each passenger seat
    for (const bs of [-1, 1]) {
      const bol = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.44, 6, 12), leatherMat);
      bol.rotation.x = Math.PI * 0.5 + 0.08;
      bol.position.set(bs * 0.29, -0.54, 1.07);
      rSeat.add(bol);
    }

    // Reclined sculpted backrest assembly (shell + center pad + ribbed lumbar + wing bolsters)
    const backGrp = new THREE.Group();
    backGrp.position.set(0, -0.18, 1.34);
    backGrp.rotation.x = -0.19;

    const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.11), leatherMat);
    backShell.position.set(0, 0, 0.05);
    const backCenter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.085), fabricMat);
    backCenter.position.set(0, -0.02, 0);
    backGrp.add(backShell, backCenter);

    // Sculpted horizontal lumbar & upper backrest cushions
    for (let r = 0; r < 4; r++) {
      const bRib = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.43, 8), leatherMat);
      bRib.rotation.z = Math.PI * 0.5;
      bRib.position.set(0, -0.22 + r * 0.135, -0.036);
      backGrp.add(bRib);
    }

    // Wrap-around lateral torso bolsters with subtle glowing shoulder piping
    for (const bs of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.52, 6, 12), leatherMat);
      wing.position.set(bs * 0.29, -0.02, -0.045);
      wing.rotation.z = bs * -0.06;
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.46, 0.012), violetStripMat);
      pipe.position.set(bs * 0.235, 0.0, -0.055);
      backGrp.add(wing, pipe);
    }

    // Brushed aluminum twin stanchion posts + elevated sculpted winged headrest
    for (const px of [-0.11, 0.11]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10), aluminumMat);
      post.position.set(px, 0.39, 0.02);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 10), pianoBlackMat);
      collar.position.set(px, 0.355, 0.02);
      backGrp.add(post, collar);
    }
    const hrCore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.1), leatherMat);
    hrCore.position.set(0, 0.52, -0.01);
    hrCore.rotation.x = 0.09;
    const hrPad = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.22, 8, 12), fabricMat);
    hrPad.rotation.z = Math.PI * 0.5;
    hrPad.position.set(0, 0.515, -0.055);
    const hrTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.014, 0.014), accentStripMat);
    hrTrim.position.set(0, 0.455, -0.062);
    backGrp.add(hrCore, hrPad, hrTrim);

    // Diagonal rear seatbelt strap + metallic latch tongue
    const beltStrap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.72, 0.012), beltMat);
    beltStrap.position.set(side * 0.06, -0.02, -0.062);
    beltStrap.rotation.z = side * 0.56;
    const beltGuide = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.036, 0.05), pianoBlackMat);
    beltGuide.position.set(side * 0.27, 0.33, -0.02);
    backGrp.add(beltStrap, beltGuide);

    rSeat.add(backGrp);

    // Inner seatbelt buckle receiver tucked neatly in the seat crease
    const buckleBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.05), pianoBlackMat);
    buckleBase.position.set(side * -0.27, -0.5, 1.24);
    buckleBase.rotation.x = 0.3;
    const buckleBtn = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.056), buckleMat);
    buckleBtn.position.set(side * -0.27, -0.47, 1.23);
    buckleBtn.rotation.x = 0.3;
    rSeat.add(buckleBase, buckleBtn);

    rearGroup.add(rSeat);
  }

  // Sculpted Center Rear Console & Fold-Down Armrest with Twin Illuminated Cupholders
  const centerBridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.58), dashMat);
  centerBridge.position.set(0, -0.52, 1.12);
  const centerBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.68, 0.14), leatherMat);
  centerBack.position.set(0, -0.18, 1.38);
  centerBack.rotation.x = -0.19;
  const centerArmrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.5), leatherMat);
  centerArmrest.position.set(0, -0.34, 1.07);
  const armrestFrontCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 10), leatherMat);
  armrestFrontCap.rotation.z = Math.PI * 0.5;
  armrestFrontCap.position.set(0, -0.34, 0.82);
  rearGroup.add(centerBridge, centerBack, centerArmrest, armrestFrontCap);

  // Twin recessed cupholders with subtle glowing rim rings on the rear armrest
  for (const cx of [-0.075, 0.075]) {
    const cupWell = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.02, 14), pianoBlackMat);
    cupWell.position.set(cx, -0.282, 0.94);
    const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 6, 18), accentStripMat);
    cupRim.rotation.x = Math.PI * 0.5;
    cupRim.position.set(cx, -0.28, 0.94);
    rearGroup.add(cupWell, cupRim);
  }

  // Rear passenger climate control micro-panel strip facing forward
  const climateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.015), pianoBlackMat);
  climateTrim.position.set(0, -0.49, 0.826);
  const climateGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.018), accentStripMat);
  climateGlow.position.set(0, -0.49, 0.827);
  rearGroup.add(climateTrim, climateGlow);

  carGroup.add(rearGroup);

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

  // Custom-shaped FLUSH Side Windows fitted inside the slanted A-pillar -> Roof Rail -> B-pillar -> Door Sill opening!
  // Plus recessed black rubber weatherstripping window tracks & beltline clipping retraction inside the lower door cavity.
  const winTiltAngle = Math.atan2(0.34, 0.81); // matches exact cabin tumblehome from x=1.12 (y=-0.16) to x=0.78 (y=0.65)
  const winSlopeLen = Math.hypot(0.34, 0.81);  // ~0.878m along the slanted plane

  // World-space clipping plane aligned to door sill beltline (y >= -0.165 in carGroup space)
  const sillClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.165);
  const _localClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.165);

  const sideWinGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.08,
    metalness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
    clippingPlanes: [sillClipPlane],
  });
  const fixedQuarterGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2433,
    roughness: 0.08,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const weatherstripMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.9,
    metalness: 0.08,
  });

  const sideWindowPanes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    // Anchor plane along the exact slanted door-frame surface (local +Y runs straight up the slanted glass plane!)
    const frameGrp = new THREE.Group();
    frameGrp.position.set(side * 1.12, -0.16, 0);
    frameGrp.rotation.z = side * winTiltAngle;

    // 1. Slotted rubber weatherstripping window-track channel tracing front/top/rear perimeter + beltline seal
    const buildTrackBar = (p1: THREE.Vector3, p2: THREE.Vector3, r = 0.017) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 8), weatherstripMat);
      mesh.position.copy(p1).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    };
    const wFB = new THREE.Vector3(0, 0.0, -0.20);
    const wFT = new THREE.Vector3(0, winSlopeLen - 0.02, -0.24);
    const wRT = new THREE.Vector3(0, winSlopeLen - 0.02, 0.60);
    const wRB = new THREE.Vector3(0, 0.0, 0.54);
    frameGrp.add(
      buildTrackBar(wFB, wFT, 0.020),
      buildTrackBar(wFT, wRT, 0.020),
      buildTrackBar(wRT, wRB, 0.020),
      buildTrackBar(wFB, wRB, 0.022)
    );

    // 2. Custom-shaped ExtrudeGeometry moving glass pane matching exact slanted trapezoid contour
    const winShape = new THREE.Shape();
    // Note: rotateY(PI/2) maps Shape (+X -> -Z), so use (-z, s)!
    winShape.moveTo(0.20, 0.0);               // front-bottom (-0.20)
    winShape.lineTo(0.24, winSlopeLen - 0.02); // front-top (-0.24)
    winShape.lineTo(-0.60, winSlopeLen - 0.02); // rear-top (+0.60)
    winShape.lineTo(-0.54, 0.0);              // rear-bottom (+0.54)
    winShape.closePath();

    const winGeo = new THREE.ExtrudeGeometry(winShape, {
      depth: 0.014,
      bevelEnabled: false,
    });
    winGeo.translate(0, 0, -0.007);
    winGeo.rotateY(Math.PI * 0.5);

    const winGrp = new THREE.Group();
    const glassMesh = new THREE.Mesh(winGeo, sideWinGlassMat);
    const topEdgeRubber = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.022, 0.84), weatherstripMat);
    topEdgeRubber.position.set(0, winSlopeLen - 0.02, 0.18);
    winGrp.add(glassMesh, topEdgeRubber);
    frameGrp.add(winGrp);
    sideWindowPanes.push(winGrp);

    // 3. Flush Fixed Rear Quarter Glass between B-pillar (0.54..0.62) and C-pillar (1.46..1.50)
    const qShape = new THREE.Shape();
    qShape.moveTo(-0.55, 0.0);
    qShape.lineTo(-0.61, winSlopeLen - 0.02);
    qShape.lineTo(-1.46, winSlopeLen - 0.04);
    qShape.lineTo(-1.46, 0.0);
    qShape.closePath();
    const qGeo = new THREE.ExtrudeGeometry(qShape, { depth: 0.014, bevelEnabled: false });
    qGeo.translate(0, 0, -0.007);
    qGeo.rotateY(Math.PI * 0.5);
    const qMesh = new THREE.Mesh(qGeo, fixedQuarterGlassMat);
    frameGrp.add(qMesh);

    carGroup.add(frameGrp);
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

  // 9. Aircraft-Style Overhead Ceiling Switch Grid + Big Red 3D Push-to-Start Ignition Button
  // Slightly compacted 2x4 grid directly over the driver seat with the ONLY car ignition button integrated below.
  const overheadConsole = new THREE.Group();
  overheadConsole.position.set(-0.44, 0.612, -0.265);
  overheadConsole.rotation.x = 0.88;

  const panelHousingMat = new THREE.MeshStandardMaterial({
    color: 0x0e131d,
    roughness: 0.78,
    metalness: 0.18,
  });
  const bezelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161d2b,
    roughness: 0.62,
    metalness: 0.35,
  });
  const leverMetalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.38,
    metalness: 0.78,
  });

  const overheadBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.044), panelHousingMat);
  const overheadRim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.47, 0.016), bezelDarkMat);
  overheadRim.position.z = -0.016;
  const overheadTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.005, 0.009),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 })
  );
  overheadTrim.position.y = -0.22;
  overheadConsole.add(overheadBody, overheadRim, overheadTrim);
  carGroup.add(overheadConsole);

  // --- Car-Specific Interior Overlays ---
  // 1) PHANTOM-GT Luxury Walnut & Champagne-Gold Trim Overlay
  const phantomOverlay = new THREE.Group();
  phantomOverlay.visible = false;
  const gtDashTrim = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.055, 0.06), phantomWalnutMat);
  gtDashTrim.position.set(0, -0.32, -0.77);
  const gtGoldLip = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.016, 0.02), phantomGoldMat);
  gtGoldLip.position.set(0, -0.292, -0.742);
  const gtTunnelWood = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 1.48), phantomWalnutMat);
  gtTunnelWood.position.set(0, -0.445, 0.36);
  const gtClockBezel = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 10, 22), phantomGoldMat);
  gtClockBezel.position.set(0, 0.062, -0.87);
  const gtClockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  gtClockFace.position.set(0, 0.062, -0.869);
  const gtClockHand = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.032, 0.004), phantomGoldMat);
  gtClockHand.position.set(0, 0.072, -0.866);
  phantomOverlay.add(gtDashTrim, gtGoldLip, gtTunnelWood, gtClockBezel, gtClockFace, gtClockHand);
  carGroup.add(phantomOverlay);

  // 2) PROLOGUE_CAR Rugged Roll-Cage & Smuggler Hazard Placard Overlay
  const prologueOverlay = new THREE.Group();
  prologueOverlay.visible = false;
  const cageTopCross = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.42, 10), smugglerSteelMat);
  cageTopCross.rotation.z = Math.PI * 0.5;
  cageTopCross.position.set(0, 0.62, -0.32);
  const cageRearCross = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.62, 10), smugglerSteelMat);
  cageRearCross.rotation.z = Math.PI * 0.5;
  cageRearCross.position.set(0, 0.56, 0.72);
  const cageDiag = buildStrut(
    new THREE.Vector3(-0.74, -0.34, 0.8),
    new THREE.Vector3(0.74, 0.56, 0.72),
    0.026,
    hazardOrangeMat
  );
  const cagePillarL = buildStrut(
    new THREE.Vector3(-0.92, -0.22, -0.78),
    new THREE.Vector3(-0.64, 0.62, -0.32),
    0.028,
    smugglerSteelMat
  );
  const cagePillarR = buildStrut(
    new THREE.Vector3(0.92, -0.22, -0.78),
    new THREE.Vector3(0.64, 0.62, -0.32),
    0.028,
    smugglerSteelMat
  );
  const warnTex = makeSwitchLabelTexture('UNREG CARGO', '#fb923c');
  switchDisposables.push(warnTex);
  const warnPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.11),
    new THREE.MeshBasicMaterial({ map: warnTex, toneMapped: false })
  );
  warnPlate.position.set(0.46, -0.3, -0.74);
  warnPlate.rotation.set(-0.22, -0.18, -0.05);
  prologueOverlay.add(cageTopCross, cageRearCross, cageDiag, cagePillarL, cagePillarR, warnPlate);
  carGroup.add(prologueOverlay);

  const switchSpecs: { id: SwitchId; label: string; color: string; hex: number; x: number; y: number; isRedGuard?: boolean }[] = [
    // Row 1 (top)
    { id: 'lights', label: 'LIGHTS', color: '#e2d68a', hex: 0xcab343, x: -0.064, y: 0.168 },
    { id: 'hoverLock', label: 'HOVER', color: '#7dd3fc', hex: 0x38bdf8, x: 0.064, y: 0.168 },
    // Row 2
    { id: 'stealth', label: 'STEALTH', color: '#6ee7b7', hex: 0x10b981, x: -0.064, y: 0.090 },
    { id: 'scanner', label: 'SCAN', color: '#c4b5fd', hex: 0x8b5cf6, x: 0.064, y: 0.090 },
    // Row 3
    { id: 'windowsDown', label: 'WIN', color: '#67e8f9', hex: 0x06b6d4, x: -0.064, y: 0.012 },
    { id: 'weaponsArmed', label: 'WPN', color: '#fca5a5', hex: 0xe11d48, x: 0.064, y: 0.012 },
    // Row 4
    { id: 'boostArmed', label: 'BOOST', color: '#fda4af', hex: 0xf43f5e, x: -0.064, y: -0.066, isRedGuard: true },
    { id: 'autopilot', label: 'AUTO', color: '#fcd34d', hex: 0xd97706, x: 0.064, y: -0.066 },
  ];

  const carSwitches: SwitchVisual[] = [];
  const hitMeshesCar: THREE.Mesh[] = [];

  switchSpecs.forEach((spec) => {
    const tex = makeSwitchLabelTexture(spec.label, spec.color);
    switchDisposables.push(tex);
    const holder = new THREE.Group();
    holder.position.set(spec.x, spec.y, 0.024);

    // Compact matte bezel plate (toneMapped: true — zero bloom blowout)
    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.068, 0.009), bezelDarkMat);
    recess.position.z = -0.002;
    holder.add(recess);

    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.098, 0.025),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: true })
    );
    plate.position.set(0, -0.021, 0.005);
    holder.add(plate);

    // Subtle tiny status LED pip
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, toneMapped: true });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.005), ledMat);
    led.position.set(0, 0.026, 0.005);
    holder.add(led);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.012, 12), leverMetalMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.004, 0.005);
    holder.add(collar);

    const lever = new THREE.Group();
    lever.position.set(0, 0.004, 0.007);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0078, 0.038, 10), leverMetalMat);
    stick.rotation.x = Math.PI * 0.5;
    stick.position.set(0, 0, 0.019);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), bezelDarkMat);
    tip.position.set(0, 0, 0.038);
    lever.add(stick, tip);
    holder.add(lever);

    let guard: THREE.Object3D | undefined;
    if (spec.isRedGuard) {
      guard = new THREE.Group();
      guard.position.set(0, 0.028, 0.007);
      const hood = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.048, 0.040),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.3, transparent: true, opacity: 0.72 })
      );
      hood.position.set(0, -0.022, 0.020);
      guard.add(hood);
      holder.add(guard);
    }

    // Tight non-overlapping generous raycast collider box
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.118, 0.072, 0.13),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, 0, 0.05);
    hitMesh.userData.switchId = spec.id;
    hitMesh.userData.requiresSeat = 'driver';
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

  // 10. Big Red 3D Push-to-Start ENGINE Ignition Button integrated overhead (ONLY car ignition control!)
  const startTexOn = makeStartButtonTexture(true);
  const startTexOff = makeStartButtonTexture(false);
  switchDisposables.push(startTexOn, startTexOff);

  const ignCapMat = new THREE.MeshBasicMaterial({ map: startTexOn, toneMapped: false });
  const ignHaloMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.88,
    toneMapped: false,
  });
  const ignRedSideMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.32,
    metalness: 0.25,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.35,
  });

  // Thin divider bar separating toggle switches from the big red start button
  const ignDivider = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.005, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.55 })
  );
  ignDivider.position.set(0, -0.108, 0.025);
  overheadConsole.add(ignDivider);

  const ignPod = new THREE.Group();
  ignPod.position.set(0, -0.165, 0.022);

  const ignHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.028, 28), pianoBlackMat);
  ignHousing.rotation.x = Math.PI * 0.5;
  const ignBezel = new THREE.Mesh(new THREE.TorusGeometry(0.051, 0.0075, 10, 28), aluminumMat);
  ignBezel.position.z = 0.015;
  const ignHalo = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 8, 28), ignHaloMat);
  ignHalo.position.z = 0.018;

  const ignCapGroup = new THREE.Group();
  const ignCapBody = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.026, 28), ignRedSideMat);
  ignCapBody.rotation.x = Math.PI * 0.5;
  ignCapBody.position.z = 0.020;
  const ignCapFace = new THREE.Mesh(new THREE.CircleGeometry(0.039, 28), ignCapMat);
  ignCapFace.position.z = 0.034;
  ignCapGroup.add(ignCapBody, ignCapFace);

  const ignHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.080, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  ignHitMesh.position.z = 0.026;
  ignHitMesh.userData.switchId = 'ignition';
  ignHitMesh.userData.requiresSeat = 'driver';

  ignPod.add(ignHousing, ignBezel, ignHalo, ignCapGroup, ignHitMesh);
  overheadConsole.add(ignPod);
  hitMeshesCar.push(ignHitMesh);

  // ==================================================================
  // B. VIPER-X SCULPTED OPEN-AIR HOVERBIKE COCKPIT
  // ==================================================================
  const bikeFairingShape = new THREE.Shape();
  bikeFairingShape.moveTo(-0.55, -0.78);
  bikeFairingShape.quadraticCurveTo(0.15, -0.62, 0.52, -0.44);
  bikeFairingShape.quadraticCurveTo(0.95, -0.34, 1.32, -0.58);
  bikeFairingShape.lineTo(1.2, -0.76);
  bikeFairingShape.quadraticCurveTo(0.3, -0.92, -0.55, -0.92);
  bikeFairingShape.closePath();
  const bikeFairingGeo = new THREE.ExtrudeGeometry(bikeFairingShape, {
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 16,
  });
  bikeFairingGeo.translate(0, 0, -0.26);
  bikeFairingGeo.rotateY(Math.PI * 0.5);
  const bikeBody = new THREE.Mesh(bikeFairingGeo, new THREE.MeshPhysicalMaterial({
    color: 0x1a2230,
    roughness: 0.22,
    metalness: 0.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  }));
  bikeGroup.add(bikeBody);

  // Curved tinted bubble wind-deflector screen
  const visorGeo = new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI, 0, Math.PI * 0.52);
  const visor = new THREE.Mesh(
    visorGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1626,
      roughness: 0.06,
      metalness: 0.68,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  visor.scale.set(0.88, 0.72, 1.15);
  visor.position.set(0, -0.34, -0.96);
  visor.rotation.x = -0.68;
  bikeGroup.add(visor);

  const bikeHudFrame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.03), dashBezelMat);
  bikeHudFrame.position.set(0, -0.35, -0.8);
  bikeHudFrame.rotation.x = -0.42;
  const bikeHudScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.19), centerDisp.mat);
  bikeHudScreen.position.z = 0.017;
  bikeHudFrame.add(bikeHudScreen);
  bikeGroup.add(bikeHudFrame);

  // Sculpted swept-back tubular handlebars with organic grips
  const bikeBars = new THREE.Group();
  bikeBars.position.set(0, -0.45, -0.62);
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, -0.02, 0.18),
    new THREE.Vector3(-0.34, 0.02, 0.02),
    new THREE.Vector3(0, 0.03, -0.02),
    new THREE.Vector3(0.34, 0.02, 0.02),
    new THREE.Vector3(0.56, -0.02, 0.18),
  ]);
  const crossBar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 24, 0.022, 10, false), aluminumMat);
  const gripBL = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.16, 6, 12), leatherMat);
  gripBL.rotation.z = Math.PI * 0.5;
  gripBL.position.set(-0.46, 0.0, 0.12);
  gripBL.rotation.y = 0.54;
  const gripBR = gripBL.clone();
  gripBR.position.x = 0.46;
  gripBR.rotation.y = -0.54;
  bikeBars.add(crossBar, gripBL, gripBR);
  bikeGroup.add(bikeBars);

  // Natural human hands & tailored jacket sleeves on Viper-X handlebars with 3D Smartwatch-Phone
  let bikeLeftHand: THREE.Group = createPlayerHands(currentSuitTier, 'left', 'grip', { omitSleeve: true, cockpitGlove: false });
  let bikeRightHand: THREE.Group = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });
  const bikePilotBody = new THREE.Group();
  const bikeArmL = buildArmRig(bikePilotBody, -0.24, -0.34, 0.04, -1);
  const bikeArmR = buildArmRig(bikePilotBody, 0.24, -0.34, 0.04, 1);
  bikeGroup.add(bikePilotBody);
  const bikeLeftSocket = new THREE.Object3D();
  bikeLeftSocket.position.set(-0.45, 0.03, 0.16);
  bikeLeftSocket.rotation.set(0.16, 0.46, -0.18);
  bikeBars.add(bikeLeftSocket);
  const bikeWatchHandWrap = new THREE.Group();
  let bikeLeftWatchMesh: THREE.Group = createPlayerHands(currentSuitTier, 'left', 'watch', { omitSleeve: true, cockpitGlove: false });
  const mountBikeHands = () => {
    bikeLeftHand.visible = true;
    bikeLeftWatchMesh.visible = false;
    bikeWatchHandWrap.position.set(-0.45, 0.03, 0.16);
    bikeWatchHandWrap.rotation.set(0.16, 0.46, -0.18);
    bikeWatchHandWrap.scale.setScalar(0.92);
    bikeWatchHandWrap.add(bikeLeftHand, bikeLeftWatchMesh);
    attachCockpitWatch(bikeWatchHandWrap, bikeWatchHW);
    bikeGroup.add(bikeWatchHandWrap);
    bikeRightHand.position.set(0.45, 0.03, 0.16);
    bikeRightHand.rotation.set(0.16, -0.46, 0.18);
    bikeRightHand.scale.setScalar(0.92);
    bikeBars.add(bikeRightHand);
  };
  mountBikeHands();

  const bikeSwitches: SwitchVisual[] = [];
  const hitMeshesBike: THREE.Mesh[] = [];
  // Sculpted circular 3D Engine START/STOP push-button on left handlebar clamp
  const bikeIgnPod = new THREE.Group();
  bikeIgnPod.position.set(-0.24, 0.058, -0.01);
  bikeIgnPod.rotation.x = -0.58;
  const bikeIgnBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.03, 20), pianoBlackMat);
  bikeIgnBase.rotation.x = Math.PI * 0.5;
  const bikeIgnBezel = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0055, 8, 22), aluminumMat);
  bikeIgnBezel.position.z = 0.015;
  const bikeIgnHalo = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.004, 8, 22), ignHaloMat);
  bikeIgnHalo.position.z = 0.018;
  const bikeIgnCapGroup = new THREE.Group();
  const bikeIgnCapFace = new THREE.Mesh(new THREE.CircleGeometry(0.031, 22), ignCapMat);
  bikeIgnCapFace.position.z = 0.022;
  const bikeIgnCapSide = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.033, 0.016, 20), armorTrimMat);
  bikeIgnCapSide.rotation.x = Math.PI * 0.5;
  bikeIgnCapSide.position.z = 0.013;
  bikeIgnCapGroup.add(bikeIgnCapSide, bikeIgnCapFace);
  const bikeIgnHit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
  bikeIgnHit.userData.switchId = 'ignition';
  bikeIgnPod.add(bikeIgnBase, bikeIgnBezel, bikeIgnHalo, bikeIgnCapGroup, bikeIgnHit);
  bikeBars.add(bikeIgnPod);
  hitMeshesBike.push(bikeIgnHit);

  [
    { id: 'lights' as SwitchId, label: 'BEAM', color: '#fef08a', hex: 0xfde047, x: -0.08 },
    { id: 'boostArmed' as SwitchId, label: 'BOOST', color: '#fda4af', hex: 0xf43f5e, x: 0.08 },
    { id: 'autopilot' as SwitchId, label: 'AUTO', color: '#fcd34d', hex: 0xfbbf24, x: 0.24 },
  ].forEach((d) => {
    const tex = makeSwitchLabelTexture(d.label, d.color);
    switchDisposables.push(tex);
    const holder = new THREE.Group();
    holder.position.set(d.x, 0.06, -0.01);
    const ledMat = new THREE.MeshBasicMaterial({ color: d.hex, toneMapped: false });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.028, 0.044), ledMat);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.038), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plate.rotation.x = -0.6;
    plate.position.set(0, 0.015, 0.042);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.switchId = d.id;
    holder.add(btn, plate, hit);
    bikeBars.add(holder);
    hitMeshesBike.push(hit);
    bikeSwitches.push({ id: d.id, hitMesh: hit, lever: btn, ledMat, currentAngle: 0, baseColor: d.hex });
  });

  // ==================================================================
  // C. AERO-TAXI PANORAMIC PASSENGER CABIN (Matches Exterior Gunmetal & Gold Aero-Taxi)
  // ==================================================================
  const taxiGunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4250,
    roughness: 0.38,
    metalness: 0.72,
  });
  const taxiDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.44,
    metalness: 0.78,
  });
  const taxiGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.62,
  });
  const taxiUpholsteryMat = new THREE.MeshStandardMaterial({
    color: 0x1b2230,
    roughness: 0.86,
    metalness: 0.08,
  });
  const taxiAmberGlow = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    toneMapped: false,
  });
  const taxiWarmStrip = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    toneMapped: false,
  });
  const taxiPartitionGlass = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });

  // Floor tub with ribbed anti-slip tread mat & gold entry sills
  const taxiFloor = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.14, 2.86), taxiGunmetalMat);
  taxiFloor.position.set(0, -0.84, 0.08);
  const taxiMat = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.03, 1.9), taxiUpholsteryMat);
  taxiMat.position.set(0, -0.76, 0.18);
  taxiGroup.add(taxiFloor, taxiMat);

  for (const side of [-1, 1]) {
    // Gold door entry sill + ambient warm footwell strip
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 2.48), taxiGoldMat);
    sill.position.set(side * 1.12, -0.74, 0.12);
    const footLed = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 1.75), taxiAmberGlow);
    footLed.position.set(side * 0.99, -0.71, 0.18);

    // Lower sculpted door panel + gold accent rail + padded armrest
    const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 2.65), taxiGunmetalMat);
    doorLower.position.set(side * 1.18, -0.44, 0.08);
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 2.58), taxiGoldMat);
    doorTrim.position.set(side * 1.11, -0.2, 0.08);
    const armRest = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.92, 6, 10), taxiUpholsteryMat);
    armRest.rotation.x = Math.PI * 0.5;
    armRest.position.set(side * 1.07, -0.27, 0.24);
    const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1.6), taxiAmberGlow);
    doorLed.position.set(side * 1.08, -0.38, 0.14);

    // Curved gold-trimmed panoramic bubble-glass A-pillars & canopy ribs
    const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.064, 1.68, 10), taxiGoldMat);
    aPillar.position.set(side * 0.94, 0.16, -0.96);
    aPillar.rotation.set(0.54, 0, side * 0.28);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 0.16), taxiGunmetalMat);
    bPillar.position.set(side * 1.12, 0.14, 0.88);
    bPillar.rotation.z = side * 0.18;
    const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 2.15), taxiGoldMat);
    roofRail.position.set(side * 0.88, 0.72, 0.08);
    roofRail.rotation.x = -0.06;

    // Exterior side ducted-rotor nacelle shroud glimpsed through side glass (matches exterior!)
    const extPod = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.11, 10, 20), taxiGoldMat);
    extPod.position.set(side * 1.62, -0.08, 0.65);
    const extBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 0.58, 14, 1, true),
      taxiDarkMat
    );
    extBarrel.rotation.x = Math.PI * 0.5;
    extBarrel.position.set(side * 1.62, -0.08, 0.65);
    const extWing = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.52), taxiDarkMat);
    extWing.position.set(side * 1.56, -0.18, 1.18);

    // Grab handle strap suspended from roof rail
    const handleBar = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 14), taxiDarkMat);
    handleBar.position.set(side * 0.72, 0.56, -0.18);
    handleBar.rotation.y = Math.PI * 0.5;

    taxiGroup.add(sill, footLed, doorLower, doorTrim, armRest, doorLed, aPillar, bPillar, roofRail, extPod, extBarrel, extWing, handleBar);
  }

  // Curved panoramic canopy roof spine + overhead amber dome strip (matches exterior spine)
  const taxiRoofSpine = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 2.18), taxiGunmetalMat);
  taxiRoofSpine.position.set(0, 0.78, 0.16);
  const roofGoldFront = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.042, 8, 22, Math.PI), taxiGoldMat);
  roofGoldFront.position.set(0, 0.62, -0.58);
  roofGoldFront.rotation.x = -0.35;
  roofGoldFront.scale.set(1.02, 0.42, 1.0);
  const roofDomeLed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 1.45), taxiWarmStrip);
  roofDomeLed.position.set(0, 0.69, 0.12);
  taxiGroup.add(taxiRoofSpine, roofGoldFront, roofDomeLed);

  // Rear bulkhead + sculpted passenger bench behind camera
  const taxiRear = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.56, 0.18), taxiGunmetalMat);
  taxiRear.position.set(0, -0.05, 1.38);
  const rearGoldStripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 0.04), taxiGoldMat);
  rearGoldStripe.position.set(0, 0.22, 1.28);
  const rearSeatPan = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 0.66), taxiUpholsteryMat);
  rearSeatPan.position.set(0, -0.62, 0.94);
  const rearSeatBack = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.78, 0.22), taxiUpholsteryMat);
  rearSeatBack.position.set(0, -0.18, 1.18);
  rearSeatBack.rotation.x = -0.14;
  taxiGroup.add(taxiRear, rearGoldStripe, rearSeatPan, rearSeatBack);

  // Forward passenger divider console + sculpted gunmetal dashboard cowl
  const taxiDash = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.42, 0.54), taxiGunmetalMat);
  taxiDash.position.set(0, -0.52, -0.82);
  const taxiDashCap = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.06, 0.46), taxiDarkMat);
  taxiDashCap.position.set(0, -0.3, -0.82);
  const taxiBar = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.032, 0.04), taxiAmberGlow);
  taxiBar.position.set(0, -0.32, -0.54);
  const taxiPartition = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.56), taxiPartitionGlass);
  taxiPartition.position.set(0, -0.02, -0.56);
  const partitionRail = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.045, 0.05), taxiGoldMat);
  partitionRail.position.set(0, 0.26, -0.56);
  taxiGroup.add(taxiDash, taxiDashCap, taxiBar, taxiPartition, partitionRail);

  // Live passenger-facing AERO-TAXI fare meter / route screen
  const meterCanvas = document.createElement('canvas');
  meterCanvas.width = 256;
  meterCanvas.height = 96;
  const mctx = meterCanvas.getContext('2d')!;
  mctx.fillStyle = '#090f1a';
  mctx.fillRect(0, 0, 256, 96);
  mctx.strokeStyle = '#f59e0b';
  mctx.lineWidth = 4;
  mctx.strokeRect(4, 4, 248, 88);
  mctx.fillStyle = '#fbbf24';
  mctx.font = '700 22px Oxanium, system-ui, sans-serif';
  mctx.fillText('AERO-TAXI // SKY-04', 18, 34);
  mctx.fillStyle = '#34d399';
  mctx.font = '600 18px monospace';
  mctx.fillText('EN ROUTE · AUTO PILOT', 18, 62);
  mctx.fillStyle = '#f59e0b';
  mctx.fillRect(18, 72, 180, 8);
  mctx.fillStyle = '#1e293b';
  mctx.fillRect(198, 72, 40, 8);
  const meterTex = new THREE.CanvasTexture(meterCanvas);
  meterTex.colorSpace = THREE.SRGBColorSpace;
  const meterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.25),
    new THREE.MeshBasicMaterial({ map: meterTex, toneMapped: false })
  );
  meterScreen.position.set(0.32, -0.44, -0.53);
  const grabRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.88, 10), taxiGoldMat);
  grabRail.rotation.z = Math.PI * 0.5;
  grabRail.position.set(0.32, -0.22, -0.52);
  taxiGroup.add(meterScreen, grabRail);

  // Subtle warm interior fill light (bounded range so no harsh exterior spill)
  const taxiLight = new THREE.PointLight(0xfde68a, 1.15, 3.8);
  taxiLight.position.set(0, 0.5, 0.1);
  taxiGroup.add(taxiLight);

  // Sculpted Aero-Droid Chauffeur seated up front beyond the divider
  const droidGroup = new THREE.Group();
  droidGroup.position.set(-0.44, -0.34, -0.84);
  const droidTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.26, 8, 12), taxiGunmetalMat);
  const droidCollar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), taxiGoldMat);
  droidCollar.rotation.x = Math.PI * 0.5;
  droidCollar.position.set(0, 0.21, 0);
  const droidHead = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), taxiGunmetalMat);
  droidHead.scale.set(0.95, 1.05, 1.12);
  droidHead.position.set(0, 0.38, 0);
  const droidVisor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.052, 0.08), taxiDarkMat);
  droidVisor.position.set(0, 0.39, 0.11);
  const droidEye = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.04), taxiAmberGlow);
  droidEye.position.set(0, 0.39, 0.14);
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), taxiGoldMat);
    sh.position.set(s * 0.22, 0.16, 0);
    droidGroup.add(sh);
  }
  droidGroup.add(droidTorso, droidCollar, droidHead, droidVisor, droidEye);
  taxiGroup.add(droidGroup);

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
  let activeView: VehicleId | 'taxi' | 'prologue' = 'spectre';
  let hudAccum = 0;
  let smoothSteer = 0;
  let smoothThrottle = 0;
  let smoothVert = 0;
  const _localTarget = new THREE.Vector3();

  const applyViewVisibility = () => {
    const isCarShell = activeView === 'spectre' || activeView === 'phantomgt' || activeView === 'prologue';
    carGroup.visible = isCarShell;
    bikeGroup.visible = activeView === 'viperx';
    taxiGroup.visible = activeView === 'taxi';
    waypointArrow.position.x = activeView === 'viperx' ? 0 : -0.44;

    // Distinct interior geometry + material mood per car model!
    spectreYokeVisuals.visible = activeView === 'spectre';
    phantomWheelVisuals.visible = activeView === 'phantomgt';
    prologueWheelVisuals.visible = activeView === 'prologue';
    phantomOverlay.visible = activeView === 'phantomgt';
    prologueOverlay.visible = activeView === 'prologue';
    overheadConsole.visible = activeView !== 'prologue';

    if (activeView === 'phantomgt') {
      // Luxury Hyper-GT: warm cognac leather, rich obsidian dash, champagne-emerald mood
      dashMat.color.setHex(0x161210);
      leatherMat.color.setHex(0x6b3f24);
      fabricMat.color.setHex(0x4f2e1b);
      armorTrimMat.color.setHex(0x3a2c22);
      headlinerMat.color.setHex(0x1b1512);
      violetStripMat.color.setHex(0xfbbf24);
      violetStripMat.emissive.setHex(0xd97706);
      consoleFill.color.setHex(0xfde68a);
      domeLight.color.setHex(0xfbbf24);
      rearLight.color.setHex(0x34d399);
    } else if (activeView === 'prologue') {
      // Rugged Smuggler Coupe: weathered slate, olive cloth, hazard-amber industrial lighting
      dashMat.color.setHex(0x1b1e1c);
      leatherMat.color.setHex(0x272a28);
      fabricMat.color.setHex(0x363b32);
      armorTrimMat.color.setHex(0x383d39);
      headlinerMat.color.setHex(0x181a18);
      violetStripMat.color.setHex(0xf97316);
      violetStripMat.emissive.setHex(0xea580c);
      consoleFill.color.setHex(0xfdba74);
      domeLight.color.setHex(0xfb923c);
      rearLight.color.setHex(0xf59e0b);
    } else {
      // Spectre V1 Stealth Interceptor: matte obsidian/carbon, electric cyan/violet
      dashMat.color.setHex(0x151a24);
      leatherMat.color.setHex(0x181e29);
      fabricMat.color.setHex(0x222a38);
      armorTrimMat.color.setHex(0x1d2534);
      headlinerMat.color.setHex(0x111621);
      violetStripMat.color.setHex(0x818cf8);
      violetStripMat.emissive.setHex(0x6366f1);
      consoleFill.color.setHex(0x7dd3fc);
      domeLight.color.setHex(0x818cf8);
      rearLight.color.setHex(0x60a5fa);
    }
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
    autopilotPhase: AutopilotPhase,
    autopilotDestName: string,
    autopilotDestDist: number,
    autopilotEtaSec: number,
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
      const ignOff = !switches.ignition;
      ctx.fillStyle = ignOff
        ? 'rgba(244,63,94,0.22)'
        : autopilotEngaged
          ? 'rgba(251,191,36,0.22)'
          : isStealth
            ? 'rgba(16,185,129,0.18)'
            : 'rgba(56,189,248,0.16)';
      ctx.fillRect(14, 14, W - 28, 60);
      ctx.fillStyle = ignOff ? '#fda4af' : autopilotEngaged ? '#fde68a' : '#e0f2fe';
      ctx.font = '700 30px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        ignOff
          ? 'STANDBY · IGNITION OFF [I]'
          : autopilotEngaged
            ? `AUTOPILOT: ${(autopilotDestName || autopilotLabel || 'ROUTE').toUpperCase()}  [${autopilotPhase.toUpperCase()}]`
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

      // Heading / Target / Autopilot ETA (Middle third)
      if (autopilotEngaged) {
        const eta = Math.max(0, Math.round(autopilotEtaSec));
        const etaStr = eta >= 60 ? `${Math.floor(eta / 60)}m${String(eta % 60).padStart(2, '0')}s` : `${eta}s`;
        ctx.fillStyle = '#fde047';
        ctx.font = '700 68px Oxanium, system-ui, sans-serif';
        ctx.fillText(`${Math.round(autopilotDestDist)}m`, 448, 164);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(
          autopilotPhase === 'hover' || autopilotPhase === 'landed'
            ? `ARRIVED · ${autopilotPhase.toUpperCase()}`
            : `ETA ${etaStr} · ${autopilotPhase.toUpperCase()}`,
          448,
          240
        );
      } else if (hasTarget) {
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

  drawScreens(0, 0, 48, 0, 1, 0, false, false, false, '', 'idle', '', 0, 0, {
    ignition: true,
    lights: true,
    hoverLock: true,
    stealth: false,
    scanner: false,
    boostArmed: true,
    autopilot: false,
    windowsDown: false,
    weaponsArmed: false,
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
    if (carWatchHW.group.parent) carWatchHW.group.parent.remove(carWatchHW.group);
    if (bikeWatchHW.group.parent) bikeWatchHW.group.parent.remove(bikeWatchHW.group);
    disposeObject3D(leftGripMesh);
    disposeObject3D(leftWatchMesh);
    disposeObject3D(yokeRightHand);
    disposeObject3D(throttleHand);
    disposeObject3D(bikeLeftHand);
    disposeObject3D(bikeLeftWatchMesh);
    disposeObject3D(bikeRightHand);
    yokeLeftHand.remove(leftGripMesh, leftWatchMesh);
    carGroup.remove(yokeLeftHand, throttleHand);
    carWheel.remove(yokeRightHand);
    bikeWatchHandWrap.remove(bikeLeftHand, bikeLeftWatchMesh);
    bikeGroup.remove(bikeWatchHandWrap);
    bikeBars.remove(bikeRightHand);
    leftGripMesh = createPlayerHands(currentSuitTier, 'left', 'grip', { omitSleeve: true, cockpitGlove: false });
    leftWatchMesh = createPlayerHands(currentSuitTier, 'left', 'watch', { omitSleeve: true, cockpitGlove: false });
    yokeRightHand = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });
    throttleHand = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });
    bikeLeftHand = createPlayerHands(currentSuitTier, 'left', 'grip', { omitSleeve: true, cockpitGlove: false });
    bikeLeftWatchMesh = createPlayerHands(currentSuitTier, 'left', 'watch', { omitSleeve: true, cockpitGlove: false });
    bikeRightHand = createPlayerHands(currentSuitTier, 'right', 'grip', { omitSleeve: true, cockpitGlove: false });
    mountHandsOnYoke();
    mountBikeHands();
  };

  const setVehicleView = (view: VehicleId | 'taxi' | 'prologue') => {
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

  const getWatchHitMesh = (): THREE.Object3D | null => {
    if (!watchVisible) return null;
    if (bikeGroup.visible) return bikeWatchHW.hitMesh;
    if (carGroup.visible) return carWatchHW.hitMesh;
    return null;
  };

  const getWatchWorldPos: CockpitRig['getWatchWorldPos'] = (out) => {
    if (!watchVisible) return null;
    const target = bikeGroup.visible ? bikeWatchHW.hitMesh : carGroup.visible ? carWatchHW.hitMesh : null;
    if (!target) return null;
    target.updateWorldMatrix(true, false);
    target.getWorldPosition(out);
    return out;
  };

  const setWatchVisible = (visible: boolean): void => {
    watchVisible = visible;
    carWatchHW.group.visible = visible;
    bikeWatchHW.group.visible = visible;
    if (!visible) {
      leftWatchBlend = 0;
      bikeWatchBlend = 0;
    }
  };

  const setThrottleGrabbed = (grabbed: boolean): void => {
    throttleGrabbed = grabbed;
  };

  let cannonFlashTimer = 0;
  let windowSlide = 0;
  let weaponExtend = 1;
  let throttleHandHold = 0;
  let prevThrottleInput = 0;
  let prevIgnitionState = true;
  let ignPressAnim = 0;
  let leftWatchBlend = 0;
  const _rightHandWorld = new THREE.Vector3();
  const _yokePos = new THREE.Vector3();
  const _yokeQuat = new THREE.Quaternion();
  const _watchPos = new THREE.Vector3();
  const _watchQuat = new THREE.Quaternion();
  const _tmpInvMat = new THREE.Matrix4();
  const _tmpWorldMat = new THREE.Matrix4();
  const _drvWatchLocalPos = new THREE.Vector3(0.058, -0.236, -0.422);
  const _drvWatchLocalQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, -1.48, -0.28, 'YXZ'));
  const _bikeWatchLocalPos = new THREE.Vector3(0.062, -0.252, -0.475);
  const _bikeWatchLocalQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, -1.48, -0.28, 'YXZ'));
  let bikeWatchBlend = 0;
  const triggerCannonFlash = (): void => {
    cannonFlashTimer = 0.09;
  };

  const update: CockpitRig['update'] = ({
    dt,
    elapsed,
    steerInput,
    throttleInput,
    verticalInput = 0,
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
    autopilotPhase = 'idle',
    autopilotDestName = '',
    autopilotDestDist = 0,
    autopilotEtaSec = 0,
    watchState,
    showDriverHands = true,
    camLocalPos,
    camLocalQuat,
    rainIntensity = 0,
  }) => {
    if (watchState) {
      carWatchHW.updateFace(watchState);
      bikeWatchHW.updateFace(watchState);
    }
    smoothSteer = THREE.MathUtils.damp(smoothSteer, steerInput, 9, dt);
    smoothThrottle = THREE.MathUtils.damp(smoothThrottle, throttleInput, 7, dt);
    smoothVert = THREE.MathUtils.damp(smoothVert, verticalInput, 8, dt);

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
      // Animate flush slanted side windows retracting cleanly down inside the door cavity (clipped at beltline!)
      windowSlide = THREE.MathUtils.damp(windowSlide, switches.windowsDown ? 1 : 0, 5.5, dt);
      for (let i = 0; i < sideWindowPanes.length; i++) {
        sideWindowPanes[i].position.y = -windowSlide * 0.84;
      }
      carGroup.updateMatrixWorld(true);
      sillClipPlane.copy(_localClipPlane).applyMatrix4(carGroup.matrixWorld);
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

      // Open-top aviation yoke rotates left/right and pushes/pulls forward/back with vertical pitch
      const wheelBaseY = activeView === 'prologue' ? -0.025 : -0.015;
      const wheelBaseZ = activeView === 'prologue' ? -0.40 : -0.49;
      const colBaseZ = activeView === 'prologue' ? -0.58 : -0.66;
      carWheel.rotation.z = smoothSteer * 0.92;
      carWheel.rotation.x = -0.20 + smoothThrottle * 0.055 + smoothVert * 0.12;
      carWheel.position.set(-0.46, wheelBaseY, wheelBaseZ + smoothVert * 0.075);
      steeringColumn.position.set(-0.46, wheelBaseY - 0.075, colBaseZ + smoothVert * 0.036);

      // Strict driver-only hand/arm rig gating: immediately hide & reset when in Passenger/Rear or exit
      vexDriverFigure.visible = activeView === 'prologue' && !showDriverHands;
      if (vexDriverFigure.visible) {
        animateHumanoid(vexDriverRig, dt, elapsed, 0, true);
        carGroup.updateMatrixWorld(true);
        solveVexArmIK(vexDriverRig.torso, vexDriverRig.armL, vexDriverRig.forearmL, prologueLeftGripSocket, -1);
        solveVexArmIK(vexDriverRig.torso, vexDriverRig.armR, vexDriverRig.forearmR, prologueRightGripSocket, 1);
      }
      if (!showDriverHands) {
        yokeLeftHand.visible = false;
        yokeRightHand.visible = false;
        throttleHand.visible = false;
        pilotBody.visible = false;
        leftWatchBlend = 0;
        throttleHandHold = 0;
        throttleGrabbed = false;
        prevThrottleInput = throttleInput;
      } else {
        const throttleChanging = throttleGrabbed || Math.abs(throttleInput - prevThrottleInput) > 0.08;
        prevThrottleInput = throttleInput;
        if (throttleChanging) throttleHandHold = 0.55;
        else throttleHandHold = Math.max(0, throttleHandHold - dt);

        const reachingThrottle = throttleGrabbed || throttleHandHold > 0.01;
        yokeLeftHand.visible = true;
        yokeRightHand.visible = !reachingThrottle;
        throttleHand.visible = reachingThrottle;
        pilotBody.visible = true;
        if (reachingThrottle) {
          _rightHandWorld.set(
            throttleLever.position.x + 0.02,
            throttleLever.position.y + 0.165,
            throttleLever.position.z + 0.06
          );
          throttleHand.position.lerp(_rightHandWorld, 1 - Math.exp(-16 * dt));
          throttleHand.rotation.set(-0.28, 0.35, -0.08);
        }

        // Smooth left-arm mode transition: 'yoke' (gripping left horn) <-> 'watch' (raised viewing pose)
        const leftArmMode: 'yoke' | 'watch' = watchVisible && watchState?.open ? 'watch' : 'yoke';
        leftWatchBlend = THREE.MathUtils.damp(leftWatchBlend, leftArmMode === 'watch' ? 1 : 0, 8.5, dt);
        leftGripMesh.visible = !watchVisible || leftWatchBlend < 0.45;
        leftWatchMesh.visible = watchVisible && leftWatchBlend >= 0.45;

        // Update world matrices once so yoke socket matches exact wheel rotation/tilt
        carGroup.updateMatrixWorld(true);
        _tmpInvMat.copy(carGroup.matrixWorld).invert();
        _tmpWorldMat.multiplyMatrices(_tmpInvMat, yokeLeftSocket.matrixWorld);
        _tmpWorldMat.decompose(_yokePos, _yokeQuat, _ikTarget);

        if (camLocalPos && camLocalQuat) {
          // Lock raised driving watch cleanly in driver camera space (just like on-foot!),
          // pulled slightly closer & higher so it clears the steering yoke and stays under the hologram!
          _watchPos.copy(_drvWatchLocalPos).applyQuaternion(camLocalQuat).add(camLocalPos);
          _watchQuat.copy(camLocalQuat).multiply(_drvWatchLocalQuat);
        } else {
          _watchPos.copy(leftWatchSocket.position);
          _watchQuat.copy(leftWatchSocket.quaternion);
        }

        yokeLeftHand.position.lerpVectors(_yokePos, _watchPos, leftWatchBlend);
        yokeLeftHand.quaternion.slerpQuaternions(_yokeQuat, _watchQuat, leftWatchBlend);

        // Live 2-bone analytical IK connecting seated torso shoulders -> elbows -> wrists
        carGroup.updateMatrixWorld(true);
        _ikWristAnchor.set(0, -0.004, 0.082);
        yokeLeftHand.localToWorld(_ikWristAnchor);
        pilotBody.worldToLocal(_ikWristAnchor);
        solveArmIK(carArmL, _ikWristAnchor);

        _ikWristAnchor.set(0, -0.004, 0.082);
        if (reachingThrottle) {
          throttleHand.localToWorld(_ikWristAnchor);
        } else {
          yokeRightHand.localToWorld(_ikWristAnchor);
        }
        pilotBody.worldToLocal(_ikWristAnchor);
        solveArmIK(carArmR, _ikWristAnchor);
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

      // Dim cabin gracefully when ignition is OFF; tactical green in Stealth mode (balanced, zero glare!)
      const ignFactor = switches.ignition ? 1.0 : 0.28;
      accentStripMat.emissiveIntensity = (isStealth ? 0.28 : 0.58) * ignFactor;
      violetStripMat.emissiveIntensity = (isStealth ? 0.2 : 0.5) * ignFactor;
      suitSeamMat.emissiveIntensity = (switches.ignition ? 0.42 : 0.16);
      suitSeamMat.color.setHex(isStealth ? 0x34d399 : switches.ignition ? accentHex : 0xf43f5e);
      suitSeamMat.emissive.setHex(isStealth ? 0x10b981 : switches.ignition ? accentHex : 0xe11d48);
      consoleFill.intensity = (isStealth ? 0.35 : 0.55) * ignFactor;
      domeLight.intensity = (isStealth ? 0.4 : 0.68) * (switches.ignition ? 1.0 : 0.6);
      rearLight.intensity = (isStealth ? 0.3 : 0.55) * (switches.ignition ? 1.0 : 0.5);
      footwellLight.intensity = (isStealth ? 0.32 : 0.62) * ignFactor;

      if (!switches.ignition) {
        accentStripMat.color.setHex(0xf43f5e);
        accentStripMat.emissive.setHex(0xe11d48);
        violetStripMat.color.setHex(0x334155);
        violetStripMat.emissive.setHex(0x1e293b);
        ledRingMat.color.setHex(0xf43f5e);
        consoleFill.color.setHex(0x64748b);
      } else if (isStealth) {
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
      bikeWatchHandWrap.visible = showDriverHands;
      bikeRightHand.visible = showDriverHands;
      bikePilotBody.visible = showDriverHands;
      if (!showDriverHands) {
        bikeWatchBlend = 0;
      } else {
        bikeWatchBlend = THREE.MathUtils.damp(bikeWatchBlend, watchVisible && watchState?.open ? 1 : 0, 8.5, dt);
        bikeLeftHand.visible = !watchVisible || bikeWatchBlend < 0.45;
        bikeLeftWatchMesh.visible = watchVisible && bikeWatchBlend >= 0.45;

        bikeGroup.updateMatrixWorld(true);
        _tmpInvMat.copy(bikeGroup.matrixWorld).invert();
        _tmpWorldMat.multiplyMatrices(_tmpInvMat, bikeLeftSocket.matrixWorld);
        _tmpWorldMat.decompose(_yokePos, _yokeQuat, _ikTarget);

        if (camLocalPos && camLocalQuat) {
          _watchPos.copy(_bikeWatchLocalPos).applyQuaternion(camLocalQuat).add(camLocalPos);
          _watchQuat.copy(camLocalQuat).multiply(_bikeWatchLocalQuat);
        } else {
          _watchPos.copy(leftWatchSocket.position);
          _watchQuat.copy(leftWatchSocket.quaternion);
        }

        bikeWatchHandWrap.position.lerpVectors(_yokePos, _watchPos, bikeWatchBlend);
        bikeWatchHandWrap.quaternion.slerpQuaternions(_yokeQuat, _watchQuat, bikeWatchBlend);

        bikeGroup.updateMatrixWorld(true);
        _ikWristAnchor.set(0, -0.004, 0.082);
        bikeWatchHandWrap.localToWorld(_ikWristAnchor);
        bikePilotBody.worldToLocal(_ikWristAnchor);
        solveArmIK(bikeArmL, _ikWristAnchor);

        _ikWristAnchor.set(0, -0.004, 0.082);
        bikeRightHand.localToWorld(_ikWristAnchor);
        bikePilotBody.worldToLocal(_ikWristAnchor);
        solveArmIK(bikeArmR, _ikWristAnchor);
      }
      for (const sw of bikeSwitches) {
        const isOn = switches[sw.id];
        sw.ledMat.color.setHex(isOn ? sw.baseColor : 0x263142);
      }
    }

    // Animate the sculpted 3D Engine START/STOP push-button (car dash + hoverbike clamp)
    if (switches.ignition !== prevIgnitionState) {
      prevIgnitionState = switches.ignition;
      ignPressAnim = 1.0;
      ignCapMat.map = switches.ignition ? startTexOn : startTexOff;
      ignCapMat.needsUpdate = true;
    }
    ignPressAnim = Math.max(0, ignPressAnim - dt * 5.2);
    const pressDepth = Math.sin(ignPressAnim * Math.PI) * 0.015;
    ignCapGroup.position.z = -pressDepth;
    bikeIgnCapGroup.position.z = -pressDepth * 0.7;
    if (switches.ignition) {
      ignHaloMat.color.setHex(0x34d399);
      ignHaloMat.opacity = 0.85;
    } else {
      const pulse = 0.55 + Math.sin(elapsed * 5.8) * 0.45;
      ignHaloMat.color.setHex(0xf43f5e);
      ignHaloMat.opacity = pulse;
    }

    waypointArrow.visible = hasTarget && activeView !== 'taxi';
    if (waypointArrow.visible) {
      arrowMat.color.setHex(targetIsGold ? 0xfbbf24 : isStealth ? 0x34d399 : accentHex);
      _localTarget.copy(waypointArrow.position).add(targetLocalDir);
      waypointArrow.lookAt(_localTarget);
      waypointArrow.position.y = 0.18 + Math.sin(elapsed * 3.5) * 0.01;
    }

    const cruiseStreak =
      activeView === 'prologue' && speedKmh > 6
        ? THREE.MathUtils.clamp((speedKmh - 6) / 48, 0, 1) * 0.12
        : 0;
    const streakAlpha = boosting
      ? 0.34
      : Math.max(cruiseStreak, THREE.MathUtils.clamp((speedKmh - 210) / 140, 0, 0.14));
    streakMat.opacity = THREE.MathUtils.damp(streakMat.opacity, streakAlpha, 10, dt);
    if (streakMat.opacity > 0.01) {
      const streakSpeedMult = boosting ? 2.2 : activeView === 'prologue' ? THREE.MathUtils.clamp(speedKmh / 42, 0.45, 1.5) : 1.0;
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        s.z += s.speed * streakSpeedMult * dt;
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
        autopilotPhase,
        autopilotDestName,
        autopilotDestDist,
        autopilotEtaSec,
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
    carWatchHW.dispose();
    bikeWatchHW.dispose();
    switchDisposables.forEach((t) => t.dispose());
  };

  return {
    group,
    setAccent,
    setSuitTier,
    setVehicleView,
    raycastSwitch,
    raycastThrottle,
    getWatchHitMesh,
    getWatchWorldPos,
    setWatchVisible,
    setThrottleGrabbed,
    triggerCannonFlash,
    update,
    dispose,
  };
}
