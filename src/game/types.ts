import * as THREE from 'three';
import type { PcAppId, PcHashChallenge, PcLogEntry, PcState, PcThrottleMode } from './deskPc';
import type { CitySpotInfo } from './citySpots';
import type { InventorySlot } from './inventory';
import type { JetpackStallInfo } from './jetpack';
import type { ActiveCallState, CommsSaveData, IncomingCallState } from './comms';
import type { BlackjackJobId } from './hangarClub';
import type { DroneHudState, DronePayloadId } from './miniDrone';
import type { ScanSummary } from './pulseScan';
import type { PrologueHudState } from './prologue';

export type TimeOfDay = 'dusk' | 'sunset' | 'day';

export type WeatherKind = 'clear' | 'haze' | 'rain';

export type SuitTierId = 'standard' | 'stealth' | 'gold';

export interface SuitTierSpec {
  id: SuitTierId;
  name: string;
  tagline: string;
  cost: number;
  fabricHex: number;
  sleeveHex: number;
  armorHex: number;
  armorMetalness: number;
  armorRoughness: number;
  seamHex: number;
  trimHex: number;
}

export const SUIT_TIERS: SuitTierSpec[] = [
  {
    id: 'standard',
    name: 'Standard Cyber Rig',
    tagline: 'Segmented matte-carbon armor with cyan neural seams.',
    cost: 0,
    fabricHex: 0x171d27,
    sleeveHex: 0x11161f,
    armorHex: 0x263142,
    armorMetalness: 0.72,
    armorRoughness: 0.34,
    seamHex: 0x22d3ee,
    trimHex: 0x64748b,
  },
  {
    id: 'stealth',
    name: 'Stealth Carbon',
    tagline: 'Low-sheen obsidian composite with tactical emerald piping.',
    cost: 350,
    fabricHex: 0x0b0f14,
    sleeveHex: 0x080b0f,
    armorHex: 0x161d24,
    armorMetalness: 0.42,
    armorRoughness: 0.52,
    seamHex: 0x34d399,
    trimHex: 0x1f2937,
  },
  {
    id: 'gold',
    name: 'Gold Exo-Trim',
    tagline: 'Reinforced gunmetal plates inlaid with brushed gold knuckles.',
    cost: 650,
    fabricHex: 0x1a1e28,
    sleeveHex: 0x12151d,
    armorHex: 0xd4a442,
    armorMetalness: 0.92,
    armorRoughness: 0.22,
    seamHex: 0xfbbf24,
    trimHex: 0xfde68a,
  },
];

export type WeaponId = 'pistol' | 'pulseRifle' | 'dualBlaster';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  tagline: string;
  cost: number;
  maxAmmo: number;
  fireCooldown: number;
  dualShot: boolean;
  accentHex: number;
}

export const WEAPON_SPECS: WeaponSpec[] = [
  {
    id: 'pistol',
    name: 'Energy Pistol',
    tagline: 'Balanced sidearm with crisp cyan reflex sight.',
    cost: 0,
    maxAmmo: 24,
    fireCooldown: 0.14,
    dualShot: false,
    accentHex: 0x22d3ee,
  },
  {
    id: 'pulseRifle',
    name: 'Heavy Pulse Rifle',
    tagline: 'Rapid high-velocity rail carbine with extended cell.',
    cost: 550,
    maxAmmo: 36,
    fireCooldown: 0.095,
    dualShot: false,
    accentHex: 0x34d399,
  },
  {
    id: 'dualBlaster',
    name: 'Dual-Shot Blaster',
    tagline: 'Wide twin-barrel plasma projector firing paired bolts.',
    cost: 850,
    maxAmmo: 30,
    fireCooldown: 0.15,
    dualShot: true,
    accentHex: 0xfbbf24,
  },
];

export type TechModuleId = 'overdriveCore' | 'enhancedRadar' | 'extendedBattery' | 'fpvDrone';

export interface TechModuleSpec {
  id: TechModuleId;
  name: string;
  tagline: string;
  cost: number;
  accentHex: number;
}

export const TECH_MODULES: TechModuleSpec[] = [
  {
    id: 'fpvDrone',
    name: 'FPV Mini-Drone',
    tagline: 'Unlocks deployable scout drone [V] with recon, thermal & pulse-scan.',
    cost: 450,
    accentHex: 0xc084fc,
  },
  {
    id: 'overdriveCore',
    name: 'Overdrive Boost Core',
    tagline: '+22% boost acceleration and top flight speed.',
    cost: 500,
    accentHex: 0x38bdf8,
  },
  {
    id: 'enhancedRadar',
    name: 'Enhanced Radar Scanner',
    tagline: 'Longer drone lock range (440m) and brighter sonar.',
    cost: 420,
    accentHex: 0x34d399,
  },
  {
    id: 'extendedBattery',
    name: 'Extended Battery',
    tagline: '+40% boost longevity and +50% blaster ammo capacity.',
    cost: 480,
    accentHex: 0xfbbf24,
  },
];

