import * as THREE from 'three';
import type {
  CockpitAccent,
  SuitTierId,
  SummonStatus,
  SwitchId,
  TechModuleId,
  TimeOfDay,
  VehicleId,
  WeaponId,
  WeatherKind,
} from './types';
import { ACCENT_PRESETS, SUIT_TIERS, VEHICLE_SPECS, WEAPON_SPECS } from './types';
import { COMMS_CONTACTS, countUnreadMessages, type CommsContactId, type CommsMessage } from './comms';
import type { ScanSummary } from './pulseScan';

export type WatchAction =
  | { type: 'openWatch' }
  | { type: 'openMissions' }
  | { type: 'openMessages'; contactId?: CommsContactId }
  | { type: 'openContacts' }
  | { type: 'callContact'; contactId: CommsContactId }
  | { type: 'markCommsRead'; contactId?: CommsContactId }
  | { type: 'openNav' }
  | { type: 'toggleSummon' }
  | { type: 'cancelSummon' }
  | { type: 'selectSummonVehicle'; vehicle: VehicleId }
  | { type: 'selectVehicle'; vehicle: VehicleId }
  | { type: 'startMission'; kind: 'courier' | 'checkpoint' | 'taxi' | 'contraband' | 'boost' | 'heist' }
  | { type: 'openGarage' }
  | { type: 'callTaxi' }
  | { type: 'openWardrobe' }
  | { type: 'toggleMute' }
  | { type: 'flyHome' }
  | { type: 'toggleSwitch'; id: SwitchId }
  | { type: 'clearAutopilot' }
  | { type: 'rechargeAmmo' }
  | { type: 'swipePage'; dir: -1 | 1 }
  | { type: 'gotoPage'; page: 0 | 1 | 2 }
  | { type: 'openScan' }
  | { type: 'runScan' }
  | { type: 'deployDrone' }
  | { type: 'close' };

export interface HoloWatchState {
  open: boolean;
  onFoot: boolean;
  clockLabel: string;
  phaseLabel: string;
  timeOfDay?: TimeOfDay;
  weather: WeatherKind;
  credits: number;
  streak?: number;
  shardsCollected?: number;
  shardsTotal?: number;
  missionsCompleted?: number;
  altitudeM?: number;
  speedKmh?: number;
  equippedSuit?: SuitTierId;
  equippedWeapon?: WeaponId | null;
  hoverLockOn?: boolean;
  stealthOn?: boolean;
  windowsDownOn?: boolean;
  muted: boolean;
  accent: CockpitAccent;
  ownedTechModules: TechModuleId[];
  autopilotActive: boolean;
  autopilotDestName: string;
  autopilotPhase: string;
  autopilotDist: number;
  summonStatus: SummonStatus;
  summonDist: number;
  summonVehicle: VehicleId;
  summonCooldown: number;
  summonBearingDeg: number;
  ownedVehicles: VehicleId[];
  activeVehicle: VehicleId;
  remoteReturnStatus?: 'idle' | 'returning' | 'docked';
  remoteReturnDist?: number;
  hotCredits?: number;
  heatLevel?: number;
  heatState?: 'clear' | 'searching' | 'pursuit';
  commsMessages?: CommsMessage[];
  commsUnread?: number;
  scan?: ScanSummary;
  droneActive?: boolean;
}

interface HitRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  action: WatchAction;
}

function getThemeColors(accent: CockpitAccent, tech: TechModuleId[]) {
  if (tech.includes('enhancedRadar') && tech.includes('overdriveCore')) {
    return { primary: '#fbbf24', secondary: '#34d399', hex: 0xfbbf24, bg: 'rgba(8, 15, 28, 0.92)' };
  }
  if (tech.includes('enhancedRadar')) {
    return { primary: '#34d399', secondary: '#22d3ee', hex: 0x34d399, bg: 'rgba(6, 18, 22, 0.92)' };
  }
  if (tech.includes('extendedBattery')) {
    return { primary: '#fbbf24', secondary: '#38bdf8', hex: 0xfbbf24, bg: 'rgba(12, 16, 26, 0.92)' };
  }
  const preset = ACCENT_PRESETS.find((a) => a.id === accent) ?? ACCENT_PRESETS[0];
  return { primary: preset.css, secondary: '#34d399', hex: preset.hex, bg: 'rgba(7, 13, 24, 0.92)' };
}

/**
 * Builds the sleek low-profile 3D Smartwatch-Phone hardware strapped to the player's left wrist.
 * Includes a raycastable face mesh and live CanvasTexture showing clock, weather dot,
 * and a directional chevron pointing toward an incoming summoned hovercar.
 */
