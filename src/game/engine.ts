import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import type {
  AutopilotDestination,
  AutopilotPhase,
  BuildingCollider,
  CameraMode,
  CockpitAccent,
  GameMode,
  HeatState,
  HudSnapshot,
  LandmarkEntry,
  MinimapBlip,
  MinimapData,
  MissionBanner,
  MissionKind,
  SaveData,
  SaveSlotMeta,
  SeatPosition,
  SuitTierId,
  SummonStatus,
  SwitchId,
  SwitchStates,
  TaxiDestination,
  TechModuleId,
  TimeOfDay,
  TouchInputState,
  VehicleAttachmentId,
  VehicleCustomConfig,
  VehicleGlowId,
  VehicleId,
  VehiclePaintId,
  WeaponId,
  WeatherKind,
} from './types';
import {
  ACCENT_PRESETS,
  BLACKJACK_SPECTRE_GOAL,
  DEFAULT_VEHICLE_CUSTOM,
  LIGHTING_CONFIGS,
  SUIT_TIERS,
  TECH_MODULES,
  VEHICLE_ATTACHMENTS,
  VEHICLE_GLOWS,
  VEHICLE_PAINTS,
  VEHICLE_SPECS,
  WEAPON_SPECS,
  createDynamicLightingState,
  dayTimeToLegacyTimeOfDay,
  formatGameClock,
  getDayPhaseLabel,
  sampleDynamicLighting,
} from './types';
import { createCityTextures } from './textures';
import { buildCityWorld } from './cityBuilder';
import { buildSafeHouse } from './safeHouse';
import { createCockpitRig } from './cockpit';
import { createMissionSystem } from './missions';
import { computeHeatState, createInterceptorSystem, type InterceptorSystem } from './interceptors';
import {
  buildAeroTaxiMesh,
  buildExteriorVehicleMesh,
  spinVehicleRotors,
  updateVehicleHoverBob,
} from './vehicles';
import { FlightAudio } from './audio';
import { createCombatSystem } from './combat';
import { createFirstPersonViewModel } from './viewmodel';
import {
  createHoloPhoneDeck,
  type HoloPhoneDeck,
  type HoloWatchState,
  type WatchAction,
} from './holoWatch';
import {
  DeskPcController,
  type PcAppId,
  type PcHitAction,
  type PcSecAppId,
  type PcThrottleMode,
} from './deskPc';
import {
  buildJetpackSystem,
  type JetpackStallInfo,
  type JetpackSystem,
} from './jetpack';
import {
  buildCallLinesForContact,
  countUnreadMessages,
  createDefaultCommsSave,
  getContactById,
  normalizeCommsSave,
  type ActiveCallState,
  type CommsContactId,
  type CommsMessage,
  type CommsSaveData,
  type IncomingCallState,
} from './comms';
import {
  BLACKJACK_JOBS,
  buildHangarClub,
  type BlackjackJobId,
  type HangarClubRig,
} from './hangarClub';
import {
  DRONE_MAX_RANGE,
  createMiniDroneSystem,
  type DronePayloadId,
  type MiniDroneSystem,
} from './miniDrone';
import {
  createPulseScanSystem,
  type PulseScanSystem,
  type ScanSource,
  type ScanSummary,
  type ScanTarget,
} from './pulseScan';
import {
  buildPrologueChaseCoupe,
  createPrologueSystem,
  updatePrologueChaseThrusters,
  type PrologueHudState,
  type ProloguePhase,
  type PrologueSystem,
} from './prologue';
import type { CitySpotInfo, CitySpotItem } from './citySpots';
import {
  BAG_SIZE,
  FRIDGE_SIZE,
  addItemToGrid,
  countGridItems,
  createDefaultBag,
  createDefaultFridge,
  getItemDef,
  isStorableInFridge,
  normalizeGrid,
  spotItemToItemId,
  type InventorySlot,
} from './inventory';

const LEGACY_STORAGE_KEY = 'skyline-drift-save-v2';
const SLOT_KEYS: Record<1 | 2 | 3, string> = {
  1: 'skyline-drift-slot-1',
  2: 'skyline-drift-slot-2',
  3: 'skyline-drift-slot-3',
};
const SAVE_SLOT_IDS: (1 | 2 | 3)[] = [1, 2, 3];
const MAX_ALTITUDE = 480;

export const TAXI_DESTINATIONS: TaxiDestination[] = [
  { id: 'safehouse', label: 'AEGIS SAFE-01', subtitle: 'Penthouse pad · 204m', position: new THREE.Vector3(60, 210, 94) },
  { id: 'aegis_plaza', label: 'AEGIS Ground Plaza', subtitle: 'Lobby & JET-RENT · Street', position: new THREE.Vector3(84, 0.28, 121.6) },
  { id: 'downtown', label: 'Downtown Spire', subtitle: 'Holo globe plaza · Street', position: new THREE.Vector3(16, 0.28, -276) },
  { id: 'park', label: 'Central Avenue Park', subtitle: 'Avenue plaza & JET-RENT', position: new THREE.Vector3(18, 0.28, 130) },
];

const DEFAULT_SAVE: SaveData = {
  credits: 0,
  streak: 0,
  missionsCompleted: 0,
  speedUpgradeLevel: 0,
  boostUpgradeLevel: 0,
  timeOfDay: 'dusk',
  dayTime: 0.78,
  accent: 'cyan',
  activeVehicle: 'viperx',
  ownedVehicles: ['viperx'],
  blackjackMissionsCompleted: 0,
  spectreUnlocked: false,
  vehicleCustom: { ...DEFAULT_VEHICLE_CUSTOM, unlockedAttachments: [], equippedAttachments: [] },
  equippedSuit: 'standard',
  ownedSuits: ['standard'],
  equippedWeapon: null,
  ownedWeapons: [],
  ownedTechModules: [],
  pcState: 'off',
  minedBalance: 0,
  rigTemp: 34,
  bankBalance: 0,
  bankInterestAccrued: 0,
  bankDayIndex: 0,
};

function cloneDefaultSave(): SaveData {
  return {
    ...DEFAULT_SAVE,
    ownedVehicles: [...DEFAULT_SAVE.ownedVehicles],
    ownedSuits: [...DEFAULT_SAVE.ownedSuits],
    ownedWeapons: [...DEFAULT_SAVE.ownedWeapons],
    ownedTechModules: [...DEFAULT_SAVE.ownedTechModules],
    shardsCollected: 0,
    pcState: 'off',
    minedBalance: 0,
    rigTemp: 34,
    bankBalance: 0,
    bankInterestAccrued: 0,
    bankDayIndex: 0,
    hunger: 88,
    thirst: 86,
    bagSlots: createDefaultBag(),
    fridgeSlots: createDefaultFridge(),
    comms: createDefaultCommsSave(),
    unlockedDronePayloads: ['recon'],
    prologueComplete: false,
    watchUnlocked: false,
    blackjackMissionsCompleted: 0,
    spectreUnlocked: false,
    vehicleCustom: {
      paint: DEFAULT_VEHICLE_CUSTOM.paint,
      glow: DEFAULT_VEHICLE_CUSTOM.glow,
      unlockedAttachments: [],
      equippedAttachments: [],
    },
    updatedAt: Date.now(),
  };
}

function normalizeVehicleCustom(raw: unknown): VehicleCustomConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<VehicleCustomConfig>) : {};
  const validPaints = new Set(VEHICLE_PAINTS.map((p) => p.id));
  const validGlows = new Set(VEHICLE_GLOWS.map((g) => g.id));
  const validAtts = new Set(VEHICLE_ATTACHMENTS.map((a) => a.id));
  const paint: VehiclePaintId = obj.paint && validPaints.has(obj.paint) ? obj.paint : DEFAULT_VEHICLE_CUSTOM.paint;
  const glow: VehicleGlowId = obj.glow && validGlows.has(obj.glow) ? obj.glow : DEFAULT_VEHICLE_CUSTOM.glow;
  const unlockedAttachments: VehicleAttachmentId[] = Array.isArray(obj.unlockedAttachments)
    ? Array.from(new Set(obj.unlockedAttachments.filter((a): a is VehicleAttachmentId => validAtts.has(a))))
    : [];
  const equippedAttachments: VehicleAttachmentId[] = Array.isArray(obj.equippedAttachments)
    ? Array.from(
        new Set(
          obj.equippedAttachments.filter(
            (a): a is VehicleAttachmentId => validAtts.has(a) && unlockedAttachments.includes(a)
          )
        )
      )
    : [];
  return { paint, glow, unlockedAttachments, equippedAttachments };
}