export type MissionKind = 'courier' | 'checkpoint' | 'taxi' | 'contraband' | 'boost' | 'heist';

export type HeatState = 'clear' | 'searching' | 'pursuit';

export type GameMode = 'title' | 'playing' | 'onfoot' | 'taxiRide' | 'drone';

export type CameraMode = 'cockpit' | 'chase';

export type AutopilotPhase = 'idle' | 'climb' | 'cruise' | 'avoid' | 'final' | 'hover' | 'landed';

export type SummonStatus = 'idle' | 'inbound' | 'landing' | 'ready';

export interface AutopilotDestination {
  name: string;
  x: number;
  y: number;
  z: number;
  isPad?: boolean;
  district?: string;
  source: 'preset' | 'custom' | 'map' | 'mission';
}

export interface LandmarkEntry {
  id: string;
  name: string;
  district: string;
  x: number;
  y: number;
  z: number;
  isPad?: boolean;
  tags?: string[];
}

export type VehicleId = 'spectre' | 'viperx' | 'phantomgt';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  tagline: string;
  cost: number;
  maxSpeed: number;
  boostMaxSpeed: number;
  accel: number;
  turnRate: number;
  verticalSpeed: number;
  bankAngle: number;
  boostDrain: number;
  boostRegen: number;
  isBike: boolean;
  defaultAccent: CockpitAccent;
}

export const VEHICLE_SPECS: VehicleSpec[] = [
  {
    id: 'viperx',
    name: 'AV-4 Hoverbike',
    tagline: 'Tactical single-seat hoverbike with modular weapon & radar hardpoints.',
    cost: 0,
    maxSpeed: 88,
    boostMaxSpeed: 146,
    accel: 96,
    turnRate: 2.35,
    verticalSpeed: 86,
    bankAngle: 0.56,
    boostDrain: 0.4,
    boostRegen: 0.28,
    isBike: true,
    defaultAccent: 'cyan',
  },
  {
    id: 'spectre',
    name: 'Spectre V1',
    tagline: 'Armored luxury spy-car unlocked after 10 Blackjack contracts.',
    cost: 0,
    maxSpeed: 74,
    boostMaxSpeed: 126,
    accel: 72,
    turnRate: 1.72,
    verticalSpeed: 64,
    bankAngle: 0.34,
    boostDrain: 0.36,
    boostRegen: 0.24,
    isBike: false,
    defaultAccent: 'cyan',
  },
  {
    id: 'phantomgt',
    name: 'Phantom-GT',
    tagline: 'High-speed interceptor with extended boost cells.',
    cost: 1200,
    maxSpeed: 102,
    boostMaxSpeed: 168,
    accel: 108,
    turnRate: 1.98,
    verticalSpeed: 78,
    bankAngle: 0.42,
    boostDrain: 0.24,
    boostRegen: 0.32,
    isBike: false,
    defaultAccent: 'emerald',
  },
];

export type VehiclePaintId = 'tan' | 'gunmetal' | 'obsidian' | 'crimson' | 'emerald' | 'chrome';

export interface VehiclePaintSpec {
  id: VehiclePaintId;
  label: string;
  bodyHex: number;
  secondaryHex: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  swatchCss: string;
}

export const VEHICLE_PAINTS: VehiclePaintSpec[] = [
  { id: 'tan', label: 'Tactical Tan', bodyHex: 0xa4947a, secondaryHex: 0x3b3d3a, metalness: 0.32, roughness: 0.62, clearcoat: 0.15, swatchCss: '#a4947a' },
  { id: 'gunmetal', label: 'Gunmetal', bodyHex: 0x454f5d, secondaryHex: 0x1e242e, metalness: 0.72, roughness: 0.38, clearcoat: 0.45, swatchCss: '#454f5d' },
  { id: 'obsidian', label: 'Stealth Black', bodyHex: 0x151922, secondaryHex: 0x0b0e14, metalness: 0.55, roughness: 0.46, clearcoat: 0.22, swatchCss: '#151922' },
  { id: 'crimson', label: 'Crimson', bodyHex: 0x8b1e2d, secondaryHex: 0x1c1519, metalness: 0.68, roughness: 0.3, clearcoat: 0.85, swatchCss: '#8b1e2d' },
  { id: 'emerald', label: 'Emerald', bodyHex: 0x1a5946, secondaryHex: 0x121d1a, metalness: 0.66, roughness: 0.34, clearcoat: 0.72, swatchCss: '#1a5946' },
  { id: 'chrome', label: 'Chrome', bodyHex: 0xb7c2cf, secondaryHex: 0x2f3744, metalness: 0.96, roughness: 0.14, clearcoat: 1.0, swatchCss: '#b7c2cf' },
];

export type VehicleGlowId = 'cyan' | 'amber' | 'red' | 'emerald';

export interface VehicleGlowSpec {
  id: VehicleGlowId;
  label: string;
  hex: number;
  css: string;
}