export function buildSmartWatchHardware(accent: CockpitAccent = 'cyan') {
  const group = new THREE.Group();
  const preset = ACCENT_PRESETS.find((a) => a.id === accent) ?? ACCENT_PRESETS[0];

  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x151921,
    roughness: 0.78,
    metalness: 0.08,
  });
  const caseMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.28,
    metalness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: preset.hex,
    emissive: preset.hex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.35,
  });

  // Curved strap wrapping flush around the human wrist
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0305, 0.0048, 10, 28), bandMat);
  band.scale.set(1.18, 0.74, 1.0);
  band.position.set(0, -0.022, 0);
  group.add(band);

  // Sculpted obsidian-titanium watch bezel (rounded rectangular low-profile capsule)
  const bezelShape = new THREE.Shape();
  const bw = 0.019;
  const bh = 0.024;
  const r = 0.006;
  bezelShape.moveTo(-bw + r, -bh);
  bezelShape.lineTo(bw - r, -bh);
  bezelShape.quadraticCurveTo(bw, -bh, bw, -bh + r);
  bezelShape.lineTo(bw, bh - r);
  bezelShape.quadraticCurveTo(bw, bh, bw - r, bh);
  bezelShape.lineTo(-bw + r, bh);
  bezelShape.quadraticCurveTo(-bw, bh, -bw, bh - r);
  bezelShape.lineTo(-bw, -bh + r);
  bezelShape.quadraticCurveTo(-bw, -bh, -bw + r, -bh);
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0015,
    bevelSegments: 3,
  });
  bezelGeo.rotateX(Math.PI * 0.5);
  const bezel = new THREE.Mesh(bezelGeo, caseMat);
  bezel.position.set(0, 0.004, 0);
  group.add(bezel);

  // Subtle accent edge rim around curved glass screen
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0185, 0.0012, 6, 28), trimMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.scale.set(0.95, 1.18, 1.0);
  rim.position.set(0, 0.0048, 0);
  group.add(rim);

  // Side titanium crown button
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.004, 12), caseMat);
  crown.rotation.z = Math.PI * 0.5;
  crown.position.set(0.022, 0.001, -0.004);
  group.add(crown);

  // Live watch face CanvasTexture
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 160;
  faceCanvas.height = 192;
  const faceCtx = faceCanvas.getContext('2d')!;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.needsUpdate = true;

  const screenMat = new THREE.MeshBasicMaterial({
    map: faceTex,
    toneMapped: false,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.031, 0.038), screenMat);
  screenMesh.rotation.x = -Math.PI * 0.5;
  screenMesh.position.set(0, 0.0062, 0);
  screenMesh.name = 'smartwatchFace';
  group.add(screenMesh);

  // Curved sapphire crystal top glare layer
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2f2ff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.039), glassMat);
  glass.rotation.x = -Math.PI * 0.5;
  glass.position.set(0, 0.007, 0);
  group.add(glass);

  let lastDrawSig = '';
  const updateFace = (state: HoloWatchState) => {
    const theme = getThemeColors(state.accent, state.ownedTechModules);
    trimMat.color.setHex(theme.hex);
    trimMat.emissive.setHex(theme.hex);

    const chevronQ = Math.round(state.summonBearingDeg / 10);
    const sig = `${state.clockLabel}|${state.weather}|${state.summonStatus}|${state.summonDist}|${chevronQ}|${theme.primary}|${state.open}`;
    if (sig === lastDrawSig) return;
    lastDrawSig = sig;

    const ctx = faceCtx;
    ctx.fillStyle = '#050b14';
    ctx.fillRect(0, 0, 160, 192);

    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 148, 180);

    // Top clock
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 40px Oxanium, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.clockLabel, 80, 62);

    // Weather dot + status
    const dotCol = state.weather === 'rain' ? '#38bdf8' : state.weather === 'haze' ? '#fbbf24' : '#34d399';
    ctx.fillStyle = dotCol;
    ctx.beginPath();
    ctx.arc(46, 108, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(state.weather.toUpperCase(), 96, 108);

    // Directional chevron when car is inbound/landing!
    if (state.summonStatus === 'inbound' || state.summonStatus === 'landing') {
      ctx.save();
      ctx.translate(80, 150);
      ctx.rotate((state.summonBearingDeg * Math.PI) / 180);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(13, 12);
      ctx.lineTo(0, 5);
      ctx.lineTo(-13, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fde68a';
      ctx.font = '700 14px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(state.summonDist)}m`, 80, 174);
    } else if (state.remoteReturnStatus === 'returning') {
      ctx.fillStyle = '#34d399';
      ctx.font = '700 13px Oxanium, system-ui, sans-serif';
      ctx.fillText('RETURNING', 80, 146);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '700 14px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${Math.round(state.remoteReturnDist ?? 0)}m`, 80, 168);
    } else if (state.autopilotActive) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('AUTO ON', 80, 150);
    } else if (state.remoteReturnStatus === 'docked' && state.onFoot) {
      ctx.fillStyle = '#34d399';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('DOCKED', 80, 150);
    } else {
      ctx.fillStyle = theme.primary;
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText(state.open ? 'DECK OPEN' : 'TAP DECK', 80, 152);
    }

    faceTex.needsUpdate = true;
  };

  return { group, hitMesh: screenMesh, updateFace, dispose: () => { faceTex.dispose(); } };
}

export interface HoloPhoneDeck {
  group: THREE.Group;
  screenMesh: THREE.Mesh;
  raycast: (raycaster: THREE.Raycaster) => WatchAction | null;
  hitTestPanel: (raycaster: THREE.Raycaster) => boolean;
  swipe: (dir: -1 | 1) => void;
  update: (dt: number, elapsed: number, state: HoloWatchState, watchWorldPos?: THREE.Vector3 | null) => void;
  dispose: () => void;
}

/**
 * Interactive 3D Floating Hologram Phone/App Deck projected above the wrist.
 * Features a larger crisp screen and 3 swipeable app screens (APPS · WORLD · STATS).
 * Uses high-DPI CanvasTexture + exact UV rectangle hit-testing for crisp
 * mobile & desktop taps without blocking full-screen scroll menus.
 */