function parseSaveData(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<SaveData>;
    const bjCount =
      typeof p.blackjackMissionsCompleted === 'number' && Number.isFinite(p.blackjackMissionsCompleted)
        ? Math.max(0, Math.floor(p.blackjackMissionsCompleted))
        : 0;
    const spectreUnlocked = p.spectreUnlocked === true || bjCount >= BLACKJACK_SPECTRE_GOAL;
    const owned: VehicleId[] = Array.isArray(p.ownedVehicles)
      ? (p.ownedVehicles.filter((v) => v === 'spectre' || v === 'viperx' || v === 'phantomgt') as VehicleId[])
      : ['viperx'];
    if (!owned.includes('viperx')) owned.unshift('viperx');
    if (spectreUnlocked && !owned.includes('spectre')) owned.push('spectre');
    const filteredOwned = spectreUnlocked ? owned : owned.filter((v) => v !== 'spectre');
    const active: VehicleId =
      p.activeVehicle && filteredOwned.includes(p.activeVehicle) ? p.activeVehicle : 'viperx';

    const ownedSuits: SuitTierId[] = Array.isArray(p.ownedSuits)
      ? (p.ownedSuits.filter((s) => s === 'standard' || s === 'stealth' || s === 'gold') as SuitTierId[])
      : ['standard'];
    if (!ownedSuits.includes('standard')) ownedSuits.unshift('standard');
    const equippedSuit: SuitTierId =
      p.equippedSuit && ownedSuits.includes(p.equippedSuit) ? p.equippedSuit : 'standard';

    const ownedWeapons: WeaponId[] = Array.isArray(p.ownedWeapons)
      ? (p.ownedWeapons.filter((w) => w === 'pistol' || w === 'pulseRifle' || w === 'dualBlaster') as WeaponId[])
      : [];
    const equippedWeapon: WeaponId | null =
      p.equippedWeapon && ownedWeapons.includes(p.equippedWeapon) ? p.equippedWeapon : null;

    const ownedTechModules: TechModuleId[] = Array.isArray(p.ownedTechModules)
      ? (p.ownedTechModules.filter(
          (m) =>
            m === 'overdriveCore' ||
            m === 'enhancedRadar' ||
            m === 'extendedBattery' ||
            m === 'fpvDrone'
        ) as TechModuleId[])
      : [];

    const dayTime = typeof p.dayTime === 'number' && Number.isFinite(p.dayTime) ? ((p.dayTime % 1) + 1) % 1 : 0.78;
    return {
      credits: typeof p.credits === 'number' ? p.credits : 0,
      streak: typeof p.streak === 'number' ? p.streak : 0,
      missionsCompleted: typeof p.missionsCompleted === 'number' ? p.missionsCompleted : 0,
      shardsCollected: typeof p.shardsCollected === 'number' ? Math.max(0, Math.floor(p.shardsCollected)) : 0,
      speedUpgradeLevel: typeof p.speedUpgradeLevel === 'number' ? Math.min(3, Math.max(0, p.speedUpgradeLevel)) : 0,
      boostUpgradeLevel: typeof p.boostUpgradeLevel === 'number' ? Math.min(3, Math.max(0, p.boostUpgradeLevel)) : 0,
      timeOfDay: p.timeOfDay === 'sunset' || p.timeOfDay === 'day' ? p.timeOfDay : dayTimeToLegacyTimeOfDay(dayTime),
      dayTime,
      accent: p.accent === 'amber' || p.accent === 'emerald' || p.accent === 'rose' ? p.accent : 'cyan',
      activeVehicle: active,
      ownedVehicles: filteredOwned,
      blackjackMissionsCompleted: bjCount,
      spectreUnlocked,
      vehicleCustom: normalizeVehicleCustom(p.vehicleCustom),
      equippedSuit,
      ownedSuits,
      equippedWeapon,
      ownedWeapons,
      ownedTechModules,
      pcState: p.pcState === 'on' || p.pcState === 'booting' ? 'on' : 'off',
      minedBalance: typeof p.minedBalance === 'number' && Number.isFinite(p.minedBalance) ? Math.max(0, p.minedBalance) : 0,
      rigTemp: typeof p.rigTemp === 'number' && Number.isFinite(p.rigTemp) ? Math.min(99, Math.max(28, p.rigTemp)) : 34,
      bankBalance: typeof p.bankBalance === 'number' && Number.isFinite(p.bankBalance) ? Math.max(0, p.bankBalance) : 0,
      bankInterestAccrued: typeof p.bankInterestAccrued === 'number' && Number.isFinite(p.bankInterestAccrued) ? Math.max(0, p.bankInterestAccrued) : 0,
      bankDayIndex: typeof p.bankDayIndex === 'number' && Number.isFinite(p.bankDayIndex) ? Math.max(0, Math.floor(p.bankDayIndex)) : 0,
      hunger: typeof p.hunger === 'number' && Number.isFinite(p.hunger) ? Math.min(100, Math.max(0, p.hunger)) : 88,
      thirst: typeof p.thirst === 'number' && Number.isFinite(p.thirst) ? Math.min(100, Math.max(0, p.thirst)) : 86,
      bagSlots: Array.isArray(p.bagSlots) ? normalizeGrid(p.bagSlots, BAG_SIZE, false) : createDefaultBag(),
      fridgeSlots: Array.isArray(p.fridgeSlots) ? normalizeGrid(p.fridgeSlots, FRIDGE_SIZE, true) : createDefaultFridge(),
      hotCredits: typeof p.hotCredits === 'number' && Number.isFinite(p.hotCredits) ? Math.max(0, Math.floor(p.hotCredits)) : 0,
      launderQueue: typeof p.launderQueue === 'number' && Number.isFinite(p.launderQueue) ? Math.max(0, Math.floor(p.launderQueue)) : 0,
      comms: normalizeCommsSave(p.comms),
      unlockedDronePayloads: Array.isArray(p.unlockedDronePayloads)
        ? (Array.from(
            new Set([
              'recon',
              ...p.unlockedDronePayloads.filter((x) => x === 'recon' || x === 'drill' || x === 'dart' || x === 'smoke'),
            ])
          ) as DronePayloadId[])
        : ['recon'],
      prologueComplete: p.prologueComplete === true,
      watchUnlocked: p.watchUnlocked === true,
      updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function migrateLegacySaveIfNeeded(): void {
  try {
    const anySlot = SAVE_SLOT_IDS.some((id) => Boolean(window.localStorage.getItem(SLOT_KEYS[id])));
    if (anySlot) return;
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) return;
    const parsed = parseSaveData(legacyRaw);
    if (parsed) {
      window.localStorage.setItem(SLOT_KEYS[1], JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}

function readSlotSave(slot: 1 | 2 | 3): SaveData | null {
  try {
    return parseSaveData(window.localStorage.getItem(SLOT_KEYS[slot]));
  } catch {
    return null;
  }
}

function writeSlotSave(slot: 1 | 2 | 3, data: SaveData): void {
  try {
    window.localStorage.setItem(SLOT_KEYS[slot], JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function removeSlotSave(slot: 1 | 2 | 3): void {
  try {
    window.localStorage.removeItem(SLOT_KEYS[slot]);
  } catch {
    // ignore storage errors
  }
}

function buildSaveSlotsMeta(): SaveSlotMeta[] {
  return SAVE_SLOT_IDS.map((slot) => {
    const data = readSlotSave(slot);
    if (!data) {
      return {
        slot,
        empty: true,
        updatedAt: 0,
        credits: 0,
        missionsCompleted: 0,
        shardsCollected: 0,
        activeVehicle: 'viperx',
        clockLabel: '18:40',
        phaseLabel: 'Sunset',
      };
    }
    return {
      slot,
      empty: false,
      updatedAt: data.updatedAt ?? 0,
      credits: data.credits,
      missionsCompleted: data.missionsCompleted,
      shardsCollected: data.shardsCollected ?? 0,
      activeVehicle: data.activeVehicle,
      clockLabel: formatGameClock(data.dayTime),
      phaseLabel: getDayPhaseLabel(data.dayTime),
    };
  });
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getBaseFovForAspect(aspect: number): number {
  // Generous FOV on portrait mobile screens and wide cinematic framing on landscape widescreens!
  if (aspect < 0.72) return 86;
  if (aspect < 1.0) return 79;
  if (aspect >= 1.95) return 72;
  return 68;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _targetWorld = new THREE.Vector3();
const _targetLocal = new THREE.Vector3();
const _shipQuat = new THREE.Quaternion();
const _invShipQuat = new THREE.Quaternion();
const _lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _shipEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _camOffset = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _vexMuzzle = new THREE.Vector3();
const _jetpackPuffPos = new THREE.Vector3();

export class SkylineEngine {
  private container: HTMLElement;
  private onHud: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private isSoftwareGl = false;

  private city: ReturnType<typeof buildCityWorld> | null = null;
  private safeHouse: ReturnType<typeof buildSafeHouse> | null = null;
  private textures: ReturnType<typeof createCityTextures> | null = null;
  private cockpit: ReturnType<typeof createCockpitRig> | null = null;
  private missions: ReturnType<typeof createMissionSystem> | null = null;
  private combat: ReturnType<typeof createCombatSystem> | null = null;
  private viewModel: ReturnType<typeof createFirstPersonViewModel> | null = null;
  private deskPc = new DeskPcController();
  private pcFocused = false;
  private pcSaveAccum = 0;
  private audio = new FlightAudio();

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private headlight: THREE.SpotLight;
  private fog: THREE.FogExp2;

  private activeSlot: 1 | 2 | 3 = 1;
  private save: SaveData;
  private mode: GameMode = 'title';
  private muted = false;
  private activeBanner: MissionBanner | null = null;
  private bannerTimer = 0;
  private webglError: string | null = null;

  // Cockpit overhead switch states
  private switches: SwitchStates = {
    ignition: true,
    lights: true,
    hoverLock: true,
    stealth: false,
    scanner: false,
    boostArmed: true,
    autopilot: false,
    windowsDown: false,
    weaponsArmed: false,
  };
  private ignitionWarnCooldown = 0;
  private taxiDuty = false;

  // Parked vehicle exterior mesh when on foot & chase-cam exterior mesh attached to shipRig
  private parkedVehicleMesh: THREE.Group | null = null;
  private chaseVehicleMesh: THREE.Group | null = null;
  private parkedPos = new THREE.Vector3(60, 204.2, 94);
  private canLandPad: string | null = null;
  private approachingSafeHouse = false;
  private autoLanded = false;
  private safeHouseDist = 0;
  private nearTerminal = false;
  private nearWardrobe = false;
  private nearBed = false;
  private nearFridge = false;
  private nearToilet = false;
  private nearBath = false;
  private nearWatchPickup = false;
  private vexWatchNoteOpen = false;
  private toiletTimer = 0;
  private bathTimer = 0;
  private nearHijackCar = false;
  private hijackCarIndex = -1;
  private hijackCarLabel = '';
  private nearElevator = false;
  private interceptors: InterceptorSystem | null = null;
  private heatLevel = 0;
  private heatState: HeatState = 'clear';
  private heatCooldownTimer = 0;
  private safeHouseCompromised = false;
  private hotCredits = 0;
  private launderQueue = 0;
  private launderTimer = 0;
  private trafficHeatCooldown = 0;
  private lastContrabandScanTimer = 0;
  private hunger = 88;
  private thirst = 86;
  private bagSlots: (InventorySlot | null)[] = createDefaultBag();
  private fridgeSlots: (InventorySlot | null)[] = createDefaultFridge();
  private elevatorFloor: 'penthouse' | 'ground' = 'penthouse';
  private elevatorState: 'idle_ph' | 'closing' | 'transit_down' | 'idle_ground' | 'transit_up' | 'opening' = 'idle_ph';
  private ridingElevator = false;
  private nearParkedVehicle = false;

  // Dynamic automatic day/night & weather cycle state
  private dynamicLighting = createDynamicLightingState();
  private weather: WeatherKind = 'clear';
  private weatherTimer = 148;
  private hazeAmt = 0;
  private rainAmt = 0;

  // Safe House bed wake-up & rest fade animation
  private wakeUpActive = false;
  private wakeUpTimer = 0;
  private sleepFade = 0;
  private pendingRest = false;

  // Summonable Aero-Taxi state
  private summonedTaxiMesh: THREE.Group | null = null;
  private taxiSummoned = false;
  private taxiArrived = false;
  private nearSummonedTaxi = false;
  private taxiPos = new THREE.Vector3();
  private taxiTargetPos = new THREE.Vector3();
  private taxiRideStart = new THREE.Vector3();
  private taxiRideDest = new THREE.Vector3();
  private taxiRideProgress = 0;
  private taxiDestinationLabel = '';

  // Retro JET-RENT Jetpack & real on-foot gravity state
  private jetpacks: JetpackSystem | null = null;
  private jetpackActive = false;
  private jetpackFuel = 0; // 0..100
  private jetpackThrusting = false;
  private touchJetpackThrust = false;
  private jetpackPuffAccum = 0;
  private jetpackSfxAccum = 0;
  private onFootVy = 0;
  private fallStartY = 0;
  private nearJetpackStall: JetpackStallInfo | null = null;

  // Wrist-watch COMMS (Contacts, Messages, Hands-free Calls)
  private incomingCall: IncomingCallState | null = null;
  private activeCall: ActiveCallState | null = null;

  // THE HANGAR CLUB, Blackjack NPC & 4 Theft Contracts
  private hangarClub: HangarClubRig | null = null;
  private nearBlackjack = false;
  private nearClubElevator: 'ground' | 'roof' | null = null;
  private clubVentBreached = false;
  private activeClubJob: {
    id: BlackjackJobId;
    title: string;
    phase: 'pickup' | 'deliver';
    targetPos: THREE.Vector3;
    rewardHotCr: number;
    heatSpike: number;
    targetMesh: THREE.Group | null;
  } | null = null;

  // Deployable FPV Mini-Drone (mode === 'drone') & shared Pulse-Scan Engine
  private miniDrone: MiniDroneSystem | null = null;
  private pulseScan: PulseScanSystem | null = null;
  private droneAnchorPos = new THREE.Vector3();
  private droneAnchorYaw = 0;
  private dronePrevMode: 'onfoot' | 'playing' = 'onfoot';
  private touchDroneAction = false;
  private touchDroneUp = false;
  private touchDroneDown = false;

  // PROLOGUE: HOT CARGO state (rendezvous -> border scan/bribe -> 2-wave ambush -> Spectre V1)
  private prologue: PrologueSystem | null = null;
  private prologuePhase: ProloguePhase = 'inactive';
  private prologueScanTimer = 0;
  private borderScanStep = 0;
  private prologueDialogue = '';
  private drivingPrologueCar = false;
  private lastProloguePrompt = '';
  private airspaceWarnCooldown = 0;
  private worldZone: 'desert' | 'city' = 'city';
  private desertCommsStep = 0;
  private desertFogColor = new THREE.Color(0x9a6d56);
  private modBayOpen = false;
  private modBayYaw = 0.65;
  private modBayPitch = 0.24;
  private modBayDist = 6.2;
  private modBayDragging = false;
  private modBayLastDragAt = 0;
  private groundBlend = 0; // 0 = full flight, 1 = ground cruise
  private clubBoostActiveVehicle: VehicleId | null = null;
  private orientationResizeTimer: number | null = null;

  // Player flight / on-foot state
  private shipRig = new THREE.Group();
  private position = new THREE.Vector3(0, 48, 210);
  private velocity = new THREE.Vector3(0, 0, -24);
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private boostCharge = 1.0;
  private isBoosting = false;
  private bumpShake = 0;
  private wasAboveClouds = false;
  private hoverAltitude = 52;
  private landedOnSafeHouse = true;
  private landedSurfaceY = 204.1;
  private landedSurfaceName = 'AEGIS SAFE-01';
  private landedYaw = Math.PI * 0.5;
  private downRaycaster = new THREE.Raycaster();
  private downOrigin = new THREE.Vector3();
  private downDir = new THREE.Vector3(0, -1, 0);

  // Cockpit seat, camera mode, accelerator lever & Corridor-Aware Autopilot state
  private seat: SeatPosition = 'driver';
  private cameraMode: CameraMode = 'cockpit';
  private roofFocused = false;
  private throttleSetting = 0; // -1 (reverse/slow) .. 0 (hover) .. +1 (fast cruise)
  private autopilotLabel = '';
  private autopilotCruiseAngle = 0;
  private autopilotDest: AutopilotDestination | null = null;
  private autopilotPhase: AutopilotPhase = 'idle';
  private autopilotDestDist = 0;
  private autopilotEtaSec = 0;
  private stuckTimer = 0;
  private stuckRefPos = new THREE.Vector3();
  private stuckLiftTimer = 0;
  private apDodgeDir: -1 | 0 | 1 = 0;
  private apDodgeTimer = 0;
  private landmarks: LandmarkEntry[] = [];
  private seatCamPos = new THREE.Vector3(-0.46, 0.30, -0.04);
  private seatShiftTimer = 1;
  private seatFromPos = new THREE.Vector3(-0.46, 0.30, -0.04);
  private seatToPos = new THREE.Vector3(-0.46, 0.30, -0.04);
  private boardSettle = 0;
  private boardDirection: 'board' | 'exit' = 'board';

  // 3D Holographic Smartwatch-Phone & Sky-Summon state
  private holoDeck: HoloPhoneDeck | null = null;
  private watchOpen = false;
  private draggingHolo = false;
  private holoDownX = 0;
  private holoDownY = 0;
  private watchWorldPos = new THREE.Vector3();
  private uiCallbacks: {
    onOpenNav?: () => void;
    onOpenGarage?: () => void;
    onOpenWardrobe?: () => void;
  } = {};
  private watchStateCache: HoloWatchState = {
    open: false,
    onFoot: false,
    clockLabel: '18:40',
    phaseLabel: 'Sunset',
    weather: 'clear',
    credits: 0,
    muted: false,
    accent: 'cyan',
    ownedTechModules: [],
    autopilotActive: false,
    autopilotDestName: '',
    autopilotPhase: 'idle',
    autopilotDist: 0,
    summonStatus: 'idle',
    summonDist: 0,
    summonVehicle: 'viperx',
    summonCooldown: 0,
    summonBearingDeg: 0,
    ownedVehicles: ['viperx'],
    activeVehicle: 'viperx',
  };
  private summonStatus: SummonStatus = 'idle';
  private summonPhase: 'climb' | 'cruise' | 'descend' = 'climb';
  private summonMesh: THREE.Group | null = null;
  private summonPos = new THREE.Vector3();
  private summonDest = new THREE.Vector3();
  private summonVehicle: VehicleId = 'viperx';
  private summonCooldown = 0;
  private summonBearingDeg = 0;
  private summonDist = 0;
  private summonRingMesh: THREE.Mesh | null = null;
  private nearSpot: CitySpotInfo | null = null;
  private sprintBuffSec = 0;

  // Remote autonomous FLY HOME state (never auto-boards player on foot!)
  private remoteReturnStatus: 'idle' | 'returning' | 'docked' = 'idle';
  private remoteReturnMesh: THREE.Group | null = null;
  private remoteReturnPos = new THREE.Vector3();
  private remoteReturnDest = new THREE.Vector3();
  private remoteReturnDist = 0;
  private remoteReturnPhase: 'climb' | 'cruise' | 'descend' = 'climb';

  // Combat, Blaster & On-Foot Sprint state
  private weaponEquipped = false;
  private ammo = 0;
  private maxAmmo = 24;
  private ammoRechargeTimer = 0;
  private fireCooldown = 0;
  private recoilKickPitch = 0;
  private targetLocked = false;
  private targetLockDist = 0;
  private isSprinting = false;
  private touchSprint = false;
  private stepPhase = 0;
  private lastStepSign = 1;

  // Pointer look, 3D throttle lever drag & switch tap detection
  private draggingLook = false;
  private draggingThrottle = false;
  private throttleTapTime = 0;
  private recenterActive = false;
  private lastTapTime = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lookYaw = 0;
  private lookPitch = -0.11;

  // Inputs
  private keys = new Set<string>();
  private touch: TouchInputState = { throttle: 0, steer: 0, vertical: 0, boost: false };

  // Timing & lifecycle
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudAccum = 0;
  private disposed = false;
  private contextLost = false;

  constructor(container: HTMLElement, onHud: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;
    migrateLegacySaveIfNeeded();
    const initialSlot = SAVE_SLOT_IDS.find((id) => readSlotSave(id) !== null) ?? 1;
    this.activeSlot = initialSlot;
    this.save = readSlotSave(initialSlot) ?? cloneDefaultSave();

    this.scene = new THREE.Scene();
    const initCfg = LIGHTING_CONFIGS[this.save.timeOfDay];
    this.fog = new THREE.FogExp2(initCfg.fogColor, initCfg.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(initCfg.fogColor);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(getBaseFovForAspect(w / h), w / h, 0.12, 3600);

    this.hemiLight = new THREE.HemisphereLight(initCfg.hemiSky, initCfg.hemiGround, initCfg.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initCfg.keyColor, initCfg.keyIntensity);
    this.keyLight.position.set(
      initCfg.sunDir[0] * 300,
      Math.max(48, initCfg.sunDir[1] * 300),
      initCfg.sunDir[2] * 300
    );
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(initCfg.rimColor, initCfg.rimIntensity);
    this.rimLight.position.set(-140, 120, 160);
    this.scene.add(this.rimLight);

    // Real exterior hovercar headlight beam controlled by overhead LIGHTS switch
    this.headlight = new THREE.SpotLight(0xfef9c3, 4.5, 160, Math.PI / 5, 0.45, 1.2);
    this.headlight.position.set(0, -0.3, -1.2);
    this.headlight.target.position.set(0, -1.2, -32);
    this.shipRig.add(this.headlight, this.headlight.target);

    this.scene.add(this.shipRig);

    this.initRenderer(w, h);
  }

  private initRenderer(width: number, height: number): void {
    try {
      this.isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = THREE.MathUtils.clamp(LIGHTING_CONFIGS[this.save.timeOfDay].exposure, 0.85, 1.0);
      renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.localClippingEnabled = true;

      if (!this.isSoftwareGl) {
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.set(1024, 1024);
        this.keyLight.shadow.camera.left = -420;
        this.keyLight.shadow.camera.right = 420;
        this.keyLight.shadow.camera.top = 420;
        this.keyLight.shadow.camera.bottom = -420;
        this.keyLight.shadow.camera.near = 20;
        this.keyLight.shadow.camera.far = 1400;
        this.keyLight.shadow.bias = -0.0005;
        this.keyLight.shadow.normalBias = 0.04;
      }

      this.renderer = renderer;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      this.container.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      this.textures = createCityTextures(renderer);
      this.city = buildCityWorld(this.scene, this.textures, this.save.timeOfDay);
      this.safeHouse = buildSafeHouse(this.scene, this.textures);
      this.safeHouse.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
      this.safeHouse.syncWardrobe(
        this.save.ownedWeapons,
        this.save.equippedWeapon,
        this.save.ownedSuits,
        this.save.equippedSuit,
        this.save.ownedTechModules
      );
      this.deskPc.hydrate({
        pcState: this.save.pcState,
        minedBalance: this.save.minedBalance,
        rigTemp: this.save.rigTemp,
      });
      this.safeHouse.setPcTexture(this.deskPc.texture);
      this.safeHouse.setSecondaryPcTexture(this.deskPc.secondaryTexture);
      this.safeHouse.syncPcVisualState(this.deskPc.getState());
      this.hunger = typeof this.save.hunger === 'number' ? THREE.MathUtils.clamp(this.save.hunger, 0, 100) : 88;
      this.thirst = typeof this.save.thirst === 'number' ? THREE.MathUtils.clamp(this.save.thirst, 0, 100) : 86;
      this.bagSlots = Array.isArray(this.save.bagSlots)
        ? normalizeGrid(this.save.bagSlots, BAG_SIZE, false)
        : createDefaultBag();
      this.fridgeSlots = Array.isArray(this.save.fridgeSlots)
        ? normalizeGrid(this.save.fridgeSlots, FRIDGE_SIZE, true)
        : createDefaultFridge();
      this.safeHouse.syncFridgeItems(countGridItems(this.fridgeSlots));
      this.city.colliders.push(...this.safeHouse.colliders);
      this.city.landingPads.push(this.safeHouse.padInfo);
      this.city.minimapBuildings.push({ x: 88, z: 83, w: 94, d: 72 });
      this.jetpacks = buildJetpackSystem(this.scene);
      this.hangarClub = buildHangarClub(this.scene);
      this.city.colliders.push(this.hangarClub.collider);
      this.city.landingPads.push(this.hangarClub.padInfo);
      this.city.minimapBuildings.push({ x: -74, z: 74, w: 56, d: 52 });
      this.miniDrone = createMiniDroneSystem(this.scene);
      this.pulseScan = createPulseScanSystem(this.scene);
      this.prologue = createPrologueSystem(this.scene);
      this.prologue.setActiveVisible(false);
      this.city.colliders.push(this.prologue.gateCollider, ...this.prologue.airspaceWalls);

      this.cockpit = createCockpitRig(this.save.accent, this.save.equippedSuit);
      this.cockpit.setVehicleView(this.save.activeVehicle);
      this.cockpit.setWatchVisible(Boolean(this.save.watchUnlocked));
      this.shipRig.add(this.cockpit.group);
      this.shipRig.add(this.camera);

      this.viewModel = createFirstPersonViewModel(this.save.equippedSuit, this.save.equippedWeapon);
      this.viewModel.setWatchVisible(Boolean(this.save.watchUnlocked));
      this.viewModel.group.visible = false;
      this.camera.add(this.viewModel.group);
      this.safeHouse.setWatchPickupVisible(!this.save.watchUnlocked);
      this.recomputeMaxAmmo(true);

      // 3D floating hologram phone deck attached to camera (raycastable UV tiles)
      this.holoDeck = createHoloPhoneDeck();
      this.holoDeck.group.position.set(0, 0.03, -0.50);
      this.camera.add(this.holoDeck.group);
      this.summonVehicle = this.save.activeVehicle;

      // Build searchable city landmark directory for NavModal & Autopilot
      this.landmarks = [
        {
          id: 'safehouse',
          name: 'AEGIS SAFE-01',
          district: 'Penthouse',
          x: Math.round(this.safeHouse.padCenter.x),
          y: Math.round(this.safeHouse.roofY + 2),
          z: Math.round(this.safeHouse.padCenter.z),
          isPad: true,
          tags: ['home', 'base', 'safe', 'house', 'pad', 'garage', 'wardrobe'],
        },
        {
          id: 'hangar-club',
          name: 'THE HANGAR CLUB',
          district: 'Underworld West',
          x: -68,
          y: 28,
          z: 74,
          isPad: true,
          tags: ['club', 'hangar', 'blackjack', 'fixer', 'crime', 'heist', 'pad'],
        },
        {
          id: 'downtown-spire',
          name: 'Downtown Spire',
          district: 'Central',
          x: 0,
          y: 132,
          z: -296,
          tags: ['globe', 'holo', 'downtown', 'tower', 'spire'],
        },
        {
          id: 'above-clouds',
          name: 'Above the Clouds',
          district: 'Upper Sky',
          x: 0,
          y: 320,
          z: -148,
          tags: ['clouds', 'sky', 'starlight', 'high'],
        },
        {
          id: 'ground-park',
          name: 'Ground Park',
          district: 'Central Ave',
          x: 0,
          y: 28,
          z: 148,
          tags: ['park', 'street', 'avenue', 'ground'],
        },
        {
          id: 'solara-east',
          name: 'Solara East Deck',
          district: 'East Sector',
          x: 340,
          y: 158,
          z: -120,
          tags: ['solara', 'east', 'deck'],
        },
        {
          id: 'north-helix',
          name: 'North Helix Plaza',
          district: 'North Sector',
          x: -220,
          y: 146,
          z: -420,
          tags: ['helix', 'north', 'plaza'],
        },
        {
          id: 'west-harbor',
          name: 'West Harbor Spire',
          district: 'West Sector',
          x: -440,
          y: 138,
          z: 160,
          tags: ['harbor', 'west', 'dock'],
        },
        {
          id: 'south-gate',
          name: 'South Gate Overpass',
          district: 'South Sector',
          x: 210,
          y: 128,
          z: 420,
          tags: ['south', 'gate', 'highway'],
        },
      ];
      for (let i = 0; i < this.city.landingPads.length; i++) {
        const p = this.city.landingPads[i];
        if (Math.hypot(p.position.x - this.safeHouse.padCenter.x, p.position.z - this.safeHouse.padCenter.z) < 8) {
          continue;
        }
        this.landmarks.push({
          id: `pad-${i + 1}`,
          name: p.name || `Landing Pad ${i + 1}`,
          district: 'Sky Pad',
          x: Math.round(p.position.x),
          y: Math.round(p.position.y),
          z: Math.round(p.position.z),
          isPad: true,
          tags: ['pad', 'landing', 'helipad'],
        });
      }
      for (const spot of this.city.spots) {
        this.landmarks.push({
          id: `spot-${spot.id}`,
          name: spot.name,
          district: spot.kind.charAt(0).toUpperCase() + spot.kind.slice(1),
          x: Math.round(spot.position.x),
          y: 28,
          z: Math.round(spot.position.z),
          isPad: false,
          tags: [spot.kind, 'shop', 'street'],
        });
      }

      // Pulsing holographic boarding ring shown under parked/summoned car
      const ringGeo = new THREE.RingGeometry(4.4, 5.15, 48);
      ringGeo.rotateX(-Math.PI * 0.5);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.summonRingMesh = new THREE.Mesh(ringGeo, ringMat);
      this.summonRingMesh.visible = false;
      this.scene.add(this.summonRingMesh);

      this.combat = createCombatSystem(this.scene, this.safeHouse.roofY);
      this.interceptors = createInterceptorSystem(this.scene);

      this.missions = createMissionSystem(
        this.scene,
        this.city.landingPads,
        this.city.checkpointRoutes,
        this.city.shardPositions
      );

      // Parked vehicle preview on Safe House pad (shown when on foot)
      this.rebuildParkedVehicle();

      // Summonable Aero-Taxi mesh (hidden until hailed)
      this.summonedTaxiMesh = buildAeroTaxiMesh();
      this.summonedTaxiMesh.visible = false;
      this.scene.add(this.summonedTaxiMesh);

      // Tuned subtle bloom pass (GPU only) — zero whiteout glare!
      if (!this.isSoftwareGl) {
        const composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const initCfg = LIGHTING_CONFIGS[this.save.timeOfDay];
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
          initCfg.bloomStrength,
          0.35,
          initCfg.bloomThreshold
        );
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        this.composer = composer;
        this.bloomPass = bloom;
        renderer.compile(this.scene, this.camera);
      }

      this.attachListeners();
      this.applyDynamicAtmosphere(0);
      this.updateShipTransform(0);
      this.lastTime = performance.now();
      this.emitHud();
      this.tick();
    } catch (err) {
      this.webglError = err instanceof Error ? err.message : 'WebGL initialization failed.';
      this.emitHud();
    }
  }

  private getAccentHex(): number {
    return ACCENT_PRESETS.find((a) => a.id === this.save.accent)?.hex ?? 0x38bdf8;
  }

  private rebuildParkedVehicle(): void {
    const disposeGroup = (grp: THREE.Group | null, parent: THREE.Object3D) => {
      if (!grp) return;
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      parent.remove(grp);
    };

    disposeGroup(this.parkedVehicleMesh, this.scene);
    this.parkedVehicleMesh = null;
    disposeGroup(this.chaseVehicleMesh, this.shipRig);
    this.chaseVehicleMesh = null;

    const accentHex = this.getAccentHex();
    const parked = buildExteriorVehicleMesh(this.save.activeVehicle, accentHex, this.save.vehicleCustom);
    parked.position.copy(this.parkedPos);
    parked.rotation.y = Math.PI * 0.5;
    parked.visible = this.mode === 'onfoot' || this.modBayOpen;
    this.parkedVehicleMesh = parked;
    this.scene.add(parked);

    const chase = this.drivingPrologueCar
      ? buildPrologueChaseCoupe()
      : buildExteriorVehicleMesh(this.save.activeVehicle, accentHex, this.save.vehicleCustom);
    chase.position.set(0, this.drivingPrologueCar ? -0.95 : -1.0, 0);
    chase.visible = !this.modBayOpen && this.mode === 'playing' && this.cameraMode === 'chase';
    this.chaseVehicleMesh = chase;
    this.shipRig.add(chase);
  }

  private syncVehicleVisibility(): void {
    const isDrone = this.mode === 'drone';
    const showChase = !this.modBayOpen && this.mode === 'playing' && this.cameraMode === 'chase';
    if (this.chaseVehicleMesh) this.chaseVehicleMesh.visible = showChase;
    if (this.cockpit) {
      this.cockpit.group.visible = !this.modBayOpen && this.mode !== 'onfoot' && !isDrone && !showChase;
    }
    if (this.viewModel) {
      this.viewModel.group.visible = !this.modBayOpen && this.mode === 'onfoot';
    }
    if (this.parkedVehicleMesh) {
      this.parkedVehicleMesh.visible =
        this.modBayOpen || (this.prologuePhase === 'inactive' && (this.mode === 'onfoot' || isDrone));
    }
  }

  private attachListeners(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.addEventListener('pointerdown', this.handlePointerDown);
      window.addEventListener('pointermove', this.handlePointerMove);
      window.addEventListener('pointerup', this.handlePointerUp);
      dom.addEventListener('contextmenu', this.handleContextMenu);
      dom.addEventListener('webglcontextlost', this.handleContextLost);
      dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    }
  }

  private handleOrientationChange = (): void => {
    this.handleResize();
    if (this.orientationResizeTimer !== null) {
      window.clearTimeout(this.orientationResizeTimer);
    }
    // Mobile browsers settle innerWidth/innerHeight asynchronously after rotating.
    this.orientationResizeTimer = window.setTimeout(() => {
      this.orientationResizeTimer = null;
      this.handleResize();
    }, 180);
  };

  private handleResize = (): void => {
    if (!this.renderer) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = getBaseFovForAspect(w / h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(w, h);
      this.bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (code === 'Escape' && this.modBayOpen) {
      this.closeModBay();
      return;
    }
    if (code === 'Escape' && this.pcFocused) {
      this.stepBackFromDeskPc();
      return;
    }
    if (code === 'Escape' && this.watchOpen) {
      this.closeWatch();
      return;
    }

    if (this.mode === 'playing') {
      if (code === 'KeyP') this.toggleWatch();
      if (code === 'KeyI') this.toggleSwitch('ignition');
      if (code === 'KeyR') this.respawn();
      if (code === 'KeyM') this.toggleMute();
      if (code === 'KeyV') this.toggleSwitch('windowsDown');
      if (code === 'KeyC' || code === 'ControlLeft' || (this.prologuePhase === 'wave2' && code === 'Space')) {
        this.fireWeapon();
      }
      if (code === 'KeyE') {
        if (this.prologuePhase === 'border_bribe_take' || this.prologuePhase === 'border_bribe_hand') {
          this.interactPrologue();
        } else if (this.canLandPad && !this.drivingPrologueCar) {
          this.exitToOnFoot();
        }
      }
    } else if (this.mode === 'onfoot' && !this.wakeUpActive && !this.pendingRest) {
      if (this.pcFocused) {
        if (code === 'KeyE') this.stepBackFromDeskPc();
        return;
      }
      if (code === 'KeyP') this.toggleWatch();
      if (code === 'KeyV') this.deployMiniDrone();
      if (code === 'KeyE' && (this.prologuePhase === 'rendezvous_crate' || this.prologuePhase === 'rendezvous_board')) {
        this.interactPrologue();
      } else if (code === 'KeyE' && this.nearParkedVehicle) this.boardVehicle();
      else if (code === 'KeyG' && this.nearParkedVehicle) this.openModBay();
      else if (code === 'KeyE' && this.nearHijackCar) this.hijackStreetCar();
      else if (code === 'KeyE' && this.nearClubElevator) this.rideClubElevator();
      else if (code === 'KeyE' && this.nearElevator) this.rideElevator();
      else if (code === 'KeyE' && this.nearToilet) this.useToilet();
      else if (code === 'KeyE' && this.nearBath) this.takeBath();
      else if (code === 'KeyE' && this.nearWatchPickup) this.pickupVexWatch();
      else if (code === 'KeyE' && this.nearBed) this.restOnBed();
      else if (code === 'KeyE' && this.nearTerminal) this.openDeskPc();
      if (code === 'KeyH') this.toggleHolster();
      if (code === 'KeyR') this.reloadWeapon();
      if ((code === 'Space' && !this.jetpackActive) || code === 'KeyC' || code === 'ControlLeft') this.fireWeapon();
      if (code === 'KeyM') this.toggleMute();
    } else if (this.mode === 'drone') {
      if (code === 'KeyV' || code === 'KeyX' || code === 'Escape') this.recallMiniDrone();
      if (code === 'Digit1') this.setDronePayload('recon');
      if (code === 'Digit2') this.setDronePayload('drill');
      if (code === 'Digit3') this.setDronePayload('dart');
      if (code === 'Digit4') this.setDronePayload('smoke');
      if (code === 'KeyT') this.toggleDroneThermal();
      if (code === 'KeyF') this.triggerDroneAction();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.modBayOpen) {
      this.modBayDragging = true;
      this.modBayLastDragAt = performance.now();
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }
    if (e.button === 2) {
      this.keys.add('MouseRightBoost');
      return;
    }

    const rect = this.renderer?.domElement.getBoundingClientRect();
    if (rect && (this.mode === 'playing' || this.mode === 'onfoot')) {
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, this.camera);

      // 1. Intercept taps & horizontal swipes on the open 3D Holographic Smartwatch-Phone deck FIRST
      if (this.save.watchUnlocked && this.watchOpen && this.holoDeck) {
        if (this.holoDeck.hitTestPanel(_raycaster)) {
          this.draggingHolo = true;
          this.holoDownX = e.clientX;
          this.holoDownY = e.clientY;
          return;
        }
        // Tapping outside the floating hologram deck cleanly dismisses it!
        this.closeWatch();
        return;
      }

      // 2. Allow tapping directly on the 3D wristwatch strapped to the left wrist (once unlocked)
      const watchTarget = !this.save.watchUnlocked
        ? null
        : this.mode === 'onfoot'
          ? this.viewModel?.getWatchHitMesh()
          : this.cameraMode === 'cockpit'
            ? this.cockpit?.getWatchHitMesh()
            : null;
      if (watchTarget) {
        const hits = _raycaster.intersectObject(watchTarget, false);
        if (hits.length > 0) {
          this.toggleWatch();
          return;
        }
      }

      // 2b. Physical Desk PC power button & screen raycast inside AEGIS SAFE-01
      if (this.mode === 'onfoot' && this.safeHouse && (this.nearTerminal || this.pcFocused)) {
        const pc = this.safeHouse.getPcInteractables();
        const pHits = _raycaster.intersectObject(pc.powerMesh, false);
        if (pHits.length > 0) {
          if (this.deskPc.getState() === 'off') {
            this.powerOnDeskPc();
          } else {
            this.shutdownDeskPc();
          }
          return;
        }
        const sHits = _raycaster.intersectObject(pc.screenMesh, false);
        if (sHits.length > 0) {
          if (this.pcFocused && sHits[0].uv) {
            const act = this.deskPc.hitTestUv(sHits[0].uv.x, sHits[0].uv.y);
            if (act) this.handleDeskPcAction(act);
          } else {
            this.openDeskPc();
          }
          return;
        }
        const s2Hits = _raycaster.intersectObject(pc.secondaryScreenMesh, false);
        if (s2Hits.length > 0) {
          if (this.pcFocused && s2Hits[0].uv) {
            const act = this.deskPc.hitTestSecondaryUv(s2Hits[0].uv.x, s2Hits[0].uv.y);
            if (act) this.handleDeskPcAction(act);
          } else {
            this.openDeskPc();
          }
          return;
        }
      }

      // 3. Test whether player grabbed the physical 3D center-console throttle lever
      if (this.mode === 'playing' && this.cameraMode === 'cockpit' && this.cockpit) {
        if (this.cockpit.raycastThrottle(_raycaster)) {
          if (this.seat !== 'driver') {
            this.showBanner('info', 'Driver Seat Required', 'Move to the driver seat to adjust throttle');
            this.emitHud();
            return;
          }
          this.draggingThrottle = true;
          this.draggingLook = false;
          this.roofFocused = false;
          this.cockpit.setThrottleGrabbed(true);
          if (this.switches.autopilot) {
            this.clearAutopilot();
            this.showBanner('info', 'Manual Control', 'Autopilot disengaged');
          }
          this.pointerDownX = e.clientX;
          this.pointerDownY = e.clientY;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
          return;
        }
      }
    }

    this.draggingLook = true;
    this.recenterActive = false;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.modBayOpen) {
      if (!this.modBayDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.modBayYaw -= dx * 0.008;
      this.modBayPitch = THREE.MathUtils.clamp(this.modBayPitch + dy * 0.006, 0.04, 0.92);
      this.modBayLastDragAt = performance.now();
      return;
    }
    if (this.draggingHolo) {
      return;
    }
    if (this.draggingThrottle) {
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerY = e.clientY;
      this.lastPointerX = e.clientX;
      // Push up/forward -> increase throttle (+1); pull down/back -> slow/reverse (-1)
      const next = THREE.MathUtils.clamp(this.throttleSetting - dy * 0.0085, -1, 1);
      this.throttleSetting = Math.abs(next) < 0.045 ? 0 : next;
      if (this.throttleSetting !== 0) this.autoLanded = false;
      this.emitHud();
      return;
    }

    if (!this.draggingLook) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.roofFocused && Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 12) {
      this.roofFocused = false;
    }
    // Full unbounded 360° horizontal look & vertical floor-to-roof range (zero snap-back)
    this.lookYaw -= dx * 0.0052;
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * 0.0046, -1.42, 1.38);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.modBayDragging) {
      this.modBayDragging = false;
      this.modBayLastDragAt = performance.now();
      return;
    }
    if (e.button === 2) {
      this.keys.delete('MouseRightBoost');
    }
    if (this.draggingHolo) {
      this.draggingHolo = false;
      const dx = e.clientX - this.holoDownX;
      const dy = e.clientY - this.holoDownY;
      if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
        this.holoDeck?.swipe(dx < 0 ? 1 : -1);
        this.audio.playSwitchClick(true);
        return;
      }
      if (Math.hypot(dx, dy) < 12 && this.save.watchUnlocked && this.watchOpen && this.holoDeck) {
        const rect = this.renderer?.domElement.getBoundingClientRect();
        if (rect) {
          _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          _raycaster.setFromCamera(_pointerNdc, this.camera);
          const action = this.holoDeck.raycast(_raycaster);
          if (action) {
            this.executeWatchAction(action);
          }
        }
      }
      return;
    }
    if (this.draggingThrottle) {
      const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (moved < 10) {
        const now = performance.now();
        if (now - this.throttleTapTime < 300) {
          // Double-tap on lever returns it cleanly to neutral/stop
          this.throttleSetting = 0;
          this.throttleTapTime = 0;
          this.emitHud();
        } else {
          this.throttleTapTime = now;
        }
      }
      this.draggingThrottle = false;
      this.cockpit?.setThrottleGrabbed(false);
      return;
    }
    if (this.draggingLook) {
      const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (moved < 10) {
        let hitSwitch = false;
        if (this.mode === 'playing' && this.cockpit) {
          // Raycast clickable overhead roof switches / handlebar buttons first
          const rect = this.renderer?.domElement.getBoundingClientRect();
          if (rect) {
            _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            _raycaster.setFromCamera(_pointerNdc, this.camera);
            const hitId = this.cockpit.raycastSwitch(_raycaster);
            if (hitId) {
              if (this.seat !== 'driver') {
                this.showBanner('info', 'Driver Seat Required', 'Move to the driver seat to operate cockpit switches');
                this.emitHud();
              } else {
                this.toggleSwitch(hitId);
              }
              hitSwitch = true;
            }
          }
        }
        if (!hitSwitch) {
          const canFire =
            (this.mode === 'playing' && this.seat === 'driver' && this.switches.weaponsArmed) ||
            (this.mode === 'onfoot' && this.weaponEquipped && this.save.equippedWeapon !== null);
          if (canFire && moved < 10) {
            this.fireWeapon();
          } else {
            const now = performance.now();
            if (now - this.lastTapTime < 300) {
              this.recenterCamera();
              this.lastTapTime = 0;
            } else {
              this.lastTapTime = now;
            }
          }
        }
      }
    }
    this.draggingLook = false;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  // ------------------------------------------------------------------
  // Public Control API
  // ------------------------------------------------------------------
  private persistCurrentSave(): void {
    this.save.shardsCollected = this.missions?.getShardCounts().collected ?? this.save.shardsCollected ?? 0;
    const pcFields = this.deskPc.getSaveFields();
    this.save.pcState = pcFields.pcState;
    this.save.minedBalance = pcFields.minedBalance;
    this.save.rigTemp = pcFields.rigTemp;
    this.save.hunger = Math.round(this.hunger * 10) / 10;
    this.save.thirst = Math.round(this.thirst * 10) / 10;
    this.save.bagSlots = this.bagSlots.map((s) => (s ? { ...s } : null));
    this.save.fridgeSlots = this.fridgeSlots.map((s) => (s ? { ...s } : null));
    this.save.hotCredits = Math.floor(this.hotCredits);
    this.save.launderQueue = Math.floor(this.launderQueue);
    this.save.comms = this.save.comms ?? createDefaultCommsSave();
    this.save.updatedAt = Date.now();
    writeSlotSave(this.activeSlot, this.save);
  }

  private applyLoadedSaveState(): void {
    this.missions?.cancelMission();
    this.taxiDuty = false;
    this.taxiSummoned = false;
    this.taxiArrived = false;
    if (this.summonedTaxiMesh) this.summonedTaxiMesh.visible = false;
    this.pendingRest = false;
    this.sleepFade = 0;
    this.cameraMode = 'cockpit';
    this.roofFocused = false;
    this.switches.ignition = true;
    this.switches.autopilot = false;
    this.switches.windowsDown = false;
    this.switches.weaponsArmed = false;
    this.autopilotLabel = '';
    this.autopilotDest = null;
    this.autopilotPhase = 'idle';
    this.autopilotDestDist = 0;
    this.autopilotEtaSec = 0;
    this.watchOpen = false;
    this.vexWatchNoteOpen = false;
    this.nearWatchPickup = false;
    this.cancelSummon();
    this.summonVehicle = this.save.activeVehicle;
    this.weaponEquipped = this.save.equippedWeapon !== null;
    this.cockpit?.setAccent(this.save.accent);
    this.cockpit?.setSuitTier(this.save.equippedSuit);
    this.cockpit?.setVehicleView(this.save.activeVehicle);
    this.cockpit?.setWatchVisible(Boolean(this.save.watchUnlocked));
    this.viewModel?.setSuitTier(this.save.equippedSuit);
    this.viewModel?.setWeapon(this.save.equippedWeapon);
    this.viewModel?.setWatchVisible(Boolean(this.save.watchUnlocked));
    this.safeHouse?.setWatchPickupVisible(!this.save.watchUnlocked);
    this.recomputeMaxAmmo(true);
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
    this.safeHouse?.syncWardrobe(
      this.save.ownedWeapons,
      this.save.equippedWeapon,
      this.save.ownedSuits,
      this.save.equippedSuit,
      this.save.ownedTechModules
    );
    this.pcFocused = false;
    this.deskPc.hydrate({
      pcState: this.save.pcState,
      minedBalance: this.save.minedBalance,
      rigTemp: this.save.rigTemp,
    });
    this.safeHouse?.syncPcVisualState(this.deskPc.getState());
    this.hunger = typeof this.save.hunger === 'number' ? THREE.MathUtils.clamp(this.save.hunger, 0, 100) : 88;
    this.thirst = typeof this.save.thirst === 'number' ? THREE.MathUtils.clamp(this.save.thirst, 0, 100) : 86;
    this.bagSlots = Array.isArray(this.save.bagSlots)
      ? normalizeGrid(this.save.bagSlots, BAG_SIZE, false)
      : createDefaultBag();
    this.fridgeSlots = Array.isArray(this.save.fridgeSlots)
      ? normalizeGrid(this.save.fridgeSlots, FRIDGE_SIZE, true)
      : createDefaultFridge();
    this.hotCredits = Math.max(0, Math.floor(this.save.hotCredits ?? 0));
    this.launderQueue = Math.max(0, Math.floor(this.save.launderQueue ?? 0));
    this.launderTimer = this.launderQueue > 0 ? 18 : 0;
    this.heatLevel = 0;
    this.heatState = 'clear';
    this.heatCooldownTimer = 0;
    this.safeHouseCompromised = false;
    this.interceptors?.reset();
    this.safeHouse?.syncFridgeItems(countGridItems(this.fridgeSlots));
    this.applyDynamicAtmosphere(0);
  }

  public getSaveSlots(): SaveSlotMeta[] {
    return buildSaveSlotsMeta();
  }

  public startNewGame(slot: 1 | 2 | 3): void {
    this.audio.unlock();
    this.activeSlot = slot;
    this.save = cloneDefaultSave();
    this.save.prologueComplete = false;
    this.save.watchUnlocked = false;
    this.save.ownedTechModules = [];
    this.watchOpen = false;
    this.vexWatchNoteOpen = false;
    this.persistCurrentSave();
    this.applyLoadedSaveState();
    this.cockpit?.setWatchVisible(false);
    this.viewModel?.setWatchVisible(false);
    this.safeHouse?.setWatchPickupVisible(true);
    this.startPrologue();
  }

  public loadGame(slot: 1 | 2 | 3): void {
    this.audio.unlock();
    const loaded = readSlotSave(slot);
    this.activeSlot = slot;
    this.save = loaded ?? cloneDefaultSave();
    if (!loaded) this.persistCurrentSave();
    this.applyLoadedSaveState();
    if (this.save.prologueComplete === false) {
      this.startPrologue();
    } else {
      this.prologuePhase = 'inactive';
      this.drivingPrologueCar = false;
      this.prologue?.setActiveVisible(false);
      this.setWorldZone('city');
      this.startWakeUp(true);
    }
  }

  public deleteSlot(slot: 1 | 2 | 3): void {
    removeSlotSave(slot);
    this.emitHud();
  }

  public returnToTitle(): void {
    this.audio.unlock();
    this.persistCurrentSave();
    this.missions?.cancelMission();
    this.taxiDuty = false;
    this.taxiSummoned = false;
    this.taxiArrived = false;
    if (this.summonedTaxiMesh) this.summonedTaxiMesh.visible = false;
    this.wakeUpActive = false;
    this.pendingRest = false;
    this.sleepFade = 0;
    this.mode = 'title';
    this.setWorldZone('city');
    this.cameraMode = 'cockpit';
    this.seat = 'driver';
    this.lookYaw = 0;
    this.lookPitch = -0.11;
    this.cockpit?.setVehicleView(this.save.activeVehicle);
    this.syncVehicleVisibility();
    this.activeBanner = null;
    this.bannerTimer = 0;
    this.emitHud();
  }

  public launchFlight(): void {
    const existing = SAVE_SLOT_IDS.find((id) => readSlotSave(id) !== null);
    if (existing) {
      this.loadGame(existing);
    } else {
      this.startNewGame(1);
    }
  }

  public startWakeUp(resetCarToPad = true): void {
    if (!this.safeHouse) return;
    this.mode = 'onfoot';
    this.seat = 'driver';
    this.seatShiftTimer = 1;
    this.isSprinting = false;
    this.touchSprint = false;
    this.watchOpen = false;
    this.roofFocused = false;
    this.weaponEquipped = false;
    this.boardSettle = 0;
    this.throttleSetting = 0;
    this.switches.autopilot = false;
    this.switches.weaponsArmed = false;
    this.autopilotLabel = '';
    this.autopilotDest = null;
    this.autopilotPhase = 'idle';
    this.autoLanded = false;
    this.velocity.set(0, 0, 0);
    this.landedOnSafeHouse = true;
    this.landedSurfaceY = this.safeHouse.roofY + 0.1;
    this.landedSurfaceName = 'AEGIS SAFE-01';

    if (resetCarToPad) {
      this.parkedPos.set(this.safeHouse.padCenter.x, this.safeHouse.roofY + 0.16, this.safeHouse.padCenter.z);
      this.landedYaw = Math.PI * 0.5;
      this.rebuildParkedVehicle();
      if (this.parkedVehicleMesh) this.parkedVehicleMesh.rotation.y = this.landedYaw;
    }

    const mezzY = this.safeHouse.mezzY;
    const bp = this.safeHouse.bedPos;
    this.position.set(bp.x - 0.2, mezzY + 1.55, bp.z);
    this.yaw = 1.24;
    this.pitch = -0.14;
    this.roll = -0.42;
    this.lookYaw = 0;
    this.lookPitch = -0.06;
    this.recenterActive = false;
    this.wakeUpActive = true;
    this.wakeUpTimer = 0;
    this.boostCharge = 1.0;
    this.syncVehicleVisibility();
    this.showBanner('info', 'AEGIS SAFE-01', 'Check Tech Armory or head downstairs to the landing pad');
    this.emitHud();
  }

  public rideElevator(target?: 'penthouse' | 'ground'): void {
    if (!this.safeHouse || this.mode !== 'onfoot' || this.wakeUpActive || this.pendingRest) return;
    if (this.ridingElevator) return;
    this.audio.unlock();
    const snap = this.safeHouse.getElevatorSnapshot();
    const desired = target ?? (snap.floor === 'penthouse' ? 'ground' : 'penthouse');
    if (desired === snap.floor) return;

    // Position player smoothly inside the elevator cab facing the sliding doors (+Z)
    const ec = this.safeHouse.elevatorCenter;
    const baseY = snap.floor === 'penthouse' ? this.safeHouse.roofY + 0.24 : this.safeHouse.groundY;
    this.position.set(ec.x, baseY + 2.25, ec.z);
    this.yaw = Math.PI; // face SOUTH out toward the lobby / open plaza!
    this.lookYaw = 0;
    this.lookPitch = -0.04;
    this.velocity.set(0, 0, 0);
    this.isSprinting = false;
    this.watchOpen = false;
    this.draggingHolo = false;

    if (this.safeHouse.rideElevator(desired)) {
      this.ridingElevator = true;
      this.audio.playDoorSlide();
      this.showBanner(
        'info',
        desired === 'ground' ? 'Descending to Plaza' : 'Ascending to Penthouse',
        'AEGIS SAFE-01 Express Lift'
      );
      this.emitHud();
    }
  }

  public goToSafeHouseFloor(target: 'penthouse' | 'ground'): void {
    if (!this.safeHouse) return;
    if (this.mode !== 'onfoot') {
      this.showBanner('info', 'Exit Vehicle First', 'Step out on foot to use the Safe House elevator');
      this.emitHud();
      return;
    }
    const snap = this.safeHouse.getElevatorSnapshot();
    if (this.ridingElevator) return;
    // Quick 1-tap shortcut from Safe House sheet: board elevator & ride cleanly to target floor!
    const ec = this.safeHouse.elevatorCenter;
    if (target === 'ground' && this.landedOnSafeHouse) {
      if (snap.floor === 'ground') {
        this.landedOnSafeHouse = false;
        this.landedSurfaceY = this.safeHouse.groundY;
        this.position.set(ec.x, this.safeHouse.groundY + 2.25, ec.z + 4.4);
        this.yaw = Math.PI;
        this.lookYaw = 0;
        this.audio.playChime(2);
        this.emitHud();
      } else {
        this.rideElevator('ground');
      }
    } else if (target === 'penthouse' && !this.landedOnSafeHouse && this.position.y < 14) {
      if (snap.floor === 'penthouse') {
        this.landedOnSafeHouse = true;
        this.landedSurfaceY = this.safeHouse.roofY + 0.24;
        this.position.set(ec.x, this.safeHouse.roofY + 2.49, ec.z + 4.4);
        this.yaw = Math.PI;
        this.lookYaw = 0;
        this.audio.playChime(2);
        this.emitHud();
      } else {
        this.rideElevator('penthouse');
      }
    } else if (snap.floor !== target) {
      this.rideElevator(target);
    }
  }

  public restOnBed(): void {
    if (this.pendingRest || this.wakeUpActive) return;
    this.audio.unlock();
    this.pendingRest = true;
    this.audio.playChime(1);
    this.emitHud();
  }

  public setSeat(seat: SeatPosition): void {
    this.audio.unlock();
    if (seat !== this.seat) {
      this.seatFromPos.copy(this.seatCamPos);
      this.seat = seat;
      this.getSeatTargetLocal(this.seatToPos);
      this.seatShiftTimer = 0;
    }
    this.cameraMode = 'cockpit';
    this.roofFocused = false;
    if (seat !== 'driver') {
      this.watchOpen = false;
      this.draggingHolo = false;
      this.draggingThrottle = false;
    }
    // Automatically hand control to Autopilot & keep turbines online when riding in passenger/rear seats
    if ((seat === 'passenger' || seat === 'rear') && this.mode === 'playing') {
      this.switches.ignition = true;
      this.touch.throttle = 0;
      this.touch.steer = 0;
      this.touch.vertical = 0;
      this.touch.boost = false;
      this.throttleSetting = 0;
      if (!this.switches.autopilot) {
        this.switches.autopilot = true;
        if (this.autopilotDest) {
          this.autopilotPhase = 'climb';
          this.autopilotLabel = this.autopilotDest.name;
        } else {
          const hasMission = this.missions?.getTargetWorldPos(_targetWorld) ?? false;
          this.autopilotCruiseAngle = Math.atan2(this.position.z, this.position.x);
          this.autopilotPhase = 'cruise';
          this.autopilotLabel = hasMission ? 'Mission Target' : 'Scenic Cruise';
        }
      }
      this.showBanner('info', 'Passenger View · Auto On', 'Tap TAKE DRIVER SEAT anytime to resume manual control');
    }
    this.syncVehicleVisibility();
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  // ------------------------------------------------------------------
  // Interactive Desk PC Workstation API (inside AEGIS SAFE-01)
  // ------------------------------------------------------------------
  public openDeskPc(): void {
    if (this.mode !== 'onfoot' || !this.safeHouse) return;
    this.audio.unlock();
    this.watchOpen = false;
    this.draggingHolo = false;
    this.pcFocused = true;
    this.touch.throttle = 0;
    this.touch.steer = 0;
    this.touchSprint = false;
    this.isSprinting = false;
    if (this.deskPc.getState() === 'off') {
      this.deskPc.powerOn(formatGameClock(this.save.dayTime));
      this.safeHouse.syncPcVisualState(this.deskPc.getState());
      this.persistCurrentSave();
    }
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public powerOnDeskPc(): void {
    this.audio.unlock();
    this.deskPc.powerOn(formatGameClock(this.save.dayTime));
    this.safeHouse?.syncPcVisualState(this.deskPc.getState());
    this.persistCurrentSave();
    this.audio.playIgnitionOn();
    this.emitHud();
  }

  public shutdownDeskPc(): void {
    this.audio.unlock();
    this.deskPc.shutdown(formatGameClock(this.save.dayTime));
    this.safeHouse?.syncPcVisualState('off');
    this.pcFocused = false;
    this.persistCurrentSave();
    this.audio.playIgnitionOff();
    this.emitHud();
  }

  public stepBackFromDeskPc(): void {
    if (!this.pcFocused) return;
    this.audio.unlock();
    this.pcFocused = false;
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  public setDeskPcApp(app: PcAppId): void {
    this.audio.unlock();
    this.deskPc.setApp(app);
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public setDeskPcSecondaryApp(app: PcSecAppId): void {
    this.audio.unlock();
    this.deskPc.setSecondaryApp(app);
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public setDeskPcThrottle(mode: PcThrottleMode): void {
    this.audio.unlock();
    this.deskPc.setThrottleMode(mode, formatGameClock(this.save.dayTime));
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public toggleDeskPcCooling(): void {
    this.audio.unlock();
    this.deskPc.toggleCooling(formatGameClock(this.save.dayTime));
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public claimDeskPcCredits(): void {
    this.audio.unlock();
    const payout = this.deskPc.claimCredits(formatGameClock(this.save.dayTime));
    if (payout > 0) {
      this.save.credits += payout;
      this.persistCurrentSave();
      this.audio.playChime(3);
      this.showBanner('complete', 'Miner Payout Claimed', 'Transferred mined balance to pilot credits', payout);
    }
    this.emitHud();
  }

  public handleDeskPcAction(action: PcHitAction): void {
    switch (action.type) {
      case 'powerOn':
        this.powerOnDeskPc();
        break;
      case 'shutdown':
        this.shutdownDeskPc();
        break;
      case 'stepBack':
        this.stepBackFromDeskPc();
        break;
      case 'selectApp':
        this.setDeskPcApp(action.app);
        break;
      case 'selectSecApp':
        this.setDeskPcSecondaryApp(action.app);
        break;
      case 'setThrottle':
        this.setDeskPcThrottle(action.mode);
        break;
      case 'toggleCooling':
        this.toggleDeskPcCooling();
        break;
      case 'flushCoolant':
        this.flushDeskPcCoolant();
        break;
      case 'solveHash':
        this.solveDeskPcHash(action.choice);
        break;
      case 'claim':
        this.claimDeskPcCredits();
        break;
      case 'launder':
        this.launderHotCredits();
        break;
      case 'openGarage':
        this.stepBackFromDeskPc();
        this.uiCallbacks.onOpenGarage?.();
        break;
    }
  }

  public addHeat(amount: number, reason: string): void {
    const prevLevel = this.heatLevel;
    const stealthMul = this.hasVehicleAttachment('stealthArmor') ? 0.7 : 1.0;
    const scaled = amount * stealthMul;
    this.heatLevel = Math.min(5, Math.max(0, this.heatLevel + (scaled < 0.75 ? scaled : Math.round(scaled))));
    this.heatState = 'pursuit';
    this.heatCooldownTimer = 0;
    if (this.heatLevel > prevLevel) {
      this.audio.playHeatAlert(this.heatLevel);
      this.showBanner('fail', `HEAT LEVEL ${this.heatLevel}/5`, reason);
      this.deskPc.addLog(formatGameClock(this.save.dayTime), 'sys', `Wanted Heat ${this.heatLevel}: ${reason}`);
    }
    this.emitHud();
  }

  public launderHotCredits(): void {
    this.audio.unlock();
    if (this.launderQueue > 0) {
      this.showBanner('info', 'Laundering Active', 'Wait for current batch to finish');
      return;
    }
    const amt = Math.floor(this.hotCredits);
    if (amt <= 0) {
      this.showBanner('info', 'No Hot Credits', 'Complete underground contracts to earn HOT CR');
      return;
    }
    this.hotCredits -= amt;
    this.launderQueue = Math.max(1, Math.round(amt * 0.9)); // 10% laundering fee
    this.launderTimer = 18; // ~18s (faster if PC stays on)
    this.deskPc.addLog(formatGameClock(this.save.dayTime), 'miner', `Started laundering ${amt} HOT CR → ${this.launderQueue} CR.`);
    this.audio.playChime(2);
    this.showBanner('info', 'Laundering Started', `${this.launderQueue} CR clean in ~18s (10% fee)`);
    this.persistCurrentSave();
    this.emitHud();
  }

  public useToilet(): void {
    if (!this.nearToilet || this.toiletTimer > 0) return;
    this.audio.unlock();
    this.toiletTimer = 3.0;
    this.safeHouse?.setToiletActive(true);
    this.thirst = Math.max(8, this.thirst - 3);
    this.sprintBuffSec = Math.max(this.sprintBuffSec, 20);
    this.showBanner('info', 'Relief!', 'Taking a quick leak & flushing…');
    window.setTimeout(() => {
      this.audio.playToiletFlush();
    }, 1450);
    this.emitHud();
  }

  public takeBath(): void {
    if (!this.nearBath || this.bathTimer > 0) return;
    this.audio.unlock();
    this.bathTimer = 3.8;
    this.safeHouse?.setBathActive(true);
    this.audio.playBathSplash();
    this.thirst = Math.min(100, this.thirst + 14);
    this.hunger = Math.min(100, this.hunger + 6);
    this.sprintBuffSec = Math.max(this.sprintBuffSec, 45);
    if (this.heatLevel > 0 && !this.safeHouseCompromised) {
      this.heatCooldownTimer += 10;
    }
    this.showBanner('complete', 'Warm Soaking Bath', 'Refreshed & relaxed · Stamina boosted');
    this.persistCurrentSave();
    this.emitHud();
  }

  public hijackStreetCar(): void {
    // Random civilian/street car hijacking is disabled — only secured mission boost targets can be stolen!
    if (!this.activeClubJob || this.activeClubJob.phase !== 'pickup') return;
    const isBoost = this.activeClubJob.id === 'car_boost' || this.activeClubJob.id === 'bike_snatch';
    if (!isBoost || !this.nearHijackCar) return;

    this.audio.unlock();
    const stolenVehicle: VehicleId = this.activeClubJob.id === 'bike_snatch' ? 'viperx' : 'phantomgt';
    this.clubBoostActiveVehicle = stolenVehicle;
    this.nearHijackCar = false;
    this.hijackCarIndex = -1;
    this.hijackCarLabel = '';

    const tp = this.activeClubJob.targetPos;
    this.mode = 'playing';
    this.seat = 'driver';
    this.cameraMode = 'cockpit';
    this.position.set(tp.x, Math.max(3.2, tp.y + 1.8), tp.z);
    this.yaw = Math.atan2(-(tp.x - -68), -(tp.z - 74));
    this.pitch = 0;
    this.roll = 0;
    this.velocity.set(0, 0, 0);
    this.autoLanded = false;
    this.landedOnSafeHouse = false;
    this.switches.ignition = true;
    this.switches.hoverLock = true;
    this.cockpit?.setVehicleView(stolenVehicle);
    this.syncVehicleVisibility();
    if (this.parkedVehicleMesh) this.parkedVehicleMesh.visible = false;
    this.audio.playHijackAlarm();
    this.audio.playIgnitionOn();
    this.advanceClubJobToDeliver();
    this.emitHud();
  }

  public flushDeskPcCoolant(): void {
    this.audio.unlock();
    this.deskPc.flushCoolant(formatGameClock(this.save.dayTime));
    this.audio.playSwitchClick(true);
    this.showBanner('info', 'Coolant Flushed', 'Rig temperature dropped 18°C · loop restored');
    this.emitHud();
  }

  public solveDeskPcHash(choice: string): void {
    this.audio.unlock();
    const res = this.deskPc.solveHashChallenge(choice, formatGameClock(this.save.dayTime));
    if (res.success) {
      this.audio.playChime(3);
      this.showBanner('complete', 'Hash Block Verified', `Difficulty lowered · +${res.reward} CR mined`);
    } else {
      this.audio.playSwitchClick(false);
      this.showBanner('fail', 'Invalid Hash Nonce', 'Thermal spike +11°C · check code carefully');
    }
    this.emitHud();
  }

  public setFridgeOpen(open: boolean): void {
    this.safeHouse?.setFridgeOpen(open);
    if (open) {
      this.audio.playDoorSlide();
      this.safeHouse?.syncFridgeItems(countGridItems(this.fridgeSlots));
    } else {
      this.audio.playSwitchClick(false);
    }
  }

  public consumeInventoryItem(gridKind: 'bag' | 'fridge', index: number): void {
    this.audio.unlock();
    const grid = gridKind === 'bag' ? this.bagSlots : this.fridgeSlots;
    const slot = grid[index];
    if (!slot) return;
    const def = getItemDef(slot.itemId);
    if (!def) return;

    const chillMult = slot.chilled ? 1.2 : 1.0;
    if (def.hungerRestore > 0) {
      this.hunger = Math.min(100, this.hunger + def.hungerRestore * (def.category === 'food' ? chillMult : 1));
    }
    if (def.thirstRestore > 0) {
      this.thirst = Math.min(100, this.thirst + def.thirstRestore * chillMult);
    }
    if (def.boostRestore > 0) {
      this.boostCharge = Math.min(1.0, this.boostCharge + def.boostRestore);
    }
    if (def.ammoRestore) {
      this.ammo = this.maxAmmo;
    }
    if (def.sprintBuffSec > 0) {
      this.sprintBuffSec = Math.max(this.sprintBuffSec, Math.round(def.sprintBuffSec * chillMult));
    }
    if (def.fullRestore) {
      this.summonCooldown = 0;
    }

    slot.qty -= 1;
    if (slot.qty <= 0) grid[index] = null;

    if (gridKind === 'fridge') {
      this.safeHouse?.syncFridgeItems(countGridItems(this.fridgeSlots));
    }
    this.persistCurrentSave();
    this.audio.playChime(def.category === 'drink' ? 2 : 1);
    const verb = def.category === 'food' ? 'Ate' : def.category === 'drink' ? 'Drank' : 'Used';
    const chilledTag = slot.chilled ? ' (Chilled +20%)' : '';
    this.showBanner('complete', `${verb} ${def.shortName}${chilledTag}`, def.name);
    this.emitHud();
  }

  public transferInventoryItem(from: 'bag' | 'fridge', index: number, qty: number): void {
    this.audio.unlock();
    const src = from === 'bag' ? this.bagSlots : this.fridgeSlots;
    const dst = from === 'bag' ? this.fridgeSlots : this.bagSlots;
    const slot = src[index];
    if (!slot || qty <= 0) return;

    if (from === 'bag' && !isStorableInFridge(slot.itemId)) {
      this.showBanner('fail', 'Not Refrigerated', 'Only food & drinks can be stored in the fridge');
      return;
    }

    const moveQty = Math.min(slot.qty, Math.max(1, Math.floor(qty)));
    const toFridge = from === 'bag';
    const leftover = addItemToGrid(dst, slot.itemId, moveQty, toFridge);
    const moved = moveQty - leftover;
    if (moved <= 0) {
      this.showBanner('fail', toFridge ? 'Fridge Full' : 'Bag Full', 'Free up a slot first');
      return;
    }
    slot.qty -= moved;
    if (slot.qty <= 0) src[index] = null;

    this.safeHouse?.syncFridgeItems(countGridItems(this.fridgeSlots));
    this.persistCurrentSave();
    this.audio.playSwitchClick(true);
    const def = getItemDef(dst.find((s) => s?.itemId === slot?.itemId)?.itemId ?? '') ?? getItemDef(src[index]?.itemId ?? '');
    this.showBanner(
      'info',
      toFridge ? 'Stored in Fridge' : 'Taken to Bag',
      `${moved}× ${def?.shortName ?? 'item'} moved`
    );
    this.emitHud();
  }

  public moveOrSwapInventorySlot(gridKind: 'bag' | 'fridge', fromIndex: number, toIndex: number): void {
    const grid = gridKind === 'bag' ? this.bagSlots : this.fridgeSlots;
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= grid.length || toIndex >= grid.length) return;
    const a = grid[fromIndex];
    const b = grid[toIndex];
    if (a && b && a.itemId === b.itemId) {
      const def = getItemDef(a.itemId);
      if (def && b.qty < def.maxStack) {
        const merge = Math.min(a.qty, def.maxStack - b.qty);
        b.qty += merge;
        a.qty -= merge;
        if (a.qty <= 0) grid[fromIndex] = null;
        this.persistCurrentSave();
        this.audio.playSwitchClick(true);
        this.emitHud();
        return;
      }
    }
    grid[fromIndex] = b;
    grid[toIndex] = a;
    this.persistCurrentSave();
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public dropInventoryItem(gridKind: 'bag' | 'fridge', index: number): void {
    const grid = gridKind === 'bag' ? this.bagSlots : this.fridgeSlots;
    const slot = grid[index];
    if (!slot) return;
    const def = getItemDef(slot.itemId);
    slot.qty -= 1;
    if (slot.qty <= 0) grid[index] = null;
    if (gridKind === 'fridge') {
      this.safeHouse?.syncFridgeItems(countGridItems(this.fridgeSlots));
    }
    this.persistCurrentSave();
    this.audio.playSwitchClick(false);
    this.showBanner('info', 'Item Removed', `Discarded 1× ${def?.shortName ?? 'item'}`);
    this.emitHud();
  }

  public toggleCameraMode(): void {
    this.audio.unlock();
    this.cameraMode = this.cameraMode === 'cockpit' ? 'chase' : 'cockpit';
    this.syncVehicleVisibility();
    this.audio.playSwitchClick(this.cameraMode === 'chase');
    this.emitHud();
  }

  public cycleViewMode(): void {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    if (this.save.activeVehicle === 'viperx') {
      this.toggleCameraMode();
      return;
    }
    if (this.cameraMode === 'chase') {
      this.setSeat('driver');
    } else if (this.seat === 'driver') {
      this.setSeat('passenger');
    } else if (this.seat === 'passenger') {
      this.setSeat('rear');
    } else {
      this.cameraMode = 'chase';
      this.syncVehicleVisibility();
      this.audio.playSwitchClick(true);
      this.emitHud();
    }
  }

  public setThrottleSetting(value: number): void {
    this.throttleSetting = THREE.MathUtils.clamp(value, -1, 1);
    if (Math.abs(this.throttleSetting) < 0.05) this.throttleSetting = 0;
    this.emitHud();
  }

  public recenterCamera(): void {
    // Wrap lookYaw to [-pi, pi] so recenter always takes the shortest angular path
    while (this.lookYaw > Math.PI) this.lookYaw -= Math.PI * 2;
    while (this.lookYaw < -Math.PI) this.lookYaw += Math.PI * 2;
    this.recenterActive = true;
  }

  public respawn(): void {
    this.audio.unlock();
    this.ammo = this.maxAmmo;
    this.ammoRechargeTimer = 0;
    this.startWakeUp(true);
  }

  public toggleRoofFocus(): void {
    if (this.mode !== 'playing' || this.seat !== 'driver' || this.save.activeVehicle === 'viperx') return;
    this.audio.unlock();
    this.cameraMode = 'cockpit';
    this.roofFocused = !this.roofFocused;
    this.recenterActive = !this.roofFocused;
    this.audio.playSwitchClick(this.roofFocused);
    this.emitHud();
  }

  public clearRoofFocus(): void {
    if (!this.roofFocused) return;
    this.roofFocused = false;
    this.recenterActive = true;
    this.emitHud();
  }

  public toggleSwitch(id: SwitchId): void {
    this.audio.unlock();
    if (this.drivingPrologueCar && (id === 'autopilot' || id === 'stealth' || id === 'scanner' || id === 'hoverLock')) {
      this.showBanner('info', 'Starter Rig Limited', 'PROLOGUE_CAR has no Autopilot, Stealth, Scanner, or Flight');
      this.emitHud();
      return;
    }
    if (this.mode === 'playing' && this.seat !== 'driver') {
      this.showBanner('info', 'Driver Seat Required', 'Move to the driver seat to operate cockpit switches');
      this.emitHud();
      return;
    }
    const next = !this.switches[id];
    this.switches[id] = next;
    if (id === 'windowsDown') {
      this.audio.playWindowMotor(next);
      this.showBanner('info', next ? 'Windows Open' : 'Windows Sealed', next ? 'Ambient skyline wind active' : 'Cabin pressurized');
      this.emitHud();
      return;
    }
    if (id === 'ignition') {
      if (next) {
        this.audio.playIgnitionOn();
        this.headlight.intensity = this.switches.lights ? 4.5 : 0;
        if (!this.autoLanded && this.velocity.y < -8) {
          this.velocity.y *= 0.25;
          this.hoverAltitude = this.position.y;
          this.bumpShake = Math.max(this.bumpShake, 0.35);
          this.showBanner('info', 'Turbines Restarted', 'Thrusters catching altitude');
        } else {
          this.showBanner('info', 'Ignition Online', 'Turbines spooled — ready for takeoff');
        }
      } else {
        this.audio.playIgnitionOff();
        this.headlight.intensity = 0;
        this.throttleSetting = 0;
        this.switches.autopilot = false;
        this.autopilotLabel = '';
        this.isBoosting = false;
        if (this.autoLanded) {
          this.showBanner('info', 'Ignition Off', 'Tap the 3D START/STOP button or press [I] to start');
        } else {
          this.showBanner('fail', 'Engine Cut — Falling!', 'Press the 3D START/STOP button or [I] to restart');
        }
      }
      this.emitHud();
      return;
    }
    this.audio.playSwitchClick(next);

    if (id === 'lights') {
      this.headlight.intensity = next && this.switches.ignition ? 4.5 : 0;
      this.showBanner('info', next ? 'Headlights On' : 'Headlights Off', 'Exterior floodlight beam toggled');
    } else if (id === 'hoverLock') {
      if (next) {
        this.hoverAltitude = this.position.y;
        this.velocity.y = 0;
      }
      this.showBanner(
        'info',
        next ? 'Hover Lock On' : 'Hover Lock Off',
        next ? `Holding altitude at ${Math.round(this.position.y)}m` : 'Free manual vertical drift'
      );
    } else if (id === 'stealth') {
      this.showBanner('info', next ? 'Stealth Mode On' : 'Stealth Mode Off', next ? 'Cockpit dimmed to tactical green' : 'Standard cockpit lighting');
    } else if (id === 'scanner') {
      if (next) {
        if (this.mode === 'playing' && this.seat !== 'driver') {
          this.switches.scanner = false;
          this.showBanner('info', 'Driver Only', 'Switch to driver seat to fire vehicle pulse-scan');
          this.emitHud();
          return;
        }
        const summary = this.runPulseScan(this.position, 160, 'vehicle');
        this.audio.playChime(3);
        this.showBanner(
          'info',
          'Vehicle Pulse-Scan (160m)',
          `E:${summary.counts.enemies} · C:${summary.counts.civs} · CAM:${summary.counts.cameras} · L:${summary.counts.loot}`
        );
        window.setTimeout(() => {
          this.switches.scanner = false;
          this.emitHud();
        }, 2200);
      }
    } else if (id === 'weaponsArmed') {
      this.showBanner('info', next ? 'Nose Cannons Armed' : 'Cannons Retracted', next ? 'Click or press C / FIRE to shoot targets' : 'Weapons stowed safely');
    } else if (id === 'boostArmed') {
      this.showBanner('info', next ? 'Thruster Boost Armed' : 'Boost Disarmed', next ? 'Red guard opened' : 'Safety guard engaged');
    } else if (id === 'autopilot') {
      if (next) {
        if (this.autopilotDest) {
          this.autopilotPhase = 'climb';
          this.autopilotLabel = this.autopilotDest.name;
          this.stuckTimer = 0;
          this.stuckRefPos.copy(this.position);
          this.showBanner('info', 'Autopilot Engaged', `Routing to ${this.autopilotDest.name}`);
        } else {
          const hasMission = this.missions?.getTargetWorldPos(_targetWorld) ?? false;
          this.autopilotCruiseAngle = Math.atan2(this.position.z, this.position.x);
          this.autopilotPhase = 'cruise';
          this.autopilotLabel = hasMission ? 'Mission Target' : 'Scenic Cruise';
          this.showBanner(
            'info',
            'Autopilot Engaged',
            hasMission ? 'Routing to active mission beacon' : 'Scenic high-altitude city cruise · steer to take over'
          );
        }
      } else {
        this.autopilotLabel = '';
        this.autopilotPhase = 'idle';
        this.stuckTimer = 0;
        this.stuckLiftTimer = 0;
        this.showBanner('info', 'Manual Flight', 'Pilot controls restored');
      }
    }
    this.emitHud();
  }

  // ------------------------------------------------------------------
  // 3D Holographic Smartwatch-Phone, Sky-Summon & Corridor Autopilot API
  // ------------------------------------------------------------------
  public setUiCallbacks(cbs: {
    onOpenNav?: () => void;
    onOpenGarage?: () => void;
    onOpenWardrobe?: () => void;
  }): void {
    this.uiCallbacks = cbs;
  }

  public toggleWatch(): void {
    if (this.mode !== 'playing' && this.mode !== 'onfoot') return;
    if (!this.save.watchUnlocked) return;
    this.audio.unlock();
    this.watchOpen = !this.watchOpen;
    if (!this.watchOpen) this.draggingHolo = false;
    this.audio.playSwitchClick(this.watchOpen);
    this.emitHud();
  }

  public pickupVexWatch(): void {
    if (this.save.watchUnlocked) return;
    this.audio.unlock();
    this.save.watchUnlocked = true;
    this.nearWatchPickup = false;
    this.vexWatchNoteOpen = true;
    this.safeHouse?.setWatchPickupVisible(false);
    this.viewModel?.setWatchVisible(true);
    this.cockpit?.setWatchVisible(true);
    this.persistCurrentSave();
    this.audio.playSwitchClick(true);
    this.showBanner('info', "VEX'S HOLO-WATCH", 'Watch equipped — read Vex’s note to get started');
    this.emitHud();
  }

  public closeVexWatchNote(openWatch = false): void {
    this.vexWatchNoteOpen = false;
    if (openWatch && this.save.watchUnlocked) {
      this.watchOpen = true;
      this.audio.playSwitchClick(true);
    }
    this.emitHud();
  }

  public closeWatch(): void {
    if (!this.watchOpen) return;
    this.watchOpen = false;
    this.draggingHolo = false;
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  private executeWatchAction(action: WatchAction): void {
    this.audio.unlock();
    switch (action.type) {
      case 'openWatch':
        if (!this.save.watchUnlocked) return;
        this.watchOpen = true;
        break;
      case 'close':
        this.watchOpen = false;
        this.draggingHolo = false;
        break;
      case 'openNav':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.uiCallbacks.onOpenNav?.();
        break;
      case 'openGarage':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.uiCallbacks.onOpenGarage?.();
        break;
      case 'openWardrobe':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.uiCallbacks.onOpenWardrobe?.();
        break;
      case 'toggleSummon':
        this.summonCar(this.summonVehicle);
        break;
      case 'cancelSummon':
        this.cancelSummon();
        break;
      case 'selectSummonVehicle':
        this.setSummonVehicle(action.vehicle);
        break;
      case 'selectVehicle':
        this.buyOrSelectVehicle(action.vehicle);
        break;
      case 'startMission':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.startMission(action.kind);
        break;
      case 'callTaxi':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.callTaxi();
        break;
      case 'toggleMute':
        this.toggleMute();
        break;
      case 'flyHome':
        if (this.mode === 'playing') {
          this.watchOpen = false;
          this.draggingHolo = false;
        }
        this.flyToSafeHouse();
        break;
      case 'toggleSwitch':
        this.toggleSwitch(action.id);
        break;
      case 'clearAutopilot':
        this.clearAutopilot();
        break;
      case 'rechargeAmmo':
        this.reloadWeapon();
        break;
      case 'markCommsRead':
        this.markCommsRead(action.contactId);
        break;
      case 'callContact':
        this.callContact(action.contactId);
        break;
      case 'runScan': {
        const sc = this.runPulseScan(this.position, 45, 'watch');
        this.audio.playChime(2);
        this.showBanner(
          'info',
          'Watch Pulse-Scan (45m)',
          `E:${sc.counts.enemies} · C:${sc.counts.civs} · CAM:${sc.counts.cameras} · L:${sc.counts.loot}`
        );
        break;
      }
      case 'deployDrone':
        this.watchOpen = false;
        this.draggingHolo = false;
        this.deployMiniDrone();
        break;
      case 'swipePage':
      case 'gotoPage':
        this.audio.playSwitchClick(true);
        break;
    }
    this.emitHud();
  }

  public getLandmarks(): LandmarkEntry[] {
    return this.landmarks;
  }

  public setAutopilotDestination(dest: AutopilotDestination): void {
    this.audio.unlock();
    const clampedX = THREE.MathUtils.clamp(dest.x, -800, 800);
    const clampedZ = THREE.MathUtils.clamp(dest.z, -800, 1600);
    const clampedY = dest.y !== undefined ? THREE.MathUtils.clamp(dest.y, 18, 440) : 155;
    this.autopilotDest = { ...dest, x: clampedX, y: clampedY, z: clampedZ };
    this.autopilotLabel = dest.name;
    this.autopilotPhase = 'climb';
    this.stuckTimer = 0;
    this.stuckLiftTimer = 0;
    this.stuckRefPos.copy(this.position);
    if (this.mode === 'playing') {
      if (!this.switches.ignition) this.switches.ignition = true;
      this.autoLanded = false;
      this.switches.autopilot = true;
    }
    this.audio.playChime(2);
    this.showBanner('info', `Route Set · ${dest.name}`, '3-stage corridor autopilot engaged');
    this.emitHud();
  }

  public setAutopilotSafeHouse(): void {
    if (!this.safeHouse) return;
    this.setAutopilotDestination({
      name: 'AEGIS SAFE-01',
      x: this.safeHouse.padCenter.x,
      y: this.safeHouse.roofY + 2,
      z: this.safeHouse.padCenter.z,
      isPad: true,
      source: 'preset',
    });
  }

  public setAutopilotNearestPad(): void {
    if (!this.city || this.city.landingPads.length === 0) return;
    let best = this.city.landingPads[0];
    let bestD = Infinity;
    for (const p of this.city.landingPads) {
      const d = Math.hypot(p.position.x - this.position.x, p.position.z - this.position.z);
      if (d < bestD && d > 18) {
        bestD = d;
        best = p;
      }
    }
    this.setAutopilotDestination({
      name: best.name || 'Nearest Sky Pad',
      x: best.position.x,
      y: best.position.y,
      z: best.position.z,
      isPad: true,
      source: 'preset',
    });
  }

  public setAutopilotMission(): void {
    if (this.missions && this.missions.getTargetWorldPos(_targetWorld)) {
      this.setAutopilotDestination({
        name: 'Active Mission',
        x: _targetWorld.x,
        y: _targetWorld.y,
        z: _targetWorld.z,
        source: 'mission',
      });
    } else {
      this.showBanner('info', 'No Active Mission', 'Start a courier, dash, or taxi mission first');
      this.emitHud();
    }
  }

  public clearAutopilot(): void {
    this.switches.autopilot = false;
    this.autopilotDest = null;
    this.autopilotLabel = '';
    this.autopilotPhase = 'idle';
    this.autopilotDestDist = 0;
    this.autopilotEtaSec = 0;
    this.stuckTimer = 0;
    this.stuckLiftTimer = 0;
    this.emitHud();
  }

  public setSummonVehicle(id: VehicleId): void {
    if (!this.save.ownedVehicles.includes(id)) return;
    this.summonVehicle = id;
    this.save.activeVehicle = id;
    this.persistCurrentSave();
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
    this.emitHud();
  }

  public summonCar(vehicleId?: VehicleId): void {
    if (this.mode !== 'onfoot') {
      this.showBanner('info', 'Summon Unavailable', 'Exit vehicle first to call your car from the sky');
      return;
    }
    if (this.summonStatus === 'inbound' || this.summonStatus === 'landing') {
      return;
    }
    if (this.summonCooldown > 0) {
      this.showBanner('info', 'Recall Cooling Down', `Ready in ${Math.ceil(this.summonCooldown)}s`);
      return;
    }
    this.cancelRemoteReturn();
    const targetVeh: VehicleId =
      vehicleId && this.save.ownedVehicles.includes(vehicleId) ? vehicleId : this.save.activeVehicle;
    this.summonVehicle = targetVeh;
    this.save.activeVehicle = targetVeh;

    // Block wrist summon while inside elevator shaft or under ground-floor lobby overhang
    if (this.safeHouse) {
      if (this.ridingElevator || this.safeHouse.isInsideElevatorShaft(this.position.x, this.position.z)) {
        this.showBanner('info', 'Exit to Open Sky', 'Step out of the elevator shaft before summoning your car');
        this.emitHud();
        return;
      }
      if (this.safeHouse.isUnderGroundLobby(this.position.x, this.position.y, this.position.z)) {
        this.showBanner('info', 'Exit to Open Sky', 'Walk south onto the open plaza to summon your car');
        this.emitHud();
        return;
      }
    }

    // Pick safe landing point ~8m in front/side of player, or route to AEGIS SAFE-01 terrace pad if indoors!
    const insidePenthouse =
      this.landedOnSafeHouse &&
      this.position.x >= 78 &&
      this.position.x <= 122 &&
      this.position.z >= 54 &&
      this.position.z <= 112;

    if (insidePenthouse && this.safeHouse) {
      this.summonDest.set(
        this.safeHouse.padCenter.x,
        this.safeHouse.roofY + 0.16,
        this.safeHouse.padCenter.z
      );
      this.showBanner('info', 'Routing to AEGIS SAFE-01 Pad', 'Step outside onto the terrace pad to board');
    } else {
      const lookDirX = -Math.sin(this.yaw + this.lookYaw);
      const lookDirZ = -Math.cos(this.yaw + this.lookYaw);
      let tx = THREE.MathUtils.clamp(this.position.x + lookDirX * 8.5, -800, 800);
      let tz = THREE.MathUtils.clamp(this.position.z + lookDirZ * 8.5, -800, 800);
      // If summoning right near the ground lobby overhang, nudge outward onto the open South Plaza!
      if (this.safeHouse && this.safeHouse.isUnderGroundLobby(tx, this.position.y, tz)) {
        tx = this.safeHouse.elevatorCenter.x;
        tz = 114.8;
      }
      const surf = this.sampleGroundSurface(tx, tz, this.position.y + 4);
      const minStreetY = this.position.y < 14 ? 0.28 : 0.16;
      const landY = Math.max(surf.y + 0.16, minStreetY);
      this.summonDest.set(tx, landY, tz);
      this.showBanner('info', 'Summoning Hovercar', 'Inbound from upper airspace — check watch chevron');
    }

    // Spawn incoming car from its ACTUAL real parked location (never artificially close!)
    if (this.summonMesh) {
      this.scene.remove(this.summonMesh);
      this.summonMesh = null;
    }
    if (this.parkedVehicleMesh) {
      this.parkedVehicleMesh.visible = false;
    }
    const mesh = buildExteriorVehicleMesh(targetVeh, this.getAccentHex());
    this.summonPos.copy(this.parkedPos);
    const initialDist = this.summonPos.distanceTo(this.summonDest);
    this.summonDist = initialDist;
    this.summonPhase = initialDist > 22 ? 'climb' : 'descend';
    mesh.position.copy(this.summonPos);
    mesh.rotation.y = this.landedYaw;
    this.scene.add(mesh);
    this.summonMesh = mesh;
    this.summonStatus = 'inbound';
    this.audio.playIgnitionOn();
    this.showBanner(
      'info',
      'Hovercar Dispatched',
      `En route from ${Math.round(initialDist)}m away — track on watch chevron`
    );
    this.emitHud();
  }

  public cancelSummon(): void {
    if (this.summonMesh) {
      this.summonMesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      this.scene.remove(this.summonMesh);
      this.summonMesh = null;
    }
    if (this.parkedVehicleMesh && this.mode === 'onfoot' && this.remoteReturnStatus !== 'returning') {
      this.parkedVehicleMesh.visible = true;
    }
    this.summonStatus = 'idle';
    this.summonPhase = 'climb';
    this.summonDist = 0;
    this.emitHud();
  }

  public buyCitySpotItem(item: CitySpotItem): void {
    if (this.save.credits < item.price) {
      this.showBanner('fail', 'Insufficient Credits', `Need ${item.price} CR`);
      this.emitHud();
      return;
    }
    this.save.credits -= item.price;
    if (item.effect === 'boost_full') {
      this.boostCharge = 1.0;
      this.thirst = Math.min(100, this.thirst + 34);
    } else if (item.effect === 'ammo_full') {
      this.ammo = this.maxAmmo;
    } else if (item.effect === 'sprint_buff') {
      this.sprintBuffSec = Math.max(this.sprintBuffSec, 90);
      this.boostCharge = Math.min(1.0, this.boostCharge + 0.35);
      this.hunger = Math.min(100, this.hunger + 36);
      this.thirst = Math.min(100, this.thirst + 18);
    } else if (item.effect === 'overdrive_boost') {
      this.boostCharge = 1.0;
      this.sprintBuffSec = Math.max(this.sprintBuffSec, 120);
      this.thirst = Math.min(100, this.thirst + 42);
    } else if (item.effect === 'heal_full') {
      this.boostCharge = 1.0;
      this.ammo = this.maxAmmo;
      this.summonCooldown = 0;
      this.sprintBuffSec = Math.max(this.sprintBuffSec, 120);
      this.hunger = 100;
      this.thirst = 100;
    } else if (item.effect === 'combo_bonus') {
      this.boostCharge = Math.min(1.0, this.boostCharge + 0.5);
      this.sprintBuffSec = Math.max(this.sprintBuffSec, 45);
      this.hunger = Math.min(100, this.hunger + 22);
      this.thirst = Math.min(100, this.thirst + 36);
    }
    this.persistCurrentSave();
    this.audio.playChime(2);
    this.showBanner('complete', item.name, `${item.effectLabel} applied`);
    this.emitHud();
  }

  public buyCitySpotItemToBag(item: CitySpotItem): void {
    if (this.save.credits < item.price) {
      this.showBanner('fail', 'Insufficient Credits', `Need ${item.price} CR`);
      this.emitHud();
      return;
    }
    const itemId = spotItemToItemId(item);
    const leftover = addItemToGrid(this.bagSlots, itemId, 1, false);
    if (leftover > 0) {
      this.showBanner('fail', 'Bag Full', 'Free up a slot in your bag (B) first');
      this.emitHud();
      return;
    }
    this.save.credits -= item.price;
    this.persistCurrentSave();
    this.audio.playChime(1);
    this.showBanner('complete', `Added to Bag`, `${item.name} stored in pack`);
    this.emitHud();
  }

  public bankDeposit(amount: number): void {
    const dep = Math.min(this.save.credits, Math.max(0, Math.floor(amount)));
    if (dep <= 0) return;
    this.save.credits -= dep;
    this.save.bankBalance = (this.save.bankBalance ?? 0) + dep;
    this.persistCurrentSave();
    this.audio.playChime(1);
    this.showBanner('info', 'Vault Deposit', `Deposited ${dep.toLocaleString()} CR into Aethel Vault`);
    this.emitHud();
  }

  public bankWithdraw(amount: number): void {
    const cur = this.save.bankBalance ?? 0;
    const wd = Math.min(cur, Math.max(0, Math.floor(amount)));
    if (wd <= 0) return;
    this.save.bankBalance = cur - wd;
    this.save.credits += wd;
    this.persistCurrentSave();
    this.audio.playChime(1);
    this.showBanner('info', 'Vault Withdrawal', `Withdrew ${wd.toLocaleString()} CR to wallet`);
    this.emitHud();
  }

  public claimBankInterest(): void {
    const accrued = Math.floor(this.save.bankInterestAccrued ?? 0);
    if (accrued <= 0) return;
    this.save.credits += accrued;
    this.save.bankInterestAccrued = 0;
    this.persistCurrentSave();
    this.audio.playChime(2);
    this.showBanner('complete', 'Interest Claimed', `+${accrued.toLocaleString()} CR yield transferred`, accrued);
    this.emitHud();
  }

  private buildWatchState(): HoloWatchState {
    const ws = this.watchStateCache;
    ws.open = Boolean(this.save.watchUnlocked && this.watchOpen);
    ws.onFoot = this.mode === 'onfoot';
    ws.clockLabel = formatGameClock(this.save.dayTime);
    ws.phaseLabel = getDayPhaseLabel(this.save.dayTime);
    ws.timeOfDay = this.save.timeOfDay;
    ws.weather = this.weather;
    ws.credits = this.save.credits;
    ws.streak = this.save.streak;
    const sc = this.missions?.getShardCounts();
    ws.shardsCollected = sc?.collected ?? 0;
    ws.shardsTotal = sc?.total ?? 12;
    ws.missionsCompleted = this.save.missionsCompleted;
    ws.altitudeM = Math.round(this.position.y);
    ws.speedKmh = Math.round(this.velocity.length() * 3.2);
    ws.equippedSuit = this.save.equippedSuit;
    ws.equippedWeapon = this.save.equippedWeapon;
    ws.hoverLockOn = this.switches.hoverLock;
    ws.stealthOn = this.switches.stealth;
    ws.windowsDownOn = this.switches.windowsDown;
    ws.muted = this.muted;
    ws.accent = this.save.accent;
    ws.ownedTechModules = this.save.ownedTechModules;
    ws.autopilotActive = this.switches.autopilot;
    ws.autopilotDestName = this.autopilotDest?.name ?? this.autopilotLabel;
    ws.autopilotPhase = this.autopilotPhase;
    ws.autopilotDist = Math.round(this.autopilotDestDist);
    ws.summonStatus = this.summonStatus;
    ws.summonDist = Math.round(this.summonDist);
    ws.summonVehicle = this.summonVehicle;
    ws.summonCooldown = Math.ceil(this.summonCooldown);
    ws.summonBearingDeg = this.summonBearingDeg;
    ws.ownedVehicles = this.save.ownedVehicles;
    ws.activeVehicle = this.save.activeVehicle;
    ws.remoteReturnStatus = this.remoteReturnStatus;
    ws.remoteReturnDist = Math.round(this.remoteReturnDist);
    ws.hotCredits = Math.floor(this.hotCredits);
    ws.heatLevel = Math.floor(this.heatLevel);
    ws.heatState = this.heatState;
    const comms = this.save.comms ?? createDefaultCommsSave();
    ws.commsMessages = comms.messages;
    ws.commsUnread = countUnreadMessages(comms.messages);
    ws.scan = this.pulseScan?.getSummary(performance.now());
    ws.droneActive = this.mode === 'drone';
    return ws;
  }

  public toggleHolster(): void {
    if (this.mode !== 'onfoot') return;
    this.audio.unlock();
    if (!this.save.equippedWeapon) {
      this.showBanner('info', 'Unarmed', 'Visit the Safe House Armory to equip a weapon');
      this.emitHud();
      return;
    }
    this.weaponEquipped = !this.weaponEquipped;
    this.audio.playSwitchClick(this.weaponEquipped);
    this.emitHud();
  }

  public setTouchSprint(sprinting: boolean): void {
    this.touchSprint = sprinting;
  }

  public reloadWeapon(): void {
    if (this.ammo >= this.maxAmmo) return;
    this.audio.unlock();
    this.ammo = this.maxAmmo;
    this.ammoRechargeTimer = 0;
    this.audio.playChime(1);
    this.showBanner('info', 'Energy Cell Recharged', `${this.maxAmmo}/${this.maxAmmo} ready`);
    this.emitHud();
  }

  public fireWeapon(): void {
    if (!this.combat || this.fireCooldown > 0) return;
    this.audio.unlock();

    // During PROLOGUE Wave 2, player leans out the passenger window shooting Tech Pirates!
    if (this.mode === 'playing' && this.prologuePhase === 'wave2' && this.prologue) {
      this.fireCooldown = 0.2;
      this.audio.playLaser(false);
      _pointerNdc.set(0, 0);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      const res = this.prologue.firePlayerShot(_raycaster.ray.origin, _raycaster.ray.direction);
      this.recoilKickPitch += 0.01;
      this.bumpShake = Math.max(this.bumpShake, res.killed ? 0.28 : 0.09);
      if (res.killed) {
        this.audio.playExplosion();
        const left = this.prologue.getAlivePirateCount();
        this.prologueDialogue = left > 0 ? `VEX: Good shot! ${left} left!` : 'VEX: All clear! Heading into SAFE-01!';
        if (left === 0) {
          this.completePrologue();
        }
      }
      this.emitHud();
      return;
    }

    if (this.mode === 'playing') {
      if (this.seat !== 'driver') {
        this.showBanner('info', 'Driver Seat Required', 'Move to the driver seat to fire cannons');
        return;
      }
      if (!this.switches.weaponsArmed) {
        this.showBanner('info', 'Weapons Offline', 'Flip overhead WPN switch to arm cannons');
        return;
      }
      this.fireCooldown = 0.16;
      this.cockpit?.triggerCannonFlash();
      this.audio.playLaser(true);

      // Center-screen aim direction (slightly converging onto locked target if present!)
      _pointerNdc.set(0, 0);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      const locked = this.combat.raycastTarget(_raycaster, 280);
      const aimPoint = locked
        ? locked.point
        : _targetWorld.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 180);

      for (const side of [-1, 1]) {
        const muzzle = _targetLocal.set(side * 0.94, -0.26, -1.65);
        this.shipRig.localToWorld(muzzle);
        const dir = _forward.subVectors(aimPoint, muzzle).normalize();
        this.combat.spawnBolt(muzzle, dir, true);
      }
      this.recoilKickPitch += 0.008;
      this.bumpShake = Math.max(this.bumpShake, 0.14);
      if (this.heatLevel < 1) {
        this.addHeat(1, 'Public weapons discharge');
      }
    } else if (this.mode === 'onfoot') {
      if (!this.weaponEquipped || !this.save.equippedWeapon || !this.viewModel) return;
      if (this.ammo <= 0) {
        this.audio.playSwitchClick(false);
        this.showBanner('info', 'Cell Depleted', 'Press [R] to recharge energy cell');
        return;
      }
      const wSpec = WEAPON_SPECS.find((w) => w.id === this.save.equippedWeapon) ?? WEAPON_SPECS[0];
      this.fireCooldown = wSpec.fireCooldown;
      this.ammo = Math.max(0, this.ammo - (wSpec.dualShot ? 2 : 1));
      this.ammoRechargeTimer = 2.2;
      this.viewModel.triggerFire();
      this.audio.playLaser(false);

      const lockRange = this.save.ownedTechModules.includes('enhancedRadar') ? 440 : 280;
      _pointerNdc.set(0, 0);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      const locked = this.combat.raycastTarget(_raycaster, lockRange);
      const aimPoint = locked
        ? locked.point
        : _targetWorld.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 150);

      const muzzle = this.viewModel.getMuzzleWorldPos(_targetLocal);
      if (wSpec.dualShot) {
        _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        for (const side of [-1, 1]) {
          const offsetMuzzle = muzzle.clone().addScaledVector(_right, side * 0.06);
          const dir = _forward.subVectors(aimPoint, offsetMuzzle).normalize();
          this.combat.spawnBolt(offsetMuzzle, dir, false);
        }
      } else {
        const dir = _forward.subVectors(aimPoint, muzzle).normalize();
        this.combat.spawnBolt(muzzle, dir, false);
      }
      this.recoilKickPitch += wSpec.dualShot ? 0.028 : 0.02;
      if (this.position.y < 140) {
        this.addHeat(1, 'Discharged weapon in public');
      }
      this.emitHud();
    }
  }

  public toggleTaxiDuty(): void {
    this.audio.unlock();
    this.taxiDuty = !this.taxiDuty;
    if (this.taxiDuty) {
      if (this.mode !== 'playing') this.launchFlight();
      this.missions?.startMission('taxi', this.position);
      this.audio.playChime(1);
      this.showBanner('info', 'Taxi Duty Active', 'Pick up glowing green rooftop fares');
    } else {
      this.missions?.cancelMission();
      this.showBanner('info', 'Taxi Duty Off', 'Returned to free roam');
    }
    this.emitHud();
  }

  public startMission(kind: MissionKind): void {
    this.audio.unlock();
    this.taxiDuty = kind === 'taxi';
    if (this.mode !== 'playing') this.launchFlight();
    this.missions?.startMission(kind, this.position);
    this.audio.playChime(0);
    this.emitHud();
  }

  public cancelMission(): void {
    this.taxiDuty = false;
    this.missions?.cancelMission();
    this.emitHud();
  }

  private getLandingHeightOffset(): number {
    return this.save.activeVehicle === 'viperx' ? 1.1 : 1.78;
  }

  /**
   * Downward surface sampler for Universal Landing ("Land Anywhere"):
   * checks AEGIS SAFE-01 terrace/pad, city rooftops & elevated sky-highways (via colliders + raycast),
   * and ground/park boulevard level.
   */
  private sampleGroundSurface(x: number, z: number, refY: number): { y: number; name: string; isSafeHouse: boolean } {
    const borderZ = this.prologue?.borderZ ?? 850;
    const isDesert = this.worldZone === 'desert' || z > borderZ;
    const isCorridor = !isDesert && this.prologuePhase !== 'inactive' && z > borderZ - 200;
    let bestY = isDesert ? 0.14 : 0;
    let bestName = isDesert
      ? Math.abs(x) <= 13.5
        ? 'Desert Highway'
        : 'Desert Sand'
      : isCorridor
        ? 'Border Corridor'
        : Math.abs(x) < 33 && Math.abs(z) < 310
          ? 'Central Park'
          : 'City Street';
    let bestIsSafeHouse = false;

    // 1. Check AEGIS SAFE-01 cantilevered pad / terrace / upper deck
    if (this.safeHouse) {
      const wb = this.safeHouse.walkBounds;
      if (x >= wb.minX - 3 && x <= wb.maxX + 1 && z >= wb.minZ - 2 && z <= wb.maxZ + 2) {
        const shY = this.safeHouse.roofY + 0.1;
        if (shY <= refY + 2.0 && shY >= bestY) {
          bestY = shY;
          bestName = 'AEGIS SAFE-01';
          bestIsSafeHouse = true;
        }
      }
    }

    // 1b. Check THE HANGAR CLUB interior lounge vs rooftop hangar deck
    if (this.hangarClub && x >= -102 && x <= -46 && z >= 48 && z <= 100) {
      if (refY >= this.hangarClub.roofY - 3.5) {
        bestY = this.hangarClub.roofY + 0.1;
        bestName = 'THE HANGAR CLUB';
        bestIsSafeHouse = false;
      } else {
        bestY = this.hangarClub.groundY;
        bestName = 'The Hangar Lounge';
        bestIsSafeHouse = false;
      }
    }

    // 2. Check all building rooftops, landing pads, bridges & curved highway decks
    if (this.city) {
      const cols = this.city.colliders;
      for (let i = 0; i < cols.length; i++) {
        const b = cols[i];
        if (b.maxY > refY + 2.0 || b.maxY < bestY) continue;
        if (b.obb) {
          const o = b.obb;
          const dx = x - o.cx;
          const dz = z - o.cz;
          const lx = dx * o.cos - dz * o.sin;
          const lz = dx * o.sin + dz * o.cos;
          if (Math.abs(lx) <= o.hx + 0.5 && Math.abs(lz) <= o.hz + 0.5) {
            bestY = b.maxY;
            bestName = 'Sky-Highway Deck';
            bestIsSafeHouse = false;
          }
        } else if (b.cx !== undefined && b.cz !== undefined && b.radius !== undefined) {
          const dSq = (x - b.cx) * (x - b.cx) + (z - b.cz) * (z - b.cz);
          if (dSq <= b.radius * b.radius) {
            bestY = b.maxY;
            bestName = 'Tower Rooftop';
            bestIsSafeHouse = false;
          }
        } else if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
          bestY = b.maxY;
          bestName = (b.minY ?? 0) > 4 ? 'Sky-Bridge Deck' : 'Skyscraper Rooftop';
          bestIsSafeHouse = false;
        }
      }

      // Check named public landing pads for cleaner UI labels
      for (const pad of this.city.landingPads) {
        const d = Math.hypot(x - pad.position.x, z - pad.position.z);
        if (d <= pad.radius && Math.abs(pad.position.y - bestY) < 2.2) {
          bestName = pad.name;
          bestIsSafeHouse = Boolean(pad.isSafeHouse);
          break;
        }
      }

      // 3. Downward raycast refinement against the city root geometry for exact deck height
      if (refY - bestY < 8.5) {
        this.downOrigin.set(x, refY + 1.2, z);
        this.downRaycaster.set(this.downOrigin, this.downDir);
        this.downRaycaster.far = 11;
        const hits = this.downRaycaster.intersectObject(this.city.root, true);
        for (let h = 0; h < hits.length; h++) {
          const hit = hits[h];
          const n = hit.face?.normal;
          if (!n || Math.abs(n.y) < 0.65) continue;
          if (hit.point.y <= refY + 0.8 && hit.point.y >= bestY - 0.8) {
            bestY = Math.max(bestY, hit.point.y);
            break;
          }
        }
      }
    }

    return { y: bestY, name: bestName, isSafeHouse: bestIsSafeHouse };
  }

  public exitToOnFoot(): void {
    this.audio.unlock();
    const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y);
    const onSafeHouse =
      this.safeHouse !== null &&
      surf.isSafeHouse &&
      Math.hypot(this.position.x - this.safeHouse.padCenter.x, this.position.z - this.safeHouse.padCenter.z) < 42;

    this.mode = 'onfoot';
    this.autoLanded = false;
    this.isSprinting = false;
    this.touchSprint = false;
    this.weaponEquipped = true;
    this.boardSettle = 1.0;
    this.boardDirection = 'exit';
    this.throttleSetting = 0;
    this.velocity.set(0, 0, 0);
    this.switches.autopilot = false;
    this.landedOnSafeHouse = onSafeHouse;
    this.landedSurfaceY = onSafeHouse && this.safeHouse ? this.safeHouse.roofY + 0.1 : surf.y;
    this.landedSurfaceName = onSafeHouse ? 'AEGIS SAFE-01' : surf.name;
    this.landedYaw = onSafeHouse ? Math.PI * 0.5 : this.yaw;

    if (onSafeHouse && this.safeHouse) {
      this.parkedPos.set(this.safeHouse.padCenter.x, this.safeHouse.roofY + 0.16, this.safeHouse.padCenter.z);
      this.position.set(this.safeHouse.padCenter.x + 7.4, this.safeHouse.roofY + 2.35, this.safeHouse.padCenter.z);
      this.yaw = -Math.PI * 0.5;
      this.showBanner('info', 'AEGIS SAFE-01 Terrace', 'Blaster ready · [H] holster · [Shift] sprint · explore the penthouse');
    } else {
      this.parkedPos.set(this.position.x, surf.y + 0.16, this.position.z);
      // Step out cleanly beside the larger scaled-up hovercar
      const sideX = Math.cos(this.yaw) * 5.2;
      const sideZ = -Math.sin(this.yaw) * 5.2;
      this.position.set(this.parkedPos.x + sideX, surf.y + 2.25, this.parkedPos.z + sideZ);
      this.showBanner('info', `On Foot · ${surf.name}`, 'Explore freely · return to your craft and press [E] to board');
    }

    this.rebuildParkedVehicle();
    if (this.parkedVehicleMesh) this.parkedVehicleMesh.rotation.y = this.landedYaw;
    this.syncVehicleVisibility();
    this.pitch = 0;
    this.roll = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.04;
    this.emitHud();
  }

  public boardVehicle(): void {
    this.audio.unlock();
    this.cancelRemoteReturn();
    this.mode = 'playing';
    this.seat = 'driver';
    this.seatShiftTimer = 1;
    this.isSprinting = false;
    this.touchSprint = false;
    this.boardSettle = 1.0;
    this.boardDirection = 'board';
    this.autoLanded = true;
    this.switches.ignition = false;
    this.headlight.intensity = 0;
    this.throttleSetting = 0;
    this.cockpit?.setVehicleView(this.save.activeVehicle);
    this.syncVehicleVisibility();
    this.position.set(this.parkedPos.x, this.parkedPos.y + this.getLandingHeightOffset(), this.parkedPos.z);
    this.hoverAltitude = this.position.y;
    this.velocity.set(0, 0, 0);
    this.yaw = this.landedYaw;
    this.pitch = 0;
    this.roll = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.11;
    this.audio.playChime(0);
    this.showBanner('info', 'Engine Standby', 'Press [I], overhead IGN, or START ENGINE to ignite');
    this.emitHud();
  }

  public callTaxi(): void {
    if (!this.safeHouse || !this.summonedTaxiMesh) return;
    this.audio.unlock();
    this.taxiSummoned = true;
    this.taxiArrived = false;
    this.taxiTargetPos.set(this.safeHouse.padCenter.x - 10, this.safeHouse.roofY + 1.2, this.safeHouse.padCenter.z + 10);
    this.taxiPos.set(this.safeHouse.padCenter.x - 120, this.safeHouse.roofY + 48, this.safeHouse.padCenter.z + 85);
    this.summonedTaxiMesh.visible = true;
    this.summonedTaxiMesh.position.copy(this.taxiPos);
    this.audio.playChime(3);
    this.showBanner('info', 'Aero-Taxi Inbound', 'Approaching Safe House pad');
    this.emitHud();
  }

  public startTaxiRide(destId: string): void {
    const dest = TAXI_DESTINATIONS.find((d) => d.id === destId) ?? TAXI_DESTINATIONS[0];
    this.audio.unlock();
    this.mode = 'taxiRide';
    this.taxiRideStart.copy(this.taxiPos.lengthSq() > 1 ? this.taxiPos : this.position);
    this.taxiRideDest.copy(dest.position);
    this.taxiRideProgress = 0;
    this.taxiDestinationLabel = dest.label;
    this.taxiSummoned = false;
    this.taxiArrived = false;
    if (this.summonedTaxiMesh) this.summonedTaxiMesh.visible = false;
    this.cockpit?.setVehicleView('taxi');
    this.syncVehicleVisibility();
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.audio.playChime(2);
    this.emitHud();
  }

  public skipTaxiRide(): void {
    if (this.mode !== 'taxiRide') return;
    this.finishTaxiRide();
  }

  private finishTaxiRide(): void {
    // Always drop the player ON FOOT while keeping their personal vehicle parked wherever they left it!
    const atSafeHouse = this.safeHouse && this.taxiRideDest.distanceTo(this.safeHouse.padCenter) < 20;
    this.mode = 'onfoot';
    this.autoLanded = false;
    this.isSprinting = false;
    this.touchSprint = false;
    this.throttleSetting = 0;
    this.switches.autopilot = false;
    this.velocity.set(0, 0, 0);
    this.onFootVy = 0;
    this.pitch = 0;
    this.roll = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.04;

    if (atSafeHouse && this.safeHouse) {
      this.landedOnSafeHouse = true;
      this.landedSurfaceY = this.safeHouse.roofY + 0.1;
      this.landedSurfaceName = 'AEGIS SAFE-01';
      this.position.set(this.safeHouse.padCenter.x + 7.4, this.safeHouse.roofY + 2.35, this.safeHouse.padCenter.z);
      this.yaw = -Math.PI * 0.5;
    } else {
      const surf = this.sampleGroundSurface(this.taxiRideDest.x, this.taxiRideDest.z, this.taxiRideDest.y + 8);
      const dropY = Math.max(0.28, surf.y);
      this.landedOnSafeHouse = false;
      this.landedSurfaceY = dropY;
      this.landedSurfaceName = this.taxiDestinationLabel;
      this.position.set(this.taxiRideDest.x, dropY + 2.25, this.taxiRideDest.z);
    }

    this.fallStartY = this.position.y;
    // Restore active cockpit preset for later boarding, keep parked vehicle mesh untouched!
    this.cockpit?.setVehicleView(this.save.activeVehicle);
    this.syncVehicleVisibility();
    this.audio.playChime(4);
    this.showBanner('info', `Arrived · ${this.taxiDestinationLabel}`, 'Dropped off on foot · your car stayed parked');
    this.emitHud();
  }

  // ------------------------------------------------------------------
  // Retro JET-RENT Jetpack Controls
  // ------------------------------------------------------------------
  public rentJetpack(): void {
    if (this.mode !== 'onfoot') return;
    this.audio.unlock();
    const cost = this.nearJetpackStall?.costCr ?? 50;
    const isFreeTest = this.save.credits < cost;
    if (!isFreeTest) {
      this.save.credits -= cost;
      this.persistCurrentSave();
    }
    this.jetpackActive = true;
    this.jetpackFuel = 100;
    this.onFootVy = 0;
    this.fallStartY = this.position.y;
    this.audio.playJetpackBurst();
    this.showBanner(
      'complete',
      isFreeTest ? 'JET-RENT Test Pack' : 'JET-RENT Equipped',
      'Hold [SPACE] or THRUST to fly · watch your fuel!',
      isFreeTest ? 0 : -cost
    );
    this.emitHud();
  }

  public dropJetpack(): void {
    if (!this.jetpackActive) return;
    this.jetpackActive = false;
    this.jetpackFuel = 0;
    this.jetpackThrusting = false;
    this.touchJetpackThrust = false;
    this.audio.playSwitchClick(false);
    this.showBanner('info', 'Jetpack Returned', 'Pack detached safely');
    this.emitHud();
  }

  public setTouchJetpackThrust(down: boolean): void {
    this.touchJetpackThrust = down;
  }

  // ------------------------------------------------------------------
  // Wrist-Watch COMMS (Messages, Contacts & Hands-Free Calls)
  // ------------------------------------------------------------------
  private ensureComms(): CommsSaveData {
    if (!this.save.comms) this.save.comms = createDefaultCommsSave();
    return this.save.comms;
  }

  public pushCommsMessage(
    contactId: CommsContactId,
    text: string,
    kind: CommsMessage['kind'] = 'update',
    bonusCr?: number
  ): void {
    const comms = this.ensureComms();
    const contact = getContactById(contactId);
    const msg: CommsMessage = {
      id: `m-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      contactId,
      sender: contact.name,
      clock: formatGameClock(this.save.dayTime),
      text,
      read: false,
      kind,
      bonusCr,
    };
    comms.messages.unshift(msg);
    if (comms.messages.length > 30) comms.messages.length = 30;
    this.persistCurrentSave();
  }

  public markCommsRead(contactId?: CommsContactId): void {
    const comms = this.ensureComms();
    let changed = false;
    for (const m of comms.messages) {
      if (!m.read && (!contactId || m.contactId === contactId)) {
        m.read = true;
        changed = true;
      }
    }
    if (changed) this.persistCurrentSave();
    this.emitHud();
  }

  public callContact(contactId: CommsContactId): void {
    this.audio.unlock();
    const contact = getContactById(contactId);
    const missionActive = this.missions ? this.missions.getHudState(this.position, _forward).active : false;
    const isPendingBlackjackBonus =
      contactId === 'blackjack' && this.incomingCall && this.incomingCall.contactId === 'blackjack';

    const script = isPendingBlackjackBonus && this.incomingCall
      ? { lines: this.incomingCall.lines, canRequestContract: true }
      : buildCallLinesForContact(contactId, {
          hotCredits: Math.floor(this.hotCredits),
          heatLevel: Math.floor(this.heatLevel),
          safeHouseCompromised: this.safeHouseCompromised,
          missionActive,
          minedBalance: this.deskPc.getSnapshot().pcMinedBalance,
        });

    const bonusHotCr = isPendingBlackjackBonus && this.incomingCall ? this.incomingCall.bonusHotCr : 0;
    const bonusCleanCr = isPendingBlackjackBonus && this.incomingCall ? this.incomingCall.bonusCleanCr : 0;
    this.incomingCall = null;

    if (bonusHotCr > 0) this.hotCredits += bonusHotCr;
    if (bonusCleanCr > 0) this.save.credits += bonusCleanCr;
    if (bonusHotCr > 0 || bonusCleanCr > 0) this.persistCurrentSave();

    this.activeCall = {
      contactId,
      name: contact.name,
      role: contact.role,
      accent: contact.accent,
      lines: script.lines,
      lineIndex: 0,
      lineTimer: 0,
      bonusHotCr,
      bonusCleanCr,
      bonusClaimed: bonusHotCr > 0 || bonusCleanCr > 0,
      canRequestContract: script.canRequestContract,
    };
    const comms = this.ensureComms();
    comms.lastCalledAt[contactId] = formatGameClock(this.save.dayTime);
    this.watchOpen = false;
    this.draggingHolo = false;
    this.audio.playChime(2);
    this.persistCurrentSave();
    this.emitHud();
  }

  public answerIncomingCall(): void {
    if (!this.incomingCall) return;
    this.callContact(this.incomingCall.contactId);
  }

  public ignoreIncomingCall(): void {
    this.incomingCall = null;
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  public endActiveCall(): void {
    this.activeCall = null;
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  public requestNextContractFromCall(): void {
    this.activeCall = null;
    const pool: BlackjackJobId[] = ['tech_heist', 'car_boost', 'bike_snatch', 'drone_hijack'];
    this.startBlackjackJob(pool[this.save.missionsCompleted % pool.length]);
    this.emitHud();
  }

  // ------------------------------------------------------------------
  // THE HANGAR CLUB Elevator & Blackjack Theft Contracts
  // ------------------------------------------------------------------
  public rideClubElevator(): void {
    if (!this.hangarClub || !this.nearClubElevator || this.mode !== 'onfoot') return;
    this.audio.unlock();
    if (this.nearClubElevator === 'ground') {
      const rp = this.hangarClub.elevatorRoofPos;
      this.position.set(rp.x + 2.5, rp.y + 2.25, rp.z);
      this.landedSurfaceY = rp.y;
      this.showBanner('info', 'Rooftop Hangar Bay', 'Wide landing deck · fly straight in or step out');
    } else {
      const gp = this.hangarClub.elevatorGroundPos;
      this.position.set(gp.x + 3.0, gp.y + 2.25, gp.z);
      this.landedSurfaceY = gp.y;
      this.showBanner('info', 'The Hangar Club Lounge', 'Find Blackjack at the north VIP booth');
    }
    this.fallStartY = this.position.y;
    this.onFootVy = 0;
    this.audio.playChime(2);
    this.emitHud();
  }

  private clearClubJobMesh(): void {
    if (this.activeClubJob?.targetMesh) {
      this.scene.remove(this.activeClubJob.targetMesh);
      this.activeClubJob.targetMesh = null;
    }
  }

  public startBlackjackJob(jobId: BlackjackJobId): void {
    const spec = BLACKJACK_JOBS.find((j) => j.id === jobId) ?? BLACKJACK_JOBS[0];
    this.clearClubJobMesh();
    this.audio.unlock();

    // Pick clean, dramatic, accessible world coordinates for each contract type
    const targetPos =
      jobId === 'tech_heist'
        ? new THREE.Vector3(16, 1.4, -272) // Downtown Spire plaza
        : jobId === 'car_boost'
          ? new THREE.Vector3(148, 1.4, -148) // North-East avenue lot
          : jobId === 'bike_snatch'
            ? new THREE.Vector3(-148, 1.4, -148) // North-West avenue lot
            : new THREE.Vector3(0, 48, -148); // Mid-sky cargo drone lane

    // Build visible 3D target prop + beacon ring
    const g = new THREE.Group();
    const colHex = new THREE.Color(spec.accent).getHex();
    const beacon = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 28),
      new THREE.MeshBasicMaterial({ color: colHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false })
    );
    beacon.rotation.x = -Math.PI * 0.5;
    beacon.position.y = jobId === 'drone_hijack' ? -1.4 : -0.8;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 65, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false })
    );
    beam.position.y = 32;
    g.add(beacon, beam);

    if (jobId === 'car_boost' || jobId === 'bike_snatch') {
      const targetVeh = buildExteriorVehicleMesh(jobId === 'bike_snatch' ? 'viperx' : 'phantomgt', colHex);
      g.add(targetVeh);

      // Secured Restricted Compound: perimeter concrete pad, 4 strobe bollards & laser fence beams
      const padMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.78, metalness: 0.2 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.75 });
      const laserMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      });
      const capMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.16, 11.6), padMat);
      pad.position.y = -0.92;
      g.add(pad);

      const corners: [number, number][] = [
        [-5.4, -5.4],
        [5.4, -5.4],
        [5.4, 5.4],
        [-5.4, 5.4],
      ];
      corners.forEach(([cx, cz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.3, 10), postMat);
        post.position.set(cx, 0.25, cz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), capMat);
        cap.position.set(cx, 1.48, cz);
        g.add(post, cap);
      });
      for (const railY of [0.1, 0.85]) {
        const beamN = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.055, 0.055), laserMat);
        beamN.position.set(0, railY, -5.4);
        const beamS = beamN.clone();
        beamS.position.z = 5.4;
        const beamW = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 10.8), laserMat);
        beamW.position.set(-5.4, railY, 0);
        const beamE = beamW.clone();
        beamE.position.x = 5.4;
        g.add(beamN, beamS, beamW, beamE);
      }
    } else if (jobId === 'drone_hijack') {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.25 })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.14, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false })
      );
      ring.rotation.x = Math.PI * 0.5;
      g.add(core, ring);
    } else {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.0, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: colHex, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.3 })
      );
      g.add(crate);
    }
    g.position.copy(targetPos);
    this.scene.add(g);

    this.activeClubJob = {
      id: spec.id,
      title: spec.title,
      phase: 'pickup',
      targetPos,
      rewardHotCr: spec.rewardHotCr,
      heatSpike: spec.heatSpike,
      targetMesh: g,
    };
    this.pushCommsMessage('blackjack', `${spec.title} live. ${spec.subtitle}.`, 'brief');
    this.audio.playChime(3);
    this.showBanner('info', `Contract: ${spec.title}`, 'Follow the glowing city beacon to recover the target');
    this.emitHud();
  }

  public cancelClubJob(): void {
    this.clearClubJobMesh();
    this.activeClubJob = null;
    if (this.clubBoostActiveVehicle) {
      this.clubBoostActiveVehicle = null;
      this.cockpit?.setVehicleView(this.save.activeVehicle);
    }
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  // ------------------------------------------------------------------
  // PROLOGUE: HOT CARGO (Rendezvous -> Border Bribe -> 2-Wave Ambush -> Spectre V1)
  // ------------------------------------------------------------------
  private setWorldZone(zone: 'desert' | 'city'): void {
    this.worldZone = zone;
    const showCity = zone === 'city';
    if (this.city) this.city.root.visible = showCity;
    if (this.safeHouse) this.safeHouse.group.visible = showCity;
    if (this.hangarClub) this.hangarClub.group.visible = showCity;
    if (this.jetpacks) this.jetpacks.group.visible = showCity;
  }

  public startPrologue(): void {
    if (!this.prologue) return;
    this.audio.unlock();
    this.prologuePhase = 'rendezvous_walk';
    this.prologueScanTimer = 0;
    this.borderScanStep = 0;
    this.desertCommsStep = 0;
    this.lastProloguePrompt = '';
    this.prologueDialogue = 'VEX (COMMS): Meet me at the beacon on the desert highway. Don’t draw attention.';
    this.setWorldZone('desert');
    this.drivingPrologueCar = false;
    this.wakeUpActive = false;
    this.wakeUpTimer = 0;
    this.pendingRest = false;
    this.sleepFade = 0;
    this.pcFocused = false;
    this.autoLanded = false;
    this.landedOnSafeHouse = false;
    this.landedSurfaceY = 0.28;
    this.landedSurfaceName = 'Desert Highway';
    this.onFootVy = 0;
    this.fallStartY = 2.53;
    this.jetpackActive = false;
    this.jetpackThrusting = false;
    this.isSprinting = false;
    this.touchSprint = false;
    this.weaponEquipped = false;
    this.boardSettle = 0;
    this.seatShiftTimer = 1;
    this.recenterActive = false;
    this.roofFocused = false;
    this.throttleSetting = 0;
    this.touch.throttle = 0;
    this.touch.steer = 0;
    this.touch.vertical = 0;
    this.touch.boost = false;
    this.nearParkedVehicle = false;
    this.nearTerminal = false;
    this.nearWardrobe = false;
    this.nearBed = false;
    this.nearFridge = false;
    this.nearToilet = false;
    this.nearBath = false;
    this.nearWatchPickup = false;
    this.nearElevator = false;
    this.nearHijackCar = false;
    this.nearSpot = null;
    this.nearBlackjack = false;
    this.nearClubElevator = null;
    this.nearJetpackStall = null;
    this.mode = 'onfoot';
    this.seat = 'driver';
    this.watchOpen = false;
    this.vexWatchNoteOpen = false;
    this.cockpit?.setWatchVisible(Boolean(this.save.watchUnlocked));
    this.viewModel?.setWatchVisible(Boolean(this.save.watchUnlocked));
    this.switches.autopilot = false;
    this.switches.stealth = false;
    this.switches.scanner = false;
    this.switches.hoverLock = false;
    this.switches.ignition = true;
    this.switches.windowsDown = true;
    this.prologue.setActiveVisible(true);
    this.prologue.setCrateStowed(false);
    this.prologue.setScanState('idle');
    this.prologue.clearPirates();
    // Spawn on foot far down the desert highway facing straight north (-Z) toward the beacon & Border Gate 04 (z=850)
    this.position.copy(this.prologue.playerSpawnPos);
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.01;
    this.velocity.set(0, 0, 0);
    this.applyDynamicAtmosphere(0);
    this.syncVehicleVisibility();
    this.showBanner('info', 'PROLOGUE: HOT CARGO', 'Walk to the glowing rendezvous beacon ahead');
    this.emitHud();
  }

  public interactPrologue(): void {
    if (!this.prologue) return;
    this.audio.unlock();
    if (this.prologuePhase === 'rendezvous_crate') {
      const distCrate = Math.hypot(
        this.position.x - this.prologue.cratePos.x,
        this.position.z - this.prologue.cratePos.z
      );
      if (distCrate > 5.4 || this.prologue.isCrateStowAnimating()) return;
      this.prologue.startCrateStow();
      this.prologuePhase = 'rendezvous_board';
      this.prologueDialogue = 'VEX: Tech’s stowed! Hop in the passenger seat—I’ll drive us through Border Gate 04.';
      this.audio.playSwitchClick(true);
      this.showBanner('info', 'Illegal Tech Stowed', 'Board passenger seat [E] — VEX is driving');
      this.emitHud();
    } else if (this.prologuePhase === 'rendezvous_board') {
      const distCar = Math.hypot(
        this.position.x - this.prologue.carPos.x,
        this.position.z - this.prologue.carPos.z
      );
      if (distCar > 6.8) return;
      this.prologuePhase = 'border_drive';
      this.drivingPrologueCar = true;
      this.mode = 'playing';
      // Board as PASSENGER while VEX chauffeurs PROLOGUE_CAR straight to the border scanner arch!
      this.seat = 'passenger';
      this.cameraMode = 'cockpit';
      this.position.set(0, 1.32, this.prologue.rendezvousPos.z);
      this.yaw = 0;
      this.pitch = 0;
      this.roll = 0;
      this.lookYaw = 0;
      this.lookPitch = -0.04;
      this.velocity.set(0, 0, 0);
      this.switches.ignition = true;
      this.switches.autopilot = false;
      this.switches.stealth = false;
      this.switches.scanner = false;
      this.switches.hoverLock = false;
      this.prologueDialogue = 'VEX: Sit tight. Taking us up to the Border Gate 04 scanner arch.';
      this.cockpit?.setVehicleView('prologue');
      this.rebuildParkedVehicle();
      this.syncVehicleVisibility();
      this.audio.playIgnitionOn();
      this.autoLanded = false;
      this.showBanner('info', 'Approaching Border Gate 04', 'VEX is driving — hold for security scan');
      this.emitHud();
    } else if (this.prologuePhase === 'border_bribe_take') {
      this.prologuePhase = 'border_bribe_hand';
      this.prologueDialogue = 'VEX: Hidden bribe chip is tucked under the ID. Hand the stack to the officer.';
      this.audio.playSwitchClick(true);
      this.emitHud();
    } else if (this.prologuePhase === 'border_bribe_hand') {
      this.prologue.setScanState('cleared');
      this.prologuePhase = 'wave1';
      // Switch player into the driver seat for Wave 1 escape while VEX shoots!
      this.seat = 'driver';
      this.prologue.spawnWave(1, this.position);
      this.prologueDialogue = 'VEX: Gate is rising! Take the wheel—Tech Pirates ahead, I’ll shoot!';
      this.audio.playIgnitionOn();
      this.audio.playChime(3);
      this.showBanner('fail', 'GATE OPENING · AMBUSH', 'Drive under the blast gate (W) while VEX shoots!');
      this.emitHud();
    }
  }

  public skipPrologue(): void {
    // Prologue mission is mandatory and cannot be skipped.
    if (this.prologuePhase === 'inactive') return;
    this.showBanner('info', 'PROLOGUE REQUIRED', 'Complete HOT CARGO to unlock the city & Spectre V1');
    this.emitHud();
  }

  private completePrologue(skipped = false): void {
    this.prologuePhase = 'inactive';
    this.drivingPrologueCar = false;
    this.prologueDialogue = '';
    this.prologue?.clearPirates();
    this.prologue?.setActiveVisible(false);
    this.setWorldZone('city');
    this.save.prologueComplete = true;
    this.save.activeVehicle = this.save.spectreUnlocked ? this.save.activeVehicle : 'viperx';
    if (!this.save.ownedVehicles.includes('viperx')) this.save.ownedVehicles.unshift('viperx');
    this.cockpit?.setVehicleView(this.save.activeVehicle);
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
    this.switches.autopilot = false;
    this.switches.hoverLock = true;
    this.switches.windowsDown = false;
    this.seat = 'driver';
    this.pushCommsMessage(
      'blackjack',
      `VEX says you handled the border run. Keys to the AV-4 Hoverbike are on SAFE-01. Complete ${BLACKJACK_SPECTRE_GOAL} contracts for me at The Hangar Club and the Spectre V1 car is yours.`,
      'brief'
    );
    this.persistCurrentSave();
    this.startWakeUp(true);
    this.audio.playMissionComplete();
    this.showBanner(
      'complete',
      skipped ? 'Prologue Skipped' : 'AEGIS SAFE-01 REACHED',
      `Grab Vex’s holo-watch on the coffee table · AV-4 Hoverbike on pad`
    );
    this.emitHud();
  }

  private getUnlockedDronePayloads(): DronePayloadId[] {
    const base = this.save.unlockedDronePayloads ?? ['recon'];
    return Array.from(new Set(['recon', ...base])) as DronePayloadId[];
  }

  private collectScanTargets(): ScanTarget[] {
    const out: ScanTarget[] = [];
    if (this.hangarClub) out.push(...this.hangarClub.getScanTargets());
    if (this.safeHouse) {
      for (const n of this.safeHouse.getLobbyNpcPositions()) {
        out.push({
          id: n.id,
          kind: n.role === 'security' ? 'enemy' : 'civ',
          position: n.pos,
          label: n.role.toUpperCase(),
        });
      }
    }
    if (this.interceptors) {
      this.interceptors.units.forEach((u, idx) => {
        if (u.active) {
          out.push({ id: `interceptor_${idx}`, kind: 'enemy', position: u.pos.clone(), label: 'INTERCEPTOR' });
        }
      });
    }
    if (this.missions) {
      this.missions.getRemainingShardPositions().forEach((sp, idx) => {
        out.push({ id: `shard_${idx}`, kind: 'loot', position: sp.clone(), label: 'SHARD' });
      });
      if (this.missions.getTargetWorldPos(_targetWorld)) {
        out.push({ id: 'mission_target', kind: 'loot', position: _targetWorld.clone(), label: 'OBJECTIVE' });
      }
    }
    if (this.activeClubJob) {
      out.push({
        id: 'club_job_target',
        kind: 'loot',
        position: this.activeClubJob.targetPos.clone(),
        label: this.activeClubJob.title,
      });
    }
    return out;
  }

  public runPulseScan(origin: THREE.Vector3, radius: number, source: ScanSource): ScanSummary {
    const now = performance.now();
    if (!this.pulseScan) {
      return {
        active: false,
        source,
        radius,
        counts: { enemies: 0, civs: 0, cameras: 0, loot: 0 },
        remainingSec: 0,
        cooldownSec: 0,
      };
    }
    const boostedRadius = radius + (this.hasVehicleAttachment('aesaRadar') ? 120 : 0);
    const candidates = this.collectScanTargets();
    const fired = this.pulseScan.triggerScan(origin, boostedRadius, source, candidates, now);
    if (fired && source === 'vehicle') {
      this.missions?.triggerSonarPulse(origin);
    }
    this.emitHud();
    return this.pulseScan.getSummary(now);
  }

  // ------------------------------------------------------------------
  // Deployable FPV Mini-Drone (mode === 'drone') — On Foot OR Car Window!
  // ------------------------------------------------------------------
  public hasOwnedDrone(): boolean {
    return this.save.ownedTechModules.includes('fpvDrone');
  }

  public deployMiniDrone(): void {
    if (!this.miniDrone || this.mode === 'drone' || this.mode === 'title' || this.mode === 'taxiRide') return;
    if (!this.hasOwnedDrone()) {
      this.audio.playSwitchClick(false);
      this.showBanner('info', 'Drone Not Owned', 'Buy FPV Mini-Drone in Wardrobe → TECH (450 CR)');
      this.emitHud();
      return;
    }
    this.audio.unlock();
    const fromCar = this.mode === 'playing';
    if (fromCar && !this.switches.windowsDown && this.save.activeVehicle !== 'viperx') {
      this.switches.windowsDown = true;
    }
    this.dronePrevMode = fromCar ? 'playing' : 'onfoot';
    this.droneAnchorPos.copy(this.position);
    this.droneAnchorYaw = this.yaw;

    // If launching from a car, spawn neatly right outside the driver's open window
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const left = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const spawnPos = fromCar
      ? this.position.clone().addScaledVector(left, 2.3).addScaledVector(fwd, 0.8).add(new THREE.Vector3(0, 0.4, 0))
      : this.position.clone().addScaledVector(fwd, 1.4).add(new THREE.Vector3(0, 0.2, 0));

    this.miniDrone.spawnAt(spawnPos, this.yaw);
    if (!this.getUnlockedDronePayloads().includes(this.miniDrone.payload)) {
      this.miniDrone.setPayload('recon');
    }
    this.mode = 'drone';
    this.watchOpen = false;
    this.draggingHolo = false;
    this.syncVehicleVisibility();
    this.audio.playChime(3);
    this.showBanner(
      'info',
      fromCar ? 'Window Drone Launched' : 'Mini-Drone Deployed',
      '[X/V] Return · [1-4] Tool · [T] Thermal · [F] Use'
    );
    this.emitHud();
  }

  public recallMiniDrone(): void {
    if (!this.miniDrone || this.mode !== 'drone') return;
    this.miniDrone.hide();
    this.mode = this.dronePrevMode;
    this.position.copy(this.droneAnchorPos);
    this.yaw = this.droneAnchorYaw;
    this.pitch = 0;
    this.roll = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.syncVehicleVisibility();
    this.audio.playSwitchClick(false);
    this.showBanner('info', 'Drone Recalled', 'Optical feed closed');
    this.emitHud();
  }

  public setDronePayload(p: DronePayloadId): void {
    if (!this.miniDrone) return;
    const unlocked = this.getUnlockedDronePayloads();
    if (!unlocked.includes(p)) {
      const hint =
        p === 'drill'
          ? 'Complete TECH HEIST for Blackjack'
          : p === 'dart'
            ? 'Complete HOT CAR BOOST for Blackjack'
            : 'Complete BIKE SNATCH for Blackjack';
      this.miniDrone.statusHint = `LOCKED · ${hint.toUpperCase()}`;
      this.audio.playSwitchClick(false);
      this.showBanner('info', 'Module Locked', hint);
      this.emitHud();
      return;
    }
    this.miniDrone.setPayload(p);
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public toggleDroneThermal(): void {
    this.miniDrone?.toggleThermal();
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public triggerDroneAction(): void {
    if (!this.miniDrone || this.mode !== 'drone') return;
    const d = this.miniDrone;
    if (d.payload === 'recon') {
      const sc = this.runPulseScan(d.position, 65, 'drone');
      d.taggedCount = sc.counts.enemies + sc.counts.civs + sc.counts.cameras + sc.counts.loot;
      d.statusHint = `SILENT SCAN · E:${sc.counts.enemies} C:${sc.counts.civs} CAM:${sc.counts.cameras} L:${sc.counts.loot}`;
      this.audio.playChime(4);
    } else if (d.payload === 'smoke') {
      d.spawnSmokeCloud(d.position.clone());
      const knocked = this.hangarClub?.incapacitateGuardNear(d.position, 10.5, 25) ?? false;
      const watched = this.hangarClub?.isAnyCameraWatching(d.position, 18) ?? false;
      if (watched) {
        this.addHeat(1, 'Knockout gas spotted on security camera');
      }
      d.statusHint = knocked ? 'GAS CLOUD · TARGET DOWN!' : 'KNOCKOUT GAS DEPLOYED';
      this.audio.playCloudWhoosh();
    } else if (d.payload === 'dart') {
      const camOff = this.hangarClub?.disableCameraNear(d.position, 18, 28) ?? false;
      const guardDown = this.hangarClub?.incapacitateGuardNear(d.position, 14, 20) ?? false;
      d.statusHint = camOff
        ? 'CAMERA DISABLED (28s)'
        : guardDown
          ? 'GUARD STUNNED'
          : 'STUN DART FIRED';
      this.audio.playLaser(false);
      if (this.activeClubJob && this.activeClubJob.id === 'drone_hijack' && this.activeClubJob.phase === 'pickup') {
        if (d.position.distanceTo(this.activeClubJob.targetPos) < 26) {
          this.advanceClubJobToDeliver();
        }
      }
    } else if (d.payload === 'drill') {
      d.spawnDrillSpark(d.position.clone().add(new THREE.Vector3(-Math.sin(d.yaw) * 0.5, 0, -Math.cos(d.yaw) * 0.5)));
      if (this.hangarClub && d.position.distanceTo(this.hangarClub.ventPos) < 5.5 && !this.clubVentBreached) {
        d.drillProgress = Math.min(1, d.drillProgress + 0.36);
        d.statusHint = `DRILLING VENT ${Math.round(d.drillProgress * 100)}%`;
        const watched = this.hangarClub.isAnyCameraWatching(d.position, 22);
        if (watched && d.drillProgress >= 0.72) {
          this.addHeat(1, 'Vent breach detected by club camera');
        }
        if (d.drillProgress >= 1) {
          this.clubVentBreached = true;
          d.statusHint = 'VENT BREACHED — FLY INSIDE!';
          this.audio.playMissionComplete();
          this.showBanner('complete', 'Club Vent Breached', 'East vent shaft open for mini-drone infiltration');
        }
      } else {
        d.statusHint = 'NO LOCKED GRATE IN RANGE';
      }
      this.audio.playBump();
    }
    this.emitHud();
  }

  public setTouchDroneUp(down: boolean): void {
    this.touchDroneUp = down;
  }

  public setTouchDroneDown(down: boolean): void {
    this.touchDroneDown = down;
  }

  private advanceClubJobToDeliver(): void {
    if (!this.activeClubJob) return;
    this.activeClubJob.phase = 'deliver';
    this.clearClubJobMesh();
    const isVeh = this.activeClubJob.id === 'car_boost' || this.activeClubJob.id === 'bike_snatch';
    const dest = isVeh
      ? (this.hangarClub?.padCenter.clone() ?? new THREE.Vector3(-68, 26.2, 74))
      : (this.hangarClub?.blackjackPos.clone() ?? new THREE.Vector3(-74, 0.28, 55.5));
    this.activeClubJob.targetPos.copy(dest);
    this.addHeat(this.activeClubJob.heatSpike, `${this.activeClubJob.title} triggered alert`);
    this.audio.playChime(4);
    this.showBanner(
      'info',
      `${this.activeClubJob.title}: ESCAPE!`,
      isVeh ? 'Deliver to THE HANGAR CLUB rooftop bay' : 'Return to BLACKJACK inside The Hangar Club'
    );
    this.emitHud();
  }

  public buyOrSelectVehicle(id: VehicleId): void {
    const spec = VEHICLE_SPECS.find((v) => v.id === id);
    if (!spec) return;
    if (id === 'spectre' && !this.save.spectreUnlocked && !this.save.ownedVehicles.includes('spectre')) {
      const done = this.save.blackjackMissionsCompleted ?? 0;
      this.showBanner(
        'info',
        'Spectre V1 Locked',
        `Complete ${done}/${BLACKJACK_SPECTRE_GOAL} Blackjack contracts at The Hangar Club`
      );
      this.emitHud();
      return;
    }
    if (!this.save.ownedVehicles.includes(id)) {
      if (this.save.credits < spec.cost) return;
      this.save.credits -= spec.cost;
      this.save.ownedVehicles.push(id);
      this.audio.playMissionComplete();
      this.showBanner('complete', `Unlocked ${spec.name}`, 'Ready on your Safe House landing pad', 0);
    } else {
      this.audio.playChime(1);
    }
    this.save.activeVehicle = id;
    this.persistCurrentSave();
    this.cockpit?.setVehicleView(this.mode === 'taxiRide' ? 'taxi' : id);
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
    this.emitHud();
  }

  private getVehicleCustom(): VehicleCustomConfig {
    if (!this.save.vehicleCustom) {
      this.save.vehicleCustom = {
        paint: DEFAULT_VEHICLE_CUSTOM.paint,
        glow: DEFAULT_VEHICLE_CUSTOM.glow,
        unlockedAttachments: [],
        equippedAttachments: [],
      };
    }
    return this.save.vehicleCustom;
  }

  public hasVehicleAttachment(id: VehicleAttachmentId): boolean {
    return this.save.vehicleCustom?.equippedAttachments?.includes(id) ?? false;
  }

  public openModBay(): void {
    if (this.prologuePhase !== 'inactive' || this.mode === 'title' || this.mode === 'drone') return;
    this.audio.unlock();
    this.modBayOpen = true;
    this.modBayDragging = false;
    this.modBayLastDragAt = performance.now();
    this.modBayYaw = 0.72;
    this.modBayPitch = 0.22;
    this.modBayDist = this.save.activeVehicle === 'viperx' ? 5.6 : 7.4;
    this.watchOpen = false;
    this.pcFocused = false;
    this.keys.clear();
    this.touch.throttle = 0;
    this.touch.steer = 0;
    this.touch.vertical = 0;
    this.touch.boost = false;
    this.rebuildParkedVehicle();
    this.syncVehicleVisibility();
    this.audio.playChime(2);
    this.emitHud();
  }

  public closeModBay(): void {
    if (!this.modBayOpen) return;
    this.modBayOpen = false;
    this.modBayDragging = false;
    this.syncVehicleVisibility();
    this.audio.playSwitchClick(false);
    this.emitHud();
  }

  public setModBayZoom(delta: number): void {
    this.modBayDist = THREE.MathUtils.clamp(this.modBayDist + delta, 4.0, 10.5);
  }

  public setVehiclePaint(paint: VehiclePaintId): void {
    const cfg = this.getVehicleCustom();
    cfg.paint = paint;
    this.persistCurrentSave();
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, cfg);
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public setVehicleGlow(glow: VehicleGlowId): void {
    const cfg = this.getVehicleCustom();
    cfg.glow = glow;
    this.persistCurrentSave();
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, cfg);
    this.audio.playSwitchClick(true);
    this.emitHud();
  }

  public toggleOrBuyVehicleAttachment(id: VehicleAttachmentId): void {
    const spec = VEHICLE_ATTACHMENTS.find((a) => a.id === id);
    if (!spec) return;
    const cfg = this.getVehicleCustom();
    if (!cfg.unlockedAttachments.includes(id)) {
      if (this.save.credits < spec.cost) {
        this.showBanner('info', 'Insufficient Credits', `${spec.name} requires ${spec.cost} CR`);
        this.emitHud();
        return;
      }
      this.save.credits -= spec.cost;
      cfg.unlockedAttachments.push(id);
      if (!cfg.equippedAttachments.includes(id)) cfg.equippedAttachments.push(id);
      this.audio.playMissionComplete();
      this.showBanner('complete', `Installed ${spec.name}`, spec.tagline);
    } else if (cfg.equippedAttachments.includes(id)) {
      cfg.equippedAttachments = cfg.equippedAttachments.filter((a) => a !== id);
      this.audio.playSwitchClick(false);
    } else {
      cfg.equippedAttachments.push(id);
      this.audio.playSwitchClick(true);
    }
    this.persistCurrentSave();
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, cfg);
    this.emitHud();
  }

  private recomputeMaxAmmo(fill = false): void {
    if (!this.save.equippedWeapon) {
      this.maxAmmo = 24;
      this.ammo = 0;
      return;
    }
    const wSpec = WEAPON_SPECS.find((w) => w.id === this.save.equippedWeapon) ?? WEAPON_SPECS[0];
    const hasExt = this.save.ownedTechModules.includes('extendedBattery');
    this.maxAmmo = Math.round(wSpec.maxAmmo * (hasExt ? 1.5 : 1));
    this.ammo = fill ? this.maxAmmo : Math.min(this.ammo, this.maxAmmo);
  }

  public buyOrEquipSuit(id: SuitTierId): void {
    const spec = SUIT_TIERS.find((s) => s.id === id);
    if (!spec) return;
    if (!this.save.ownedSuits.includes(id)) {
      if (this.save.credits < spec.cost) return;
      this.save.credits -= spec.cost;
      this.save.ownedSuits.push(id);
      this.audio.playMissionComplete();
      this.showBanner('complete', `Unlocked ${spec.name}`, 'Equipped across cockpit & on-foot rigs');
    } else {
      this.audio.playChime(1);
    }
    this.save.equippedSuit = id;
    this.persistCurrentSave();
    this.viewModel?.setSuitTier(id);
    this.cockpit?.setSuitTier(id);
    this.safeHouse?.syncWardrobe(
      this.save.ownedWeapons,
      this.save.equippedWeapon,
      this.save.ownedSuits,
      this.save.equippedSuit,
      this.save.ownedTechModules
    );
    this.emitHud();
  }

  public buyOrEquipWeapon(id: WeaponId | null): void {
    if (id === null) {
      this.save.equippedWeapon = null;
      this.weaponEquipped = false;
      this.persistCurrentSave();
      this.viewModel?.setWeapon(null);
      this.recomputeMaxAmmo(false);
      this.safeHouse?.syncWardrobe(
        this.save.ownedWeapons,
        this.save.equippedWeapon,
        this.save.ownedSuits,
        this.save.equippedSuit,
        this.save.ownedTechModules
      );
      this.audio.playSwitchClick(false);
      this.showBanner('info', 'Weapon Holstered', 'Hands free — unarmed mode active');
      this.emitHud();
      return;
    }
    const spec = WEAPON_SPECS.find((w) => w.id === id);
    if (!spec) return;
    if (!this.save.ownedWeapons.includes(id)) {
      if (this.save.credits < spec.cost) return;
      this.save.credits -= spec.cost;
      this.save.ownedWeapons.push(id);
      this.audio.playMissionComplete();
      this.showBanner('complete', `Unlocked ${spec.name}`, 'Added to your Safe House armory');
    } else {
      this.audio.playChime(1);
    }
    this.save.equippedWeapon = id;
    this.weaponEquipped = true;
    this.persistCurrentSave();
    this.viewModel?.setWeapon(id);
    this.recomputeMaxAmmo(true);
    this.safeHouse?.syncWardrobe(
      this.save.ownedWeapons,
      this.save.equippedWeapon,
      this.save.ownedSuits,
      this.save.equippedSuit,
      this.save.ownedTechModules
    );
    this.emitHud();
  }

  public buyTechModule(id: TechModuleId): void {
    const spec = TECH_MODULES.find((m) => m.id === id);
    if (!spec || this.save.ownedTechModules.includes(id)) return;
    if (this.save.credits < spec.cost) return;
    this.save.credits -= spec.cost;
    this.save.ownedTechModules.push(id);
    this.persistCurrentSave();
    this.recomputeMaxAmmo(true);
    this.safeHouse?.syncWardrobe(
      this.save.ownedWeapons,
      this.save.equippedWeapon,
      this.save.ownedSuits,
      this.save.equippedSuit,
      this.save.ownedTechModules
    );
    this.audio.playMissionComplete();
    this.showBanner('complete', `Installed ${spec.name}`, spec.tagline);
    this.emitHud();
  }

  private applyDynamicAtmosphere(dt: number): void {
    const targetHaze = this.weather === 'haze' ? 1 : this.weather === 'rain' ? 0.45 : 0;
    const targetRain = this.weather === 'rain' ? 1 : 0;
    if (dt > 0) {
      this.hazeAmt = THREE.MathUtils.damp(this.hazeAmt, targetHaze, 0.35, dt);
      this.rainAmt = THREE.MathUtils.damp(this.rainAmt, targetRain, 0.45, dt);
    } else {
      this.hazeAmt = targetHaze;
      this.rainAmt = targetRain;
    }

    const s = sampleDynamicLighting(this.dynamicLighting, this.save.dayTime, this.hazeAmt, this.rainAmt);
    const cloudFade = THREE.MathUtils.clamp((this.position.y - 245) / 60, 0, 1);

    if (this.worldZone === 'desert') {
      // Warm dusk distance fog hides the towering Border Gate (620m away) on frame 1!
      this.fog.color.copy(this.desertFogColor);
      this.fog.density = 0.0044;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.desertFogColor);
      } else {
        this.scene.background = this.desertFogColor.clone();
      }
    } else {
      this.fog.color.copy(s.fogColor);
      this.fog.density = THREE.MathUtils.lerp(s.fogDensity, s.fogDensity * 0.34, cloudFade);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(s.fogColor);
      } else {
        this.scene.background = s.fogColor.clone();
      }
    }

    this.hemiLight.color.copy(s.hemiSky);
    this.hemiLight.groundColor.copy(s.hemiGround);
    this.hemiLight.intensity = s.hemiIntensity;

    this.keyLight.color.copy(s.keyColor);
    this.keyLight.intensity = s.keyIntensity;
    this.keyLight.position.set(s.sunDir.x * 300, Math.max(48, s.sunDir.y * 300), s.sunDir.z * 300);

    this.rimLight.color.copy(s.rimColor);
    this.rimLight.intensity = s.rimIntensity;

    if (this.renderer) {
      this.renderer.toneMappingExposure = THREE.MathUtils.clamp(s.exposure, 0.85, 1.0);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = s.bloomStrength;
      this.bloomPass.threshold = s.bloomThreshold;
    }
    this.save.timeOfDay = dayTimeToLegacyTimeOfDay(this.save.dayTime);
    this.city?.applyDynamicLighting(s);
  }

  public setAccent(accent: CockpitAccent): void {
    this.save.accent = accent;
    this.persistCurrentSave();
    this.cockpit?.setAccent(accent);
    this.rebuildParkedVehicle();
    this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent);
    this.emitHud();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.emitHud();
  }

  public purchaseUpgrade(type: 'speed' | 'boost'): void {
    const current = type === 'speed' ? this.save.speedUpgradeLevel : this.save.boostUpgradeLevel;
    if (current >= 3) return;
    const cost = 400 + current * 350;
    if (this.save.credits < cost) return;
    this.save.credits -= cost;
    if (type === 'speed') this.save.speedUpgradeLevel++;
    else this.save.boostUpgradeLevel++;
    this.persistCurrentSave();
    this.audio.playChime(3);
    this.emitHud();
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    if (this.mode === 'playing' && this.seat !== 'driver') {
      this.touch.throttle = 0;
      this.touch.steer = 0;
      this.touch.vertical = 0;
      this.touch.boost = false;
      return;
    }
    Object.assign(this.touch, partial);
  }

  private cancelRemoteReturn(): void {
    if (this.remoteReturnMesh) {
      this.remoteReturnMesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      this.scene.remove(this.remoteReturnMesh);
      this.remoteReturnMesh = null;
    }
    if (this.remoteReturnStatus === 'returning' || this.remoteReturnStatus === 'docked') {
      this.remoteReturnStatus = 'idle';
      this.remoteReturnDist = 0;
    }
  }

  public flyToSafeHouse(): void {
    if (!this.safeHouse) return;
    this.audio.unlock();

    // When seated inside the car: engage corridor Autopilot to SAFE-01 (stay in current seat!)
    if (this.mode === 'playing') {
      this.setAutopilotSafeHouse();
      return;
    }

    // When ON FOOT: NEVER auto-board or teleport the player! Dispatch the car autonomously!
    if (this.summonStatus === 'inbound' || this.summonStatus === 'landing') {
      this.cancelSummon();
    }
    const padX = this.safeHouse.padCenter.x;
    const padY = this.safeHouse.roofY + 0.16;
    const padZ = this.safeHouse.padCenter.z;
    const distFromPad = Math.hypot(
      this.parkedPos.x - padX,
      this.parkedPos.y - padY,
      this.parkedPos.z - padZ
    );

    if (this.remoteReturnStatus === 'returning') {
      return;
    }
    if (distFromPad < 6.5) {
      this.remoteReturnStatus = 'docked';
      this.remoteReturnDist = 0;
      this.audio.playChime(1);
      this.showBanner('info', 'Vehicle Docked', 'Already parked at AEGIS SAFE-01 pad');
      this.emitHud();
      return;
    }

    // Hide grounded parked mesh & spawn flying return vehicle at its exact current coordinates
    if (this.parkedVehicleMesh) {
      this.parkedVehicleMesh.visible = false;
    }
    this.cancelRemoteReturn();
    const mesh = buildExteriorVehicleMesh(this.save.activeVehicle, this.getAccentHex());
    this.remoteReturnPos.copy(this.parkedPos);
    this.remoteReturnDest.set(padX, padY, padZ);
    this.remoteReturnDist = distFromPad;
    this.remoteReturnPhase = 'climb';
    this.remoteReturnStatus = 'returning';
    mesh.position.copy(this.remoteReturnPos);
    mesh.rotation.y = this.landedYaw;
    this.scene.add(mesh);
    this.remoteReturnMesh = mesh;
    this.summonStatus = 'idle';
    this.audio.playIgnitionOn();
    this.showBanner('info', 'Returning Home', 'Active hovercar flying autonomously to AEGIS SAFE-01');
    this.emitHud();
  }

  public getMinimapData(): MinimapData {
    const blips: MinimapBlip[] = [];
    const borderZ = this.prologue?.borderZ ?? 850;
    const prologueActive = this.prologuePhase !== 'inactive';
    const borderOpen = !prologueActive || Boolean(this.prologue?.borderCleared());
    const borderColor = borderOpen ? '#22c55e' : '#ef4444';
    const modBayPos = this.safeHouse
      ? { x: 62, z: 67, y: Math.round(this.safeHouse.roofY + 2) }
      : null;

    if (this.safeHouse) {
      blips.push({
        x: this.safeHouse.padCenter.x,
        z: this.safeHouse.padCenter.z,
        kind: 'safehouse',
        color: '#22d3ee',
      });
    }
    if (modBayPos) {
      blips.push({
        x: modBayPos.x,
        z: modBayPos.z,
        kind: 'modbay',
        color: '#f59e0b',
      });
    }
    if (this.hangarClub) {
      blips.push({
        x: this.hangarClub.padCenter.x,
        z: this.hangarClub.padCenter.z,
        kind: 'club',
        color: '#e879f9',
      });
    }
    blips.push({
      x: 0,
      z: borderZ,
      kind: 'border',
      color: borderColor,
    });
    if (prologueActive && this.prologue) {
      blips.push({
        x: this.prologue.rendezvousPos.x,
        z: this.prologue.rendezvousPos.z,
        kind: 'rendezvous',
        color: '#facc15',
      });
    }
    if (this.jetpacks) {
      for (const st of this.jetpacks.stalls) {
        blips.push({
          x: st.position.x,
          z: st.position.z,
          kind: 'jetpack',
          color: '#2dd4bf',
        });
      }
    }
    if (this.activeClubJob) {
      blips.push({
        x: this.activeClubJob.targetPos.x,
        z: this.activeClubJob.targetPos.z,
        kind: 'target',
        color: '#fbbf24',
      });
    }
    if (this.missions) {
      if (this.missions.getTargetWorldPos(_targetWorld)) {
        blips.push({
          x: _targetWorld.x,
          z: _targetWorld.z,
          kind: 'target',
          color: '#fbbf24',
        });
      }
      for (const sp of this.missions.getRemainingShardPositions()) {
        blips.push({ x: sp.x, z: sp.z, kind: 'shard', color: '#4ade80' });
      }
    }
    if (this.city) {
      for (const a of this.city.traffic) {
        if (a.isTaxi) {
          blips.push({ x: a.mesh.position.x, z: a.mesh.position.z, kind: 'taxi', color: '#fbbf24' });
        }
      }
      for (const sp of this.city.spots) {
        blips.push({ x: sp.position.x, z: sp.position.z, kind: 'pad', color: sp.accentCss });
      }
    }
    if (this.interceptors && this.heatLevel > 0) {
      blips.push(...this.interceptors.getMinimapBlips());
    }
    if (this.pulseScan) {
      blips.push(...this.pulseScan.getTaggedMinimapBlips(performance.now()));
    }

    const mapPoints: NonNullable<MinimapData['mapPoints']> = [];
    if (this.safeHouse) {
      mapPoints.push({
        x: this.safeHouse.padCenter.x,
        z: this.safeHouse.padCenter.z,
        y: Math.round(this.safeHouse.roofY + 2),
        label: 'AEGIS SAFE-01',
        subtitle: 'Safe House · Garage · PC',
        kind: 'safehouse',
        color: '#22d3ee',
      });
    }
    if (modBayPos) {
      mapPoints.push({
        x: modBayPos.x,
        z: modBayPos.z,
        y: modBayPos.y,
        label: 'MOD BAY',
        subtitle: '3D Mechanic · Paint · Tech',
        kind: 'modbay',
        color: '#f59e0b',
      });
    }
    if (this.hangarClub) {
      mapPoints.push({
        x: this.hangarClub.padCenter.x,
        z: this.hangarClub.padCenter.z,
        y: Math.round(this.hangarClub.padCenter.y + 2),
        label: 'THE HANGAR CLUB',
        subtitle: 'Club · Blackjack · Roof Hangar',
        kind: 'club',
        color: '#e879f9',
      });
    }
    mapPoints.push({
      x: 0,
      z: borderZ,
      y: 8,
      label: 'BORDER GATE 04',
      subtitle: borderOpen ? 'Gate Open · Desert Crossing' : 'Checkpoint Locked · Scan Required',
      kind: 'border',
      color: borderColor,
    });
    if (prologueActive && this.prologue) {
      mapPoints.push({
        x: this.prologue.rendezvousPos.x,
        z: this.prologue.rendezvousPos.z,
        y: 6,
        label: 'DESERT RENDEZVOUS',
        subtitle: 'Prologue Beacon · Meet Vex',
        kind: 'rendezvous',
        color: '#facc15',
      });
    }
    if (this.city) {
      for (const pad of this.city.landingPads) {
        if (pad.isSafeHouse || pad.name === 'THE HANGAR CLUB') continue;
        mapPoints.push({
          x: pad.position.x,
          z: pad.position.z,
          y: Math.round(pad.position.y + 2),
          label: pad.name,
          subtitle: 'Landing Pad',
          kind: 'pad',
          color: '#38bdf8',
        });
      }
      for (const sp of this.city.spots) {
        mapPoints.push({
          x: sp.position.x,
          z: sp.position.z,
          y: Math.round(sp.position.y + 2),
          label: sp.name,
          subtitle: sp.kind.toUpperCase(),
          kind: 'spot',
          color: sp.accentCss,
        });
      }
    }
    if (this.jetpacks) {
      for (const st of this.jetpacks.stalls) {
        mapPoints.push({
          x: st.position.x,
          z: st.position.z,
          y: Math.round(st.position.y + 2),
          label: st.label.toUpperCase().includes('JET') ? st.label : `JET-RENT · ${st.label}`,
          subtitle: `Jetpack Kiosk · ${st.costCr} CR`,
          kind: 'jetpack',
          color: '#2dd4bf',
        });
      }
    }
    if (this.activeClubJob) {
      const isBoost = this.activeClubJob.id === 'car_boost' || this.activeClubJob.id === 'bike_snatch';
      const shortTitle =
        this.activeClubJob.title.length > 20
          ? `${this.activeClubJob.title.slice(0, 19).trim()}…`
          : this.activeClubJob.title;
      mapPoints.push({
        x: this.activeClubJob.targetPos.x,
        z: this.activeClubJob.targetPos.z,
        y: Math.round(this.activeClubJob.targetPos.y + 2),
        label: this.activeClubJob.phase === 'pickup' ? shortTitle.toUpperCase() : 'DROP-OFF BAY',
        subtitle: this.activeClubJob.phase === 'pickup' && isBoost ? 'Blackjack Contract · Boost' : 'Blackjack Contract',
        kind: isBoost && this.activeClubJob.phase === 'pickup' ? 'boost' : 'mission',
        color: '#fbbf24',
      });
    }
    if (this.missions && this.missions.getTargetWorldPos(_targetWorld)) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const hudLabel = this.missions.getHudState(this.position, _forward).label;
      const shortLabel = hudLabel.length > 22 ? `${hudLabel.slice(0, 21).trim()}…` : hudLabel;
      mapPoints.push({
        x: _targetWorld.x,
        z: _targetWorld.z,
        y: Math.round(_targetWorld.y + 2),
        label: shortLabel ? shortLabel.toUpperCase() : 'ACTIVE MISSION',
        subtitle: hudLabel || 'Active Mission Objective',
        kind: 'mission',
        color: '#fbbf24',
      });
    }

    let autopilotColor: string | undefined;
    if (this.autopilotDest) {
      const matched = mapPoints.find(
        (pt) => Math.hypot(pt.x - this.autopilotDest!.x, pt.z - this.autopilotDest!.z) < 6
      );
      autopilotColor = matched?.color ?? '#fbbf24';
    }

    return {
      playerX: this.position.x,
      playerZ: this.position.z,
      playerY: this.position.y,
      headingRad: this.yaw,
      maxAltitude: MAX_ALTITUDE,
      buildings: this.city?.minimapBuildings ?? [],
      roadCoords: this.city?.roadCoords ?? [],
      blips,
      mapPoints,
      borderZ,
      borderOpen,
      prologueActive,
      worldZone: this.worldZone,
      autopilotTarget: this.autopilotDest
        ? {
            x: this.autopilotDest.x,
            z: this.autopilotDest.z,
            name: this.autopilotDest.name,
            color: autopilotColor,
          }
        : null,
      summonCarPos:
        this.summonStatus === 'inbound' || this.summonStatus === 'landing'
          ? { x: this.summonPos.x, z: this.summonPos.z }
          : null,
    };
  }

  private showBanner(kind: MissionBanner['kind'], title: string, detail: string, reward?: number): void {
    this.activeBanner = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      kind,
      title,
      detail,
      reward,
    };
    this.bannerTimer = 3.0;
  }

  private pointHitsCollider(px: number, py: number, pz: number, b: BuildingCollider, pad: number): boolean {
    const minY = b.minY ?? 0;
    if (py > b.maxY + 2.6 || py + 2.6 < minY) return false;
    if (b.obb) {
      const o = b.obb;
      const dx = px - o.cx;
      const dy = py - o.cy;
      const dz = pz - o.cz;
      const lx = dx * o.cos - dz * o.sin;
      const lz = dx * o.sin + dz * o.cos;
      return Math.abs(lx) <= o.hx + pad && Math.abs(dy) <= o.hy + 2.6 && Math.abs(lz) <= o.hz + pad;
    }
    if (b.cx !== undefined && b.cz !== undefined && b.radius !== undefined) {
      const r = b.radius + pad;
      const dx = px - b.cx;
      const dz = pz - b.cz;
      return dx * dx + dz * dz < r * r;
    }
    return px >= b.minX - pad && px <= b.maxX + pad && pz >= b.minZ - pad && pz <= b.maxZ + pad;
  }

  private sampleFeelerObstacles(
    pos: THREE.Vector3,
    yaw: number,
    maxDist: number,
    pad = 8.5
  ): {
    hitCenter: boolean;
    hitLeft: boolean;
    hitRight: boolean;
    hitUp: boolean;
    maxHitY: number;
    minClearFrac: number;
    leftClearScore: number;
    rightClearScore: number;
  } {
    let hitCenter = false;
    let hitLeft = false;
    let hitRight = false;
    let hitUp = false;
    let maxHitY = pos.y;
    let minClearFrac = 1.0;
    let leftClearScore = 0;
    let rightClearScore = 0;
    if (!this.city) {
      return { hitCenter, hitLeft, hitRight, hitUp, maxHitY, minClearFrac, leftClearScore: 1, rightClearScore: 1 };
    }
    const colliders = this.city.colliders;
    // 7-ray fan: center, ±18°, ±36°, ±58° for genuine early skyscraper avoidance
    const angles = [0, 0.31, -0.31, 0.63, -0.63, 1.01, -1.01];
    const steps = 8;

    for (let a = 0; a < angles.length; a++) {
      const ang = yaw + angles[a];
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      let clearFrac = 1.0;
      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const d = maxDist * frac;
        const rx = pos.x - sinA * d;
        const rz = pos.z - cosA * d;
        let blocked = false;
        for (let i = 0; i < colliders.length; i++) {
          const b = colliders[i];
          if (this.pointHitsCollider(rx, pos.y, rz, b, pad)) {
            blocked = true;
            maxHitY = Math.max(maxHitY, b.maxY);
            if (a === 0) hitCenter = true;
            else if (angles[a] > 0 && a <= 3) hitLeft = true;
            else if (angles[a] < 0 && a <= 4) hitRight = true;
            minClearFrac = Math.min(minClearFrac, frac);
            break;
          }
          if (a === 0 && this.pointHitsCollider(rx, pos.y + 16, rz, b, pad * 0.85)) {
            hitUp = true;
            maxHitY = Math.max(maxHitY, b.maxY);
          }
        }
        if (blocked) {
          clearFrac = frac;
          break;
        }
      }
      if (angles[a] > 0) leftClearScore += clearFrac;
      else if (angles[a] < 0) rightClearScore += clearFrac;
    }
    return {
      hitCenter,
      hitLeft,
      hitRight,
      hitUp,
      maxHitY,
      minClearFrac,
      leftClearScore: leftClearScore / 3,
      rightClearScore: rightClearScore / 3,
    };
  }

  private isDownwardClear(x: number, y: number, z: number, targetY: number): boolean {
    if (!this.city) return true;
    const colliders = this.city.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      if (b.maxY <= targetY + 1.5 || b.maxY >= y - 0.5) continue;
      if (this.pointHitsCollider(x, b.maxY - 1.0, z, b, 3.0)) return false;
    }
    return true;
  }

  private computeCorridorSafeAlt(sx: number, sz: number, tx: number, tz: number, baseAlt: number): number {
    let maxY = Math.max(125, baseAlt);
    if (!this.city) return maxY;
    const dx = tx - sx;
    const dz = tz - sz;
    const lenSq = Math.max(1, dx * dx + dz * dz);
    const colliders = this.city.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const bx = b.obb ? b.obb.cx : b.cx !== undefined ? b.cx : (b.minX + b.maxX) * 0.5;
      const bz = b.obb ? b.obb.cz : b.cz !== undefined ? b.cz : (b.minZ + b.maxZ) * 0.5;
      const br = b.obb
        ? Math.max(b.obb.hx, b.obb.hz)
        : b.radius !== undefined
          ? b.radius
          : Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.55;
      const tProj = THREE.MathUtils.clamp(((bx - sx) * dx + (bz - sz) * dz) / lenSq, 0, 1);
      const px = sx + dx * tProj;
      const pz = sz + dz * tProj;
      if (Math.hypot(bx - px, bz - pz) < br + 28) {
        maxY = Math.max(maxY, b.maxY + 26);
      }
    }
    return THREE.MathUtils.clamp(maxY, 125, 290);
  }

  private resolveVehicleOBBCollision(
    pos: THREE.Vector3,
    playerRadius: number,
    cx: number,
    cz: number,
    yaw: number,
    halfW: number,
    halfL: number
  ): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    // Transform world delta into vehicle local frame
    let lx = dx * cos - dz * sin;
    let lz = dx * sin + dz * cos;
    const ex = halfW + playerRadius;
    const ez = halfL + playerRadius;
    if (Math.abs(lx) >= ex || Math.abs(lz) >= ez) return;

    const penX = ex - Math.abs(lx);
    const penZ = ez - Math.abs(lz);
    // Push smoothly out along the minimum penetration axis
    if (penX < penZ) {
      lx += lx >= 0 ? penX : -penX;
    } else {
      lz += lz >= 0 ? penZ : -penZ;
    }
    pos.x = cx + lx * cos + lz * sin;
    pos.z = cz - lx * sin + lz * cos;
  }

  private resolveCollisions(colliders: BuildingCollider[]): void {
    const playerRadius = 3.8;
    const vertPad = 2.0;
    let bounced = false;

    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const minY = b.minY ?? 0;

      // Skip vertically clear objects (lets you fly smoothly UNDER bridges/highways OR cleanly OVER!)
      if (this.position.y > b.maxY + vertPad) continue;
      if (this.position.y + vertPad < minY) continue;

      if (b.obb) {
        // Exact Oriented Bounding Box (OBB) collision for curved sky-highway decks & angled billboards
        const o = b.obb;
        const dx = this.position.x - o.cx;
        const dy = this.position.y - o.cy;
        const dz = this.position.z - o.cz;

        // World delta -> OBB local space (inverse rotation by Y angle)
        const lx = dx * o.cos - dz * o.sin;
        const lz = dx * o.sin + dz * o.cos;

        const cx = Math.max(-o.hx, Math.min(lx, o.hx));
        const cy = Math.max(-o.hy, Math.min(dy, o.hy));
        const cz = Math.max(-o.hz, Math.min(lz, o.hz));

        const ox = lx - cx;
        const oy = dy - cy;
        const oz = lz - cz;
        const dSq = ox * ox + oy * oy + oz * oz;

        if (dSq < playerRadius * playerRadius) {
          let lnx = 0;
          let lny = 0;
          let lnz = 0;
          let pen = 0;

          if (dSq > 1e-5) {
            const d = Math.sqrt(dSq);
            lnx = ox / d;
            lny = oy / d;
            lnz = oz / d;
            pen = playerRadius - d;
          } else {
            // Inside box: push out along nearest face
            const px = o.hx - Math.abs(lx);
            const py = o.hy - Math.abs(dy);
            const pz = o.hz - Math.abs(lz);
            if (py <= px && py <= pz) {
              lny = dy >= 0 ? 1 : -1;
              pen = py + playerRadius;
            } else if (px <= pz) {
              lnx = lx >= 0 ? 1 : -1;
              pen = px + playerRadius;
            } else {
              lnz = lz >= 0 ? 1 : -1;
              pen = pz + playerRadius;
            }
          }

          // Local normal -> world normal
          const wx = lnx * o.cos + lnz * o.sin;
          const wz = -lnx * o.sin + lnz * o.cos;
          const wy = lny;

          this.position.x += wx * pen;
          this.position.y += wy * pen;
          this.position.z += wz * pen;

          const vn = this.velocity.x * wx + this.velocity.y * wy + this.velocity.z * wz;
          if (vn < 0) {
            const bounce = Math.abs(wy) > 0.7 ? 1.15 : 1.55;
            this.velocity.x -= bounce * vn * wx;
            this.velocity.y -= bounce * vn * wy;
            this.velocity.z -= bounce * vn * wz;
            if (Math.abs(wy) < 0.7 || Math.abs(vn) > 10) bounced = true;
          }
        }
      } else if (b.cx !== undefined && b.cz !== undefined && b.radius !== undefined) {
        const dx = this.position.x - b.cx;
        const dz = this.position.z - b.cz;
        const minR = b.radius + playerRadius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR) {
          const d = Math.max(0.01, Math.sqrt(dSq));
          const nx = dx / d;
          const nz = dz / d;
          this.position.x = b.cx + nx * minR;
          this.position.z = b.cz + nz * minR;
          const vn = this.velocity.x * nx + this.velocity.z * nz;
          if (vn < 0) {
            this.velocity.x -= 1.6 * vn * nx;
            this.velocity.z -= 1.6 * vn * nz;
            bounced = true;
          }
        }
      } else {
        const nearX = Math.max(b.minX, Math.min(this.position.x, b.maxX));
        const nearZ = Math.max(b.minZ, Math.min(this.position.z, b.maxZ));
        const dx = this.position.x - nearX;
        const dz = this.position.z - nearZ;
        const dSq = dx * dx + dz * dz;

        if (dSq < playerRadius * playerRadius) {
          // If elevated (e.g., glass sky-bridge), bounce smoothly off underside too!
          if (minY > 0 && this.position.y < minY + 1.4 && this.velocity.y > 0) {
            this.position.y = minY - vertPad;
            this.velocity.y *= -0.35;
            bounced = true;
            continue;
          }
          if (this.position.y >= b.maxY - 3.2) {
            this.position.y = b.maxY + vertPad;
            if (this.velocity.y < 0) this.velocity.y = 0;
            continue;
          }
          if (dSq > 1e-4) {
            const d = Math.sqrt(dSq);
            const nx = dx / d;
            const nz = dz / d;
            this.position.x = nearX + nx * playerRadius;
            this.position.z = nearZ + nz * playerRadius;
            const vn = this.velocity.x * nx + this.velocity.z * nz;
            if (vn < 0) {
              this.velocity.x -= 1.55 * vn * nx;
              this.velocity.z -= 1.55 * vn * nz;
              bounced = true;
            }
          } else {
            // Inside AABB footprint: push along shortest horizontal face
            const pL = this.position.x - b.minX;
            const pR = b.maxX - this.position.x;
            const pF = this.position.z - b.minZ;
            const pB = b.maxZ - this.position.z;
            const m = Math.min(pL, pR, pF, pB);
            if (m === pL) this.position.x = b.minX - playerRadius;
            else if (m === pR) this.position.x = b.maxX + playerRadius;
            else if (m === pF) this.position.z = b.minZ - playerRadius;
            else this.position.z = b.maxZ + playerRadius;
            bounced = true;
          }
        }
      }
    }

    // Keep grounded PROLOGUE_CAR flush on the highway; standard flying cars hover at >= 2.8m up to 480m
    const minYFloor = this.drivingPrologueCar ? 1.15 : 2.8;
    if (this.position.y < minYFloor) {
      this.position.y = minYFloor;
      if (this.velocity.y < 0) this.velocity.y = this.drivingPrologueCar ? 0 : this.velocity.y * -0.25;
    } else if (this.position.y > MAX_ALTITUDE) {
      this.position.y = MAX_ALTITUDE;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    const maxBoundX = 920;
    const maxBoundZ = this.prologuePhase !== 'inactive' ? 2250 : 920;
    if (Math.abs(this.position.x) > maxBoundX) {
      this.position.x = Math.sign(this.position.x) * maxBoundX;
      this.velocity.x *= -0.5;
      bounced = true;
    }
    if (Math.abs(this.position.z) > maxBoundZ) {
      this.position.z = Math.sign(this.position.z) * maxBoundZ;
      this.velocity.z *= -0.5;
      bounced = true;
    }

    // Permanent anti-fly airspace restriction feedback along Border Gate 04 perimeter wall
    if (this.prologue && !this.drivingPrologueCar) {
      const bz = this.prologue.borderZ;
      const nearWallZ = Math.abs(this.position.z - bz) <= 8.2;
      const outsidePortal = Math.abs(this.position.x) > 12.6 || this.position.y > this.prologue.portalClearHeight - 1.2;
      if (nearWallZ && outsidePortal) {
        const side = this.position.z >= bz ? 1 : -1;
        if (Math.abs(this.position.z - bz) < 6.8) {
          this.position.z = bz + side * 6.8;
          if (this.velocity.z * side < 0) this.velocity.z *= -0.45;
          bounced = true;
        }
        if (this.airspaceWarnCooldown <= 0) {
          this.airspaceWarnCooldown = 2.5;
          this.showBanner('fail', 'AIRSPACE RESTRICTED', 'USE BORDER GATE — lower portal only');
        }
      }
    }

    if (bounced && this.bumpShake < 0.3) {
      this.bumpShake = 0.85;
      this.audio.playBump();
    }
  }

  private getSeatTargetLocal(out: THREE.Vector3): THREE.Vector3 {
    if (this.mode === 'onfoot') return out.set(0, 0, 0);
    if (this.mode === 'taxiRide') return out.set(0.25, 0.24, 0.62);
    if (!this.drivingPrologueCar && this.save.activeVehicle === 'viperx') return out.set(0, 0.14, 0);
    if (this.mode === 'title') return out.set(-0.46, 0.30, -0.04);
    if (this.seat === 'passenger') {
      return out.set(0.46, this.drivingPrologueCar ? 0.35 : 0.30, -0.04);
    }
    if (this.seat === 'rear') return out.set(0.0, 0.48, 0.84);
    return out.set(-0.46, 0.30, -0.04);
  }

  private updateShipTransform(dt: number): void {
    // NO automatic snap-back! Camera stays wherever the user points it.
    // Only animate back to resting view when the user explicitly clicks Recenter or double-taps.
    if (this.roofFocused && this.mode === 'playing' && this.seat === 'driver' && this.cameraMode === 'cockpit') {
      const stepDt = dt || 0.016;
      this.lookYaw = THREE.MathUtils.damp(this.lookYaw, -0.04, 9.0, stepDt);
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.92, 9.0, stepDt);
    } else if (this.recenterActive) {
      const stepDt = dt || 0.016;
      const restPitch = this.mode === 'playing' && this.cameraMode === 'cockpit' ? -0.11 : 0;
      this.lookYaw = THREE.MathUtils.damp(this.lookYaw, 0, 8.5, stepDt);
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, restPitch, 8.5, stepDt);
      if (Math.abs(this.lookYaw) < 0.008 && Math.abs(this.lookPitch - restPitch) < 0.008) {
        this.lookYaw = 0;
        this.lookPitch = restPitch;
        this.recenterActive = false;
      }
    }

    if (this.boardSettle > 0) {
      this.boardSettle = Math.max(0, this.boardSettle - dt * 2.1);
    }
    this.recoilKickPitch = THREE.MathUtils.damp(this.recoilKickPitch, 0, 16, dt || 0.016);

    const speed = this.velocity.length();
    const bob =
      this.mode === 'playing'
        ? Math.sin(this.elapsed * 2.1) * 0.18 * THREE.MathUtils.clamp(1 - speed / 45, 0.15, 1)
        : this.mode === 'title'
          ? Math.sin(this.elapsed * 1.1) * 0.3
          : 0;

    _shipEuler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    _shipQuat.setFromEuler(_shipEuler);
    this.shipRig.position.set(this.position.x, this.position.y + bob, this.position.z);
    this.shipRig.quaternion.copy(_shipQuat);

    this.bumpShake = Math.max(0, this.bumpShake - dt * 3.8);
    // Subtle, clamped high-frequency suspension micro-vibration while cruising on ground (speed > 2 m/s)
    let vibX = 0;
    let vibY = 0;
    if (this.drivingPrologueCar && this.mode === 'playing' && speed > 2) {
      const vibNorm = THREE.MathUtils.clamp((speed - 2) / 15, 0, 1);
      const vibAmp = vibNorm * 0.0055;
      vibX = Math.sin(this.elapsed * 31.0) * vibAmp * 0.55;
      vibY = (Math.sin(this.elapsed * 43.0) * 0.65 + Math.cos(this.elapsed * 27.0) * 0.35) * vibAmp;
    }
    const sx = (Math.random() - 0.5) * this.bumpShake * 0.1 + vibX;
    const sy = (Math.random() - 0.5) * this.bumpShake * 0.1 + vibY;
    const boostPull = this.isBoosting ? 0.06 : 0;

    if (this.modBayOpen) {
      // Smooth 3D turntable orbit camera centered around the active parked vehicle
      if (!this.modBayDragging && performance.now() - this.modBayLastDragAt > 2400) {
        this.modBayYaw += dt * 0.22;
      }
      this.shipRig.position.set(0, 0, 0);
      this.shipRig.quaternion.identity();
      const cosP = Math.cos(this.modBayPitch);
      const cx = this.parkedPos.x + Math.sin(this.modBayYaw) * this.modBayDist * cosP;
      const cy = this.parkedPos.y + 1.05 + Math.sin(this.modBayPitch) * this.modBayDist;
      const cz = this.parkedPos.z + Math.cos(this.modBayYaw) * this.modBayDist * cosP;
      this.camera.position.set(cx, cy, cz);
      // Slight rightward screen offset so the vehicle sits framed left-of-center beside the right Mod Bay panel
      const rightX = Math.cos(this.modBayYaw);
      const rightZ = -Math.sin(this.modBayYaw);
      this.camera.lookAt(
        this.parkedPos.x + rightX * 1.15,
        this.parkedPos.y + 0.95,
        this.parkedPos.z + rightZ * 1.15
      );
      if (this.parkedVehicleMesh) {
        this.parkedVehicleMesh.visible = true;
        updateVehicleHoverBob(this.parkedVehicleMesh, this.elapsed, this.parkedPos.y);
      }
      return;
    }

    if (this.mode === 'playing' && this.cameraMode === 'chase') {
      // Smooth third-person chase-cam orbiting freely around the exterior vehicle!
      const orbitDist = this.save.activeVehicle === 'viperx' ? 6.2 : 8.2;
      const pitchClamped = THREE.MathUtils.clamp(this.lookPitch, -0.55, 0.9);
      const cosP = Math.cos(pitchClamped);
      const targetX = Math.sin(this.lookYaw) * orbitDist * cosP + sx;
      const targetY = 1.55 + Math.sin(pitchClamped) * orbitDist * 0.72 + (1 - Math.abs(Math.sin(pitchClamped))) * 1.1 + sy;
      const targetZ = Math.cos(this.lookYaw) * orbitDist * cosP + boostPull * 4.5;
      _camOffset.set(targetX, targetY, targetZ);
      const lerpAmt = dt > 0 ? 1 - Math.exp(-8.5 * dt) : 1;
      this.seatCamPos.lerp(_camOffset, lerpAmt);
      this.camera.position.copy(this.seatCamPos);
      this.camera.lookAt(
        this.shipRig.localToWorld(_targetLocal.set(0, 0.45, -1.2))
      );
    } else if (this.mode === 'drone') {
      this.camera.position.set(0, 0, 0);
      _lookEuler.set(0, 0, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_lookEuler);
    } else {
      let shiftRoll = 0;
      let shiftPitch = 0;
      if (this.mode !== 'onfoot' && this.seatShiftTimer < 1) {
        // Multi-stage parabolic seat transition: lift up/back to clear console, arc across, settle into cushion
        this.seatShiftTimer = Math.min(1, this.seatShiftTimer + (dt || 0.016) * 1.48);
        const t = this.seatShiftTimer;
        const u = t * t * (3 - 2 * t);
        const arc = Math.sin(t * Math.PI);
        const settleDip = Math.sin(t * Math.PI * 2) * 0.018 * t;
        this.seatCamPos.lerpVectors(this.seatFromPos, this.seatToPos, u);
        this.seatCamPos.y += arc * 0.24 - settleDip;
        this.seatCamPos.z += arc * 0.16;
        shiftPitch = -arc * 0.06;
        shiftRoll = arc * (this.seatToPos.x > this.seatFromPos.x ? -0.055 : 0.055);
      } else {
        this.getSeatTargetLocal(_camOffset);
        const seatLerp = dt > 0 ? 1 - Math.exp(-9.0 * dt) : 1;
        this.seatCamPos.lerp(_camOffset, seatLerp);
      }

      // Smooth board / deboard camera glide
      const boardY =
        this.boardSettle > 0
          ? (this.boardDirection === 'board' ? -0.35 : 0.28) * this.boardSettle * this.boardSettle
          : 0;
      const boardZ =
        this.boardSettle > 0 && this.boardDirection === 'exit'
          ? -0.45 * this.boardSettle * this.boardSettle
          : 0;

      this.camera.position.set(
        this.seatCamPos.x + sx,
        this.seatCamPos.y + sy + boardY,
        this.seatCamPos.z + boostPull + boardZ
      );

      _lookEuler.set(this.lookPitch + this.recoilKickPitch + shiftPitch, this.lookYaw, shiftRoll, 'YXZ');
      this.camera.quaternion.setFromEuler(_lookEuler);
    }

    const baseFov = getBaseFovForAspect(this.camera.aspect);
    const fovLift =
      this.mode !== 'playing'
        ? 0
        : this.drivingPrologueCar
          ? speed > 2
            ? THREE.MathUtils.clamp((speed - 2) / 15, 0, 1) * 3.2
            : 0
          : Math.min(7, speed * 0.06) + (this.isBoosting ? 8 : 0);
    const targetFov = baseFov + fovLift;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt || 0.016);
      this.camera.updateProjectionMatrix();
    }
  }

  private getAltitudeZone(y: number): HudSnapshot['altitudeZone'] {
    if (y < 20) return 'Street';
    if (y < 220) return 'Mid City';
    if (y < 280) return 'Clouds';
    return 'Upper Sky';
  }

  private buildPrologueHud(): PrologueHudState {
    const p = this.prologuePhase;
    const active = p !== 'inactive';
    const distToCrate = this.prologue
      ? Math.hypot(this.position.x - this.prologue.cratePos.x, this.position.z - this.prologue.cratePos.z)
      : 999;
    const distToCar = this.prologue
      ? Math.hypot(this.position.x - this.prologue.carPos.x, this.position.z - this.prologue.carPos.z)
      : 999;
    const objective =
      p === 'rendezvous_walk'
        ? 'Walk to the glowing rendezvous beacon ahead'
        : p === 'vex_arriving'
          ? 'Stand by — VEX is pulling up'
          : p === 'rendezvous_crate'
            ? distToCrate <= 5.4
              ? 'Load illegal tech crate into open trunk'
              : 'Walk to the glowing crate behind the car'
            : p === 'rendezvous_board'
              ? distToCar <= 6.8
                ? 'Board passenger seat'
                : 'Walk to the passenger side of VEX’s car'
              : p === 'border_drive'
                ? 'Riding shotgun · Approaching Border Gate 04'
                : p === 'border_scan'
                  ? 'Hold for cargo laser scan...'
                  : p === 'border_bribe_take'
                    ? 'Take ID + hidden Bribe Chip from VEX'
                    : p === 'border_bribe_hand'
                      ? 'Hand chip stack to Border Officer'
                      : p === 'wave1'
                        ? 'Drive north manually · VEX shoots!'
                        : p === 'wave2'
                          ? 'Shoot Wave 2 Tech Pirates!'
                          : '';
    const promptLabel =
      p === 'rendezvous_crate' && distToCrate <= 5.4 && !this.prologue?.isCrateStowAnimating()
        ? 'STOW ILLEGAL TECH [E]'
        : p === 'rendezvous_board' && distToCar <= 6.8
          ? 'BOARD PASSENGER [E]'
          : p === 'border_bribe_take'
            ? 'TAKE CHIP STACK [E]'
            : p === 'border_bribe_hand'
              ? 'HAND BRIBE CHIP [E]'
              : '';
    const scanAlert: PrologueHudState['scanAlert'] =
      p === 'border_scan'
        ? 'scanning'
        : p === 'border_bribe_take' || p === 'border_bribe_hand'
          ? 'alert'
          : p === 'wave1' || p === 'wave2'
            ? 'cleared'
            : 'idle';
    return {
      active,
      phase: p,
      title: 'PROLOGUE: HOT CARGO',
      objective,
      promptLabel,
      dialogue: this.prologueDialogue,
      piratesRemaining: this.prologue?.getAlivePirateCount() ?? 0,
      piratesTotal: this.prologue?.getWaveTotal() ?? 0,
      waveNumber: p === 'wave1' ? 1 : p === 'wave2' ? 2 : 0,
      scanAlert,
      usingPrologueCar: this.drivingPrologueCar,
      gunnerMode: p === 'wave2',
      groundBlend: this.groundBlend,
    };
  }

  private emitHud(): void {
    _forward.set(0, 0, -1).applyQuaternion(this.shipRig.quaternion).normalize();
    const headingDeg = (THREE.MathUtils.radToDeg(Math.atan2(-_forward.x, -_forward.z)) + 360) % 360;
    const speedKmh = this.velocity.length() * 3.2;
    const missionState = this.missions
      ? this.missions.getHudState(this.position, _forward)
      : {
          active: false,
          kind: null,
          phase: 'idle' as const,
          label: 'Free Roam',
          timeRemaining: 0,
          timeLimit: 0,
          stepCurrent: 0,
          stepTotal: 0,
          targetDistance: 0,
          targetBearingDeg: 0,
          targetColor: 'cyan' as const,
        };
    const shards = this.missions?.getShardCounts() ?? { collected: 0, total: 12 };

    this.onHud({
      mode: this.mode,
      speedKmh,
      altitudeM: this.position.y,
      altitudeZone: this.getAltitudeZone(this.position.y),
      headingDeg,
      boostCharge: this.boostCharge,
      boosting: this.isBoosting,
      credits: this.save.credits,
      streak: this.save.streak,
      missionsCompleted: this.save.missionsCompleted,
      shardsCollected: shards.collected,
      shardsTotal: shards.total,
      timeOfDay: this.save.timeOfDay,
      dayTime: this.save.dayTime,
      clockLabel: formatGameClock(this.save.dayTime),
      phaseLabel: getDayPhaseLabel(this.save.dayTime),
      weather: this.weather,
      accent: this.save.accent,
      activeVehicle: this.save.activeVehicle,
      ownedVehicles: [...this.save.ownedVehicles],
      blackjackMissionsCompleted: this.save.blackjackMissionsCompleted ?? 0,
      spectreUnlocked: Boolean(this.save.spectreUnlocked || (this.save.blackjackMissionsCompleted ?? 0) >= BLACKJACK_SPECTRE_GOAL),
      vehicleCustom: this.getVehicleCustom(),
      modBayOpen: this.modBayOpen,
      equippedSuit: this.save.equippedSuit,
      ownedSuits: [...this.save.ownedSuits],
      equippedWeapon: this.save.equippedWeapon,
      ownedWeapons: [...this.save.ownedWeapons],
      ownedTechModules: [...this.save.ownedTechModules],
      muted: this.muted,
      speedUpgradeLevel: this.save.speedUpgradeLevel,
      boostUpgradeLevel: this.save.boostUpgradeLevel,
      switches: { ...this.switches },
      seat: this.seat,
      cameraMode: this.cameraMode,
      roofFocused: this.roofFocused,
      throttleSetting: this.throttleSetting,
      autopilotLabel: this.autopilotLabel,
      autopilotPhase: this.autopilotPhase,
      autopilotDestName: this.autopilotDest?.name ?? this.autopilotLabel,
      autopilotDestDist: Math.round(this.autopilotDestDist),
      autopilotEtaSec: Math.round(this.autopilotEtaSec),
      autopilotDestPos: this.autopilotDest
        ? { x: this.autopilotDest.x, y: this.autopilotDest.y ?? 155, z: this.autopilotDest.z }
        : null,
      landmarks: this.landmarks,
      watchOpen: Boolean(this.save.watchUnlocked && this.watchOpen),
      watchUnlocked: Boolean(this.save.watchUnlocked),
      nearWatchPickup: this.nearWatchPickup,
      vexWatchNoteOpen: this.vexWatchNoteOpen,
      summonStatus: this.summonStatus,
      summonDist: Math.round(this.summonDist),
      summonVehicle: this.summonVehicle,
      summonCooldown: Math.ceil(this.summonCooldown),
      summonBearingDeg: this.summonBearingDeg,
      taxiDuty: this.taxiDuty,
      canLandPad: this.canLandPad,
      approachingSafeHouse: this.approachingSafeHouse,
      autoLanded: this.autoLanded,
      safeHouseDist: Math.round(this.safeHouseDist),
      nearTerminal: this.nearTerminal,
      nearWardrobe: this.nearWardrobe,
      nearBed: this.nearBed,
      nearFridge: this.nearFridge,
      nearToilet: this.nearToilet,
      nearBath: this.nearBath,
      nearHijackCar: this.nearHijackCar,
      hijackCarLabel: this.hijackCarLabel,
      nearElevator: this.nearElevator,
      elevatorFloor: this.elevatorFloor,
      elevatorState: this.elevatorState,
      nearParkedVehicle: this.nearParkedVehicle,
      landedOnSafeHouse: this.landedOnSafeHouse,
      heatLevel: this.heatLevel,
      heatState: this.heatState,
      heatCooldownProgress:
        this.heatLevel > 0 && this.heatState === 'searching'
          ? Math.min(1, this.heatCooldownTimer / 16)
          : 0,
      safeHouseCompromised: this.safeHouseCompromised,
      hotCredits: Math.floor(this.hotCredits),
      launderQueue: Math.floor(this.launderQueue),
      launderProgress: this.launderQueue > 0 ? Math.min(1, 1 - this.launderTimer / 18) : 0,
      carryingContraband: this.missions?.isCarryingContraband() ?? false,
      sleepFade: this.sleepFade,
      wakingUp: this.wakeUpActive || this.pendingRest,
      taxiSummoned: this.taxiSummoned,
      taxiArrived: this.taxiArrived,
      nearSummonedTaxi: this.nearSummonedTaxi,
      taxiRideProgress: this.taxiRideProgress,
      taxiDestinationLabel: this.taxiDestinationLabel,
      weaponEquipped: this.weaponEquipped,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      targetLocked: this.targetLocked,
      targetLockDist: Math.round(this.targetLockDist),
      targetsDestroyed: this.combat?.getDestroyedCount() ?? 0,
      isSprinting: this.isSprinting,
      mission: missionState,
      activeSlot: this.activeSlot,
      saveSlots: buildSaveSlotsMeta(),
      banner: this.activeBanner,
      webglError: this.webglError,
      pcFocused: this.pcFocused,
      bankBalance: Math.floor(this.save.bankBalance ?? 0),
      bankInterestAccrued: Math.floor(this.save.bankInterestAccrued ?? 0),
      nearSpot: this.nearSpot,
      sprintBuffSec: Math.ceil(this.sprintBuffSec),
      hunger: Math.round(this.hunger),
      thirst: Math.round(this.thirst),
      bagSlots: this.bagSlots.map((s) => (s ? { ...s } : null)),
      fridgeSlots: this.fridgeSlots.map((s) => (s ? { ...s } : null)),
      jetpackActive: this.jetpackActive,
      jetpackFuel: Math.round(this.jetpackFuel),
      jetpackThrusting: this.jetpackThrusting,
      nearJetpackStall: this.nearJetpackStall,
      commsUnread: countUnreadMessages((this.save.comms ?? createDefaultCommsSave()).messages),
      incomingCall: this.incomingCall ? { ...this.incomingCall } : null,
      activeCall: this.activeCall ? { ...this.activeCall } : null,
      nearBlackjack: this.nearBlackjack,
      nearClubElevator: this.nearClubElevator,
      activeClubJob: this.activeClubJob
        ? {
            id: this.activeClubJob.id,
            title: this.activeClubJob.title,
            phase: this.activeClubJob.phase,
            objective:
              this.activeClubJob.phase === 'pickup'
                ? 'Recover target at beacon'
                : this.activeClubJob.id === 'car_boost' || this.activeClubJob.id === 'bike_snatch'
                  ? 'Deliver to Hangar Club roof bay'
                  : 'Return to Blackjack',
            distanceM: Math.round(this.position.distanceTo(this.activeClubJob.targetPos)),
            rewardHotCr: this.activeClubJob.rewardHotCr,
          }
        : null,
      drone: this.miniDrone
        ? {
            active: this.mode === 'drone',
            fromVehicle: this.dronePrevMode === 'playing',
            battery: Math.round(this.miniDrone.battery),
            signal: Math.round(this.miniDrone.signal),
            payload: this.miniDrone.payload,
            unlockedPayloads: this.getUnlockedDronePayloads(),
            thermalOn: this.miniDrone.thermalOn,
            altitudeM: Math.round(this.miniDrone.position.y),
            distanceM: Math.round(this.miniDrone.position.distanceTo(this.droneAnchorPos)),
            drillProgress: this.miniDrone.drillProgress,
            taggedCount: this.miniDrone.taggedCount,
            statusHint: this.miniDrone.statusHint,
          }
        : {
            active: false,
            fromVehicle: false,
            battery: 100,
            signal: 100,
            payload: 'recon',
            unlockedPayloads: this.getUnlockedDronePayloads(),
            thermalOn: false,
            altitudeM: 0,
            distanceM: 0,
            drillProgress: 0,
            taggedCount: 0,
            statusHint: '',
          },
      droneOwned: this.hasOwnedDrone(),
      scanSummary: this.pulseScan
        ? this.pulseScan.getSummary(performance.now())
        : {
            active: false,
            source: 'watch',
            radius: 45,
            counts: { enemies: 0, civs: 0, cameras: 0, loot: 0 },
            remainingSec: 0,
            cooldownSec: 0,
          },
      prologue: this.buildPrologueHud(),
      ...this.deskPc.getSnapshot(),
    });
  }

  private afterDraw(cb: () => void): void {
    const renderer = this.renderer;
    if (!renderer) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    if (this.contextLost || !this.renderer) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    let steerInput = 0;
    let throttleInput = 0;
    let verticalInput = 0;

    if (this.mode === 'title') {
      const loopZ = 220 - ((this.elapsed * 20) % 420);
      this.position.set(
        Math.sin(this.elapsed * 0.25) * 14,
        56 + Math.sin(this.elapsed * 0.4) * 6,
        loopZ
      );
      this.yaw = Math.cos(this.elapsed * 0.25) * -0.14;
      this.pitch = -0.04;
      this.roll = Math.cos(this.elapsed * 0.25) * -0.06;
      this.velocity.set(0, 0, -20);
      this.isBoosting = false;
      this.boostCharge = 1;
    } else if (this.mode === 'onfoot' && this.safeHouse) {
      // Handle Rest fade-to-black & time-skip transition when sleeping on the mezzanine bed
      if (this.pendingRest) {
        this.sleepFade = Math.min(1, this.sleepFade + dt * 1.9);
        this.velocity.set(0, 0, 0);
        if (this.sleepFade >= 1) {
          this.pendingRest = false;
          this.save.dayTime = (this.save.dayTime + 0.25) % 1;
          const nextWeathers: WeatherKind[] = ['clear', 'haze', 'rain'];
          this.weather = nextWeathers[Math.floor(Math.random() * nextWeathers.length)];
          this.weatherTimer = 145 + Math.random() * 45;
          this.persistCurrentSave();
          this.ammo = this.maxAmmo;
          this.boostCharge = 1.0;
          this.startWakeUp(false);
          this.applyDynamicAtmosphere(0);
          this.audio.playChime(3);
          this.showBanner(
            'info',
            `Rested · ${formatGameClock(this.save.dayTime)}`,
            `${getDayPhaseLabel(this.save.dayTime)} · ammo & boost cells recharged`
          );
        }
      } else if (this.sleepFade > 0) {
        this.sleepFade = Math.max(0, this.sleepFade - dt * 1.35);
      }

      if (this.wakeUpActive) {
        // First-person stand-up wake-up animation from Safe House upper mezzanine bed toward the city window
        this.wakeUpTimer = Math.min(1.85, this.wakeUpTimer + dt);
        const raw = this.wakeUpTimer / 1.85;
        const u = raw * raw * (3 - 2 * raw);
        const mezzY = this.safeHouse.mezzY;
        const bp = this.safeHouse.bedPos;
        this.position.set(
          THREE.MathUtils.lerp(bp.x - 0.2, bp.x - 4.4, u),
          THREE.MathUtils.lerp(mezzY + 1.55, mezzY + 2.25, Math.sin(u * Math.PI * 0.5)),
          THREE.MathUtils.lerp(bp.z, bp.z + 2.6, u)
        );
        this.yaw = THREE.MathUtils.lerp(1.24, 0.52, u);
        this.pitch = THREE.MathUtils.lerp(-0.14, 0, u);
        this.roll = THREE.MathUtils.lerp(-0.42, 0, u);
        this.lookPitch = THREE.MathUtils.lerp(-0.06, -0.04, u);
        this.lookYaw = 0;
        this.velocity.set(0, 0, 0);
        this.isSprinting = false;
        if (raw >= 1) {
          this.wakeUpActive = false;
          this.roll = 0;
          this.pitch = 0;
        }
      } else if (this.ridingElevator) {
        // Parent player cleanly inside the moving elevator cab (no clipping/sprint; free 360° look!)
        const snap = this.safeHouse.getElevatorSnapshot();
        const ec = this.safeHouse.elevatorCenter;
        this.position.set(ec.x, snap.cabY + 2.25, ec.z);
        this.velocity.set(0, 0, 0);
        this.isSprinting = false;
        this.landedSurfaceY = snap.cabY;
        if (snap.state === 'idle_ground' || snap.state === 'idle_ph') {
          this.ridingElevator = false;
          this.landedOnSafeHouse = snap.floor === 'penthouse';
          this.landedSurfaceY = snap.floor === 'penthouse' ? this.safeHouse.roofY + 0.24 : this.safeHouse.groundY;
          this.emitHud();
        }
      } else if (this.pcFocused && this.safeHouse) {
        // Smooth camera lock onto the powered AEGIS SAFE-01 Desk PC monitor
        const pc = this.safeHouse.getPcInteractables();
        this.position.lerp(pc.focusEyePos, Math.min(1, dt * 8.5));
        this.yaw = THREE.MathUtils.damp(this.yaw, 0, 9, dt);
        this.lookYaw = THREE.MathUtils.damp(this.lookYaw, 0, 9, dt);
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0, 9, dt);
        this.pitch = 0;
        this.roll = 0;
        this.velocity.set(0, 0, 0);
        this.isSprinting = false;
      } else if (!this.pendingRest) {
        // On-foot walking on Safe House rooftop terrace OR anywhere in the city!
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttleInput += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttleInput -= 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput += 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput -= 1;
        throttleInput = THREE.MathUtils.clamp(throttleInput + this.touch.throttle, -1, 1);
        steerInput = THREE.MathUtils.clamp(steerInput + this.touch.steer, -1, 1);

        // Gentle turning when using horizontal stick on foot + forward/back walking & sprinting
        this.yaw += steerInput * 1.45 * dt;
        _forward.set(-Math.sin(this.yaw + this.lookYaw), 0, -Math.cos(this.yaw + this.lookYaw));
        _right.set(Math.cos(this.yaw + this.lookYaw), 0, -Math.sin(this.yaw + this.lookYaw));

        const movingAmt = Math.min(1, Math.abs(throttleInput));
        const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
        this.isSprinting = wantsSprint && movingAmt > 0.15;

        const wantsThrust =
          this.jetpackActive &&
          this.jetpackFuel > 0 &&
          (this.keys.has('Space') || this.touchJetpackThrust);
        this.jetpackThrusting = wantsThrust;

        const prevX = this.position.x;
        const prevZ = this.position.z;
        const sprintBoost = this.sprintBuffSec > 0 ? 1.28 : 1.0;
        const tiredPenalty = this.hunger < 20 || this.thirst < 20 ? 0.78 : 1.0;
        const airMult = wantsThrust || this.position.y - this.landedSurfaceY > 2.8 ? 1.48 : 1.0;
        const walkSpeed = (this.isSprinting ? 18.8 : 11.2) * sprintBoost * tiredPenalty * airMult;
        this.position.x += _forward.x * throttleInput * walkSpeed * dt;
        this.position.z += _forward.z * throttleInput * walkSpeed * dt;

        // Solid collision against retro JET-RENT kiosks, The Hangar Club walls, and ALL active/parked vehicles
        this.jetpacks?.resolveCollision(this.position, 0.72);
        if (this.hangarClub && this.hangarClub.isInsideBounds(this.position)) {
          this.hangarClub.resolveOnFootCollision(this.position, 0.72);
        }
        if (
          this.prologue &&
          this.prologuePhase !== 'inactive' &&
          this.prologue.isCarVisible() &&
          this.position.y < 6.0
        ) {
          this.resolveVehicleOBBCollision(
            this.position,
            0.72,
            this.prologue.carPos.x,
            this.prologue.carPos.z,
            0,
            1.48,
            2.95
          );
        }
        if (
          this.parkedVehicleMesh?.visible &&
          Math.abs(this.position.y - (this.parkedPos.y + 2.25)) < 3.6
        ) {
          const isBike = this.save.activeVehicle === 'viperx';
          this.resolveVehicleOBBCollision(
            this.position,
            0.72,
            this.parkedPos.x,
            this.parkedPos.z,
            this.parkedVehicleMesh.rotation.y,
            isBike ? 0.95 : 1.45,
            isBike ? 2.05 : 2.85
          );
        }
        if (
          this.taxiSummoned &&
          this.taxiArrived &&
          this.summonedTaxiMesh?.visible &&
          Math.abs(this.position.y - (this.taxiPos.y + 2.25)) < 4.0
        ) {
          this.resolveVehicleOBBCollision(
            this.position,
            0.72,
            this.taxiPos.x,
            this.taxiPos.z,
            this.summonedTaxiMesh.rotation.y,
            1.55,
            3.0
          );
        }

        let floorY = this.landedSurfaceY;
        const airborne = this.position.y > this.landedSurfaceY + 2.55 || wantsThrust || this.onFootVy > 0.2;
        if (this.landedOnSafeHouse && !this.jetpackActive) {
          const wb = this.safeHouse.walkBounds;
          this.position.x = THREE.MathUtils.clamp(this.position.x, wb.minX, wb.maxX);
          this.position.z = THREE.MathUtils.clamp(this.position.z, wb.minZ, wb.maxZ);
          this.safeHouse.resolveOnFootCollision(this.position, 0.72);
          floorY = this.safeHouse.getFloorHeight(this.position.x, this.position.z, this.position.y - 2.25);
        } else if (this.landedOnSafeHouse && this.jetpackActive) {
          const wb = this.safeHouse.walkBounds;
          if (this.position.x >= wb.minX && this.position.x <= wb.maxX && this.position.z >= wb.minZ && this.position.z <= wb.maxZ) {
            floorY = this.safeHouse.getFloorHeight(this.position.x, this.position.z, this.position.y - 2.25);
          } else {
            this.landedOnSafeHouse = false;
            const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y - 2.25 + 1.2);
            floorY = Math.max(0.28, surf.y);
          }
        } else {
          const maxOnFootZ = this.prologuePhase !== 'inactive' ? 2100 : 880;
          this.position.x = THREE.MathUtils.clamp(this.position.x, -880, 880);
          this.position.z = THREE.MathUtils.clamp(this.position.z, -880, maxOnFootZ);
          if (this.position.y < 14 && this.position.x >= 54 && this.position.x <= 118 && this.position.z >= 54 && this.position.z <= 114) {
            this.safeHouse.resolveOnFootCollision(this.position, 0.72);
          }
          const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y - 2.25 + 1.2);
          // Prevent walking off tall ledges unless flying with a jetpack
          if (!this.jetpackActive && !airborne && this.landedSurfaceY > 4 && surf.y < this.landedSurfaceY - 2.5) {
            this.position.x = prevX;
            this.position.z = prevZ;
          } else {
            floorY = this.position.y < 14 ? Math.max(0.28, surf.y) : surf.y;
            this.landedSurfaceY = floorY;
          }
        }

        let bobY = 0;
        if (!airborne && movingAmt > 0.12) {
          const freq = this.isSprinting ? 11.5 : 7.0;
          this.stepPhase += dt * freq;
          const stepSin = Math.sin(this.stepPhase);
          bobY = Math.abs(stepSin) * (this.isSprinting ? 0.17 : 0.085) * movingAmt;
          const sign = stepSin >= 0 ? 1 : -1;
          if (sign !== this.lastStepSign && sign < 0) {
            this.audio.playFootstep(this.isSprinting);
          }
          this.lastStepSign = sign;
        }

        const targetEyeY = floorY + 2.25 + bobY;
        if (wantsThrust) {
          // Ray Gunn jetpack thrust cancels gravity & resets fallStartY!
          this.onFootVy = Math.min(26, this.onFootVy + 52 * dt);
          this.position.y = Math.min(MAX_ALTITUDE, this.position.y + this.onFootVy * dt);
          this.fallStartY = this.position.y;
          this.jetpackFuel = Math.max(0, this.jetpackFuel - 13.5 * dt);
          this.jetpackPuffAccum += dt;
          this.jetpackSfxAccum += dt;
          if (this.jetpackPuffAccum >= 0.075) {
            this.jetpackPuffAccum = 0;
            this.jetpacks?.spawnExhaustPuff(
              _jetpackPuffPos.set(this.position.x, this.position.y - 1.35, this.position.z),
              this.jetpackFuel < 20 ? 0xfbbf24 : 0x22d3ee,
              1.05
            );
          }
          if (this.jetpackSfxAccum >= 0.22) {
            this.jetpackSfxAccum = 0;
            this.audio.playJetpackBurst();
          }
          if (this.jetpackFuel <= 0) {
            this.showBanner('fail', 'JETPACK FUEL EMPTY', 'Gravity engaged — brace for impact!');
          }
          this.pitch = THREE.MathUtils.damp(this.pitch, 0.04, 6, dt);
        } else if (this.position.y > targetEyeY + 0.18 || this.onFootVy > 0.2) {
          // Real gravity & falling when airborne without thrust
          if (this.fallStartY < this.position.y) this.fallStartY = this.position.y;
          this.onFootVy = Math.max(-52, this.onFootVy - 28 * dt);
          this.position.y += this.onFootVy * dt;
          if (this.position.y <= targetEyeY) {
            const dropDist = Math.max(0, this.fallStartY - targetEyeY);
            const impactVy = this.onFootVy;
            this.position.y = targetEyeY;
            this.onFootVy = 0;
            this.fallStartY = targetEyeY;
            if (dropDist > 30 || impactVy < -30) {
              this.audio.playFallThud(true);
              this.bumpShake = 0.65;
              this.showBanner('fail', 'Hard Impact — Medical Recovery', 'Respawned on street · feather jetpack before touchdown');
              this.position.set(84, 2.53, 121.6);
              this.landedOnSafeHouse = false;
              this.landedSurfaceY = 0.28;
              this.jetpackActive = false;
              this.jetpackFuel = 0;
              this.fallStartY = 2.53;
            } else if (dropDist > 8) {
              this.audio.playFallThud(false);
              this.bumpShake = 0.18;
            }
          }
          this.pitch = THREE.MathUtils.damp(this.pitch, 0, 8, dt);
        } else {
          this.position.y = THREE.MathUtils.damp(this.position.y, targetEyeY, 14, dt);
          this.onFootVy = 0;
          this.fallStartY = targetEyeY;
          this.pitch = 0;
        }
        this.roll = 0;
        this.velocity.set(0, this.onFootVy, 0);

        // Detect nearby JET-RENT kiosk, Blackjack NPC & Hangar Club elevator
        this.nearJetpackStall = this.jetpacks?.getNearestStall(this.position) ?? null;
        this.nearBlackjack = this.hangarClub?.isNearBlackjack(this.position) ?? false;
        this.nearClubElevator = this.hangarClub?.isNearElevator(this.position) ?? null;
      }

      // Slow automatic cell recharge after pausing fire
      if (this.ammo < this.maxAmmo) {
        this.ammoRechargeTimer -= dt;
        if (this.ammoRechargeTimer <= 0) {
          this.ammo = Math.min(this.maxAmmo, this.ammo + 1);
          this.ammoRechargeTimer = 0.35;
        }
      }

      // Expanded boarding radius (9.8m) to match the larger 1.42x hovercar exterior chassis!
      const distCar = Math.hypot(this.position.x - this.parkedPos.x, this.position.z - this.parkedPos.z);
      this.nearParkedVehicle =
        this.remoteReturnStatus !== 'returning' &&
        distCar < 9.8 &&
        Math.abs(this.position.y - (this.parkedPos.y + 2.25)) < 2.8;
      this.canLandPad = null;
      this.approachingSafeHouse = false;
      this.autoLanded = false;

      // Detect nearby interactive city storefront (Supermarket, Bank, Cafe, Clinic)
      let foundSpot: CitySpotInfo | null = null;
      if (this.city && this.position.y < 14) {
        let bestDist = Infinity;
        for (const sp of this.city.spots) {
          const d = Math.hypot(this.position.x - sp.position.x, this.position.z - sp.position.z);
          if (d < sp.interactRadius && d < bestDist) {
            bestDist = d;
            foundSpot = sp;
          }
        }
      }
      this.nearSpot = foundSpot;
    } else if (this.mode === 'drone' && this.miniDrone) {
      // Micro-collision FPV Mini-Drone flight loop (0.25m radius)
      const d = this.miniDrone;
      let fIn = 0;
      let sIn = 0;
      let vIn = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fIn += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fIn -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) sIn += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) sIn -= 1;
      if (this.keys.has('Space') || this.keys.has('KeyE') || this.touchDroneUp) vIn += 1;
      if (this.keys.has('ShiftLeft') || this.keys.has('KeyQ') || this.touchDroneDown) vIn -= 1;
      fIn = THREE.MathUtils.clamp(fIn + this.touch.throttle, -1, 1);
      sIn = THREE.MathUtils.clamp(sIn + this.touch.steer, -1, 1);

      d.yaw += sIn * 2.1 * dt;
      d.pitch = THREE.MathUtils.clamp(this.lookPitch, -0.85, 0.65);
      const speed = 17.5;
      d.position.x += -Math.sin(d.yaw) * fIn * speed * dt;
      d.position.z += -Math.cos(d.yaw) * fIn * speed * dt;
      d.position.y = THREE.MathUtils.clamp(d.position.y + vIn * 12.0 * dt, 0.6, MAX_ALTITUDE);

      // Signal tether & battery drain
      const dist = d.position.distanceTo(this.droneAnchorPos);
      d.signal = Math.max(0, Math.min(100, Math.round((1 - Math.max(0, dist - 80) / (DRONE_MAX_RANGE - 80)) * 100)));
      d.battery = Math.max(0, d.battery - 1.1 * dt);
      if (d.battery <= 0 || dist > DRONE_MAX_RANGE) {
        this.recallMiniDrone();
        this.showBanner('fail', dist > DRONE_MAX_RANGE ? 'Signal Lost' : 'Battery Depleted', 'Drone auto-returned to wrist link');
      } else {
        this.position.copy(d.position);
        this.yaw = d.yaw;
        this.pitch = d.pitch;
        this.roll = 0;
        this.velocity.set(0, 0, 0);
      }
    } else if (this.mode === 'taxiRide') {
      // Smooth autonomous Aero-Taxi flight between start & destination
      this.taxiRideProgress = Math.min(1, this.taxiRideProgress + dt * 0.11);
      const t = this.taxiRideProgress;
      const smooth = t * t * (3 - 2 * t);
      this.position.lerpVectors(this.taxiRideStart, this.taxiRideDest, smooth);
      this.position.y += Math.sin(t * Math.PI) * 32; // scenic high arc!

      _forward.subVectors(this.taxiRideDest, this.taxiRideStart);
      if (_forward.lengthSq() > 1) {
        this.yaw = Math.atan2(-_forward.x, -_forward.z);
      }
      this.pitch = -0.02 + Math.cos(t * Math.PI) * 0.06;
      this.roll = 0;
      this.velocity.set(0, 0, -32);

      if (this.taxiRideProgress >= 1) {
        this.finishTaxiRide();
      }
    } else {
      // Standard First-Person Flight Mode (Spectre V1 / Viper-X Hoverbike / Phantom-GT)
      const spec = VEHICLE_SPECS.find((v) => v.id === this.save.activeVehicle) ?? VEHICLE_SPECS[0];
      const isDriver = this.seat === 'driver';

      if (this.prologuePhase === 'border_drive' && this.mode === 'playing') {
        // Chauffeured VEX drive from rendezvous bay straight to Border Gate 04 scanner arch (borderZ + 13 = 863)
        this.seat = 'passenger';
        const stopZ = (this.prologue?.borderZ ?? 850) + 13.0;
        const remZ = Math.max(0, this.position.z - stopZ);
        // Steady ~50-56 km/h (15.5 m/s) desert highway cruise, braking smoothly within 52m of Border Gate 04
        const targetSpeedMs =
          remZ > 52
            ? 15.5
            : remZ > 2.5
              ? THREE.MathUtils.clamp(remZ * 0.30, 3.8, 15.5)
              : 0;
        const curFwdSpeed = Math.max(0, -this.velocity.z);
        throttleInput =
          targetSpeedMs <= 0.1
            ? 0
            : curFwdSpeed < targetSpeedMs - 0.5
              ? THREE.MathUtils.clamp((targetSpeedMs - curFwdSpeed) * 0.28, 0.38, 0.95)
              : curFwdSpeed > targetSpeedMs + 0.8
                ? -THREE.MathUtils.clamp((curFwdSpeed - targetSpeedMs) * 0.22, 0.18, 0.75)
                : 0.42;
        steerInput = 0;
        verticalInput = 0;
        this.throttleSetting = 0;
        this.switches.ignition = true;
        this.switches.autopilot = false;
      } else if (this.prologuePhase === 'wave2' && this.mode === 'playing') {
        // Role Swap Wave 2: VEX drives evasively north along the highway while player aims & shoots!
        this.seat = 'passenger';
        throttleInput = 0;
        steerInput = 0;
        verticalInput = 0;
        this.throttleSetting = 0;
        this.switches.ignition = true;
        this.switches.autopilot = false;
        this.switches.windowsDown = true;
      } else if (isDriver) {
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttleInput += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttleInput -= 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput += 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput -= 1;
        if (!this.drivingPrologueCar) {
          if (this.keys.has('Space') || this.keys.has('KeyE')) verticalInput += 1;
          if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyQ')) verticalInput -= 1;
        }

        throttleInput = THREE.MathUtils.clamp(throttleInput + this.touch.throttle + this.throttleSetting, -1, 1);
        steerInput = THREE.MathUtils.clamp(steerInput + this.touch.steer, -1, 1);
        verticalInput = this.drivingPrologueCar
          ? 0
          : THREE.MathUtils.clamp(verticalInput + this.touch.vertical, -1, 1);

        if (this.roofFocused && (Math.abs(steerInput) > 0.14 || Math.abs(this.touch.throttle) > 0.14)) {
          this.roofFocused = false;
          this.recenterActive = true;
        }
        // One-handed flying safety: softly damp aggressive yaw/roll while viewing the wrist hologram
        if (this.watchOpen) {
          steerInput *= 0.25;
          throttleInput *= 0.55;
          this.roll = THREE.MathUtils.damp(this.roll, 0, 4.5, dt);
        }
      } else {
        // Strict Passenger / Rear Seat Lock: zero manual input, keep engine & Autopilot engaged!
        throttleInput = 0;
        steerInput = 0;
        verticalInput = 0;
        this.throttleSetting = 0;
        this.switches.ignition = true;
        if (!this.switches.autopilot) {
          this.switches.autopilot = true;
          this.autopilotPhase = 'cruise';
          if (!this.autopilotLabel) this.autopilotLabel = this.autopilotDest?.name ?? 'Scenic Cruise';
        }
      }

      if (this.ignitionWarnCooldown > 0) this.ignitionWarnCooldown -= dt;
      const ignitionOn = this.switches.ignition;
      if (!ignitionOn) {
        const triedMove =
          Math.abs(throttleInput) > 0.2 || Math.abs(verticalInput) > 0.2 || this.touch.boost || this.keys.has('KeyF');
        if (triedMove && this.ignitionWarnCooldown <= 0) {
          this.showBanner('info', 'Ignition Off', 'Press [I] or tap START ENGINE to power turbines');
          this.ignitionWarnCooldown = 2.6;
          this.emitHud();
        }
        throttleInput = 0;
        steerInput = 0;
        verticalInput = 0;
        this.throttleSetting = 0;
        this.isBoosting = false;
        this.switches.autopilot = false;
        this.autopilotLabel = '';
      }

      // 3-Stage Corridor-Aware Autopilot: Climb -> Cruise & Whisker Avoidance -> Final Approach & Settle.
      // Includes stuck recovery & instant manual handback when the pilot steers or adjusts throttle.
      if (this.switches.autopilot && ignitionOn) {
        const manualOverride =
          isDriver &&
          (Math.abs(throttleInput) > 0.14 || Math.abs(steerInput) > 0.14 || Math.abs(verticalInput) > 0.14);
        if (manualOverride) {
          this.clearAutopilot();
          this.showBanner('info', 'Manual Control', 'Autopilot disengaged');
        } else {
          let tx = 0;
          let ty = 135;
          let tz = 0;
          let hasExplicitDest = false;
          let isPadDest = false;

          if (this.autopilotDest) {
            tx = this.autopilotDest.x;
            tz = this.autopilotDest.z;
            ty = this.autopilotDest.y ?? 155;
            hasExplicitDest = true;
            isPadDest = Boolean(this.autopilotDest.isPad);
            this.autopilotLabel = this.autopilotDest.name;
          } else if (this.missions && this.missions.getTargetWorldPos(_targetWorld)) {
            tx = _targetWorld.x;
            ty = _targetWorld.y;
            tz = _targetWorld.z;
            hasExplicitDest = true;
            this.autopilotLabel = 'Mission Target';
          } else {
            // Smooth scenic loop around the skyline & holo globe district
            this.autopilotCruiseAngle += dt * 0.13;
            const orbitR = 280;
            tx = Math.cos(this.autopilotCruiseAngle) * orbitR;
            tz = Math.sin(this.autopilotCruiseAngle) * orbitR;
            ty = 128 + Math.sin(this.elapsed * 0.28) * 24;
            this.autopilotPhase = 'cruise';
            this.autopilotLabel = 'Scenic Cruise';
          }

          const dx = tx - this.position.x;
          const dz = tz - this.position.z;
          const distXZ = Math.hypot(dx, dz);
          const dist3D = Math.hypot(dx, ty - this.position.y, dz);
          this.autopilotDestDist = hasExplicitDest ? dist3D : 0;
          const cruiseSpeedMs = Math.max(12, this.velocity.length() || 34);
          this.autopilotEtaSec = hasExplicitDest ? dist3D / cruiseSpeedMs : 0;

          // Stuck & penetration recovery: lift & re-acquire waypoint if progress stalls ~2.5s or colliding
          let penetrating = false;
          if (this.city) {
            for (let i = 0; i < this.city.colliders.length; i++) {
              if (this.pointHitsCollider(this.position.x, this.position.y, this.position.z, this.city.colliders[i], 4.2)) {
                penetrating = true;
                break;
              }
            }
          }
          if (hasExplicitDest && this.autopilotPhase !== 'hover' && this.autopilotPhase !== 'landed') {
            if (this.stuckLiftTimer > 0 || penetrating) {
              if (penetrating && this.stuckLiftTimer <= 0) this.stuckLiftTimer = 1.6;
              this.stuckLiftTimer -= dt;
              verticalInput = 1;
              throttleInput = penetrating ? -0.25 : 0.12;
              this.autopilotPhase = 'avoid';
            } else if (this.position.distanceTo(this.stuckRefPos) < 2.2) {
              this.stuckTimer += dt;
              if (this.stuckTimer > 2.5) {
                this.stuckTimer = 0;
                this.stuckLiftTimer = 1.9;
              }
            } else {
              this.stuckTimer = 0;
              this.stuckRefPos.copy(this.position);
            }
          }

          if (this.stuckLiftTimer <= 0) {
            if (this.apDodgeTimer > 0) this.apDodgeTimer = Math.max(0, this.apDodgeTimer - dt);

            // Safe transit corridor altitude above every building along the path + generous buffer
            let targetAlt = ty;
            if (hasExplicitDest && distXZ > 36) {
              targetAlt = this.computeCorridorSafeAlt(this.position.x, this.position.z, tx, tz, ty);
            }

            // Lookahead distance scales dynamically with current speed so fast flight reacts early!
            const speedNow = this.velocity.length();
            const lookaheadDist = THREE.MathUtils.clamp(68 + speedNow * 1.15, 72, 138);
            const feel = distXZ > 18 ? this.sampleFeelerObstacles(this.position, this.yaw, lookaheadDist, 10.5) : {
              hitCenter: false,
              hitLeft: false,
              hitRight: false,
              hitUp: false,
              maxHitY: this.position.y,
              minClearFrac: 1,
              leftClearScore: 1,
              rightClearScore: 1,
            };
            const avoiding = feel.hitCenter || feel.hitLeft || feel.hitRight;
            let steerBias = 0;
            if (avoiding) {
              // Pick the genuinely more open corridor and COMMIT for 1.4s (prevents wall-oscillation!)
              if (this.apDodgeTimer <= 0 || this.apDodgeDir === 0) {
                this.apDodgeDir = feel.leftClearScore >= feel.rightClearScore ? 1 : -1;
                this.apDodgeTimer = 1.4;
              }
              const urgency = 1.85 - feel.minClearFrac * 1.05;
              if (feel.hitLeft && !feel.hitRight) {
                steerBias = -urgency;
                this.apDodgeDir = -1;
              } else if (feel.hitRight && !feel.hitLeft) {
                steerBias = urgency;
                this.apDodgeDir = 1;
              } else {
                steerBias = this.apDodgeDir * urgency;
              }
              // Only climb aggressively if the blocker rises close to ceiling; otherwise glide around or over
              targetAlt = Math.max(targetAlt, Math.min(310, feel.maxHitY + 30));
            } else if (this.apDodgeTimer <= 0) {
              this.apDodgeDir = 0;
            }

            // Auto-landing lock: only descend inside landing radius when downward clearance is unobstructed
            const landingRadius = isPadDest ? 16 : 24;
            const downClear = !hasExplicitDest || this.isDownwardClear(this.position.x, this.position.y, this.position.z, ty);
            const targetYaw = Math.atan2(-dx, -dz);
            let diff = targetYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;

            if (hasExplicitDest && distXZ < 85) {
              // Velocity-aware approach braking so hovercar glides smoothly to dead-center instead of orbiting!
              const horizVel = Math.hypot(this.velocity.x, this.velocity.z);
              const desiredSpeed = THREE.MathUtils.clamp(distXZ * 0.72, 0, isPadDest ? 38 : 42);
              if (distXZ <= landingRadius && downClear) {
                this.autopilotPhase = 'final';
                targetAlt = ty + (isPadDest ? this.getLandingHeightOffset() : 0);
                // Actively bleed residual horizontal drift over the pad
                this.velocity.x = THREE.MathUtils.damp(this.velocity.x, dx * 0.55, 3.8, dt);
                this.velocity.z = THREE.MathUtils.damp(this.velocity.z, dz * 0.55, 3.8, dt);
              } else {
                this.autopilotPhase = avoiding ? 'avoid' : 'cruise';
                targetAlt = Math.max(
                  ty + (distXZ > 28 ? 22 : 6),
                  this.computeCorridorSafeAlt(this.position.x, this.position.z, tx, tz, ty)
                );
              }

              if (distXZ <= landingRadius && downClear && dist3D < 7.5 && speedNow < 11) {
                if (isPadDest) {
                  const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y + 4);
                  this.autoLanded = true;
                  this.landedSurfaceY = surf.y;
                  this.landedSurfaceName = surf.name;
                  this.landedOnSafeHouse = surf.isSafeHouse;
                  this.throttleSetting = 0;
                  this.velocity.set(0, 0, 0);
                  this.hoverAltitude = surf.y + this.getLandingHeightOffset();
                  this.autopilotPhase = 'landed';
                  this.switches.autopilot = false;
                  this.apDodgeDir = 0;
                  this.apDodgeTimer = 0;
                  this.deskPc.addLog(formatGameClock(this.save.dayTime), 'auto', `Auto-landed at ${this.autopilotLabel}.`);
                  this.audio.playTurbineSpinDown();
                  this.showBanner('complete', `Arrived · ${this.autopilotLabel}`, 'Auto-landed safely');
                } else {
                  this.autopilotPhase = 'hover';
                  this.hoverAltitude = ty;
                  this.throttleSetting = 0;
                  throttleInput = 0;
                  steerInput = 0;
                  verticalInput = 0;
                }
              } else {
                steerInput = THREE.MathUtils.clamp(diff * 1.9 + steerBias, -1, 1);
                const turnPenalty = Math.max(0.28, 1 - Math.abs(diff) / Math.PI);
                if (horizVel > desiredSpeed + 3.5) {
                  // Gently brake when arriving too hot
                  throttleInput = -THREE.MathUtils.clamp((horizVel - desiredSpeed) * 0.06, 0.08, 0.45);
                } else {
                  const throttleCap = avoiding ? Math.max(0.14, feel.minClearFrac * 0.42) : 0.62;
                  throttleInput = THREE.MathUtils.clamp((distXZ - 2) / 52, 0.06, throttleCap) * turnPenalty;
                }
                verticalInput = THREE.MathUtils.clamp((targetAlt - this.position.y) * 0.14, -0.78, 0.95);
              }
            } else {
              if (hasExplicitDest && distXZ > 45 && this.position.y < targetAlt - 18) {
                this.autopilotPhase = 'climb';
              } else if (avoiding) {
                this.autopilotPhase = 'avoid';
              } else {
                this.autopilotPhase = 'cruise';
              }
              steerInput = THREE.MathUtils.clamp(diff * 2.05 + steerBias, -1, 1);
              const alignFactor = Math.max(0.35, 1 - Math.abs(diff) * 0.55);
              const speedScale = avoiding ? Math.max(0.22, feel.minClearFrac * 0.58) : 1.0;
              throttleInput = (this.autopilotPhase === 'climb' ? 0.34 : 0.84) * speedScale * alignFactor;
              verticalInput = THREE.MathUtils.clamp((targetAlt - this.position.y) * 0.12, -0.9, 1.0);
            }
          }
        }
      } else {
        this.autopilotLabel = '';
        if (this.autopilotPhase !== 'landed') this.autopilotPhase = 'idle';
      }

      const wantsBoost =
        isDriver &&
        this.switches.ignition &&
        this.switches.boostArmed &&
        (this.keys.has('KeyF') || this.keys.has('MouseRightBoost') || this.touch.boost);

      const extBat = this.save.ownedTechModules.includes('extendedBattery');
      const drainRate = Math.max(0.1, (spec.boostDrain - this.save.boostUpgradeLevel * 0.045) * (extBat ? 0.714 : 1));
      const regenRate = (spec.boostRegen + this.save.boostUpgradeLevel * 0.05) * (extBat ? 1.15 : 1);
      if (wantsBoost && this.boostCharge > 0.04 && throttleInput >= 0) {
        this.isBoosting = true;
        this.boostCharge = Math.max(0, this.boostCharge - drainRate * dt);
        throttleInput = Math.max(throttleInput, 1);
      } else {
        this.isBoosting = false;
        this.boostCharge = Math.min(1, this.boostCharge + regenRate * dt);
      }

      // Sample live ground height to drive continuous groundBlend (0 = full flight, 1 = ground cruise)
      const groundSurf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y);
      const rideOffset = this.drivingPrologueCar ? 1.15 : this.getLandingHeightOffset();
      const aglNow = Math.max(0, this.position.y - groundSurf.y - rideOffset);
      const targetGroundBlend = this.drivingPrologueCar ? 1 : THREE.MathUtils.clamp(1 - aglNow / 8.0, 0, 1);
      this.groundBlend = THREE.MathUtils.damp(this.groundBlend, targetGroundBlend, 7.5, dt);

      // Blend tighter steering & grounded roll on road vs wide banking arcs in flight
      const blendedTurnRate = spec.turnRate * (1 + this.groundBlend * 0.28);
      const blendedBank = spec.bankAngle * (1 - this.groundBlend * 0.48);

      if (this.prologuePhase === 'border_drive' && this.mode === 'playing') {
        // VEX smoothly centers car on highway lane & rolls straight toward the border scanner arch
        this.position.x = THREE.MathUtils.damp(this.position.x, 0, 3.0, dt);
        this.yaw = THREE.MathUtils.damp(this.yaw, 0, 5.0, dt);
        this.roll = THREE.MathUtils.damp(this.roll, 0, 6.0, dt);
        this.pitch = THREE.MathUtils.damp(this.pitch, 0, 6.0, dt);
      } else if (this.prologuePhase === 'wave2' && this.mode === 'playing') {
        // VEX evasive AI steering north along highway lane while player shoots!
        const evadeX = Math.sin(this.elapsed * 0.95) * 6.5;
        this.position.x = THREE.MathUtils.damp(this.position.x, evadeX, 2.2, dt);
        this.yaw = THREE.MathUtils.damp(this.yaw, 0, 4.5, dt);
        this.roll = THREE.MathUtils.damp(this.roll, Math.cos(this.elapsed * 0.95) * 0.08, 4, dt);
        this.pitch = THREE.MathUtils.damp(this.pitch, 0, 6, dt);
        throttleInput = 0.68;
      } else {
        this.yaw += steerInput * blendedTurnRate * dt;
      }
      if (!this.switches.ignition && !this.autoLanded) {
        // Dramatic unpowered falling attitude: nose dips toward the ground with air-buffet sway
        const fallRatio = THREE.MathUtils.clamp(-this.velocity.y / 38, 0, 1);
        const dropPitch = THREE.MathUtils.clamp(-0.08 + this.velocity.y * 0.015, -0.62, 0.04);
        const buffetRoll = Math.sin(this.elapsed * 3.8) * 0.14 * fallRatio;
        this.roll = THREE.MathUtils.damp(this.roll, buffetRoll, 3.0, dt);
        this.pitch = THREE.MathUtils.damp(this.pitch, dropPitch, 2.8, dt);
        if (fallRatio > 0.2) {
          this.bumpShake = Math.max(this.bumpShake, fallRatio * 0.16);
        }
      } else if (this.prologuePhase !== 'wave2') {
        this.roll = THREE.MathUtils.damp(
          this.roll,
          steerInput * blendedBank,
          this.drivingPrologueCar ? 9.5 : this.switches.hoverLock ? 7.5 : 4.2,
          dt
        );

        // Natural aerodynamic pitch: flare toward level as groundBlend approaches 1!
        const vertPitch = this.drivingPrologueCar
          ? 0
          : verticalInput > 0
            ? verticalInput * 0.39
            : verticalInput < 0
              ? verticalInput * 0.46
              : 0;
        const cruiseNosePitch = Math.abs(verticalInput) < 0.05 && !this.switches.hoverLock && !this.drivingPrologueCar
          ? -throttleInput * (spec.isBike ? 0.09 : 0.05)
          : 0;
        const flareScale = 1 - this.groundBlend * 0.65;
        const targetPitch = THREE.MathUtils.clamp((vertPitch + cruiseNosePitch) * flareScale, -0.48, 0.42);
        this.pitch = THREE.MathUtils.damp(
          this.pitch,
          targetPitch,
          this.drivingPrologueCar ? 10 : Math.abs(verticalInput) > 0.05 ? 5.6 : this.switches.hoverLock ? 7.2 : 4.2,
          dt
        );
      }

      const diveAmount = Math.max(0, -this.pitch);
      const diveAccel = this.switches.ignition ? diveAmount * 68 : 0;
      const overdrive = this.save.ownedTechModules.includes('overdriveCore');
      const maxSpeedBonus = this.save.speedUpgradeLevel * 12;
      const accel =
        ((this.isBoosting ? spec.accel * 1.75 : spec.accel) + this.save.speedUpgradeLevel * 10) *
        (overdrive ? 1.22 : 1);
      const maxSpeed =
        ((this.isBoosting ? spec.boostMaxSpeed : spec.maxSpeed) + maxSpeedBonus + diveAmount * 48) *
        (overdrive ? 1.22 : 1);

      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const fwdVelNow = this.velocity.x * _forward.x + this.velocity.z * _forward.z;
      // Active air-brake thrust when pulling back while moving forward (makes slowing down to land crisp & responsive!)
      const isActiveBraking = throttleInput < -0.08 && fwdVelNow > 1.5;
      const thrustMult = isActiveBraking ? 2.15 : 1.0;
      this.velocity.x += _forward.x * (throttleInput * accel * thrustMult + diveAccel) * dt;
      this.velocity.z += _forward.z * (throttleInput * accel * thrustMult + diveAccel) * dt;

      // Active Ground-Only PROLOGUE_CAR lock vs Spectre V1 Ground-Effect Flare & Flight
      if (this.drivingPrologueCar) {
        this.velocity.y = 0;
        const roadY = groundSurf.y + rideOffset;
        // Clamp strictly to road/terrain height + fixed ride height with smooth suspension
        this.position.y = THREE.MathUtils.damp(this.position.y, roadY, 12.0, dt);
        this.hoverAltitude = roadY;
        if (this.prologuePhase === 'border_drive' || this.prologuePhase === 'border_scan' || this.prologuePhase === 'border_bribe_take' || this.prologuePhase === 'border_bribe_hand') {
          // Hold car cleanly right in front of the locked Border Gate 04 blast door until bribe clears it
          const holdZ = (this.prologue?.borderZ ?? 850) + 7.0;
          if (!this.prologue?.borderCleared() && this.position.z < holdZ) {
            this.position.z = holdZ;
            this.velocity.z = Math.max(0, this.velocity.z);
          }
        }
      } else {
        const vertMult = verticalInput < 0 ? 1.28 : 1.0;
        if (!this.switches.ignition) {
          if (!this.autoLanded) {
            this.velocity.y -= 28.0 * dt;
          } else {
            this.velocity.y = 0;
          }
        } else if (this.switches.hoverLock) {
          if (Math.abs(verticalInput) > 0.05) {
            this.velocity.y += verticalInput * spec.verticalSpeed * vertMult * dt;
            this.hoverAltitude = this.position.y;
          } else {
            this.velocity.y = 0;
            if (!this.autoLanded) {
              this.position.y = THREE.MathUtils.damp(this.position.y, this.hoverAltitude, 8.5, dt);
            }
          }
        } else {
          this.velocity.y += verticalInput * spec.verticalSpeed * vertMult * dt;
          // Gentle gravity settle when hovering freely with Hover Lock OFF
          if (Math.abs(verticalInput) < 0.05 && !this.autoLanded) {
            this.velocity.y -= 2.2 * dt;
          }
        }

        // Ground-effect flare cushion when descending below 8m AGL (smooth settle, zero hard snap!)
        if (aglNow < 8.0 && this.velocity.y < 0 && this.switches.ignition) {
          const flareStrength = (1 - aglNow / 8.0) * 5.2;
          this.velocity.y *= Math.exp(-flareStrength * dt);
        }
        const minCushionY = groundSurf.y + rideOffset;
        if (this.position.y < minCushionY + 0.35 && this.switches.ignition && verticalInput <= 0) {
          const springForce = (minCushionY - this.position.y) * 18.0 - this.velocity.y * 5.5;
          this.velocity.y += springForce * dt;
          this.position.y = Math.max(minCushionY - 0.15, this.position.y);
          this.hoverAltitude = Math.max(this.hoverAltitude, minCushionY);
        }
      }

      // Strong landing-approach damping when off-throttle, braking, low AGL, or near safe house pad
      const lowApproachAssist = !this.drivingPrologueCar && (aglNow < 28 || this.approachingSafeHouse);
      const baseHDamp = !this.switches.ignition
        ? 0.28
        : this.prologuePhase === 'border_drive'
          ? 0.95
          : this.drivingPrologueCar
            ? 2.8
            : isActiveBraking
              ? 4.6
              : Math.abs(throttleInput) < 0.08
                ? (lowApproachAssist ? 4.1 : 2.9)
                : this.switches.hoverLock
                  ? 2.4
                  : 1.65;
      const hDamp = Math.exp(-baseHDamp * dt);
      const vDamp = Math.exp(-(!this.switches.ignition ? 0.16 : verticalInput < 0 ? 2.4 : this.switches.hoverLock ? 4.6 : 2.3) * dt);
      this.velocity.x *= hDamp;
      this.velocity.z *= hDamp;
      this.velocity.y *= this.drivingPrologueCar ? 0 : vDamp;

      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (hSpeed > maxSpeed) {
        const s = maxSpeed / hSpeed;
        this.velocity.x *= s;
        this.velocity.z *= s;
      }

      const prevVy = this.velocity.y;
      this.position.addScaledVector(this.velocity, dt);
      if (this.drivingPrologueCar) {
        // Re-lock vertically right after position integration so road hugging stays rock-solid
        this.position.y = THREE.MathUtils.damp(this.position.y, groundSurf.y + rideOffset, 16.0, dt);
      }
      if (this.city) {
        this.resolveCollisions(this.city.colliders);
        if (this.trafficHeatCooldown > 0) this.trafficHeatCooldown -= dt;
        const speedNow = Math.hypot(this.velocity.x, this.velocity.z);
        if (speedNow > 24 && this.trafficHeatCooldown <= 0 && !this.drivingPrologueCar && this.city.checkTrafficCollision(this.position, 4.4)) {
          this.trafficHeatCooldown = 5.5;
          this.bumpShake = Math.max(this.bumpShake, 0.72);
          this.audio.playBump();
          this.velocity.multiplyScalar(0.58);
          this.addHeat(1, 'Hit-and-run traffic collision');
        }
      }
      // Hard impact detection when slamming into street or rooftop with engine OFF
      if (!this.switches.ignition && !this.autoLanded && prevVy < -11 && this.velocity.y > prevVy + 8) {
        this.bumpShake = Math.min(1.6, Math.max(this.bumpShake, Math.abs(prevVy) * 0.04));
        this.audio.playBump();
        this.velocity.x *= 0.45;
        this.velocity.z *= 0.45;
        const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y);
        if (this.position.y - surf.y <= this.getLandingHeightOffset() + 2.8) {
          this.autoLanded = true;
          this.landedSurfaceY = surf.y;
          this.landedSurfaceName = surf.name;
          this.landedOnSafeHouse = surf.isSafeHouse;
          this.velocity.set(0, 0, 0);
          this.hoverAltitude = surf.y + this.getLandingHeightOffset();
          this.showBanner('fail', `Hard Impact · ${surf.name}`, 'Tap the 3D START/STOP button or [I] to restart');
          this.emitHud();
        }
      }
      if (this.switches.hoverLock && this.switches.ignition && Math.abs(verticalInput) > 0.05) {
        this.hoverAltitude = this.position.y;
      }

      // Universal Landing ("Land Anywhere") + AEGIS SAFE-01 Approach Funnel!
      const speedKmhNow = this.velocity.length() * 3.2;
      const landingOffset = this.getLandingHeightOffset();
      const manualLiftoff =
        Math.abs(throttleInput) > 0.18 || verticalInput > 0.15 || this.isBoosting;

      if (this.safeHouse) {
        const altAbovePad = this.position.y - this.safeHouse.roofY;
        const dist3D = this.position.distanceTo(this.safeHouse.padCenter);
        this.safeHouseDist = dist3D;
        this.approachingSafeHouse = dist3D < 46 && altAbovePad > -6 && altAbovePad < 34;
      }

      if (this.autoLanded && !manualLiftoff) {
        this.position.y = THREE.MathUtils.damp(this.position.y, this.landedSurfaceY + landingOffset, 6.0, dt);
        if (this.landedOnSafeHouse && this.safeHouse) {
          this.position.x = THREE.MathUtils.damp(this.position.x, this.safeHouse.padCenter.x, 4.5, dt);
          this.position.z = THREE.MathUtils.damp(this.position.z, this.safeHouse.padCenter.z, 4.5, dt);
        }
        this.velocity.set(0, 0, 0);
        this.pitch = THREE.MathUtils.damp(this.pitch, 0, 7, dt);
        this.roll = THREE.MathUtils.damp(this.roll, 0, 7, dt);
        this.canLandPad = this.landedSurfaceName;
      } else {
        if (manualLiftoff) {
          this.autoLanded = false;
          this.hoverAltitude = this.position.y;
        }
        // Generous landing scan & soft magnetic pad centering — ONLY in city after prologue exit!
        const canTriggerCityLanding =
          this.prologuePhase === 'inactive' &&
          !this.drivingPrologueCar &&
          this.worldZone === 'city' &&
          this.seat === 'driver';
        if (canTriggerCityLanding && speedKmhNow < 82) {
          const surf = this.sampleGroundSurface(this.position.x, this.position.z, this.position.y);
          const clearance = this.position.y - surf.y - landingOffset;
          if (clearance >= -1.2 && clearance <= 3.6 && speedKmhNow < 38) {
            if (!this.autoLanded) {
              this.autoLanded = true;
              this.landedSurfaceY = surf.y;
              this.landedSurfaceName = surf.name;
              this.landedOnSafeHouse = surf.isSafeHouse;
              this.throttleSetting = 0;
              this.velocity.set(0, 0, 0);
              this.hoverAltitude = surf.y + landingOffset;
              this.audio.playTurbineSpinDown();
              this.showBanner('info', `Landed · ${surf.name}`, 'Press EXIT VEHICLE [E] to step out and explore');
            }
            this.canLandPad = surf.name;
          } else if (clearance >= -1.2 && clearance <= 10.5 && speedKmhNow < 76) {
            this.canLandPad = surf.name;
            // Subtle magnetic settle over pads when slowing down & off-throttle
            if (surf.isSafeHouse && this.safeHouse && Math.abs(throttleInput) < 0.08) {
              this.position.x = THREE.MathUtils.damp(this.position.x, this.safeHouse.padCenter.x, 1.8, dt);
              this.position.z = THREE.MathUtils.damp(this.position.z, this.safeHouse.padCenter.z, 1.8, dt);
            }
          } else {
            this.canLandPad = null;
          }
        } else {
          this.canLandPad = null;
        }
      }
      this.nearParkedVehicle = false;
    }

    // Cloud-break whoosh & atmospheric transition when passing 255m!
    const aboveClouds = this.position.y > 258;
    if (aboveClouds !== this.wasAboveClouds && this.mode === 'playing') {
      this.audio.playCloudWhoosh();
      this.showBanner(
        'info',
        aboveClouds ? 'Upper Sky Reached' : 'Descending Through Clouds',
        aboveClouds ? 'Above the cloud layer · 260m+' : 'Returning to skyline airspace'
      );
    }
    this.wasAboveClouds = aboveClouds;

    // Automatic continuous day/night cycle (~11 min per full day) & dynamic weather shifts
    const prevDayTime = this.save.dayTime;
    this.save.dayTime = (this.save.dayTime + dt / 660) % 1;
    if (this.save.dayTime < prevDayTime && (this.save.bankBalance ?? 0) > 0) {
      const yieldAmt = Math.max(10, Math.round((this.save.bankBalance ?? 0) * 0.05));
      this.save.bankInterestAccrued = (this.save.bankInterestAccrued ?? 0) + yieldAmt;
      this.persistCurrentSave();
      this.showBanner('info', 'Vault Interest Earned', `+${yieldAmt} CR ready at Aethel Bank`);
    }
    if (this.sprintBuffSec > 0) {
      this.sprintBuffSec = Math.max(0, this.sprintBuffSec - dt);
    }
    if (this.mode !== 'title' && !this.pendingRest && !this.wakeUpActive) {
      const sprintDrain = this.mode === 'onfoot' && this.isSprinting ? 2.1 : 1.0;
      this.hunger = Math.max(0, this.hunger - dt * 0.095 * sprintDrain);
      this.thirst = Math.max(0, this.thirst - dt * 0.135 * sprintDrain);
    }
    if (this.mode !== 'onfoot') {
      this.nearSpot = null;
    }
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      const order: WeatherKind[] = ['clear', 'haze', 'rain'];
      const others = order.filter((w) => w !== this.weather);
      this.weather = others[Math.floor(Math.random() * others.length)];
      this.weatherTimer = 140 + Math.random() * 55;
    }
    this.applyDynamicAtmosphere(dt);

    this.updateShipTransform(dt);
    if (this.worldZone === 'city') {
      this.city?.update(dt, this.elapsed, this.position.y, this.position, this.rainAmt);
    }

    if (this.city) {
      this.city.skyMesh.position.copy(this.position);
    }

    // Safe House sliding airlock doors, guidance funnel, terminal, wardrobe & bed proximity
    if (this.safeHouse) {
      const shState = this.safeHouse.update(
        dt,
        this.elapsed,
        this.position,
        this.mode === 'onfoot' && !this.wakeUpActive && !this.pendingRest,
        this.approachingSafeHouse,
        this.autoLanded
      );
      if (shState.doorOpenedJustNow) this.audio.playDoorSlide();
      if (shState.elevatorArrivedJustNow) {
        this.audio.playChime(2);
        this.showBanner(
          'info',
          shState.elevatorFloor === 'ground' ? 'Ground Plaza · G' : 'Penthouse · PH',
          shState.elevatorFloor === 'ground'
            ? 'Walk south past the arch for open-sky summon'
            : 'Welcome back to AEGIS SAFE-01'
        );
      }
      this.nearTerminal = shState.nearTerminal;
      this.nearWardrobe = shState.nearWardrobe;
      this.nearBed = shState.nearBed;
      this.nearFridge = shState.nearFridge;
      this.nearToilet = shState.nearToilet;
      this.nearBath = shState.nearBath;
      this.nearWatchPickup = shState.nearWatchPickup;
      this.nearElevator = shState.nearElevator;
      this.elevatorFloor = shState.elevatorFloor;
      this.elevatorState = shState.elevatorState;
    }

    // Active bathroom timers
    if (this.toiletTimer > 0) {
      this.toiletTimer -= dt;
      if (this.toiletTimer <= 0) {
        this.toiletTimer = 0;
        this.safeHouse?.setToiletActive(false);
        this.emitHud();
      }
    }
    if (this.bathTimer > 0) {
      this.bathTimer -= dt;
      if (this.bathTimer <= 0) {
        this.bathTimer = 0;
        this.safeHouse?.setBathActive(false);
        this.emitHud();
      }
    }

    // Only allow boosting active mission vehicles inside secured locations (no random civilian car hijacking!)
    if (
      this.mode === 'onfoot' &&
      this.activeClubJob &&
      this.activeClubJob.phase === 'pickup' &&
      (this.activeClubJob.id === 'car_boost' || this.activeClubJob.id === 'bike_snatch') &&
      this.position.distanceTo(this.activeClubJob.targetPos) < 9.5
    ) {
      this.nearHijackCar = true;
      this.hijackCarIndex = 999;
      this.hijackCarLabel = this.activeClubJob.id === 'bike_snatch' ? 'SECURED VIPER-X' : 'SECURED PHANTOM-GT';
    } else {
      this.nearHijackCar = false;
      this.hijackCarIndex = -1;
      this.hijackCarLabel = '';
    }

    // Update Crypto Laundering timer (faster when Desk PC is powered on)
    if (this.launderQueue > 0) {
      const speedMult = this.deskPc.getState() === 'on' ? 1.0 : 0.45;
      this.launderTimer -= dt * speedMult;
      if (this.launderTimer <= 0) {
        const payout = this.launderQueue;
        this.launderQueue = 0;
        this.launderTimer = 0;
        this.save.credits += payout;
        this.persistCurrentSave();
        this.audio.playMissionComplete();
        this.showBanner('complete', 'Laundering Complete', 'Clean credits deposited to wallet', payout);
        this.deskPc.addLog(formatGameClock(this.save.dayTime), 'miner', `Laundered +${payout} CLEAN CR!`);
        this.emitHud();
      }
    }

    // Aerial Interceptor Pursuit AI & Heat Cooldown
    const carryingHot = this.missions?.isCarryingContraband() ?? false;
    if (carryingHot && this.mode === 'playing' && this.position.y > 42 && !this.switches.stealth) {
      this.lastContrabandScanTimer += dt;
      if (this.lastContrabandScanTimer > 12 && this.heatLevel < 2) {
        this.lastContrabandScanTimer = 0;
        this.addHeat(1, 'Contraband scan sweep triggered');
      }
    } else {
      this.lastContrabandScanTimer = 0;
    }

    if (this.interceptors && this.city) {
      const res = this.interceptors.update(
        dt,
        this.elapsed,
        this.heatLevel,
        this.position,
        this.switches.stealth,
        this.city.colliders
      );
      if (this.heatLevel > 0) {
        this.heatState = computeHeatState(this.heatLevel, res.hasLineOfSight);
        const insideSafeHouse =
          this.landedOnSafeHouse ||
          (this.mode === 'onfoot' &&
            this.safeHouse !== null &&
            this.position.y > this.safeHouse.roofY - 1 &&
            this.position.x >= 76 &&
            this.position.x <= 128 &&
            this.position.z >= 52 &&
            this.position.z <= 114);

        if (insideSafeHouse) {
          if (res.hasLineOfSight) {
            this.safeHouseCompromised = true;
          } else if (!this.safeHouseCompromised) {
            this.heatCooldownTimer += dt * 2.6;
          } else {
            this.heatCooldownTimer += dt * 0.9;
          }
        } else {
          if (res.hasLineOfSight) {
            this.heatCooldownTimer = Math.max(0, this.heatCooldownTimer - dt * 1.4);
          } else {
            const stealthMult = this.switches.stealth ? 2.1 : 1.0;
            const lowCoverMult = this.position.y < 14 ? 1.45 : 1.0;
            this.heatCooldownTimer += dt * stealthMult * lowCoverMult;
            if (this.safeHouseCompromised && this.heatCooldownTimer > 4) {
              this.safeHouseCompromised = false;
            }
          }
        }

        if (this.heatCooldownTimer >= 16) {
          this.heatCooldownTimer = 0;
          this.heatLevel = Math.max(0, this.heatLevel - 1);
          if (this.heatLevel === 0) {
            this.heatState = 'clear';
            this.safeHouseCompromised = false;
            this.showBanner('info', 'Heat Cleared', 'Pursuit lost — airspace clear');
            this.audio.playChime(3);
          } else {
            this.showBanner('info', `Heat Dropping · ${this.heatLevel}/5`, 'Stay hidden or use Stealth mode');
          }
          this.emitHud();
        }
      } else {
        this.heatState = 'clear';
        this.heatCooldownTimer = 0;
        this.safeHouseCompromised = false;
      }
    }

    // Animate summoned Aero-Taxi hovering in beside Safe House pad
    if (this.taxiSummoned && this.summonedTaxiMesh) {
      this.taxiPos.lerp(this.taxiTargetPos, 1 - Math.exp(-1.9 * dt));
      this.summonedTaxiMesh.position.set(
        this.taxiPos.x,
        this.taxiPos.y + Math.sin(this.elapsed * 2.4) * 0.35,
        this.taxiPos.z
      );
      this.summonedTaxiMesh.lookAt(this.safeHouse ? this.safeHouse.padCenter : this.position);
      spinVehicleRotors(this.summonedTaxiMesh, this.elapsed);
      const dist = this.taxiPos.distanceTo(this.taxiTargetPos);
      if (dist < 2.2) this.taxiArrived = true;
      this.nearSummonedTaxi = this.taxiArrived && this.mode === 'onfoot' && this.position.distanceTo(this.taxiPos) < 14;
    } else {
      this.nearSummonedTaxi = false;
    }

    // Cooldown & smooth sky-descent animation for Summon Car
    if (this.summonCooldown > 0) {
      this.summonCooldown = Math.max(0, this.summonCooldown - dt);
    }
    if ((this.summonStatus === 'inbound' || this.summonStatus === 'landing') && this.summonMesh) {
      const dx = this.summonDest.x - this.summonPos.x;
      const dz = this.summonDest.z - this.summonPos.z;
      const distXZ = Math.hypot(dx, dz);
      const distY = this.summonDest.y - this.summonPos.y;
      const dist3D = Math.hypot(distXZ, distY);
      this.summonDist = dist3D;
      this.summonStatus = this.summonPhase === 'descend' || (distXZ < 18 && Math.abs(distY) < 40) ? 'landing' : 'inbound';

      const desiredYaw = distXZ > 1.5 ? Math.atan2(-dx, -dz) : this.summonMesh.rotation.y;
      const cruiseAlt = this.computeCorridorSafeAlt(
        this.summonPos.x,
        this.summonPos.z,
        this.summonDest.x,
        this.summonDest.z,
        Math.max(this.summonDest.y + 42, 130)
      );
      const feel =
        distXZ > 16 && this.summonPhase !== 'descend'
          ? this.sampleFeelerObstacles(this.summonPos, desiredYaw, 56, 9)
          : { hitCenter: false, hitLeft: false, hitRight: false, hitUp: false, maxHitY: this.summonPos.y, minClearFrac: 1 };
      const obsAhead = feel.hitCenter || feel.hitLeft || feel.hitRight;
      const targetAlt = obsAhead ? Math.max(cruiseAlt, Math.min(290, feel.maxHitY + 24)) : cruiseAlt;

      if (this.summonPhase === 'climb') {
        this.summonPos.y += Math.min(34 * dt, Math.max(0, targetAlt - this.summonPos.y));
        if (distXZ > 4 && !feel.hitCenter) {
          this.summonPos.x += (dx / distXZ) * 14 * dt;
          this.summonPos.z += (dz / distXZ) * 14 * dt;
        }
        this.summonMesh.rotation.x = THREE.MathUtils.damp(this.summonMesh.rotation.x, 0.14, 4, dt);
        if (this.summonPos.y >= targetAlt - 5 || distXZ < 18) {
          this.summonPhase = distXZ < 18 ? 'descend' : 'cruise';
        }
      } else if (this.summonPhase === 'cruise') {
        let steerYaw = desiredYaw;
        if (obsAhead) {
          steerYaw += feel.hitLeft && !feel.hitRight ? -0.56 : 0.56;
          this.summonPos.y = THREE.MathUtils.damp(this.summonPos.y, targetAlt, 3.0, dt);
        } else {
          this.summonPos.y = THREE.MathUtils.damp(this.summonPos.y, cruiseAlt, 2.2, dt);
        }
        // Realistic cross-city flight speed (~48–62 m/s) so travel time matches true distance!
        const speed = obsAhead
          ? Math.max(16, 32 * feel.minClearFrac)
          : Math.min(62, Math.max(22, distXZ * 0.95));
        this.summonPos.x += -Math.sin(steerYaw) * speed * dt;
        this.summonPos.z += -Math.cos(steerYaw) * speed * dt;
        this.summonMesh.rotation.x = THREE.MathUtils.damp(this.summonMesh.rotation.x, -0.12, 4, dt);
        if (distXZ < 14 && this.isDownwardClear(this.summonPos.x, this.summonPos.y, this.summonPos.z, this.summonDest.y)) {
          this.summonPhase = 'descend';
        }
      } else {
        if (distXZ < 16 || this.isDownwardClear(this.summonPos.x, this.summonPos.y, this.summonPos.z, this.summonDest.y)) {
          const descentRate = 24 * dt;
          const step = dist3D > 0.01 ? Math.min(1, descentRate / dist3D) : 1;
          this.summonPos.lerp(this.summonDest, Math.max(step, 1 - Math.exp(-1.5 * dt)));
        } else {
          this.summonPhase = 'climb';
        }
        this.summonMesh.rotation.x = THREE.MathUtils.damp(this.summonMesh.rotation.x, 0.0, 4.5, dt);
      }

      if (distXZ > 2) {
        this.summonMesh.rotation.y = desiredYaw;
      }
      this.summonMesh.position.copy(this.summonPos);
      spinVehicleRotors(this.summonMesh, this.elapsed);

      // Compute bearing from player forward look to incoming car for the 3D watch chevron
      const carAngle = Math.atan2(-(this.summonPos.x - this.position.x), -(this.summonPos.z - this.position.z));
      let rel = carAngle - (this.yaw + this.lookYaw);
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.summonBearingDeg = -THREE.MathUtils.radToDeg(rel);

      if (dist3D < 0.95) {
        this.parkedPos.copy(this.summonDest);
        this.landedYaw = this.summonMesh.rotation.y;
        this.rebuildParkedVehicle();
        if (this.parkedVehicleMesh) {
          this.parkedVehicleMesh.visible = this.mode === 'onfoot';
          this.parkedVehicleMesh.rotation.y = this.landedYaw;
        }
        this.summonMesh.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
            else m.material?.dispose();
          }
        });
        this.scene.remove(this.summonMesh);
        this.summonMesh = null;
        this.summonStatus = 'ready';
        this.summonPhase = 'climb';
        this.summonDist = 0;
        this.summonCooldown = 4.0;
        this.audio.playTurbineSpinDown();
        this.audio.playChime(2);
        this.showBanner('complete', 'Car Ready', 'Step to the glowing ring and press [E] to board');
        this.emitHud();
      }
    }

    // Remote autonomous FLY HOME (obstacle-aware corridor altitude + multi-ray feeler avoidance + landing lock)
    if (this.remoteReturnStatus === 'returning' && this.remoteReturnMesh && this.safeHouse) {
      const dx = this.remoteReturnDest.x - this.remoteReturnPos.x;
      const dz = this.remoteReturnDest.z - this.remoteReturnPos.z;
      const distXZ = Math.hypot(dx, dz);
      const cruiseAlt = this.computeCorridorSafeAlt(
        this.remoteReturnPos.x,
        this.remoteReturnPos.z,
        this.remoteReturnDest.x,
        this.remoteReturnDest.z,
        Math.max(this.remoteReturnDest.y + 24, 224)
      );
      this.remoteReturnDist = Math.hypot(dx, this.remoteReturnDest.y - this.remoteReturnPos.y, dz);
      const desiredYaw = distXZ > 1.5 ? Math.atan2(-dx, -dz) : this.remoteReturnMesh.rotation.y;
      const feel = distXZ > 14 ? this.sampleFeelerObstacles(this.remoteReturnPos, desiredYaw, 58, 9) : {
        hitCenter: false,
        hitLeft: false,
        hitRight: false,
        hitUp: false,
        maxHitY: this.remoteReturnPos.y,
        minClearFrac: 1,
      };
      const obsAhead = feel.hitCenter || feel.hitLeft || feel.hitRight;
      const targetAlt = obsAhead ? Math.max(cruiseAlt, Math.min(290, feel.maxHitY + 26)) : cruiseAlt;

      if (this.remoteReturnPhase === 'climb') {
        this.remoteReturnPos.y += Math.min(38 * dt, Math.max(0, targetAlt - this.remoteReturnPos.y));
        if (distXZ > 2 && !feel.hitCenter) {
          this.remoteReturnPos.x += (dx / distXZ) * 14 * dt;
          this.remoteReturnPos.z += (dz / distXZ) * 14 * dt;
        }
        this.remoteReturnMesh.rotation.x = THREE.MathUtils.damp(this.remoteReturnMesh.rotation.x, 0.14, 4, dt);
        if (this.remoteReturnPos.y >= targetAlt - 4) {
          this.remoteReturnPhase = distXZ < 16 ? 'descend' : 'cruise';
        }
      } else if (this.remoteReturnPhase === 'cruise') {
        let steerYaw = desiredYaw;
        if (obsAhead) {
          steerYaw += feel.hitLeft && !feel.hitRight ? -0.58 : 0.58;
          this.remoteReturnPos.y = THREE.MathUtils.damp(this.remoteReturnPos.y, targetAlt, 3.0, dt);
        } else {
          this.remoteReturnPos.y = THREE.MathUtils.damp(this.remoteReturnPos.y, cruiseAlt, 2.2, dt);
        }
        const speed = obsAhead
          ? Math.max(14, 34 * feel.minClearFrac)
          : Math.min(68, Math.max(24, distXZ * 1.1));
        this.remoteReturnPos.x += -Math.sin(steerYaw) * speed * dt;
        this.remoteReturnPos.z += -Math.cos(steerYaw) * speed * dt;
        this.remoteReturnMesh.rotation.x = THREE.MathUtils.damp(this.remoteReturnMesh.rotation.x, -0.11, 4, dt);
        if (distXZ < 14 && this.isDownwardClear(this.remoteReturnPos.x, this.remoteReturnPos.y, this.remoteReturnPos.z, this.remoteReturnDest.y)) {
          this.remoteReturnPhase = 'descend';
        }
      } else {
        // Vertical landing lock: only drop straight down onto pad when unobstructed
        if (distXZ < 14 && this.isDownwardClear(this.remoteReturnPos.x, this.remoteReturnPos.y, this.remoteReturnPos.z, this.remoteReturnDest.y)) {
          this.remoteReturnPos.lerp(this.remoteReturnDest, 1 - Math.exp(-2.6 * dt));
        } else {
          this.remoteReturnPhase = 'climb';
        }
        this.remoteReturnMesh.rotation.x = THREE.MathUtils.damp(this.remoteReturnMesh.rotation.x, 0.0, 4.5, dt);
      }

      if (distXZ > 2) {
        this.remoteReturnMesh.rotation.y = desiredYaw;
      }
      this.remoteReturnMesh.position.copy(this.remoteReturnPos);
      spinVehicleRotors(this.remoteReturnMesh, this.elapsed);

      if (this.remoteReturnDist < 1.0) {
        this.parkedPos.copy(this.remoteReturnDest);
        this.landedYaw = this.remoteReturnMesh.rotation.y;
        this.rebuildParkedVehicle();
        if (this.parkedVehicleMesh) {
          this.parkedVehicleMesh.visible = this.mode === 'onfoot';
          this.parkedVehicleMesh.rotation.y = this.landedYaw;
        }
        this.cancelRemoteReturn();
        this.remoteReturnStatus = 'docked';
        this.remoteReturnDist = 0;
        this.deskPc.addLog(formatGameClock(this.save.dayTime), 'auto', 'Remote recall docked on AEGIS SAFE-01.');
        this.audio.playTurbineSpinDown();
        this.audio.playChime(2);
        this.showBanner('complete', 'Docked · AEGIS SAFE-01', 'Your hovercar arrived safely on the penthouse pad');
        this.emitHud();
      }
    }

    // Pulse boarding ring around the parked/summoned car on foot
    if (this.summonRingMesh) {
      const showRing =
        this.mode === 'onfoot' &&
        this.remoteReturnStatus !== 'returning' &&
        (this.summonStatus === 'ready' || this.nearParkedVehicle);
      this.summonRingMesh.visible = showRing;
      if (showRing) {
        this.summonRingMesh.position.set(this.parkedPos.x, this.parkedPos.y + 0.08, this.parkedPos.z);
        const pulse = 1 + Math.sin(this.elapsed * 4.2) * 0.06;
        this.summonRingMesh.scale.set(pulse, 1, pulse);
        const mat = this.summonRingMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.35 + Math.sin(this.elapsed * 4.2) * 0.2;
      }
    }

    // Update missions
    _forward.set(0, 0, -1).applyQuaternion(this.shipRig.quaternion).normalize();
    if (this.missions && this.mode === 'playing') {
      this.missions.update(dt, this.elapsed, this.position, _forward, {
        onComplete: (reward, kind) => {
          const isDirty = kind === 'contraband' || kind === 'boost' || kind === 'heist';
          if (isDirty) {
            this.hotCredits += reward;
            this.addHeat(kind === 'heist' ? 2 : 1, `${kind.toUpperCase()} contract flagged`);
            this.deskPc.addLog(
              formatGameClock(this.save.dayTime),
              'mission',
              `Completed ${kind} (+${reward} HOT CR — launder at PC).`
            );
          } else {
            this.save.credits += reward;
            this.deskPc.addLog(formatGameClock(this.save.dayTime), 'mission', `Completed ${kind} (+${reward} CR).`);
          }
          this.save.streak += 1;
          this.save.missionsCompleted += 1;
          if (isDirty) {
            this.pushCommsMessage(
              'blackjack',
              `Clean drop on ${kind.toUpperCase()} (+${reward} HOT CR). Call me to close the job for a +50 HOT CR bonus.`,
              'receipt',
              50
            );
            this.incomingCall = {
              contactId: 'blackjack',
              name: 'BLACKJACK',
              role: 'Underground Fixer',
              reason: `${kind.toUpperCase()} wrap-up (+50 HOT CR)`,
              lines: [
                `Nice work on that ${kind} run. Wired ${reward} HOT CR to your encrypted ledger.`,
                'Tacking on an extra 50 HOT CR bonus for checking in directly.',
                'Wash it on DISP-02 at SAFE-01, or let me queue your next job right now.',
              ],
              bonusHotCr: 50,
              bonusCleanCr: 0,
              ttl: 28,
            };
            this.audio.playIncomingCall();
          } else {
            this.pushCommsMessage(
              'dispatch',
              `Completed ${kind.toUpperCase()} job. +${reward} clean CR credited to account.`,
              'receipt'
            );
          }
          this.persistCurrentSave();
          this.audio.playMissionComplete();
          if (kind === 'taxi' && this.taxiDuty) {
            window.setTimeout(() => {
              if (this.taxiDuty && this.mode === 'playing') {
                this.missions?.startMission('taxi', this.position);
              }
            }, 2200);
          }
        },
        onFail: () => {
          this.save.streak = 0;
          this.deskPc.addLog(formatGameClock(this.save.dayTime), 'mission', 'Mission failed — streak reset.');
          this.persistCurrentSave();
          this.audio.playBump();
        },
        onCheckpoint: (stepIdx) => {
          this.boostCharge = Math.min(1, this.boostCharge + 0.35);
          this.audio.playChime(stepIdx);
        },
        onShard: (reward) => {
          this.save.credits += reward;
          this.boostCharge = 1.0;
          this.persistCurrentSave();
          this.audio.playChime(4);
        },
      });
      const popped = this.missions.popBanner();
      if (popped) {
        this.activeBanner = popped;
        this.bannerTimer = 3.2;
        this.emitHud();
      }
    } else if (this.missions) {
      this.missions.update(0, this.elapsed, this.position, _forward, {
        onComplete: () => {},
        onFail: () => {},
        onCheckpoint: () => {},
        onShard: () => {},
      });
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.activeBanner = null;
        this.emitHud();
      }
    }

    // Update 3D Cockpit / Bike / Taxi interior
    let hasTarget = false;
    let targetDist = 0;
    let targetIsGold = false;
    if (this.missions) {
      hasTarget = this.missions.getTargetWorldPos(_targetWorld);
      if (hasTarget) {
        targetDist = _targetWorld.distanceTo(this.position);
        _invShipQuat.copy(this.shipRig.quaternion).invert();
        _targetLocal.subVectors(_targetWorld, this.position).applyQuaternion(_invShipQuat).normalize();
        targetIsGold = this.missions.getTargetColor() === 'gold';
      }
    }

    const watchState = this.buildWatchState();
    const cockpitHeading = (THREE.MathUtils.radToDeg(Math.atan2(-_forward.x, -_forward.z)) + 360) % 360;
    this.cockpit?.update({
      dt,
      elapsed: this.elapsed,
      steerInput,
      throttleInput,
      verticalInput,
      speedKmh: this.velocity.length() * 3.2,
      altitudeM: this.position.y,
      headingDeg: cockpitHeading,
      boostCharge: this.boostCharge,
      boosting: this.isBoosting,
      hasTarget: this.mode === 'playing' && hasTarget,
      targetLocalDir: _targetLocal,
      targetDistance: targetDist,
      targetIsGold,
      switches: this.switches,
      isStealth: this.switches.stealth,
      autopilotEngaged: this.switches.autopilot,
      autopilotLabel: this.autopilotLabel,
      autopilotPhase: this.autopilotPhase,
      autopilotDestName: this.autopilotDest?.name ?? this.autopilotLabel,
      autopilotDestDist: Math.round(this.autopilotDestDist),
      autopilotEtaSec: Math.round(this.autopilotEtaSec),
      watchState,
      showDriverHands: this.mode === 'playing' && this.cameraMode === 'cockpit' && this.seat === 'driver',
      camLocalPos: this.mode === 'playing' && this.cameraMode === 'cockpit' ? this.camera.position : undefined,
      camLocalQuat: this.mode === 'playing' && this.cameraMode === 'cockpit' ? this.camera.quaternion : undefined,
      rainIntensity: this.rainAmt,
    });

    // Combat fire cooldown, live center-screen raycast lock & target drone updates
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const reticleActive =
      (this.mode === 'playing' && this.switches.weaponsArmed) ||
      (this.mode === 'onfoot' && this.weaponEquipped && this.save.equippedWeapon !== null);
    if (this.combat && reticleActive) {
      _pointerNdc.set(0, 0);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      const lockRange = this.save.ownedTechModules.includes('enhancedRadar') ? 440 : 280;
      const lock = this.combat.raycastTarget(_raycaster, lockRange);
      this.targetLocked = lock !== null;
      this.targetLockDist = lock ? lock.distance : 0;
    } else {
      this.targetLocked = false;
      this.targetLockDist = 0;
    }
    this.combat?.update(dt, this.elapsed, () => {
      this.save.credits += 25;
      this.persistCurrentSave();
      this.audio.playExplosion();
      this.showBanner('complete', 'Drone Neutralized', 'Target destroyed · respawns shortly', 25);
      this.emitHud();
    });

    // First-person natural human hands, 3D watch & centered weapon viewmodel on foot
    this.viewModel?.update({
      dt,
      elapsed: this.elapsed,
      visible: this.mode === 'onfoot',
      equipped: this.weaponEquipped && this.save.equippedWeapon !== null,
      moveAmount: this.mode === 'onfoot' ? Math.min(1, Math.abs(throttleInput)) : 0,
      sprinting: this.isSprinting,
      ammoRatio: this.maxAmmo > 0 ? this.ammo / this.maxAmmo : 0,
      watchState,
    });

    // Tick background Desk PC simulation & miner (runs even while flying/on street!)
    const pcMissionHud = this.missions ? this.missions.getHudState(this.position, _forward) : null;
    const pcBootJustFinished = this.deskPc.update(dt, {
      clockLabel: formatGameClock(this.save.dayTime),
      credits: this.save.credits,
      hotCredits: this.hotCredits,
      launderQueue: this.launderQueue,
      launderProgress: this.launderQueue > 0 ? Math.min(1, 1 - this.launderTimer / 18) : 0,
      activeVehicle: this.save.activeVehicle,
      ownedVehicles: this.save.ownedVehicles,
      padStatus: this.safeHouseCompromised
        ? 'COMPROMISED'
        : this.remoteReturnStatus === 'returning'
          ? 'INBOUND'
          : this.landedOnSafeHouse
            ? 'DOCKED'
            : 'READY',
      safeHouseDist: this.safeHouseDist,
      autopilotLabel: this.autopilotLabel,
      autopilotPhase: this.autopilotPhase,
      shardsCollected: this.missions?.getShardCounts().collected ?? 0,
      shardsTotal: this.missions?.getShardCounts().total ?? 12,
      missionsCompleted: this.save.missionsCompleted,
      weather: this.weather,
      heatLevel: this.heatLevel,
      heatState: this.heatState,
      safeHouseCompromised: this.safeHouseCompromised,
      missionLabel: pcMissionHud?.label ?? 'Free Roam',
      missionActive: pcMissionHud?.active ?? false,
      bankBalance: Math.floor(this.save.bankBalance ?? 0),
    });
    if (pcBootJustFinished) {
      this.safeHouse?.syncPcVisualState(this.deskPc.getState());
      this.audio.playChime(2);
      this.persistCurrentSave();
    }
    this.pcSaveAccum += dt;
    if (this.deskPc.getState() === 'on' && this.pcSaveAccum >= 8.0) {
      this.pcSaveAccum = 0;
      this.persistCurrentSave();
    }

    // Update 3D floating hologram phone deck anchored directly to live 3D smartwatch emitter bezel!
    const liveWatchPos =
      this.mode === 'onfoot'
        ? this.viewModel?.getWatchWorldPos(this.watchWorldPos)
        : this.cameraMode === 'cockpit'
          ? this.cockpit?.getWatchWorldPos(this.watchWorldPos)
          : null;
    this.holoDeck?.update(dt, this.elapsed, watchState, this.save.watchUnlocked ? (liveWatchPos ?? null) : null);
    if (this.worldZone === 'city') {
      this.jetpacks?.update(dt, this.elapsed);
      this.hangarClub?.update(dt, this.elapsed, this.position, this.clubVentBreached);
    }
    if (this.airspaceWarnCooldown > 0) {
      this.airspaceWarnCooldown = Math.max(0, this.airspaceWarnCooldown - dt);
    }
    this.miniDrone?.updateVisuals(dt, this.elapsed);
    const scanNowMs = performance.now();
    const scanActive = this.pulseScan ? this.pulseScan.getSummary(scanNowMs).active : false;
    this.pulseScan?.update(dt, scanNowMs, scanActive ? this.collectScanTargets() : []);
    this.prologue?.updateWallEffects(dt, this.elapsed);
    if (this.prologue && this.prologuePhase !== 'inactive') {
      const prologueSpeedMs = this.drivingPrologueCar ? Math.hypot(this.velocity.x, this.velocity.z) : 0;
      this.prologue.update(dt, this.elapsed, this.position, this.prologuePhase, prologueSpeedMs);
      if (this.drivingPrologueCar && this.chaseVehicleMesh) {
        updatePrologueChaseThrusters(this.chaseVehicleMesh, prologueSpeedMs, this.elapsed);
      }
      if (this.prologuePhase === 'rendezvous_walk') {
        const dBeacon = Math.hypot(
          this.position.x - this.prologue.rendezvousPos.x,
          this.position.z - this.prologue.rendezvousPos.z
        );
        if (dBeacon < 7.5) {
          this.prologuePhase = 'vex_arriving';
          this.prologue.triggerVexArrival();
          this.prologueDialogue = 'VEX (COMMS): I see you. Pulling in along the highway now.';
          this.audio.playChime(2);
          this.showBanner('info', 'VEX INBOUND', 'Stay clear of the left lane while VEX pulls up');
          this.emitHud();
        }
      } else if (this.prologuePhase === 'vex_arriving') {
        if (this.prologue.isCarArrived()) {
          this.prologuePhase = 'rendezvous_crate';
          this.prologueDialogue = 'VEX: Trunk’s popped. Walk over to the glowing crate and load it in.';
          this.audio.playSwitchClick(true);
          this.showBanner('info', 'VEX Arrived', 'Walk to the illegal tech crate behind the car');
          this.emitHud();
        }
      } else if (this.prologuePhase === 'rendezvous_crate' || this.prologuePhase === 'rendezvous_board') {
        const curPrompt = this.buildPrologueHud().promptLabel;
        if (curPrompt !== this.lastProloguePrompt) {
          this.lastProloguePrompt = curPrompt;
          this.emitHud();
        }
      } else if (this.prologuePhase === 'border_drive' && this.mode === 'playing') {
        const stopZ = this.prologue.borderZ + 13.0;
        // Multi-beat comms exchange across the long 600m desert highway approach (borderZ = 850)
        if (this.desertCommsStep === 0 && this.position.z <= 1320) {
          this.desertCommsStep = 1;
          this.prologueDialogue = 'VEX: Easy cruise out here—no patrol drones past milepost 40. Keep your head down.';
          this.audio.playChime(1);
          this.emitHud();
        } else if (this.desertCommsStep === 1 && this.position.z <= 1170) {
          this.desertCommsStep = 2;
          this.prologueDialogue = 'VEX: Cargo’s shielded against standard sweeps, mostly. If the gate flags us, follow my lead.';
          this.audio.playChime(1);
          this.emitHud();
        } else if (this.desertCommsStep === 2 && this.position.z <= 1020) {
          this.desertCommsStep = 3;
          this.prologueDialogue = 'VEX: Border Gate 04 rising out of the dusk. Easing down for the scanner arch.';
          this.audio.playChime(2);
          this.emitHud();
        }
        // Keep desert cruise firmly inside 12-17 m/s (~43-61 km/h)
        if (this.velocity.z < -17.0) this.velocity.z = -17.0;
        if (this.position.z <= stopZ + 1.5) {
          this.velocity.set(0, 0, 0);
          this.position.z = stopZ + 0.5;
          this.prologuePhase = 'border_scan';
          this.prologueScanTimer = 6.2;
          this.borderScanStep = 0;
          this.prologue.setScanState('scanning');
          this.prologueDialogue = 'BORDER OS: Scanning vehicle cargo bay... hold position under the arch.';
          this.audio.playChime(2);
          this.emitHud();
        }
      } else if (this.prologuePhase === 'border_scan') {
        this.velocity.multiplyScalar(Math.exp(-8 * dt));
        this.prologueScanTimer -= dt;
        if (this.borderScanStep === 0 && this.prologueScanTimer <= 4.3) {
          this.borderScanStep = 1;
          this.prologue.setScanState('alert');
          this.prologueDialogue = 'OFFICER: Hold it. Cargo scan flagged something hot in the trunk.';
          this.audio.playBump();
          this.emitHud();
        } else if (this.borderScanStep === 1 && this.prologueScanTimer <= 2.1) {
          this.borderScanStep = 2;
          this.prologueDialogue = 'VEX: Just diagnostic gear, officer. Keep it cool — grab the chip.';
          this.audio.playChime(1);
          this.emitHud();
        }
        if (this.prologueScanTimer <= 0) {
          this.prologuePhase = 'border_bribe_take';
          this.prologueDialogue = 'VEX: Hidden bribe chip is tucked under the ID. Take it, then hand it to him.';
          this.audio.playSwitchClick(true);
          this.emitHud();
        }
      } else if (this.prologuePhase === 'wave1' && this.mode === 'playing') {
        // Silently swap Desert -> City while inside the enclosed 200m concrete corridor (z: 850 -> 650)
        if (this.worldZone === 'desert' && this.position.z <= this.prologue.borderZ - 40) {
          this.setWorldZone('city');
        }
        const res = this.prologue.fireVexTracer(
          _vexMuzzle.set(this.position.x + 1.1, this.position.y + 0.1, this.position.z - 1.2),
          dt
        );
        if (res.killed > 0) this.audio.playExplosion();
        if (this.prologue.getAlivePirateCount() === 0 || this.position.z < this.prologue.borderZ - 202) {
          this.setWorldZone('city');
          this.prologuePhase = 'wave2';
          this.seat = 'passenger';
          this.switches.windowsDown = true;
          this.prologue.spawnWave(2, this.position);
          this.prologueDialogue = 'VEX: Exiting the tunnel—swap! Take the piece, I’ll drive!';
          this.audio.playChime(4);
          this.showBanner('fail', 'ROLE SWAP · WAVE 2', 'VEX is driving! Click / Space / FIRE to shoot pirates!');
          this.emitHud();
        }
      } else if (this.prologuePhase === 'wave2' && this.mode === 'playing') {
        if (this.position.z < this.prologue.borderZ - 362 || this.prologue.getAlivePirateCount() === 0) {
          this.completePrologue(false);
        }
      }
    }

    // Update active Blackjack theft contract (tech heist, car boost, bike snatch, drone hijack)
    if (this.activeClubJob) {
      const job = this.activeClubJob;
      if (job.targetMesh) {
        job.targetMesh.rotation.y = this.elapsed * (job.id === 'drone_hijack' ? 1.8 : 0.7);
        if (job.id === 'drone_hijack') {
          job.targetMesh.position.y = job.targetPos.y + Math.sin(this.elapsed * 2.0) * 1.4;
        }
      }
      const dist = this.position.distanceTo(job.targetPos);
      if (job.phase === 'pickup' && dist < (job.id === 'drone_hijack' ? 16 : 9.5)) {
        this.advanceClubJobToDeliver();
      } else if (job.phase === 'deliver') {
        const isVeh = job.id === 'car_boost' || job.id === 'bike_snatch';
        const arrived = isVeh
          ? Boolean(this.hangarClub?.isInsideRoofHangar(this.position))
          : dist < 6.5;
        if (arrived) {
          const rew = job.rewardHotCr;
          const title = job.title;
          this.clearClubJobMesh();
          this.activeClubJob = null;
          if (this.clubBoostActiveVehicle) {
            this.clubBoostActiveVehicle = null;
            this.cockpit?.setVehicleView(this.save.activeVehicle);
          }
          this.hotCredits += rew;
          this.save.missionsCompleted += 1;
          this.save.streak += 1;
          this.pushCommsMessage(
            'blackjack',
            `${title} closed! Wired ${rew} HOT CR. Call me to collect your +50 HOT CR check-in bonus.`,
            'receipt',
            50
          );
          this.incomingCall = {
            contactId: 'blackjack',
            name: 'BLACKJACK',
            role: 'Underground Fixer',
            reason: `${title} payout (+50 HOT CR)`,
            lines: [
              `Solid haul on ${title}. ${rew} HOT CR just hit your encrypted account.`,
              'Adding a 50 HOT CR fixer bonus for clean delivery to The Hangar.',
              'Wash it on DISP-02 at SAFE-01 or grab another contract anytime.',
            ],
            bonusHotCr: 50,
            bonusCleanCr: 0,
            ttl: 28,
          };
          const unlocked = new Set<DronePayloadId>(this.getUnlockedDronePayloads());
          let unlockNote = '';
          if (job.id === 'tech_heist' && !unlocked.has('drill')) {
            unlocked.add('drill');
            unlockNote = ' · DRILL unlocked!';
          } else if (job.id === 'car_boost' && !unlocked.has('dart')) {
            unlocked.add('dart');
            unlockNote = ' · STUN unlocked!';
          } else if (job.id === 'bike_snatch' && !unlocked.has('smoke')) {
            unlocked.add('smoke');
            unlockNote = ' · GAS unlocked!';
          } else if (job.id === 'drone_hijack') {
            unlocked.add('drill');
            unlocked.add('dart');
            unlocked.add('smoke');
            unlockNote = ' · All drone tech unlocked!';
          }
          this.save.unlockedDronePayloads = Array.from(unlocked);
          const bjCount = (this.save.blackjackMissionsCompleted ?? 0) + 1;
          this.save.blackjackMissionsCompleted = bjCount;
          if (!this.save.spectreUnlocked && bjCount >= BLACKJACK_SPECTRE_GOAL) {
            this.save.spectreUnlocked = true;
            if (!this.save.ownedVehicles.includes('spectre')) this.save.ownedVehicles.push('spectre');
            this.safeHouse?.syncOwnedVehicles(this.save.ownedVehicles, this.save.activeVehicle, this.save.accent, this.save.vehicleCustom);
            unlockNote += ' · SPECTRE V1 UNLOCKED!';
            this.pushCommsMessage(
              'blackjack',
              `Ten clean runs, pilot. I just had the armored Spectre V1 delivered to your AEGIS SAFE-01 garage. It’s all yours.`,
              'brief'
            );
          } else if (!this.save.spectreUnlocked) {
            unlockNote += ` · Spectre V1: ${bjCount}/${BLACKJACK_SPECTRE_GOAL}`;
          }
          this.persistCurrentSave();
          this.audio.playMissionComplete();
          this.audio.playIncomingCall();
          this.showBanner('complete', `${title} COMPLETE`, `+${rew} HOT CR wired${unlockNote}`, rew);
          this.emitHud();
        }
      }
    }

    // Tick hands-free COMMS call timers
    if (this.incomingCall) {
      this.incomingCall.ttl -= dt;
      if (this.incomingCall.ttl <= 0) this.incomingCall = null;
    }
    if (this.activeCall) {
      this.activeCall.lineTimer += dt;
      if (this.activeCall.lineTimer >= 3.6 && this.activeCall.lineIndex < this.activeCall.lines.length - 1) {
        this.activeCall.lineTimer = 0;
        this.activeCall.lineIndex += 1;
      }
    }

    const diveWindBoost = this.mode === 'playing' ? Math.max(0, -this.pitch) * 0.65 : 0;
    this.audio.update(
      this.velocity.length() / 78 + diveWindBoost,
      this.isBoosting,
      this.mode === 'playing' && !this.autoLanded && this.switches.ignition,
      this.switches.windowsDown,
      this.rainAmt,
      this.mode === 'onfoot'
    );

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    if (this.orientationResizeTimer !== null) {
      window.clearTimeout(this.orientationResizeTimer);
      this.orientationResizeTimer = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('contextmenu', this.handleContextMenu);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
      dom.parentElement?.removeChild(dom);
    }

    this.cancelSummon();
    this.cancelRemoteReturn();
    if (this.summonRingMesh) {
      this.summonRingMesh.geometry?.dispose();
      (this.summonRingMesh.material as THREE.Material)?.dispose();
      this.scene.remove(this.summonRingMesh);
      this.summonRingMesh = null;
    }
    this.holoDeck?.dispose();
    this.holoDeck = null;
    this.deskPc.dispose();
    this.audio.dispose();
    this.combat?.dispose();
    this.interceptors?.dispose();
    this.viewModel?.dispose();
    this.missions?.dispose();
    this.cockpit?.dispose();
    this.safeHouse?.dispose();
    this.jetpacks?.dispose();
    this.jetpacks = null;
    this.hangarClub?.dispose();
    this.hangarClub = null;
    this.miniDrone?.dispose();
    this.miniDrone = null;
    this.pulseScan?.dispose();
    this.pulseScan = null;
    this.prologue?.dispose();
    this.prologue = null;
    this.city?.dispose();
    this.textures?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