export const VEHICLE_GLOWS: VehicleGlowSpec[] = [
  { id: 'cyan', label: 'Cyan', hex: 0x22d3ee, css: '#22d3ee' },
  { id: 'amber', label: 'Amber', hex: 0xfbbf24, css: '#fbbf24' },
  { id: 'red', label: 'Red', hex: 0xf43f5e, css: '#f43f5e' },
  { id: 'emerald', label: 'Mint', hex: 0x34d399, css: '#34d399' },
];

export type VehicleAttachmentId =
  | 'noseGun'
  | 'missilePod'
  | 'aesaRadar'
  | 'stealthArmor'
  | 'droneBay';

export interface VehicleAttachmentSpec {
  id: VehicleAttachmentId;
  name: string;
  tagline: string;
  cost: number;
}

export const VEHICLE_ATTACHMENTS: VehicleAttachmentSpec[] = [
  { id: 'noseGun', name: 'Chin Auto-Gun Pod', tagline: 'Retractable rotary cannon mounted under the nose.', cost: 250 },
  { id: 'missilePod', name: 'Micro-Missile Pod', tagline: 'Side-mounted twin salvo launcher tubes & flares.', cost: 350 },
  { id: 'aesaRadar', name: 'AESA Radar Array', tagline: 'Nose/dorsal scanner dome (+120m pulse-scan radius).', cost: 300 },
  { id: 'stealthArmor', name: 'RAM Stealth Panels', tagline: 'Angled radar-absorbent skirts (-30% heat gain).', cost: 400 },
  { id: 'droneBay', name: 'Drone Launcher Bay', tagline: 'Rear deck launch pod for instant airborne drone deploy.', cost: 320 },
];

export interface VehicleCustomConfig {
  paint: VehiclePaintId;
  glow: VehicleGlowId;
  unlockedAttachments: VehicleAttachmentId[];
  equippedAttachments: VehicleAttachmentId[];
}

export const DEFAULT_VEHICLE_CUSTOM: VehicleCustomConfig = {
  paint: 'tan',
  glow: 'cyan',
  unlockedAttachments: [],
  equippedAttachments: [],
};

export const BLACKJACK_SPECTRE_GOAL = 10;

export type CockpitAccent = 'cyan' | 'amber' | 'emerald' | 'rose';

export interface AccentPreset {
  id: CockpitAccent;
  label: string;
  hex: number;
  css: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'cyan', label: 'Cyan', hex: 0x38bdf8, css: '#38bdf8' },
  { id: 'amber', label: 'Amber', hex: 0xfbbf24, css: '#fbbf24' },
  { id: 'emerald', label: 'Mint', hex: 0x34d399, css: '#34d399' },
  { id: 'rose', label: 'Coral', hex: 0xfb7185, css: '#fb7185' },
];

export interface SwitchStates {
  ignition: boolean;
  lights: boolean;
  hoverLock: boolean;
  stealth: boolean;
  scanner: boolean;
  boostArmed: boolean;
  autopilot: boolean;
  windowsDown: boolean;
  weaponsArmed: boolean;
}

export type SwitchId = keyof SwitchStates;

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY: number;
  cx?: number;
  cz?: number;
  radius?: number;
  /** Optional oriented box rotated around Y for curved highway decks & angled billboards */
  obb?: {
    cx: number;
    cy: number;
    cz: number;
    hx: number;
    hy: number;
    hz: number;
    cos: number;
    sin: number;
  };
}

export interface LandingPadInfo {
  id: number;
  name: string;
  position: THREE.Vector3;
  radius: number;
  isSafeHouse?: boolean;
}

export interface MinimapBuilding {
  x: number;
  z: number;
  w: number;
  d: number;
  isBridge?: boolean;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind:
    | 'safehouse'
    | 'target'
    | 'shard'
    | 'taxi'
    | 'pad'
    | 'interceptor'
    | 'scan_enemy'
    | 'scan_civ'
    | 'scan_camera'
    | 'scan_loot'
    | 'modbay'
    | 'club'
    | 'border'
    | 'jetpack'
    | 'rendezvous';
  color: string;
}

export interface MinimapData {
  playerX: number;
  playerZ: number;
  playerY: number;
  headingRad: number;
  maxAltitude: number;
  roadCoords?: number[];
  buildings: MinimapBuilding[];
  blips: MinimapBlip[];
  autopilotTarget?: { x: number; z: number; name: string; color?: string } | null;
  summonCarPos?: { x: number; z: number } | null;
  borderZ?: number;
  borderOpen?: boolean;
  prologueActive?: boolean;
  worldZone?: 'desert' | 'city';
  mapPoints?: {
    x: number;
    z: number;
    y?: number;
    label: string;
    subtitle?: string;
    kind:
      | 'safehouse'
      | 'modbay'
      | 'club'
      | 'spot'
      | 'jetpack'
      | 'pad'
      | 'boost'
      | 'border'
      | 'rendezvous'
      | 'mission';
    color: string;
  }[];
}

export interface TaxiDestination {
  id: string;
  label: string;
  subtitle: string;
  position: THREE.Vector3;
}