export function createHoloPhoneDeck(): HoloPhoneDeck {
  const group = new THREE.Group();
  group.visible = false;

  const CW = 512;
  const CH = 640;
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  // Significantly larger floating hologram phone deck (+36% width/height, ~85% more area!)
  const screenW = 0.34;
  const screenH = 0.425;

  const screenMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
  screenMesh.renderOrder = 25;
  group.add(screenMesh);

  // Subtle translucent hologram emitter frame + bottom projection cone
  const frameMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const framePts = [
    new THREE.Vector3(-screenW * 0.52, -screenH * 0.52, -0.002),
    new THREE.Vector3(screenW * 0.52, -screenH * 0.52, -0.002),
    new THREE.Vector3(screenW * 0.52, screenH * 0.52, -0.002),
    new THREE.Vector3(-screenW * 0.52, screenH * 0.52, -0.002),
    new THREE.Vector3(-screenW * 0.52, -screenH * 0.52, -0.002),
  ];
  const frameLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(framePts), frameMat);
  frameLine.renderOrder = 24;
  group.add(frameLine);

  // Diegetic projection cone & edge scanline bridge dynamically anchored to the real 3D watch bezel!
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamGeo = new THREE.BufferGeometry();
  const beamPositions = new Float32Array(4 * 3 * 3); // 4 triangular faces forming a flat-to-watch beam fan
  beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPositions, 3));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.renderOrder = 22;
  beam.frustumCulled = false;
  group.add(beam);

  const bridgeLineMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bridgeGeo = new THREE.BufferGeometry();
  const bridgePositions = new Float32Array(4 * 3); // 2 lines: watch -> bottom-left, watch -> bottom-right
  bridgeGeo.setAttribute('position', new THREE.BufferAttribute(bridgePositions, 3));
  const bridgeLines = new THREE.LineSegments(bridgeGeo, bridgeLineMat);
  bridgeLines.renderOrder = 23;
  bridgeLines.frustumCulled = false;
  group.add(bridgeLines);

  // Small bright emitter ring + directional upward arrow anchored right above the watch face
  const emitterMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emitterDot = new THREE.Mesh(new THREE.RingGeometry(0.008, 0.015, 20), emitterMat);
  emitterDot.rotation.x = -Math.PI * 0.42;
  emitterDot.renderOrder = 26;
  group.add(emitterDot);

  const arrowGeo = new THREE.BufferGeometry();
  const arrowPositions = new Float32Array(6 * 3); // 3 line segments forming an upward chevron arrow
  arrowGeo.setAttribute('position', new THREE.BufferAttribute(arrowPositions, 3));
  const arrowMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emitterArrow = new THREE.LineSegments(arrowGeo, arrowMat);
  emitterArrow.renderOrder = 26;
  emitterArrow.frustumCulled = false;
  group.add(emitterArrow);

  const _watchLocal = new THREE.Vector3();
  const _upY = new THREE.Vector3();

  let hitRects: HitRect[] = [];
  let subView: 'home' | 'summon' | 'missions' | 'messages' | 'contacts' | 'scan' = 'home';
  let activeMsgFilter: CommsContactId | null = null;
  let activePage: 0 | 1 | 2 = 0; // 0 = APPS, 1 = WORLD, 2 = STATS
  let slideOffset = 0; // subtle visual slide feedback when swiping
  let openAnim = 0;
  let lastRedraw = 0;
  let lastSig = '';

  const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  const drawTile = (
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    sub: string,
    borderColor: string,
    accentFill: string,
    action: WatchAction,
    disabled = false
  ) => {
    roundRectPath(x, y, w, h, 16);
    ctx.fillStyle = disabled ? 'rgba(15, 23, 42, 0.5)' : accentFill;
    ctx.fill();
    ctx.strokeStyle = disabled ? 'rgba(100, 116, 139, 0.35)' : borderColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = disabled ? '#64748b' : '#f8fafc';
    ctx.font = '700 24px Oxanium, system-ui, sans-serif';
    ctx.fillText(title, x + w * 0.5, y + h * 0.4);
    ctx.fillStyle = disabled ? '#475569' : borderColor;
    ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(sub, x + w * 0.5, y + h * 0.68);

    if (!disabled) {
      hitRects.push({ x0: x, y0: y, x1: x + w, y1: y + h, action });
    }
  };

  const drawDeck = (state: HoloWatchState) => {
    const theme = getThemeColors(state.accent, state.ownedTechModules);
    frameMat.color.setHex(theme.hex);
    beamMat.color.setHex(theme.hex);

    hitRects = [];
    ctx.clearRect(0, 0, CW, CH);

    // Outer glass hologram plate
    roundRectPath(10, 10, CW - 20, CH - 20, 26);
    ctx.fillStyle = theme.bg;
    ctx.fill();
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Subtle scanline stripes
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 26; y < CH - 20; y += 12) {
      ctx.fillRect(22, y, CW - 44, 2);
    }

    // Top Header Bar
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.primary;
    ctx.font = '700 22px Oxanium, system-ui, sans-serif';
    ctx.fillText(state.clockLabel, 34, 48);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${state.phaseLabel} · ${state.weather.toUpperCase()}`, 114, 48);

    // Close pill top right
    roundRectPath(CW - 92, 28, 60, 40, 10);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px Oxanium, system-ui, sans-serif';
    ctx.fillText('✕', CW - 62, 48);
    hitRects.push({ x0: CW - 92, y0: 28, x1: CW - 32, y1: 68, action: { type: 'close' } });

    // Divider line
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 82);
    ctx.lineTo(CW - 28, 82);
    ctx.stroke();

    // Tech stack upgrade tier badge + Page Tabs (< APPS | SHIP | STATS >)
    const pageNames = ['APPS', 'SHIP', 'STATS'];
    const tabY = 104;
    // Left chevron
    roundRectPath(26, tabY - 16, 40, 32, 8);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.7)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 20px Oxanium, system-ui, sans-serif';
    ctx.fillText('‹', 46, tabY + 1);
    hitRects.push({ x0: 26, y0: tabY - 16, x1: 66, y1: tabY + 16, action: { type: 'swipePage', dir: -1 } });

    // Right chevron
    roundRectPath(CW - 66, tabY - 16, 40, 32, 8);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.7)';
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('›', CW - 46, tabY + 1);
    hitRects.push({ x0: CW - 66, y0: tabY - 16, x1: CW - 26, y1: tabY + 16, action: { type: 'swipePage', dir: 1 } });

    for (let p = 0; p < 3; p++) {
      const tw = 114;
      const tx = 80 + p * 120;
      const active = subView === 'home' && activePage === p;
      roundRectPath(tx, tabY - 15, tw, 30, 8);
      ctx.fillStyle = active ? 'rgba(56, 189, 248, 0.24)' : 'rgba(15, 23, 42, 0.5)';
      ctx.fill();
      ctx.strokeStyle = active ? theme.primary : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = active ? 2.5 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#f8fafc' : '#94a3b8';
      ctx.font = '700 14px Oxanium, system-ui, sans-serif';
      ctx.fillText(pageNames[p], tx + tw * 0.5, tabY + 1);
      hitRects.push({ x0: tx, y0: tabY - 15, x1: tx + tw, y1: tabY + 15, action: { type: 'gotoPage', page: p as 0 | 1 | 2 } });
    }

    if (subView === 'home' && activePage === 0) {
      const colW = 212;
      const gx0 = 32;
      const gx1 = 268;
      const gy0 = 148;
      const row0H = 152;

      // 1. NAV / AUTO
      const navSub = state.autopilotActive
        ? `${state.autopilotPhase.toUpperCase()} · ${Math.round(state.autopilotDist)}m`
        : 'DEST / LANDMARKS';
      drawTile(
        gx0,
        gy0,
        colW,
        row0H,
        'NAV / AUTO',
        navSub,
        state.autopilotActive ? '#fbbf24' : theme.primary,
        state.autopilotActive ? 'rgba(251, 191, 36, 0.16)' : 'rgba(15, 23, 42, 0.72)',
        { type: 'openNav' }
      );

      // 2. SUMMON CAR
      const summonTitle =
        state.summonStatus === 'inbound'
          ? 'INBOUND'
          : state.summonStatus === 'landing'
            ? 'LANDING'
            : state.summonStatus === 'ready'
              ? 'READY'
              : state.summonCooldown > 0
                ? `WAIT ${Math.ceil(state.summonCooldown)}s`
                : 'SUMMON';
      const summonSub = !state.onFoot
        ? 'EXIT VEHICLE'
        : state.summonStatus === 'inbound' || state.summonStatus === 'landing'
          ? `${Math.round(state.summonDist)}m · TAP`
          : state.summonStatus === 'ready'
            ? 'BOARD NOW'
            : 'CALL CAR';
      drawTile(
        gx1,
        gy0,
        colW,
        row0H,
        summonTitle,
        summonSub,
        state.summonStatus !== 'idle' ? '#34d399' : theme.secondary,
        state.summonStatus !== 'idle' ? 'rgba(52, 211, 153, 0.18)' : 'rgba(15, 23, 42, 0.72)',
        { type: 'toggleSummon' },
        !state.onFoot && state.summonStatus === 'idle'
      );

      // 3. Row 2: MISSIONS (left) + SCAN (top-right) & DRONE (bottom-right)
      drawTile(
        gx0,
        312,
        212,
        88,
        'MISSIONS',
        'JOBS & HEISTS',
        '#fbbf24',
        'rgba(15, 23, 42, 0.72)',
        { type: 'openMissions' }
      );
      const scanCounts = state.scan?.counts;
      const scanSub = state.scan?.active && scanCounts
        ? `E:${scanCounts.enemies} C:${scanCounts.civs} L:${scanCounts.loot}`
        : '45m X-RAY PULSE';
      drawTile(
        gx1,
        312,
        212,
        42,
        'SCAN',
        scanSub,
        state.scan?.active ? '#34d399' : '#22d3ee',
        state.scan?.active ? 'rgba(52, 211, 153, 0.18)' : 'rgba(15, 23, 42, 0.76)',
        { type: 'openScan' }
      );
      drawTile(
        gx1,
        358,
        212,
        42,
        state.droneActive ? 'DRONE LIVE' : 'DRONE',
        state.onFoot ? 'FPV RECON' : 'LAUNCH WINDOW',
        '#c084fc',
        state.droneActive ? 'rgba(192, 132, 252, 0.2)' : 'rgba(15, 23, 42, 0.76)',
        { type: 'deployDrone' }
      );

      // 4. COMMS row: MESSAGES (with unread badge!) & CONTACTS
      const unread = state.commsUnread ?? 0;
      const commY = 412;
      const commH = 74;
      drawTile(
        gx0,
        commY,
        colW,
        commH,
        unread > 0 ? `MESSAGES (${unread})` : 'MESSAGES',
        unread > 0 ? 'UNREAD INTEL' : 'INBOX & BRIEFS',
        unread > 0 ? '#fb7185' : '#38bdf8',
        unread > 0 ? 'rgba(244, 63, 94, 0.16)' : 'rgba(15, 23, 42, 0.72)',
        { type: 'openMessages' }
      );
      drawTile(
        gx1,
        commY,
        colW,
        commH,
        'CONTACTS',
        'CALL BLACKJACK',
        '#c084fc',
        'rgba(15, 23, 42, 0.72)',
        { type: 'openContacts' }
      );

      // Quick mission & taxi row
      const quickY = 498;
      const quickH = 98;
      const qw = 140;
      const drawQuick = (x: number, title: string, sub: string, col: string, action: WatchAction) => {
        roundRectPath(x, quickY, qw, quickH, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 18px Oxanium, system-ui, sans-serif';
        ctx.fillText(title, x + qw * 0.5, quickY + quickH * 0.42);
        ctx.fillStyle = col;
        ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(sub, x + qw * 0.5, quickY + quickH * 0.69);

        hitRects.push({ x0: x, y0: quickY, x1: x + qw, y1: quickY + quickH, action });
      };
      drawQuick(32, 'DASH RUN', 'RINGS', '#fbbf24', { type: 'startMission', kind: 'checkpoint' });
      drawQuick(186, 'TAXI DUTY', 'PICKUP', '#34d399', { type: 'startMission', kind: 'taxi' });
      drawQuick(340, 'CALL TAXI', 'RIDE', '#38bdf8', { type: 'callTaxi' });
    } else if (subView === 'home' && activePage === 1) {
      // PAGE 2: SHIP & BASE QUICK CONTROLS (natural day/weather cycle — zero manual overrides!)
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('SYSTEMS & CONTROLS', 36, 152);

      const wx = 32;
      const wx2 = 268;
      const flyTitle =
        state.remoteReturnStatus === 'returning'
          ? `RETURNING (${Math.round(state.remoteReturnDist ?? 0)}m)`
          : state.remoteReturnStatus === 'docked' && state.onFoot
          ? 'DOCKED'
          : 'FLY HOME';
      const flySub =
        state.remoteReturnStatus === 'returning'
          ? 'CAR -> SAFE-01'
          : state.remoteReturnStatus === 'docked' && state.onFoot
          ? 'AT AEGIS SAFE-01'
          : state.onFoot
          ? 'SEND CAR HOME'
          : 'AUTO -> SAFE-01';
      drawTile(
        wx,
        172,
        212,
        122,
        flyTitle,
        flySub,
        state.remoteReturnStatus === 'returning' ? '#fbbf24' : '#34d399',
        state.remoteReturnStatus === 'returning' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(16, 185, 129, 0.14)',
        { type: 'flyHome' },
        state.remoteReturnStatus === 'returning'
      );
      drawTile(
        wx2,
        172,
        212,
        122,
        state.hoverLockOn ? 'HOVER ON' : 'HOVER OFF',
        'DRIVER ONLY',
        state.hoverLockOn ? '#38bdf8' : '#64748b',
        'rgba(15, 23, 42, 0.72)',
        { type: 'toggleSwitch', id: 'hoverLock' },
        state.onFoot
      );
      drawTile(
        wx,
        314,
        212,
        122,
        state.stealthOn ? 'STEALTH ON' : 'STEALTH OFF',
        'CABIN DIMMER',
        state.stealthOn ? '#34d399' : '#64748b',
        'rgba(15, 23, 42, 0.72)',
        { type: 'toggleSwitch', id: 'stealth' },
        state.onFoot
      );
      drawTile(
        wx2,
        314,
        212,
        122,
        state.windowsDownOn ? 'WIN OPEN' : 'WIN SEALED',
        'SIDE GLASS',
        state.windowsDownOn ? '#22d3ee' : '#64748b',
        'rgba(15, 23, 42, 0.72)',
        { type: 'toggleSwitch', id: 'windowsDown' },
        state.onFoot
      );
      drawTile(
        wx,
        456,
        212,
        118,
        'RECHARGE',
        'FILL ENERGY CELL',
        '#22d3ee',
        'rgba(15, 23, 42, 0.72)',
        { type: 'rechargeAmmo' }
      );
      drawTile(
        wx2,
        456,
        212,
        118,
        state.autopilotActive ? 'CLEAR ROUTE' : 'NO ROUTE',
        state.autopilotActive ? 'STOP AUTOPILOT' : 'USE NAV APP',
        state.autopilotActive ? '#fbbf24' : '#475569',
        'rgba(15, 23, 42, 0.72)',
        { type: 'clearAutopilot' },
        !state.autopilotActive
      );
    } else if (subView === 'home' && activePage === 2) {
      // PAGE 3: STATS & FLEET SWITCHER
      const upgradeLabel =
        state.ownedTechModules.length > 0
          ? `LINK MK-${state.ownedTechModules.length + 1}`
          : 'HOLO-OS 1.0';
      roundRectPath(32, 138, 448, 126, 14);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fill();
      ctx.strokeStyle = theme.primary;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = theme.primary;
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText(`PILOT PROFILE  ·  ${upgradeLabel}`, 52, 166);

      ctx.fillStyle = '#fde68a';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${state.credits.toLocaleString()} CR`, 52, 204);
      if ((state.hotCredits ?? 0) > 0 || (state.heatLevel ?? 0) > 0) {
        ctx.fillStyle = '#fb7185';
        ctx.font = '700 18px Oxanium, system-ui, sans-serif';
        ctx.fillText(
          `HOT ${(state.hotCredits ?? 0).toLocaleString()} · HEAT ${state.heatLevel ?? 0}/5`,
          235,
          204
        );
      } else {
        ctx.fillStyle = '#34d399';
        ctx.fillText(`SHARDS ${state.shardsCollected ?? 0}/${state.shardsTotal ?? 12}`, 260, 204);
      }

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      const suitName = SUIT_TIERS.find((s) => s.id === state.equippedSuit)?.name ?? 'Standard';
      const wName = state.equippedWeapon
        ? (WEAPON_SPECS.find((w) => w.id === state.equippedWeapon)?.name ?? state.equippedWeapon)
        : 'Unarmed';
      ctx.fillText(`STREAK ${state.streak ?? 0}x  ·  DONE ${state.missionsCompleted ?? 0}  ·  ${suitName}`, 52, 238);
      ctx.textAlign = 'right';
      ctx.fillText(wName, 460, 238);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('OWNED FLEET (TAP TO SELECT)', 36, 294);

      let vy = 310;
      for (const v of VEHICLE_SPECS) {
        const owned = state.ownedVehicles.includes(v.id);
        const active = state.activeVehicle === v.id;
        roundRectPath(32, vy, 448, 56, 12);
        ctx.fillStyle = active ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.7)';
        ctx.fill();
        ctx.strokeStyle = active ? '#38bdf8' : owned ? 'rgba(255,255,255,0.2)' : 'rgba(100,116,139,0.25)';
        ctx.lineWidth = active ? 2.5 : 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = owned ? '#f8fafc' : '#64748b';
        ctx.font = '700 18px Oxanium, system-ui, sans-serif';
        ctx.fillText(v.name, 52, vy + 29);
        ctx.textAlign = 'right';
        ctx.fillStyle = owned ? (active ? '#38bdf8' : '#94a3b8') : '#64748b';
        ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(owned ? (active ? 'ACTIVE' : 'SELECT') : 'LOCKED', 460, vy + 29);
        if (owned) {
          hitRects.push({
            x0: 32,
            y0: vy,
            x1: 480,
            y1: vy + 56,
            action: { type: 'selectVehicle', vehicle: v.id },
          });
        }
        vy += 66;
      }

      drawTile(
        32,
        522,
        212,
        80,
        'RECHARGE',
        'FILL ENERGY CELL',
        '#22d3ee',
        'rgba(15, 23, 42, 0.78)',
        { type: 'rechargeAmmo' },
        !state.equippedWeapon
      );
      drawTile(
        268,
        522,
        212,
        80,
        'CLEAR ROUTE',
        state.autopilotActive ? 'STOP AUTOPILOT' : 'NO ROUTE',
        state.autopilotActive ? '#fbbf24' : '#64748b',
        'rgba(15, 23, 42, 0.78)',
        { type: 'clearAutopilot' },
        !state.autopilotActive
      );
    } else if (subView === 'summon') {
      // Summon sub-panel with vehicle picker & cancel
      ctx.fillStyle = theme.primary;
      ctx.font = '700 24px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SUMMON HOVERCRAFT', CW * 0.5, 152);

      const statusText =
        state.summonStatus === 'inbound'
          ? `INBOUND · ${Math.round(state.summonDist)}m`
          : state.summonStatus === 'landing'
            ? 'DESCENDING TO LAND'
            : state.summonStatus === 'ready'
              ? 'READY TO BOARD [E]'
              : !state.onFoot
                ? 'EXIT VEHICLE TO SUMMON'
                : state.summonCooldown > 0
                  ? `COOLDOWN ${Math.ceil(state.summonCooldown)}s`
                  : 'SELECT CRAFT & CALL';
      ctx.fillStyle = '#fde68a';
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(statusText, CW * 0.5, 188);

      if (state.summonStatus === 'inbound' || state.summonStatus === 'landing') {
        ctx.save();
        ctx.translate(CW * 0.5, 234);
        ctx.rotate((state.summonBearingDeg * Math.PI) / 180);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(18, 16);
        ctx.lineTo(0, 7);
        ctx.lineTo(-18, 16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      let vy = 280;
      for (const v of VEHICLE_SPECS) {
        const owned = state.ownedVehicles.includes(v.id);
        const sel = state.summonVehicle === v.id;
        roundRectPath(44, vy, CW - 88, 66, 14);
        ctx.fillStyle = sel ? 'rgba(56, 189, 248, 0.2)' : 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.strokeStyle = sel ? '#38bdf8' : owned ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.28)';
        ctx.lineWidth = sel ? 3 : 2;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = owned ? '#f8fafc' : '#64748b';
        ctx.font = '700 21px Oxanium, system-ui, sans-serif';
        ctx.fillText(v.name, 68, vy + 33);
        ctx.textAlign = 'right';
        ctx.fillStyle = owned ? (sel ? '#38bdf8' : '#94a3b8') : '#64748b';
        ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(owned ? (sel ? 'SELECTED' : 'SELECT') : 'LOCKED', CW - 68, vy + 33);
        if (owned) {
          hitRects.push({
            x0: 44,
            y0: vy,
            x1: CW - 44,
            y1: vy + 66,
            action: { type: 'selectSummonVehicle', vehicle: v.id },
          });
        }
        vy += 78;
      }

      const activeCall = state.summonStatus === 'inbound' || state.summonStatus === 'landing';
      drawTile(
        44,
        526,
        204,
        74,
        activeCall ? 'CANCEL' : 'CALL CAR',
        activeCall ? 'ABORT DISPATCH' : 'DISPATCH SKY',
        activeCall ? '#fb7185' : '#34d399',
        activeCall ? 'rgba(244, 63, 94, 0.2)' : 'rgba(52, 211, 153, 0.2)',
        activeCall ? { type: 'cancelSummon' } : { type: 'toggleSummon' },
        !activeCall && (!state.onFoot || state.summonCooldown > 0)
      );
      drawTile(
        264,
        526,
        204,
        74,
        'BACK',
        'HOME DECK',
        '#94a3b8',
        'rgba(30, 41, 59, 0.85)',
        { type: 'openWatch' }
      );
    } else if (subView === 'missions') {
      // MISSIONS & UNDERGROUND CONTRACTS SUB-VIEW
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('STANDARD JOBS (CLEAN CR)', 34, 152);

      const cw = 140;
      const ch = 104;
      const drawJob = (
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        sub: string,
        col: string,
        kind: 'courier' | 'checkpoint' | 'taxi' | 'contraband' | 'boost' | 'heist'
      ) => {
        roundRectPath(x, y, w, h, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 17px Oxanium, system-ui, sans-serif';
        ctx.fillText(title, x + w * 0.5, y + h * 0.4);
        ctx.fillStyle = col;
        ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(sub, x + w * 0.5, y + h * 0.68);
        hitRects.push({ x0: x, y0: y, x1: x + w, y1: y + h, action: { type: 'startMission', kind } });
      };

      drawJob(32, 168, cw, ch, 'COURIER', 'ROOFTOP DROP', '#38bdf8', 'courier');
      drawJob(186, 168, cw, ch, 'DASH RUN', 'RINGS RACE', '#fbbf24', 'checkpoint');
      drawJob(340, 168, cw, ch, 'TAXI DUTY', 'PASSENGER', '#34d399', 'taxi');

      ctx.textAlign = 'left';
      ctx.fillStyle = '#fb7185';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('UNDERGROUND (HOT CR · RAISES HEAT)', 34, 304);

      drawJob(32, 320, 216, 86, 'CONTRABAND', 'DODGE SCANS · +HOT', '#fb923c', 'contraband');
      drawJob(264, 320, 216, 86, 'CAR BOOST', 'STEAL RIDE · +HOT', '#f43f5e', 'boost');
      drawJob(32, 420, 448, 86, 'DATA HEIST', 'HIGH-RISK EXTRACTION · +HOT CR', '#c084fc', 'heist');

      drawTile(
        32,
        526,
        216,
        74,
        'TERMINAL',
        'CONTRACTS & FLEET',
        '#38bdf8',
        'rgba(15, 23, 42, 0.85)',
        { type: 'openGarage' }
      );
      drawTile(
        264,
        526,
        216,
        74,
        'BACK',
        'HOME DECK',
        '#94a3b8',
        'rgba(30, 41, 59, 0.85)',
        { type: 'openWatch' }
      );
    } else if (subView === 'contacts') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('ENCRYPTED CONTACTS', 34, 152);

      const msgs = state.commsMessages ?? [];
      let cy = 172;
      for (const c of COMMS_CONTACTS) {
        const cUnread = countUnreadMessages(msgs, c.id);
        roundRectPath(32, cy, 448, 102, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fill();
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 20px Oxanium, system-ui, sans-serif';
        ctx.fillText(c.name, 50, cy + 32);
        if (cUnread > 0) {
          ctx.fillStyle = '#fb7185';
          ctx.font = '700 13px Oxanium, system-ui, sans-serif';
          ctx.fillText(`${cUnread} NEW`, 210, cy + 32);
        }
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`${c.role} · ${c.tagline}`, 50, cy + 62);

        // 1-tap CALL button
        roundRectPath(318, cy + 20, 72, 62, 10);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 14px Oxanium, system-ui, sans-serif';
        ctx.fillText('CALL', 354, cy + 52);
        hitRects.push({ x0: 318, y0: cy + 20, x1: 390, y1: cy + 82, action: { type: 'callContact', contactId: c.id } });

        // MSG button
        roundRectPath(400, cy + 20, 68, 62, 10);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillText('MSG', 434, cy + 52);
        hitRects.push({ x0: 400, y0: cy + 20, x1: 468, y1: cy + 82, action: { type: 'openMessages', contactId: c.id } });

        cy += 114;
      }

      drawTile(32, 526, 216, 74, 'MESSAGES', 'OPEN INBOX', '#38bdf8', 'rgba(15, 23, 42, 0.85)', { type: 'openMessages' });
      drawTile(264, 526, 216, 74, 'BACK', 'HOME DECK', '#94a3b8', 'rgba(30, 41, 59, 0.85)', { type: 'openWatch' });
    } else if (subView === 'scan') {
      const sc = state.scan;
      const counts = sc?.counts ?? { enemies: 0, civs: 0, cameras: 0, loot: 0 };
      ctx.textAlign = 'left';
      ctx.fillStyle = '#22d3ee';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('TACTICAL PULSE-SCAN (45m)', 36, 156);

      // Compact live headcount grid card
      roundRectPath(32, 178, 448, 176, 16);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      ctx.strokeStyle = sc?.active ? '#34d399' : '#22d3ee';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const cells = [
        { label: 'ENEMIES', val: counts.enemies, col: '#ef4444', x: 56, y: 212 },
        { label: 'CIVS', val: counts.civs, col: '#22d3ee', x: 268, y: 212 },
        { label: 'CAMERAS', val: counts.cameras, col: '#fbbf24', x: 56, y: 288 },
        { label: 'LOOT', val: counts.loot, col: '#34d399', x: 268, y: 288 },
      ];
      for (const cell of cells) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 14px Oxanium, system-ui, sans-serif';
        ctx.fillText(cell.label, cell.x, cell.y);
        ctx.fillStyle = cell.col;
        ctx.font = '700 32px Oxanium, system-ui, sans-serif';
        ctx.fillText(String(cell.val), cell.x + 128, cell.y + 4);
      }

      const statusText = sc?.cooldownSec && sc.cooldownSec > 0.1
        ? `COOLING DOWN · ${sc.cooldownSec.toFixed(1)}s`
        : sc?.active
          ? `TAGS ACTIVE · ${Math.ceil(sc.remainingSec)}s`
          : 'READY TO PULSE THROUGH WALLS';
      ctx.textAlign = 'center';
      ctx.fillStyle = sc?.active ? '#34d399' : '#cbd5e1';
      ctx.font = '700 14px Oxanium, system-ui, sans-serif';
      ctx.fillText(statusText, 256, 382);

      drawTile(
        32,
        406,
        448,
        104,
        sc?.cooldownSec && sc.cooldownSec > 0.1 ? 'RECHARGING...' : 'PULSE SCAN',
        'TAG ENEMIES, CIVS, CAMERAS & LOOT',
        sc?.cooldownSec && sc.cooldownSec > 0.1 ? '#64748b' : '#22d3ee',
        'rgba(34, 211, 238, 0.18)',
        { type: 'runScan' }
      );
      drawTile(32, 526, 216, 74, 'DEPLOY DRONE', 'FPV SCOUT', '#c084fc', 'rgba(15, 23, 42, 0.85)', { type: 'deployDrone' });
      drawTile(264, 526, 216, 74, 'BACK', 'HOME DECK', '#94a3b8', 'rgba(30, 41, 59, 0.85)', { type: 'openWatch' });
    } else if (subView === 'messages') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      const headLabel = activeMsgFilter ? `THREAD // ${activeMsgFilter.toUpperCase()}` : 'ENCRYPTED MESSAGES';
      ctx.fillText(headLabel, 34, 152);

      const allMsgs = state.commsMessages ?? [];
      const shown = (activeMsgFilter ? allMsgs.filter((m) => m.contactId === activeMsgFilter) : allMsgs).slice(0, 3);
      if (shown.length === 0) {
        ctx.fillStyle = '#64748b';
        ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('No messages yet.', 36, 230);
      } else {
        let my = 172;
        for (const m of shown) {
          const borderCol = m.contactId === 'blackjack' ? '#fb7185' : m.contactId === 'safeos' ? '#38bdf8' : '#fbbf24';
          roundRectPath(32, my, 448, 108, 12);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
          ctx.fill();
          ctx.strokeStyle = m.read ? 'rgba(148,163,184,0.3)' : borderCol;
          ctx.lineWidth = m.read ? 1.5 : 2.5;
          ctx.stroke();

          ctx.textAlign = 'left';
          ctx.fillStyle = borderCol;
          ctx.font = '700 14px Oxanium, system-ui, sans-serif';
          ctx.fillText(m.sender, 48, my + 24);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#64748b';
          ctx.font = '600 13px monospace';
          ctx.fillText(m.clock, 464, my + 24);

          // Wrap message text neatly into 2 lines max
          ctx.textAlign = 'left';
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
          const words = m.text.split(' ');
          let line1 = '';
          let line2 = '';
          for (const w of words) {
            if ((line1 + ' ' + w).trim().length <= 44) line1 = (line1 + ' ' + w).trim();
            else if ((line2 + ' ' + w).trim().length <= 44) line2 = (line2 + ' ' + w).trim();
          }
          ctx.fillText(line1, 48, my + 56);
          if (line2) ctx.fillText(line2, 48, my + 80);

          my += 116;
        }
      }

      const callTarget: CommsContactId = activeMsgFilter ?? 'blackjack';
      drawTile(
        32,
        526,
        216,
        74,
        `CALL ${callTarget === 'safeos' ? 'SAFE-01' : callTarget.toUpperCase()}`,
        'HANDS-FREE LINK',
        '#34d399',
        'rgba(52, 211, 153, 0.16)',
        { type: 'callContact', contactId: callTarget }
      );
      drawTile(264, 526, 216, 74, 'BACK', 'HOME DECK', '#94a3b8', 'rgba(30, 41, 59, 0.85)', { type: 'openWatch' });
    }

    // Swipe hint / page dots footer
    if (subView === 'home') {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(CW * 0.5 + (i - 1) * 18, 620, activePage === i ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = activePage === i ? theme.primary : 'rgba(148,163,184,0.38)';
        ctx.fill();
      }
    }

    texture.needsUpdate = true;
  };

  const swipe = (dir: -1 | 1) => {
    subView = 'home';
    activePage = (((activePage + dir) % 3) + 3) % 3 as 0 | 1 | 2;
    slideOffset = dir * 0.045;
    lastSig = '';
    lastRedraw = -10;
  };

  const raycast: HoloPhoneDeck['raycast'] = (raycaster) => {
    if (!group.visible || openAnim < 0.25) return null;
    const hits = raycaster.intersectObject(screenMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;
    const u = hits[0].uv.x;
    const v = hits[0].uv.y;
    const px = u * CW;
    const py = (1 - v) * CH;
    for (let i = 0; i < hitRects.length; i++) {
      const r = hitRects[i];
      if (px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1) {
        if (r.action.type === 'swipePage') {
          swipe(r.action.dir);
          return r.action;
        }
        if (r.action.type === 'gotoPage') {
          subView = 'home';
          const prev = activePage;
          activePage = r.action.page;
          if (activePage !== prev) slideOffset = (activePage > prev ? 1 : -1) * 0.04;
          lastSig = '';
          lastRedraw = -10;
          return r.action;
        }
        if (r.action.type === 'toggleSummon' && subView === 'home') {
          subView = 'summon';
          lastSig = '';
          lastRedraw = -10;
          return { type: 'openWatch' };
        }
        if (r.action.type === 'openMissions') {
          subView = 'missions';
          lastSig = '';
          lastRedraw = -10;
          return { type: 'openWatch' };
        }
        if (r.action.type === 'openContacts') {
          subView = 'contacts';
          lastSig = '';
          lastRedraw = -10;
          return { type: 'openWatch' };
        }
        if (r.action.type === 'openMessages') {
          subView = 'messages';
          activeMsgFilter = r.action.contactId ?? null;
          lastSig = '';
          lastRedraw = -10;
          return { type: 'markCommsRead', contactId: r.action.contactId };
        }
        if (r.action.type === 'openScan') {
          subView = 'scan';
          lastSig = '';
          lastRedraw = -10;
          return { type: 'runScan' };
        }
        if (r.action.type === 'openWatch') {
          subView = 'home';
          activeMsgFilter = null;
          lastSig = '';
          lastRedraw = -10;
          return { type: 'openWatch' };
        }
        return r.action;
      }
    }
    return { type: 'openWatch' }; // absorbed inside hologram panel
  };

  const hitTestPanel: HoloPhoneDeck['hitTestPanel'] = (raycaster) => {
    if (!group.visible || openAnim < 0.2) return false;
    return raycaster.intersectObject(screenMesh, false).length > 0;
  };

  const update: HoloPhoneDeck['update'] = (dt, elapsed, state, watchWorldPos) => {
    const targetOpen = state.open ? 1 : 0;
    // Crisp ~0.18s rise/scale-up emerging right from the watch bezel!
    openAnim = THREE.MathUtils.damp(openAnim, targetOpen, state.open ? 16 : 12, dt);
    slideOffset = THREE.MathUtils.damp(slideOffset, 0, 14, dt);
    if (!state.open && openAnim < 0.02) {
      group.visible = false;
      subView = 'home';
      return;
    }
    group.visible = true;
    const easeY = Math.min(1, openAnim);
    const scaleX = 0.36 + easeY * 0.64;
    const scaleY = 0.14 + easeY * 0.86;
    group.scale.set(scaleX, scaleY, 1);
    screenMesh.position.x = slideOffset;
    frameLine.position.x = slideOffset;
    screenMat.opacity = Math.min(0.96, easeY * 1.15);
    frameMat.opacity = Math.min(0.85, easeY);

    // Anchor projection beam fan directly to the real 3D smartwatch emitter bezel!
    const themeColor = getThemeColors(state.accent, state.ownedTechModules).hex;
    beamMat.color.setHex(themeColor);
    bridgeLineMat.color.setHex(themeColor);
    frameMat.color.setHex(themeColor);
    beamMat.opacity = easeY * (0.11 + Math.sin(elapsed * 4.2) * 0.02);
    bridgeLineMat.opacity = easeY * (0.52 + Math.sin(elapsed * 4.2) * 0.08);

    group.updateMatrixWorld(true);
    if (watchWorldPos) {
      _watchLocal.copy(watchWorldPos);
      group.worldToLocal(_watchLocal);
    } else {
      _watchLocal.set(0, -screenH * 0.5 - 0.08, 0.01);
    }
    const blX = -screenW * 0.49 + slideOffset;
    const brX = screenW * 0.49 + slideOffset;
    const botY = -screenH * 0.5;
    const topY = -screenH * 0.44;
    // Match exact watch bezel width directly below the panel
    const wxL = _watchLocal.x - 0.016;
    const wxR = _watchLocal.x + 0.016;
    const wy = _watchLocal.y;
    const wz = _watchLocal.z;
    _upY.set(blX, botY, -0.004);
    const bp = beamPositions;
    // Quad fan emerging cleanly from the watch bezel up into the hologram panel
    bp[0] = wxL; bp[1] = wy; bp[2] = wz;
    bp[3] = wxR; bp[4] = wy; bp[5] = wz;
    bp[6] = brX; bp[7] = botY; bp[8] = -0.004;

    bp[9] = wxL; bp[10] = wy; bp[11] = wz;
    bp[12] = brX; bp[13] = botY; bp[14] = -0.004;
    bp[15] = blX; bp[16] = botY; bp[17] = -0.004;

    bp[18] = blX; bp[19] = botY; bp[20] = -0.004;
    bp[21] = brX; bp[22] = botY; bp[23] = -0.004;
    bp[24] = brX * 0.85; bp[25] = topY; bp[26] = -0.004;

    bp[27] = blX; bp[28] = botY; bp[29] = -0.004;
    bp[30] = brX * 0.85; bp[31] = topY; bp[32] = -0.004;
    bp[33] = blX * 0.85; bp[34] = topY; bp[35] = -0.004;
    (beamGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    const lp = bridgePositions;
    lp[0] = wxL; lp[1] = wy; lp[2] = wz;
    lp[3] = blX; lp[4] = botY; lp[5] = -0.004;
    lp[6] = wxR; lp[7] = wy; lp[8] = wz;
    lp[9] = brX; lp[10] = botY; lp[11] = -0.004;
    (bridgeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Position emitter ring & subtle arrow pointing straight from watch bezel into panel bottom-center
    emitterDot.position.set(_watchLocal.x, wy + 0.003, wz);
    emitterMat.color.setHex(themeColor);
    emitterMat.opacity = easeY * (0.72 + Math.sin(elapsed * 5.0) * 0.16);
    const tipX = THREE.MathUtils.lerp(_watchLocal.x, slideOffset, 0.72);
    const tipY = THREE.MathUtils.lerp(wy, botY, 0.72);
    const tipZ = THREE.MathUtils.lerp(wz, -0.004, 0.72);
    const dirX = tipX - _watchLocal.x;
    const dirY = tipY - wy;
    const dirLen = Math.max(0.001, Math.hypot(dirX, dirY));
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;
    const px = -uy * 0.012;
    const py = ux * 0.012;
    const ap = arrowPositions;
    // Shaft
    ap[0] = _watchLocal.x; ap[1] = wy + 0.004; ap[2] = wz;
    ap[3] = tipX; ap[4] = tipY; ap[5] = tipZ;
    // Left arrowhead wing
    ap[6] = tipX; ap[7] = tipY; ap[8] = tipZ;
    ap[9] = tipX - ux * 0.018 + px; ap[10] = tipY - uy * 0.018 + py; ap[11] = tipZ;
    // Right arrowhead wing
    ap[12] = tipX; ap[13] = tipY; ap[14] = tipZ;
    ap[15] = tipX - ux * 0.018 - px; ap[16] = tipY - uy * 0.018 - py; ap[17] = tipZ;
    (arrowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    arrowMat.color.setHex(themeColor);
    arrowMat.opacity = easeY * (0.78 + Math.sin(elapsed * 5.0) * 0.14);

    const sig = [
      subView,
      activePage,
      state.clockLabel,
      state.weather,
      state.credits,
      state.streak ?? 0,
      state.shardsCollected ?? 0,
      state.missionsCompleted ?? 0,
      state.activeVehicle,
      state.equippedSuit ?? '',
      state.equippedWeapon ?? '',
      state.hoverLockOn ?? false,
      state.stealthOn ?? false,
      state.windowsDownOn ?? false,
      state.muted,
      state.onFoot,
      state.accent,
      state.ownedTechModules.join(','),
      state.autopilotActive,
      state.autopilotPhase,
      Math.round(state.autopilotDist),
      state.summonStatus,
      Math.round(state.summonDist),
      state.summonVehicle,
      Math.ceil(state.summonCooldown),
      Math.round(state.summonBearingDeg / 8),
      state.remoteReturnStatus ?? 'idle',
      Math.round(state.remoteReturnDist ?? 0),
      state.hotCredits ?? 0,
      state.heatLevel ?? 0,
      state.heatState ?? 'clear',
      state.commsUnread ?? 0,
      state.commsMessages?.length ?? 0,
      activeMsgFilter ?? '',
    ].join('|');

    if (sig !== lastSig && elapsed - lastRedraw > 0.08) {
      lastSig = sig;
      lastRedraw = elapsed;
      drawDeck(state);
    }
  };

  const dispose = () => {
    texture.dispose();
    screenMesh.geometry.dispose();
    screenMat.dispose();
    frameLine.geometry.dispose();
    frameMat.dispose();
    beamGeo.dispose();
    beamMat.dispose();
    bridgeGeo.dispose();
    bridgeLineMat.dispose();
    emitterDot.geometry.dispose();
    emitterMat.dispose();
    arrowGeo.dispose();
    arrowMat.dispose();
  };

  return { group, screenMesh, raycast, hitTestPanel, swipe, update, dispose };
}