export interface MissionStateHUD {
  active: boolean;
  kind: MissionKind | null;
  phase: 'idle' | 'pickup' | 'deliver' | 'rings';
  label: string;
  timeRemaining: number;
  timeLimit: number;
  stepCurrent: number;
  stepTotal: number;
  targetDistance: number;
  targetBearingDeg: number;
  targetColor: 'cyan' | 'gold' | 'emerald';
}

export interface MissionBanner {
  id: number;
  kind: 'complete' | 'fail' | 'shard' | 'info';
  title: string;
  detail: string;
  reward?: number;
}

export interface HudSnapshot {
  mode: GameMode;
  speedKmh: number;
  altitudeM: number;
  altitudeZone: 'Street' | 'Mid City' | 'Clouds' | 'Upper Sky';
  headingDeg: number;
  boostCharge: number; // 0..1
  boosting: boolean;
  credits: number;
  streak: number;
  missionsCompleted: number;
  shardsCollected: number;
  shardsTotal: number;
  timeOfDay: TimeOfDay;
  dayTime: number; // 0..1 continuous 24h cycle
  clockLabel: string;
  phaseLabel: string;
  weather: WeatherKind;
  accent: CockpitAccent;
  activeVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  blackjackMissionsCompleted: number;
  spectreUnlocked: boolean;
  vehicleCustom: VehicleCustomConfig;
  modBayOpen: boolean;
  equippedSuit: SuitTierId;
  ownedSuits: SuitTierId[];
  equippedWeapon: WeaponId | null;
  ownedWeapons: WeaponId[];
  ownedTechModules: TechModuleId[];
  muted: boolean;
  speedUpgradeLevel: number; // 0..3
  boostUpgradeLevel: number; // 0..3
  switches: SwitchStates;
  seat: SeatPosition;
  cameraMode: CameraMode;
  roofFocused: boolean;
  throttleSetting: number;
  autopilotLabel: string;
  autopilotPhase: AutopilotPhase;
  autopilotDestName: string;
  autopilotDestDist: number;
  autopilotEtaSec: number;
  autopilotDestPos: { x: number; y: number; z: number } | null;
  landmarks: LandmarkEntry[];
  taxiDuty: boolean;
  canLandPad: string | null;
  approachingSafeHouse: boolean;
  autoLanded: boolean;
  safeHouseDist: number;
  nearTerminal: boolean;
  nearWardrobe: boolean;
  nearBed: boolean;
  nearFridge: boolean;
  nearToilet: boolean;
  nearBath: boolean;
  nearHijackCar: boolean;
  hijackCarLabel: string;
  nearElevator: boolean;
  elevatorFloor: 'penthouse' | 'ground';
  elevatorState: 'idle_ph' | 'closing' | 'transit_down' | 'idle_ground' | 'transit_up' | 'opening';
  nearParkedVehicle: boolean;
  landedOnSafeHouse: boolean;
  heatLevel: number; // 0..5
  heatState: HeatState;
  heatCooldownProgress: number; // 0..1 while losing heat
  safeHouseCompromised: boolean;
  hotCredits: number;
  launderQueue: number;
  launderProgress: number; // 0..1
  carryingContraband: boolean;
  sleepFade: number; // 0..1 overlay fade during rest/wake
  wakingUp: boolean;
  taxiSummoned: boolean;
  taxiArrived: boolean;
  nearSummonedTaxi: boolean;
  taxiRideProgress: number;
  taxiDestinationLabel: string;
  watchOpen: boolean;
  watchUnlocked: boolean;
  nearWatchPickup: boolean;
  vexWatchNoteOpen: boolean;
  summonStatus: SummonStatus;
  summonDist: number;
  summonVehicle: VehicleId;
  summonCooldown: number;
  summonBearingDeg: number;
  weaponEquipped: boolean;
  ammo: number;
  maxAmmo: number;
  targetLocked: boolean;
  targetLockDist: number;
  targetsDestroyed: number;
  isSprinting: boolean;
  mission: MissionStateHUD;
  banner: MissionBanner | null;
  webglError: string | null;
  activeSlot: 1 | 2 | 3;
  saveSlots: SaveSlotMeta[];
  pcState: PcState;
  pcFocused: boolean;
  pcActiveApp: PcAppId;
  pcBootProgress: number;
  pcMinedBalance: number;
  pcRigTemp: number;
  pcHashrate: number;
  pcPowerDraw: number;
  pcThrottleMode: PcThrottleMode;
  pcCoolingOn: boolean;
  pcThermalThrottled: boolean;
  pcUptimeSec: number;
  pcGpuLoad: number;
  pcLogs: PcLogEntry[];
  pcDifficulty: number;
  pcCoolantWear: number;
  pcPowerCostPerMin: number;
  pcHeatSpikeActive: boolean;
  pcOverheatCount: number;
  pcBlocksSolved: number;
  pcHashChallenge: PcHashChallenge | null;
  bankBalance: number;
  bankInterestAccrued: number;
  nearSpot: CitySpotInfo | null;
  sprintBuffSec: number;
  hunger: number; // 0..100
  thirst: number; // 0..100
  bagSlots: (InventorySlot | null)[];
  fridgeSlots: (InventorySlot | null)[];
  jetpackActive: boolean;
  jetpackFuel: number;
  jetpackThrusting: boolean;
  nearJetpackStall: JetpackStallInfo | null;
  commsUnread: number;
  incomingCall: IncomingCallState | null;
  activeCall: ActiveCallState | null;
  nearBlackjack: boolean;
  nearClubElevator: 'ground' | 'roof' | null;
  activeClubJob: {
    id: BlackjackJobId;
    title: string;
    phase: 'pickup' | 'deliver';
    objective: string;
    distanceM: number;
    rewardHotCr: number;
  } | null;
  drone: DroneHudState;
  droneOwned: boolean;
  scanSummary: ScanSummary;
  prologue: PrologueHudState;
}

export interface SaveSlotMeta {
  slot: 1 | 2 | 3;
  empty: boolean;
  updatedAt: number | null;
  credits: number;
  missionsCompleted: number;
  shardsCollected: number;
  activeVehicle: VehicleId;
  clockLabel: string;
  phaseLabel: string;
}

export type SeatPosition = 'driver' | 'passenger' | 'rear';

export interface SaveData {
  credits: number;
  streak: number;
  missionsCompleted: number;
  shardsCollected?: number;
  updatedAt?: number;
  speedUpgradeLevel: number;
  boostUpgradeLevel: number;
  timeOfDay: TimeOfDay;
  dayTime: number;
  accent: CockpitAccent;
  activeVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  equippedSuit: SuitTierId;
  ownedSuits: SuitTierId[];
  equippedWeapon: WeaponId | null;
  ownedWeapons: WeaponId[];
  ownedTechModules: TechModuleId[];
  pcState?: PcState;
  minedBalance?: number;
  rigTemp?: number;
  bankBalance?: number;
  bankInterestAccrued?: number;
  bankDayIndex?: number;
  hunger?: number;
  thirst?: number;
  bagSlots?: (InventorySlot | null)[];
  fridgeSlots?: (InventorySlot | null)[];
  hotCredits?: number;
  launderQueue?: number;
  comms?: CommsSaveData;
  unlockedDronePayloads?: DronePayloadId[];
  prologueComplete?: boolean;
  watchUnlocked?: boolean;
  blackjackMissionsCompleted?: number;
  spectreUnlocked?: boolean;
  vehicleCustom?: VehicleCustomConfig;
}

export interface TouchInputState {
  throttle: number; // -1..1
  steer: number; // -1..1
  vertical: number; // -1..1
  boost: boolean;
}

export const LIGHTING_CONFIGS: Record<
  TimeOfDay,
  {
    label: string;
    skyTop: number;
    skyMid: number;
    skyHorizon: number;
    sunColor: number;
    sunGlow: number;
    sunDir: [number, number, number];
    fogColor: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
    exposure: number;
    windowEmissive: number;
    billboardIntensity: number;
    highwayGlow: number;
    bloomStrength: number;
    bloomThreshold: number;
    cloudColor: number;
    cloudOpacity: number;
    groundColor: number;
    parkColor: number;
  }
> = {
  dusk: {
    label: 'Dusk',
    skyTop: 0x091329,
    skyMid: 0x1a305b,
    skyHorizon: 0x52729e,
    sunColor: 0xfde68a,
    sunGlow: 0x7dd3fc,
    sunDir: [-0.72, 0.14, -0.68],
    fogColor: 0x192b4d,
    fogDensity: 0.00125,
    keyColor: 0x9ec5fe,
    keyIntensity: 1.45,
    hemiSky: 0x3b6ea5,
    hemiGround: 0x101828,
    hemiIntensity: 1.12,
    rimColor: 0x38bdf8,
    rimIntensity: 0.95,
    exposure: 0.88,
    windowEmissive: 1.05,
    billboardIntensity: 0.92,
    highwayGlow: 1.05,
    bloomStrength: 0.14,
    bloomThreshold: 1.0,
    cloudColor: 0x8aa8d1,
    cloudOpacity: 0.45,
    groundColor: 0x111a2c,
    parkColor: 0x1b4532,
  },
  sunset: {
    label: 'Sunset',
    skyTop: 0x102a52,
    skyMid: 0x3b587e,
    skyHorizon: 0xeba160,
    sunColor: 0xfff3c4,
    sunGlow: 0xfb923c,
    sunDir: [-0.88, 0.09, -0.46],
    fogColor: 0x455069,
    fogDensity: 0.00118,
    keyColor: 0xffc88c,
    keyIntensity: 2.15,
    hemiSky: 0x6c9bd2,
    hemiGround: 0x2d2638,
    hemiIntensity: 1.0,
    rimColor: 0xf59e0b,
    rimIntensity: 1.1,
    exposure: 0.93,
    windowEmissive: 0.95,
    billboardIntensity: 0.95,
    highwayGlow: 1.05,
    bloomStrength: 0.13,
    bloomThreshold: 1.02,
    cloudColor: 0xf6c292,
    cloudOpacity: 0.52,
    groundColor: 0x1c2030,
    parkColor: 0x284b36,
  },
  day: {
    label: 'Day',
    skyTop: 0x1b67b3,
    skyMid: 0x5ba3e5,
    skyHorizon: 0xcbe5f8,
    sunColor: 0xfffbe6,
    sunGlow: 0xbae6fd,
    sunDir: [0.45, 0.62, -0.64],
    fogColor: 0x9ac6ea,
    fogDensity: 0.00085,
    keyColor: 0xfff7e6,
    keyIntensity: 2.6,
    hemiSky: 0x87c5ff,
    hemiGround: 0x3a6b48,
    hemiIntensity: 1.25,
    rimColor: 0xe0f2fe,
    rimIntensity: 0.75,
    exposure: 0.96,
    windowEmissive: 0.2,
    billboardIntensity: 0.72,
    highwayGlow: 0.55,
    bloomStrength: 0.1,
    bloomThreshold: 1.05,
    cloudColor: 0xffffff,
    cloudOpacity: 0.72,
    groundColor: 0x3c4b59,
    parkColor: 0x3f8c4a,
  },
};

export interface DynamicLightingState {
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunColor: THREE.Color;
  sunGlow: THREE.Color;
  sunDir: THREE.Vector3;
  fogColor: THREE.Color;
  fogDensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  exposure: number;
  windowEmissive: number;
  billboardIntensity: number;
  highwayGlow: number;
  bloomStrength: number;
  bloomThreshold: number;
  cloudColor: THREE.Color;
  cloudOpacity: number;
  groundColor: THREE.Color;
  parkColor: THREE.Color;
  starOpacity: number;
  trailOpacity: number;
}

interface DayKeyframe {
  t: number; // 0..1 (0 = midnight, 0.25 = dawn, 0.5 = noon, 0.76 = sunset, 0.85 = dusk)
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  sunColor: number;
  sunGlow: number;
  sunDir: [number, number, number];
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
  windowEmissive: number;
  billboardIntensity: number;
  highwayGlow: number;
  bloomStrength: number;
  bloomThreshold: number;
  cloudColor: number;
  cloudOpacity: number;
  groundColor: number;
  parkColor: number;
  starOpacity: number;
  trailOpacity: number;
}

const DAY_KEYFRAMES: DayKeyframe[] = [
  {
    t: 0.0, // Deep Night
    skyTop: 0x030712,
    skyMid: 0x0b162d,
    skyHorizon: 0x1e2e4f,
    sunColor: 0xe0f2fe,
    sunGlow: 0x38bdf8,
    sunDir: [0.35, 0.42, -0.84],
    fogColor: 0x0c162b,
    fogDensity: 0.00092,
    keyColor: 0x7aa2f7,
    keyIntensity: 0.92,
    hemiSky: 0x264475,
    hemiGround: 0x090d16,
    hemiIntensity: 0.82,
    rimColor: 0x38bdf8,
    rimIntensity: 0.88,
    exposure: 0.86,
    windowEmissive: 1.18,
    billboardIntensity: 0.95,
    highwayGlow: 1.12,
    bloomStrength: 0.15,
    bloomThreshold: 0.99,
    cloudColor: 0x334b70,
    cloudOpacity: 0.36,
    groundColor: 0x0b1220,
    parkColor: 0x122e22,
    starOpacity: 0.95,
    trailOpacity: 0.72,
  },
  {
    t: 0.24, // Dawn
    skyTop: 0x1b3664,
    skyMid: 0x5c6f9c,
    skyHorizon: 0xf4a886,
    sunColor: 0xffedd5,
    sunGlow: 0xfb923c,
    sunDir: [0.85, 0.14, -0.5],
    fogColor: 0x545976,
    fogDensity: 0.00084,
    keyColor: 0xffc8a2,
    keyIntensity: 1.85,
    hemiSky: 0x80a6db,
    hemiGround: 0x2d2a3d,
    hemiIntensity: 1.05,
    rimColor: 0xfdba74,
    rimIntensity: 0.95,
    exposure: 0.91,
    windowEmissive: 0.68,
    billboardIntensity: 0.85,
    highwayGlow: 0.88,
    bloomStrength: 0.13,
    bloomThreshold: 1.02,
    cloudColor: 0xf6c7b4,
    cloudOpacity: 0.56,
    groundColor: 0x202738,
    parkColor: 0x244d38,
    starOpacity: 0.25,
    trailOpacity: 0.48,
  },
  {
    t: 0.5, // Bright Solarpunk Day
    skyTop: 0x1b67b3,
    skyMid: 0x5ba3e5,
    skyHorizon: 0xcbe5f8,
    sunColor: 0xfffbe6,
    sunGlow: 0xbae6fd,
    sunDir: [0.22, 0.78, -0.58],
    fogColor: 0x9ac6ea,
    fogDensity: 0.00062,
    keyColor: 0xfff7e6,
    keyIntensity: 2.55,
    hemiSky: 0x87c5ff,
    hemiGround: 0x3a6b48,
    hemiIntensity: 1.25,
    rimColor: 0xe0f2fe,
    rimIntensity: 0.75,
    exposure: 0.96,
    windowEmissive: 0.2,
    billboardIntensity: 0.72,
    highwayGlow: 0.55,
    bloomStrength: 0.1,
    bloomThreshold: 1.05,
    cloudColor: 0xffffff,
    cloudOpacity: 0.68,
    groundColor: 0x3c4b59,
    parkColor: 0x3f8c4a,
    starOpacity: 0.0,
    trailOpacity: 0.28,
  },
  {
    t: 0.75, // Golden Sunset
    skyTop: 0x102a52,
    skyMid: 0x3b587e,
    skyHorizon: 0xeba160,
    sunColor: 0xfff3c4,
    sunGlow: 0xfb923c,
    sunDir: [-0.88, 0.11, -0.46],
    fogColor: 0x455069,
    fogDensity: 0.00084,
    keyColor: 0xffc88c,
    keyIntensity: 2.15,
    hemiSky: 0x6c9bd2,
    hemiGround: 0x2d2638,
    hemiIntensity: 1.0,
    rimColor: 0xf59e0b,
    rimIntensity: 1.08,
    exposure: 0.93,
    windowEmissive: 0.95,
    billboardIntensity: 0.95,
    highwayGlow: 1.05,
    bloomStrength: 0.13,
    bloomThreshold: 1.02,
    cloudColor: 0xf6c292,
    cloudOpacity: 0.52,
    groundColor: 0x1c2030,
    parkColor: 0x284b36,
    starOpacity: 0.36,
    trailOpacity: 0.56,
  },
  {
    t: 0.85, // Blue-Hour Dusk
    skyTop: 0x091329,
    skyMid: 0x1a305b,
    skyHorizon: 0x52729e,
    sunColor: 0xfde68a,
    sunGlow: 0x7dd3fc,
    sunDir: [-0.72, 0.04, -0.68],
    fogColor: 0x192b4d,
    fogDensity: 0.00088,
    keyColor: 0x9ec5fe,
    keyIntensity: 1.42,
    hemiSky: 0x3b6ea5,
    hemiGround: 0x101828,
    hemiIntensity: 1.1,
    rimColor: 0x38bdf8,
    rimIntensity: 0.95,
    exposure: 0.88,
    windowEmissive: 1.05,
    billboardIntensity: 0.92,
    highwayGlow: 1.05,
    bloomStrength: 0.14,
    bloomThreshold: 1.0,
    cloudColor: 0x8aa8d1,
    cloudOpacity: 0.44,
    groundColor: 0x111a2c,
    parkColor: 0x1b4532,
    starOpacity: 0.72,
    trailOpacity: 0.64,
  },
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _weatherFog = new THREE.Color(0x4b5c73);
const _weatherCloud = new THREE.Color(0x64748b);
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

function lerpColorHex(out: THREE.Color, a: number, b: number, t: number): THREE.Color {
  _cA.setHex(a);
  _cB.setHex(b);
  return out.copy(_cA).lerp(_cB, t);
}

export function createDynamicLightingState(): DynamicLightingState {
  return {
    skyTop: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunGlow: new THREE.Color(),
    sunDir: new THREE.Vector3(0, 1, 0),
    fogColor: new THREE.Color(),
    fogDensity: 0.0012,
    keyColor: new THREE.Color(),
    keyIntensity: 1.4,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 1.0,
    rimColor: new THREE.Color(),
    rimIntensity: 0.9,
    exposure: 1.02,
    windowEmissive: 1.0,
    billboardIntensity: 1.0,
    highwayGlow: 1.0,
    bloomStrength: 0.22,
    bloomThreshold: 0.9,
    cloudColor: new THREE.Color(),
    cloudOpacity: 0.5,
    groundColor: new THREE.Color(),
    parkColor: new THREE.Color(),
    starOpacity: 0.5,
    trailOpacity: 0.5,
  };
}

export function sampleDynamicLighting(
  out: DynamicLightingState,
  dayTimeRaw: number,
  hazeAmt: number,
  rainAmt: number
): DynamicLightingState {
  const dt = ((dayTimeRaw % 1) + 1) % 1;
  let k0 = DAY_KEYFRAMES[DAY_KEYFRAMES.length - 1];
  let k1 = DAY_KEYFRAMES[0];
  let span = 1 - k0.t + k1.t;
  let rawT = dt >= k0.t ? dt - k0.t : dt + (1 - k0.t);

  for (let i = 0; i < DAY_KEYFRAMES.length - 1; i++) {
    const a = DAY_KEYFRAMES[i];
    const b = DAY_KEYFRAMES[i + 1];
    if (dt >= a.t && dt <= b.t) {
      k0 = a;
      k1 = b;
      span = Math.max(0.0001, b.t - a.t);
      rawT = dt - a.t;
      break;
    }
  }
  const u = rawT / span;
  const t = u * u * (3 - 2 * u);

  lerpColorHex(out.skyTop, k0.skyTop, k1.skyTop, t);
  lerpColorHex(out.skyMid, k0.skyMid, k1.skyMid, t);
  lerpColorHex(out.skyHorizon, k0.skyHorizon, k1.skyHorizon, t);
  lerpColorHex(out.sunColor, k0.sunColor, k1.sunColor, t);
  lerpColorHex(out.sunGlow, k0.sunGlow, k1.sunGlow, t);
  _vA.set(...k0.sunDir);
  _vB.set(...k1.sunDir);
  out.sunDir.copy(_vA).lerp(_vB, t).normalize();
  lerpColorHex(out.fogColor, k0.fogColor, k1.fogColor, t);
  lerpColorHex(out.keyColor, k0.keyColor, k1.keyColor, t);
  lerpColorHex(out.hemiSky, k0.hemiSky, k1.hemiSky, t);
  lerpColorHex(out.hemiGround, k0.hemiGround, k1.hemiGround, t);
  lerpColorHex(out.rimColor, k0.rimColor, k1.rimColor, t);
  lerpColorHex(out.cloudColor, k0.cloudColor, k1.cloudColor, t);
  lerpColorHex(out.groundColor, k0.groundColor, k1.groundColor, t);
  lerpColorHex(out.parkColor, k0.parkColor, k1.parkColor, t);

  out.fogDensity = THREE.MathUtils.lerp(k0.fogDensity, k1.fogDensity, t);
  out.keyIntensity = THREE.MathUtils.lerp(k0.keyIntensity, k1.keyIntensity, t);
  out.hemiIntensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, t);
  out.rimIntensity = THREE.MathUtils.lerp(k0.rimIntensity, k1.rimIntensity, t);
  out.exposure = THREE.MathUtils.lerp(k0.exposure, k1.exposure, t);
  out.windowEmissive = THREE.MathUtils.lerp(k0.windowEmissive, k1.windowEmissive, t);
  out.billboardIntensity = THREE.MathUtils.lerp(k0.billboardIntensity, k1.billboardIntensity, t);
  out.highwayGlow = THREE.MathUtils.lerp(k0.highwayGlow, k1.highwayGlow, t);
  out.bloomStrength = THREE.MathUtils.lerp(k0.bloomStrength, k1.bloomStrength, t);
  out.bloomThreshold = THREE.MathUtils.lerp(k0.bloomThreshold, k1.bloomThreshold, t);
  out.cloudOpacity = THREE.MathUtils.lerp(k0.cloudOpacity, k1.cloudOpacity, t);
  out.starOpacity = THREE.MathUtils.lerp(k0.starOpacity, k1.starOpacity, t);
  out.trailOpacity = THREE.MathUtils.lerp(k0.trailOpacity, k1.trailOpacity, t);

  // Dynamic haze / overcast rain mood modulation
  const overcast = THREE.MathUtils.clamp(hazeAmt * 0.45 + rainAmt * 0.85, 0, 1);
  if (overcast > 0.001) {
    out.fogDensity *= 1 + hazeAmt * 0.55 + rainAmt * 0.78;
    out.fogColor.lerp(_weatherFog, overcast * 0.34);
    out.skyHorizon.lerp(_weatherFog, overcast * 0.32);
    out.skyMid.lerp(_weatherCloud, overcast * 0.36);
    out.skyTop.lerp(_weatherCloud, overcast * 0.25);
    out.cloudColor.lerp(_weatherCloud, overcast * 0.48);
    out.cloudOpacity = Math.min(0.92, out.cloudOpacity + overcast * 0.28);
    out.keyIntensity *= 1 - overcast * 0.38;
    out.starOpacity *= 1 - overcast * 0.85;
    out.windowEmissive += rainAmt * 0.25;
  }

  return out;
}

export function formatGameClock(dayTime: number): string {
  const dt = ((dayTime % 1) + 1) % 1;
  const totalMin = Math.floor(dt * 24 * 60);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(Math.floor((totalMin % 60) / 5) * 5).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getDayPhaseLabel(dayTime: number): string {
  const dt = ((dayTime % 1) + 1) % 1;
  if (dt >= 0.2 && dt < 0.32) return 'Dawn';
  if (dt >= 0.32 && dt < 0.68) return 'Day';
  if (dt >= 0.68 && dt < 0.8) return 'Sunset';
  if (dt >= 0.8 && dt < 0.91) return 'Dusk';
  return 'Night';
}

export function dayTimeToLegacyTimeOfDay(dayTime: number): TimeOfDay {
  const dt = ((dayTime % 1) + 1) % 1;
  if (dt >= 0.32 && dt < 0.68) return 'day';
  if (dt >= 0.68 && dt < 0.8) return 'sunset';
  return 'dusk';
}

