import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Backpack,
  Car,
  Crosshair,
  Droplets,
  Eye,
  Flag,
  FolderOpen,
  Home,
  Menu,
  Moon,
  Navigation,
  Package,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Utensils,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { SkylineEngine, TAXI_DESTINATIONS } from './game/engine';
import type { HudSnapshot, MinimapData, SeatPosition } from './game/types';
import { VEHICLE_SPECS } from './game/types';
import { CompassBar } from './components/CompassBar';
import { Minimap } from './components/Minimap';
import { Thumbstick } from './components/Thumbstick';
import { TerminalModal } from './components/TerminalModal';
import { ModBayModal } from './components/ModBayModal';
import { WardrobeModal } from './components/WardrobeModal';
import { NavModal } from './components/NavModal';
import { CityMapModal } from './components/CityMapModal';
import { DeskPcOverlay } from './components/DeskPcOverlay';
import { CitySpotModal } from './components/CitySpotModal';
import { BagFridgeModal } from './components/BagFridgeModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { CitySpotInfo } from './game/citySpots';
import { createDefaultBag, createDefaultFridge } from './game/inventory';
import { BLACKJACK_JOBS } from './game/hangarClub';
import { DRONE_PAYLOADS } from './game/miniDrone';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  speedKmh: 0,
  altitudeM: 48,
  altitudeZone: 'Mid City',
  headingDeg: 0,
  boostCharge: 1,
  boosting: false,
  credits: 0,
  streak: 0,
  missionsCompleted: 0,
  shardsCollected: 0,
  shardsTotal: 12,
  timeOfDay: 'dusk',
  dayTime: 0.78,
  clockLabel: '18:40',
  phaseLabel: 'Sunset',
  weather: 'clear',
  accent: 'cyan',
  activeVehicle: 'viperx',
  ownedVehicles: ['viperx'],
  blackjackMissionsCompleted: 0,
  spectreUnlocked: false,
  vehicleCustom: {
    paint: 'tan',
    glow: 'cyan',
    unlockedAttachments: [],
    equippedAttachments: [],
  },
  modBayOpen: false,
  equippedSuit: 'standard',
  ownedSuits: ['standard'],
  equippedWeapon: null,
  ownedWeapons: [],
  ownedTechModules: [],
  muted: false,
  speedUpgradeLevel: 0,
  boostUpgradeLevel: 0,
  switches: {
    ignition: true,
    lights: true,
    hoverLock: true,
    stealth: false,
    scanner: false,
    boostArmed: true,
    autopilot: false,
    windowsDown: false,
    weaponsArmed: false,
  },
  seat: 'driver',
  cameraMode: 'cockpit',
  roofFocused: false,
  throttleSetting: 0,
  autopilotLabel: '',
  autopilotPhase: 'idle',
  autopilotDestName: '',
  autopilotDestDist: 0,
  autopilotEtaSec: 0,
  autopilotDestPos: null,
  landmarks: [],
  watchOpen: false,
  summonStatus: 'idle',
  summonDist: 0,
  summonVehicle: 'spectre',
  summonCooldown: 0,
  summonBearingDeg: 0,
  taxiDuty: false,
  canLandPad: null,
  approachingSafeHouse: false,
  autoLanded: false,
  safeHouseDist: 0,
  nearTerminal: false,
  nearWardrobe: false,
  nearBed: false,
  nearFridge: false,
  nearToilet: false,
  nearBath: false,
  watchUnlocked: false,
  nearWatchPickup: false,
  vexWatchNoteOpen: false,
  nearHijackCar: false,
  hijackCarLabel: '',
  nearElevator: false,
  elevatorFloor: 'penthouse',
  elevatorState: 'idle_ph',
  nearParkedVehicle: false,
  landedOnSafeHouse: true,
  heatLevel: 0,
  heatState: 'clear',
  heatCooldownProgress: 0,
  safeHouseCompromised: false,
  hotCredits: 0,
  launderQueue: 0,
  launderProgress: 0,
  carryingContraband: false,
  sleepFade: 0,
  wakingUp: false,
  taxiSummoned: false,
  taxiArrived: false,
  nearSummonedTaxi: false,
  taxiRideProgress: 0,
  taxiDestinationLabel: '',
  weaponEquipped: false,
  ammo: 0,
  maxAmmo: 24,
  targetLocked: false,
  targetLockDist: 0,
  targetsDestroyed: 0,
  isSprinting: false,
  mission: {
    active: false,
    kind: null,
    phase: 'idle',
    label: 'Free Roam',
    timeRemaining: 0,
    timeLimit: 0,
    stepCurrent: 0,
    stepTotal: 0,
    targetDistance: 0,
    targetBearingDeg: 0,
    targetColor: 'cyan',
  },
  activeSlot: 1,
  saveSlots: [],
  banner: null,
  webglError: null,
  pcState: 'off',
  pcFocused: false,
  pcActiveApp: 'miner',
  pcBootProgress: 0,
  pcMinedBalance: 0,
  pcRigTemp: 34,
  pcHashrate: 0,
  pcPowerDraw: 0,
  pcThrottleMode: 'normal',
  pcCoolingOn: true,
  pcThermalThrottled: false,
  pcUptimeSec: 0,
  pcGpuLoad: 0,
  pcLogs: [],
  pcDifficulty: 1.15,
  pcCoolantWear: 0,
  pcPowerCostPerMin: 0,
  pcHeatSpikeActive: false,
  pcOverheatCount: 0,
  pcBlocksSolved: 0,
  pcHashChallenge: null,
  bankBalance: 0,
  bankInterestAccrued: 0,
  nearSpot: null,
  sprintBuffSec: 0,
  hunger: 88,
  thirst: 86,
  bagSlots: createDefaultBag(),
  fridgeSlots: createDefaultFridge(),
  jetpackActive: false,
  jetpackFuel: 0,
  jetpackThrusting: false,
  nearJetpackStall: null,
  commsUnread: 0,
  incomingCall: null,
  activeCall: null,
  nearBlackjack: false,
  nearClubElevator: null,
  activeClubJob: null,
  drone: {
    active: false,
    fromVehicle: false,
    battery: 100,
    signal: 100,
    payload: 'recon',
    unlockedPayloads: ['recon'],
    thermalOn: false,
    altitudeM: 0,
    distanceM: 0,
    drillProgress: 0,
    taggedCount: 0,
    statusHint: '',
  },
  droneOwned: false,
  scanSummary: {
    active: false,
    source: 'watch',
    radius: 45,
    counts: { enemies: 0, civs: 0, cameras: 0, loot: 0 },
    remainingSec: 0,
    cooldownSec: 0,
  },
  prologue: {
    active: false,
    phase: 'inactive',
    title: 'PROLOGUE: HOT CARGO',
    objective: '',
    promptLabel: '',
    dialogue: '',
    piratesRemaining: 0,
    piratesTotal: 0,
    waveNumber: 0,
    scanAlert: 'idle',
    usingPrologueCar: false,
    gunnerMode: false,
    groundBlend: 0,
  },
};

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function formatWeather(w: HudSnapshot['weather']): string {
  return w === 'rain' ? 'Rain' : w === 'haze' ? 'Haze' : 'Clear';
}

function formatSavedAt(ts: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getVehicleLabel(id: HudSnapshot['activeVehicle']): string {
  return VEHICLE_SPECS.find((v) => v.id === id)?.name ?? 'Spectre V1';
}

const SEAT_OPTIONS: { id: SeatPosition; label: string }[] = [
  { id: 'driver', label: 'Driver' },
  { id: 'passenger', label: 'Pass' },
  { id: 'rear', label: 'Rear' },
];

type SheetKind = 'none' | 'missions' | 'safe' | 'menu';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkylineEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activeSheet, setActiveSheet] = useState<SheetKind>('none');
  const [showControls, setShowControls] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [cityMapOpen, setCityMapOpen] = useState(false);
  const [taxiMenuOpen, setTaxiMenuOpen] = useState(false);
  const [activeSpot, setActiveSpot] = useState<CitySpotInfo | null>(null);
  const [bagMode, setBagMode] = useState<'closed' | 'bag' | 'fridge'>('closed');
  const [blackjackOpen, setBlackjackOpen] = useState(false);
  const [titlePanel, setTitlePanel] = useState<'main' | 'new' | 'load'>('main');
  const [confirmOverwriteSlot, setConfirmOverwriteSlot] = useState<(1 | 2 | 3) | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    setIsTouch(coarse);
    const updateOrientation = () => {
      const w = window.visualViewport?.width ?? window.innerWidth;
      const h = window.visualViewport?.height ?? window.innerHeight;
      setIsPortrait(h > w);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    window.visualViewport?.addEventListener('resize', updateOrientation);

    if (!mountRef.current) return;
    const engine = new SkylineEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
    });
    engine.setUiCallbacks({
      onOpenNav: () => {
        setActiveSheet('none');
        setTerminalOpen(false);
        setWardrobeOpen(false);
        setNavOpen(true);
      },
      onOpenGarage: () => {
        setActiveSheet('none');
        setNavOpen(false);
        setWardrobeOpen(false);
        setTerminalOpen(true);
      },
      onOpenWardrobe: () => {
        setActiveSheet('none');
        setNavOpen(false);
        setTerminalOpen(false);
        setWardrobeOpen(true);
      },
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyM') {
        setCityMapOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setTerminalOpen(false);
        setWardrobeOpen(false);
        setNavOpen(false);
        setCityMapOpen(false);
        setTaxiMenuOpen(false);
        setActiveSpot(null);
        setBagMode('closed');
        setBlackjackOpen(false);
        engineRef.current?.setFridgeOpen(false);
        setActiveSheet('none');
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      window.visualViewport?.removeEventListener('resize', updateOrientation);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Contextual [E] shortcut for Desk PC, Tech Wardrobe, Smart Fridge & City Spots; [B] for Player Bag
  useEffect(() => {
    const onInteractKey = (e: KeyboardEvent) => {
      if (hud.mode === 'title' || hud.wakingUp || hud.pcFocused) return;
      if (e.code === 'KeyB') {
        setBagMode((cur) => {
          const next = cur === 'closed' ? 'bag' : 'closed';
          if (next === 'closed') engineRef.current?.setFridgeOpen(false);
          return next;
        });
        setActiveSheet('none');
        return;
      }
      if (e.code !== 'KeyE' || hud.mode !== 'onfoot') return;
      if (hud.nearFridge) {
        setActiveSheet('none');
        setBagMode((cur) => {
          const next = cur === 'fridge' ? 'closed' : 'fridge';
          engineRef.current?.setFridgeOpen(next === 'fridge');
          return next;
        });
      } else if (hud.nearWardrobe) {
        setWardrobeOpen(true);
        setActiveSheet('none');
      } else if (hud.nearTerminal) {
        setActiveSheet('none');
        engineRef.current?.openDeskPc();
      } else if (hud.nearBlackjack) {
        setActiveSheet('none');
        setBlackjackOpen(true);
      } else if (hud.nearClubElevator) {
        setActiveSheet('none');
        engineRef.current?.rideClubElevator();
      } else if (hud.nearJetpackStall) {
        setActiveSheet('none');
        engineRef.current?.rentJetpack();
      } else if (hud.nearSpot) {
        setActiveSheet('none');
        setActiveSpot(hud.nearSpot);
      }
    };
    window.addEventListener('keydown', onInteractKey);
    return () => window.removeEventListener('keydown', onInteractKey);
  }, [hud.mode, hud.nearTerminal, hud.nearWardrobe, hud.nearFridge, hud.nearSpot, hud.nearJetpackStall, hud.nearBlackjack, hud.nearClubElevator, hud.wakingUp, hud.pcFocused]);

  const getMinimapData = useCallback((): MinimapData | null => {
    return engineRef.current ? engineRef.current.getMinimapData() : null;
  }, []);

  const handleThumbChange = useCallback((throttle: number, steer: number) => {
    engineRef.current?.setTouchInput({ throttle, steer });
  }, []);

  const toggleSheet = (next: SheetKind) => {
    setActiveSheet((cur) => (cur === next ? 'none' : next));
  };

  const activeVehicleLabel =
    hud.activeVehicle === 'viperx'
      ? 'AV-4 Bike'
      : hud.activeVehicle === 'phantomgt'
        ? 'Phantom-GT'
        : 'Spectre V1';

  const anyModalOpen =
    terminalOpen ||
    wardrobeOpen ||
    navOpen ||
    cityMapOpen ||
    taxiMenuOpen ||
    blackjackOpen ||
    activeSpot !== null ||
    bagMode !== 'closed' ||
    hud.pcFocused ||
    hud.modBayOpen ||
    hud.vexWatchNoteOpen;
  const isDriver = hud.mode === 'playing' && hud.seat === 'driver';
  const isPassenger = hud.mode === 'playing' && hud.seat !== 'driver';
  const canFly = !hud.prologue.usingPrologueCar;

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Sleep / Rest Transition Fade */}
      {hud.sleepFade > 0.01 && (
        <div
          className="fixed inset-0 z-50 bg-black pointer-events-none flex items-center justify-center"
          style={{ opacity: Math.min(1, hud.sleepFade) }}
        >
          <div className="font-display text-sm tracking-[0.22em] text-amber-200/85 uppercase">
            Resting · +6 Hours
          </div>
        </div>
      )}

      {/* Graceful WebGL fallback */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 p-6 text-center">
          <h1 className="font-display text-3xl font-bold text-white mb-2">Skyline Drift</h1>
          <p className="text-sm text-slate-300 max-w-md">{hud.webglError}</p>
        </div>
      )}

      {/* Subtle top-edge gradient scrim for legible HUD text */}
      <div
        className="fixed inset-x-0 top-0 h-28 pointer-events-none z-10"
        style={{
          background:
            'linear-gradient(to bottom, rgba(2, 6, 23, 0.62) 0%, rgba(2, 6, 23, 0.2) 65%, rgba(2, 6, 23, 0) 100%)',
        }}
      />

      {/* TITLE OVERLAY */}
      {hud.mode === 'title' && !hud.webglError && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
          <div className="flex items-start justify-between gap-4">
            <div className="pointer-events-auto">
              <h1 className="font-display text-4xl md:text-6xl font-bold tracking-tight text-white drop-shadow-md">
                Skyline Drift
              </h1>
              <p className="mt-1.5 text-sm md:text-base text-slate-100/90 max-w-md drop-shadow">
                3D cockpit hovercars, a walk-in sky-penthouse safe house, living weather, and skies above the clouds.
              </p>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="pointer-events-auto w-10 h-10 flex items-center justify-center rounded-lg bg-slate-950/75 border border-white/15 text-slate-100 hover:bg-slate-900 cursor-pointer shrink-0"
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 pb-2">
            {titlePanel === 'main' ? (
              <div className="pointer-events-auto flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOverwriteSlot(null);
                    setTitlePanel('new');
                  }}
                  className="font-display flex items-center gap-2 px-7 py-3.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Game</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOverwriteSlot(null);
                    setTitlePanel('load');
                  }}
                  className="font-display flex items-center gap-2 px-7 py-3.5 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-white/25 text-white font-semibold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-4 h-4 text-sky-300" />
                  <span>Load Game</span>
                  {hud.saveSlots.some((s) => !s.empty) && (
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-200 text-xs font-bold tabular-nums">
                      {hud.saveSlots.filter((s) => !s.empty).length}/3
                    </span>
                  )}
                </button>
                <PWAInstallButton />
              </div>
            ) : (
              <div className="pointer-events-auto w-[min(460px,92vw)] rounded-xl bg-slate-950/92 border border-white/20 p-4 space-y-3 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmOverwriteSlot(null);
                        setTitlePanel('main');
                      }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-900 border border-white/15 text-slate-200 hover:text-white cursor-pointer"
                      aria-label="Back to title menu"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <h2 className="font-display text-sm font-bold tracking-wider uppercase text-white">
                        {titlePanel === 'new' ? 'New Game · Select Slot' : 'Load Game · Select Slot'}
                      </h2>
                      <p className="text-[11px] text-slate-300/80">
                        {titlePanel === 'new'
                          ? 'Choose an empty slot or overwrite an existing save.'
                          : 'Resume your saved skyline progress.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {([1, 2, 3] as const).map((slotId) => {
                    const meta = hud.saveSlots.find((s) => s.slot === slotId) ?? {
                      slot: slotId,
                      empty: true,
                      updatedAt: 0,
                      credits: 0,
                      missionsCompleted: 0,
                      shardsCollected: 0,
                      activeVehicle: 'spectre' as const,
                      clockLabel: '18:40',
                      phaseLabel: 'Sunset',
                    };
                    const isConfirming = titlePanel === 'new' && confirmOverwriteSlot === slotId;

                    return (
                      <div
                        key={slotId}
                        className={`rounded-lg border p-3 transition-colors ${
                          meta.empty
                            ? 'bg-slate-900/70 border-white/12'
                            : 'bg-slate-900/95 border-sky-400/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-xs font-bold tracking-wider uppercase text-sky-300">
                                Slot {slotId}
                              </span>
                              {!meta.empty && (
                                <span className="text-xs font-semibold text-white truncate">
                                  {getVehicleLabel(meta.activeVehicle)}
                                </span>
                              )}
                              {meta.empty && (
                                <span className="text-xs text-slate-400">Empty Slot</span>
                              )}
                            </div>

                            {!meta.empty ? (
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-display tabular-nums text-slate-200/90">
                                <span className="text-amber-300 font-semibold">
                                  {meta.credits.toLocaleString()} CR
                                </span>
                                <span className="text-white/30">·</span>
                                <span>{meta.missionsCompleted} Missions</span>
                                <span className="text-white/30">·</span>
                                <span className="text-emerald-300">{meta.shardsCollected} Shards</span>
                                <span className="text-white/30">·</span>
                                <span className="text-slate-300">
                                  {meta.clockLabel} {meta.phaseLabel}
                                </span>
                                {typeof meta.updatedAt === 'number' && meta.updatedAt > 0 && (
                                  <span className="text-slate-400 w-full text-[10px] font-sans">
                                    Saved {formatSavedAt(meta.updatedAt)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                {titlePanel === 'new'
                                  ? 'Start fresh at AEGIS SAFE-01'
                                  : 'No saved data in this slot'}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {titlePanel === 'new' ? (
                              isConfirming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmOverwriteSlot(null);
                                      setTitlePanel('main');
                                      engineRef.current?.startNewGame(slotId);
                                    }}
                                    className="px-2.5 py-1.5 rounded-md bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Overwrite
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmOverwriteSlot(null)}
                                    className="px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (meta.empty) {
                                      setTitlePanel('main');
                                      engineRef.current?.startNewGame(slotId);
                                    } else {
                                      setConfirmOverwriteSlot(slotId);
                                    }
                                  }}
                                  className={`px-3 py-1.5 rounded-md text-xs font-display font-bold cursor-pointer ${
                                    meta.empty
                                      ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                                      : 'bg-amber-400/90 hover:bg-amber-300 text-slate-950'
                                  }`}
                                >
                                  {meta.empty ? 'Start' : 'Overwrite?'}
                                </button>
                              )
                            ) : (
                              <>
                                {!meta.empty && (
                                  <button
                                    type="button"
                                    onClick={() => engineRef.current?.deleteSlot(slotId)}
                                    className="w-8 h-8 flex items-center justify-center rounded-md bg-slate-800 hover:bg-rose-500/30 border border-white/10 text-slate-300 hover:text-rose-200 cursor-pointer"
                                    aria-label={`Delete Slot ${slotId}`}
                                    title={`Delete Slot ${slotId}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={meta.empty}
                                  onClick={() => {
                                    setTitlePanel('main');
                                    engineRef.current?.loadGame(slotId);
                                  }}
                                  className="px-3.5 py-1.5 rounded-md bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-display font-bold cursor-pointer disabled:cursor-not-allowed"
                                >
                                  {meta.empty ? 'Empty' : 'Load'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="text-xs text-slate-100/85 flex flex-wrap items-center gap-x-2 gap-y-1 drop-shadow">
              <span>WASD / Stick move</span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span>Drag 3D throttle lever</span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span>Drag 360° look</span>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE HUD (Playing / On-Foot / Taxi Ride) */}
      {hud.mode !== 'title' && !hud.webglError && (
        <>
          {/* Center Holographic Targeting Crosshair Reticle (includes PROLOGUE Wave 2 Gunner Seat!) */}
          {((isDriver && hud.switches.weaponsArmed) ||
            hud.prologue.gunnerMode ||
            (hud.mode === 'onfoot' && hud.weaponEquipped && hud.equippedWeapon !== null && !hud.wakingUp)) &&
            !anyModalOpen && !hud.watchOpen && !hud.roofFocused && (
              <div className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center">
                <div className="relative flex flex-col items-center">
                  <div
                    className={`relative flex items-center justify-center transition-all duration-100 ${
                      hud.targetLocked
                        ? 'w-11 h-11 rounded-sm border-2 border-rose-400 scale-110'
                        : 'w-9 h-9 rounded-full border border-cyan-300/75'
                    }`}
                  >
                    <span
                      className={`absolute w-1.5 h-1.5 rounded-full ${
                        hud.targetLocked ? 'bg-rose-400' : 'bg-cyan-300'
                      }`}
                    />
                    <span
                      className={`absolute -top-1.5 w-px h-2 ${
                        hud.targetLocked ? 'bg-amber-300' : 'bg-cyan-300/80'
                      }`}
                    />
                    <span
                      className={`absolute -bottom-1.5 w-px h-2 ${
                        hud.targetLocked ? 'bg-amber-300' : 'bg-cyan-300/80'
                      }`}
                    />
                    <span
                      className={`absolute -left-1.5 h-px w-2 ${
                        hud.targetLocked ? 'bg-amber-300' : 'bg-cyan-300/80'
                      }`}
                    />
                    <span
                      className={`absolute -right-1.5 h-px w-2 ${
                        hud.targetLocked ? 'bg-amber-300' : 'bg-cyan-300/80'
                      }`}
                    />
                  </div>
                  {hud.targetLocked && (
                    <div className="absolute top-12 px-1.5 py-0.5 rounded bg-slate-950/85 border border-rose-400/60 font-display text-[10px] font-bold tracking-wider text-rose-300 tabular-nums whitespace-nowrap">
                      LOCK · {hud.targetLockDist}m
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Top Bar: Left Compact Stats · Center Compass · Right Circular Minimap */}
          <div className="fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 sm:px-4 pt-2 pointer-events-none">
            <div className="min-w-0 max-w-[38vw] sm:max-w-[30vw] space-y-0.5 drop-shadow">
              {/* Quiet unboxed time/phase/weather status */}
              <div className="text-[10px] sm:text-[11px] font-display tabular-nums text-sky-100/90 tracking-wide whitespace-nowrap">
                <span>{hud.clockLabel}</span>
                <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                <span>{hud.phaseLabel}</span>
                <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                <span className={hud.weather === 'rain' ? 'text-cyan-300' : 'text-slate-200/85'}>
                  {formatWeather(hud.weather)}
                </span>
              </div>

              {/* Credits / Streak / Shards */}
              <div className="text-[11px] font-display tabular-nums text-white whitespace-nowrap">
                <span className="font-semibold text-amber-300">{hud.credits.toLocaleString()} CR</span>
                {hud.bankBalance > 0 && (
                  <>
                    <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                    <span className="text-sky-300">B {hud.bankBalance.toLocaleString()}</span>
                  </>
                )}
                {hud.hotCredits > 0 && (
                  <>
                    <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                    <span className="text-rose-400 font-semibold">{hud.hotCredits.toLocaleString()} HOT</span>
                  </>
                )}
                <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                <span>{hud.streak}x</span>
                <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                <span className="text-emerald-300">{hud.shardsCollected}/{hud.shardsTotal}</span>
                {hud.sprintBuffSec > 0 && (
                  <>
                    <span aria-hidden="true" className="mx-1.5 text-white/35">·</span>
                    <span className="text-cyan-300">⚡{hud.sprintBuffSec}s</span>
                  </>
                )}
              </div>

              {/* Diegetic Heat / Wanted Indicator (only shown when heatLevel > 0) */}
              {hud.heatLevel > 0 && (
                <div className="flex items-center gap-2 pt-0.5 font-display text-[10px] font-bold tracking-wider">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`inline-block w-3 h-1.5 rounded-sm ${
                          n <= hud.heatLevel
                            ? hud.heatState === 'pursuit'
                              ? 'bg-rose-500'
                              : 'bg-amber-400'
                            : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  <span
                    className={
                      hud.safeHouseCompromised
                        ? 'text-rose-300'
                        : hud.heatState === 'pursuit'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }
                  >
                    {hud.safeHouseCompromised
                      ? 'SAFE-01 COMPROMISED'
                      : hud.heatState === 'pursuit'
                        ? `PURSUIT · H${hud.heatLevel}`
                        : `SEARCHING · ${Math.round(hud.heatCooldownProgress * 100)}%`}
                  </span>
                </div>
              )}

              {/* Quiet Hunger & Thirst Vitals */}
              <div className="flex items-center gap-3 text-[10px] font-display tabular-nums pt-0.5">
                <div className="flex items-center gap-1">
                  <Utensils className={`w-3 h-3 ${hud.hunger < 25 ? 'text-rose-400 animate-pulse' : 'text-amber-300/90'}`} />
                  <div className="w-12 h-1.5 rounded-full bg-slate-950/70 overflow-hidden border border-white/10">
                    <div
                      className={`h-full transition-all ${hud.hunger < 25 ? 'bg-rose-500' : 'bg-amber-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.hunger))}%` }}
                    />
                  </div>
                  <span className={hud.hunger < 25 ? 'text-rose-300 font-bold' : 'text-amber-100/85'}>{hud.hunger}%</span>
                </div>
                <div className="flex items-center gap-1">
                  <Droplets className={`w-3 h-3 ${hud.thirst < 25 ? 'text-rose-400 animate-pulse' : 'text-sky-300/90'}`} />
                  <div className="w-12 h-1.5 rounded-full bg-slate-950/70 overflow-hidden border border-white/10">
                    <div
                      className={`h-full transition-all ${hud.thirst < 25 ? 'bg-rose-500' : 'bg-sky-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.thirst))}%` }}
                    />
                  </div>
                  <span className={hud.thirst < 25 ? 'text-rose-300 font-bold' : 'text-sky-100/85'}>{hud.thirst}%</span>
                </div>
              </div>

              {/* Active Mode / Vehicle Line */}
              <div className="text-xs font-medium text-white/95 truncate">
                {hud.mode === 'drone'
                  ? 'FPV Mini-Drone · Recon Link'
                  : hud.mode === 'onfoot'
                    ? hud.landedOnSafeHouse
                      ? 'On Foot · AEGIS SAFE-01'
                      : hud.altitudeM < 12
                        ? 'On Foot · City Street'
                        : 'On Foot · City Rooftop'
                    : hud.mode === 'taxiRide'
                      ? `Aero-Taxi → ${hud.taxiDestinationLabel}`
                      : `${activeVehicleLabel} · ${hud.mission.label}`}
              </div>

              {/* Active Blackjack Club Contract Tracker */}
              {hud.activeClubJob && (
                <div className="pointer-events-auto mt-1 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-950/90 border border-rose-400/55 text-[10px] font-display max-w-[260px]">
                  <div className="min-w-0">
                    <div className="font-bold tracking-wider text-rose-300 flex items-center gap-1.5">
                      <span className="truncate">{hud.activeClubJob.title}</span>
                      <span className="text-amber-300 shrink-0">{hud.activeClubJob.distanceM}m</span>
                    </div>
                    <div className="text-[10px] font-sans text-slate-200/90 truncate">
                      {hud.activeClubJob.objective} · +{hud.activeClubJob.rewardHotCr} HOT
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cancelClubJob()}
                    className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-0.5"
                    aria-label="Cancel Blackjack contract"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Compact In-Car WATCH & Driver Ceiling ROOF Pills (clear of FLY stick) */}
              {hud.mode === 'playing' && !anyModalOpen && !hud.wakingUp && (
                <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 pt-1">
                  {hud.watchUnlocked && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleWatch()}
                      className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap ${
                        hud.watchOpen
                          ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                          : 'bg-slate-950/85 border-cyan-400/40 text-cyan-200 hover:bg-slate-900'
                      }`}
                      aria-label="Toggle 3D Smartwatch Phone"
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>{hud.watchOpen ? 'CLOSE [P]' : 'WATCH [P]'}</span>
                    </button>
                  )}
                  {isDriver && hud.activeVehicle !== 'viperx' && hud.cameraMode === 'cockpit' && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleRoofFocus()}
                      className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap ${
                        hud.roofFocused
                          ? 'bg-amber-400 border-amber-200 text-slate-950'
                          : 'bg-slate-950/85 border-white/25 text-slate-100 hover:bg-slate-900'
                      }`}
                      aria-label="Focus Overhead Ceiling Switches"
                    >
                      <ArrowUp className={`w-3 h-3 transition-transform ${hud.roofFocused ? 'rotate-180' : ''}`} />
                      <span>{hud.roofFocused ? 'FLY VIEW' : 'ROOF'}</span>
                    </button>
                  )}
                  {isDriver && hud.droneOwned && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.deployMiniDrone()}
                      className="flex items-center gap-1 px-2 py-1 rounded-md border bg-slate-950/85 border-fuchsia-400/45 text-fuchsia-200 hover:bg-slate-900 text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap"
                      aria-label="Launch FPV Drone out Window"
                    >
                      <Radio className="w-3 h-3" />
                      <span>DRONE</span>
                    </button>
                  )}
                </div>
              )}

              {/* Active Pulse-Scan Headcount Readout (synced with car, watch & drone!) */}
              {hud.scanSummary.active && (
                <div className="mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-0.5 rounded bg-slate-950/88 border border-cyan-400/50 text-[10px] font-display font-bold tracking-wider tabular-nums">
                  <span className="text-rose-400">E:{hud.scanSummary.counts.enemies}</span>
                  <span className="text-cyan-300">C:{hud.scanSummary.counts.civs}</span>
                  <span className="text-amber-300">CAM:{hud.scanSummary.counts.cameras}</span>
                  <span className="text-emerald-300">L:{hud.scanSummary.counts.loot}</span>
                  <span className="text-slate-400">{Math.ceil(hud.scanSummary.remainingSec)}s</span>
                </div>
              )}

              {hud.mode === 'playing' && hud.switches.autopilot && (
                <button
                  type="button"
                  onClick={() => setNavOpen(true)}
                  className="pointer-events-auto inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-400/95 hover:bg-amber-300 text-slate-950 text-[10px] font-display font-bold tracking-wide whitespace-nowrap mt-0.5 cursor-pointer"
                >
                  <Navigation className="w-2.5 h-2.5" />
                  <span>
                    {hud.autopilotDestName || hud.autopilotLabel || 'AUTO'} · {hud.autopilotPhase.toUpperCase()}
                    {hud.autopilotDestDist > 0 ? ` · ${hud.autopilotDestDist}m` : ''}
                  </span>
                </button>
              )}

              {hud.mode === 'playing' && hud.mission.active && (
                <div className="flex items-center gap-2 font-display tabular-nums text-xs">
                  <span className={hud.mission.timeRemaining < 10 ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'}>
                    {formatTime(hud.mission.timeRemaining)}
                  </span>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span className="text-white/85">
                    {hud.mission.kind === 'checkpoint'
                      ? `Ring ${hud.mission.stepCurrent + 1}/${hud.mission.stepTotal}`
                      : hud.mission.phase === 'pickup'
                        ? hud.mission.kind === 'taxi'
                          ? 'Pickup Fare'
                          : 'Pickup'
                        : 'Drop-off'}
                  </span>
                </div>
              )}
            </div>

            {/* Center Compass (always visible in landscape playing mode) */}
            {hud.mode === 'playing' && (
              <div className="flex justify-center pt-0.5">
                <CompassBar
                  headingDeg={hud.headingDeg}
                  targetBearingDeg={hud.mission.targetBearingDeg}
                  targetColor={hud.mission.targetColor === 'emerald' ? 'cyan' : hud.mission.targetColor}
                  targetDistance={hud.mission.targetDistance}
                />
              </div>
            )}

            {/* Right: Live Tactical 2D Canvas Radar Minimap (tap to open full City Map) */}
            <div className="flex items-start gap-2 shrink-0">
              <Minimap
                getData={getMinimapData}
                altitudeZone={hud.altitudeZone}
                onOpenMap={() => setCityMapOpen(true)}
              />
            </div>
          </div>

          {/* Transient Toast Banner */}
          {hud.banner && (
            <div
              className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-lg bg-slate-950/90 border border-white/20 text-center min-w-[200px] max-w-[54vw] ${
                hud.prologue.active ? 'top-[104px]' : 'top-16'
              }`}
            >
              <div
                className={`font-display text-xs sm:text-sm font-bold tracking-wide ${
                  hud.banner.kind === 'fail'
                    ? 'text-rose-400'
                    : hud.banner.kind === 'shard'
                      ? 'text-sky-300'
                      : hud.banner.kind === 'info'
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                }`}
              >
                {hud.banner.title}
                {hud.banner.reward ? ` · +${hud.banner.reward} CR` : ''}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">{hud.banner.detail}</div>
            </div>
          )}

          {/* PROLOGUE: HOT CARGO Objective Banner (mandatory — non-skippable, clear of stats & minimap) */}
          {hud.prologue.active && !anyModalOpen && (
            <div
              className={`fixed left-1/2 -translate-x-1/2 z-30 w-[min(360px,48vw)] min-w-[230px] pointer-events-none flex flex-col items-center ${
                hud.mode === 'playing' ? 'top-[46px]' : 'top-2'
              }`}
            >
              <div
                className={`w-full rounded-lg bg-slate-950/90 border px-2.5 py-1 shadow-xl ${
                  hud.prologue.scanAlert === 'alert' || hud.prologue.waveNumber > 0
                    ? 'border-rose-400/75'
                    : hud.prologue.scanAlert === 'cleared'
                      ? 'border-emerald-400/75'
                      : 'border-amber-400/65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-[9px] sm:text-[10px] font-bold tracking-wider text-amber-300 truncate">
                    {hud.prologue.title}
                  </div>
                  {hud.prologue.waveNumber > 0 && (
                    <span className="font-display text-[9px] font-bold tracking-wider text-rose-400 shrink-0 tabular-nums">
                      W{hud.prologue.waveNumber} · {hud.prologue.piratesRemaining}/{hud.prologue.piratesTotal}
                    </span>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-white leading-tight truncate">
                  {hud.prologue.objective}
                </div>
                {hud.prologue.dialogue && (
                  <div className="text-[9px] sm:text-[10px] text-sky-200/90 leading-snug line-clamp-2">
                    {hud.prologue.dialogue}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Contextual Action Prompts (Land/Exit, Board, Terminal, Wardrobe, Rest Bed, Taxi, Prologue) */}
          {!anyModalOpen && !hud.wakingUp && (
            <div className="fixed left-1/2 -translate-x-1/2 bottom-[58px] z-30 flex flex-col items-center gap-1.5 max-w-[56vw]">
              {hud.prologue.active && hud.prologue.promptLabel && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.interactPrologue()}
                  className="font-display px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs tracking-wider cursor-pointer whitespace-nowrap shadow-xl"
                >
                  {hud.prologue.promptLabel}
                </button>
              )}

              {hud.mode === 'playing' && hud.approachingSafeHouse && !hud.autoLanded && !hud.prologue.active && (
                <div className="font-display px-3 py-1 rounded-md bg-slate-950/88 border border-sky-400/50 text-[11px] font-bold tracking-wider text-sky-300 whitespace-nowrap">
                  SAFE-01 — SLOW DOWN TO LAND ({hud.safeHouseDist}m)
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                {hud.mode === 'playing' && hud.canLandPad && !hud.prologue.usingPrologueCar && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.exitToOnFoot()}
                    className="font-display px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    {hud.autoLanded ? 'EXIT VEHICLE [E]' : `LAND & EXIT · ${hud.canLandPad}`}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearElevator && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.rideElevator()}
                    className="font-display px-4 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    {hud.elevatorFloor === 'penthouse' ? 'RIDE TO GROUND [E]' : 'RIDE TO PENTHOUSE [E]'}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearParkedVehicle && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.boardVehicle()}
                      className="font-display px-4 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                    >
                      {hud.summonStatus === 'ready' ? 'STEP TO BOARD [E]' : 'BOARD VEHICLE [E]'}
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.openModBay()}
                      className="font-display px-3.5 py-2 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-cyan-400/60 text-cyan-200 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                    >
                      MOD BAY [G]
                    </button>
                  </div>
                )}

                {hud.mode === 'onfoot' && hud.nearWatchPickup && !hud.watchUnlocked && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.pickupVexWatch()}
                    className="font-display px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(34,211,238,0.45)] flex items-center gap-1.5"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{"PICK UP VEX'S WATCH [E]"}</span>
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearWardrobe && (
                  <button
                    type="button"
                    onClick={() => {
                      setWardrobeOpen(true);
                      setActiveSheet('none');
                    }}
                    className="font-display px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    OPEN WARDROBE [E/TAP]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearBed && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.restOnBed()}
                    className="font-display px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    REST / SLEEP [E/TAP]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearFridge && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      setBagMode('fridge');
                      engineRef.current?.setFridgeOpen(true);
                    }}
                    className="font-display px-4 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    OPEN FRIDGE [E/TAP]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearToilet && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.useToilet()}
                    className="font-display px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    USE TOILET / PEE [E]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearBath && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.takeBath()}
                    className="font-display px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    TAKE A BATH [E]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearHijackCar && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.hijackStreetCar()}
                    className="font-display px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    {`BOOST ${hud.hijackCarLabel || 'TARGET'} [E]`}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearTerminal && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      engineRef.current?.openDeskPc();
                    }}
                    className="font-display px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    {hud.pcState === 'off' ? 'POWER ON PC [E/TAP]' : 'USE DESK PC [E/TAP]'}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearSpot && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      setActiveSpot(hud.nearSpot);
                    }}
                    className="font-display px-4 py-2 rounded-lg text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: hud.nearSpot.accentCss }}
                  >
                    {`ENTER ${hud.nearSpot.name} [E/TAP]`}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearBlackjack && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      setBlackjackOpen(true);
                    }}
                    className="font-display px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    TALK TO BLACKJACK [E]
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearClubElevator && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.rideClubElevator()}
                    className="font-display px-4 py-2 rounded-lg bg-fuchsia-400 hover:bg-fuchsia-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    {hud.nearClubElevator === 'ground' ? 'RIDE TO ROOF BAY [E]' : 'DOWN TO CLUB [E]'}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearJetpackStall && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.rentJetpack()}
                    className="font-display px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    {hud.credits >= hud.nearJetpackStall.costCr
                      ? `RENT JETPACK (${hud.nearJetpackStall.costCr} CR) [E]`
                      : 'TEST JETPACK (0 CR) [E]'}
                  </button>
                )}

                {hud.mode === 'onfoot' && hud.nearSummonedTaxi && (
                  <button
                    type="button"
                    onClick={() => setTaxiMenuOpen(true)}
                    className="font-display px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    RIDE AERO-TAXI
                  </button>
                )}

                {hud.mode === 'taxiRide' && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.skipTaxiRide()}
                    className="font-display px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    Skip / Arrive ({Math.round(hud.taxiRideProgress * 100)}%)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Hands-Free COMMS Incoming Call Pill (non-blocking) */}
          {hud.incomingCall && !hud.activeCall && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
              <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/92 border border-rose-400/70 shadow-2xl">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse shrink-0" />
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold tracking-wider text-white">
                    {hud.incomingCall.name} CALLING
                  </div>
                  <div className="text-[10px] text-rose-200/90 truncate max-w-[160px] sm:max-w-[220px]">
                    {hud.incomingCall.reason}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.answerIncomingCall()}
                  className="font-display px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] tracking-wider cursor-pointer"
                >
                  ANSWER
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.ignoreIncomingCall()}
                  className="font-display px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] tracking-wider cursor-pointer"
                >
                  IGNORE
                </button>
              </div>
            </div>
          )}

          {/* Hands-Free Active Call Voice-Wave Pill (does NOT block movement or driving!) */}
          {hud.activeCall && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[min(420px,92vw)]">
              <div
                className="rounded-xl bg-slate-950/92 border px-3.5 py-2.5 shadow-2xl space-y-1.5"
                style={{ borderColor: hud.activeCall.accent }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-end gap-0.5 h-3.5 shrink-0">
                      {[0.6, 1, 0.75, 0.9, 0.55].map((h, i) => (
                        <span
                          key={i}
                          className="w-1 rounded-full animate-pulse"
                          style={{
                            height: `${Math.round(h * 14)}px`,
                            backgroundColor: hud.activeCall?.accent ?? '#34d399',
                            animationDelay: `${i * 110}ms`,
                          }}
                        />
                      ))}
                    </div>
                    <span className="font-display text-xs font-bold tracking-wider text-white truncate">
                      {hud.activeCall.name}
                    </span>
                    <span className="text-[10px] text-slate-400 hidden sm:inline truncate">
                      {hud.activeCall.role}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.endActiveCall()}
                    className="font-display px-2.5 py-1 rounded-md bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-200 font-bold text-[10px] cursor-pointer shrink-0"
                  >
                    END CALL
                  </button>
                </div>
                <div className="text-xs text-slate-100 leading-snug">
                  “{hud.activeCall.lines[hud.activeCall.lineIndex] ?? ''}”
                </div>
                {hud.activeCall.bonusClaimed && hud.activeCall.bonusHotCr > 0 && (
                  <div className="text-[10px] font-display font-bold text-amber-300">
                    +{hud.activeCall.bonusHotCr} HOT CR check-in bonus wired!
                  </div>
                )}
                {hud.activeCall.canRequestContract && hud.activeCall.lineIndex >= hud.activeCall.lines.length - 1 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.requestNextContractFromCall()}
                    className="font-display w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[10px] tracking-wider cursor-pointer"
                  >
                    QUEUE NEXT CONTRACT
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Compact Jetpack Fuel Bar on foot */}
          {hud.mode === 'onfoot' && hud.jetpackActive && (
            <div className="fixed left-3 bottom-[148px] z-20 pointer-events-auto">
              <div className="rounded-lg bg-slate-950/88 border border-teal-400/55 px-3 py-2 space-y-1.5 w-36 shadow-lg">
                <div className="flex items-center justify-between text-[10px] font-display font-bold">
                  <span className="text-teal-300">JETPACK FUEL</span>
                  <span className={hud.jetpackFuel < 20 ? 'text-rose-400 tabular-nums' : 'text-white tabular-nums'}>
                    {hud.jetpackFuel}%
                  </span>
                </div>
                <div className="w-full h-2 rounded bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.jetpackFuel < 20 ? 'bg-rose-500' : hud.jetpackThrusting ? 'bg-amber-400' : 'bg-teal-400'
                    }`}
                    style={{ width: `${hud.jetpackFuel}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.dropJetpack()}
                  className="font-display w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-bold tracking-wider text-slate-200 cursor-pointer"
                >
                  DROP PACK
                </button>
              </div>
            </div>
          )}

          {/* Taxi Destination Selector Popover */}
          {taxiMenuOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/65">
              <div className="w-[min(360px,92vw)] rounded-xl bg-slate-950 border border-amber-400/40 p-4 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-display text-sm font-bold text-amber-300">
                    Aero-Taxi Destinations
                  </span>
                  <button
                    type="button"
                    onClick={() => setTaxiMenuOpen(false)}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {TAXI_DESTINATIONS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setTaxiMenuOpen(false);
                      engineRef.current?.startTaxiRide(d.id);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-amber-400/60 cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-white">{d.label}</div>
                    <div className="text-[11px] text-slate-400">{d.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compact Non-Scrolling BLACKJACK // JOBS Fixer Contract Modal */}
          {blackjackOpen && (
            <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/70">
              <div className="w-[min(390px,94vw)] rounded-xl bg-slate-950 border border-rose-500/50 p-4 space-y-2.5 shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                  <div>
                    <div className="font-display text-sm font-bold tracking-wider text-rose-300">
                      BLACKJACK // JOBS
                    </div>
                    <div className="text-[10px] text-slate-400">
                      The Hangar Club · Hot-credit theft contracts
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlackjackOpen(false)}
                    className="w-7 h-7 flex items-center justify-center rounded-md bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="Close Blackjack jobs"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  {BLACKJACK_JOBS.map((job) => {
                    const isCurrent = hud.activeClubJob?.id === job.id;
                    return (
                      <div
                        key={job.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-slate-900/95 border border-white/10"
                        style={isCurrent ? { borderColor: job.accent } : undefined}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-display text-xs font-bold tracking-wide"
                              style={{ color: job.accent }}
                            >
                              {job.title}
                            </span>
                            <span className="text-[10px] font-display font-bold text-rose-400">
                              +{job.heatSpike} HEAT
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300/90 truncate">{job.subtitle}</div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-display font-bold mt-0.5 tabular-nums">
                            <span className="text-amber-300">PAYOUT: +{job.rewardHotCr} HOT CR</span>
                            {job.unlocksTech && (
                              <span className="text-cyan-300">· {job.unlocksTech}</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            engineRef.current?.startBlackjackJob(job.id);
                            setBlackjackOpen(false);
                          }}
                          className="font-display px-3 py-1.5 rounded-md text-[10px] font-bold tracking-wider text-slate-950 cursor-pointer shrink-0"
                          style={{ backgroundColor: job.accent }}
                        >
                          {isCurrent ? 'ACTIVE' : 'ACCEPT'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Safe House Garage & Mission Terminal Modal */}
          {terminalOpen && (
            <TerminalModal
              hud={hud}
              onClose={() => setTerminalOpen(false)}
              onSelectVehicle={(id) => engineRef.current?.buyOrSelectVehicle(id)}
              onPurchaseUpgrade={(t) => engineRef.current?.purchaseUpgrade(t)}
              onSetAccent={(a) => engineRef.current?.setAccent(a)}
              onStartMission={(k) => engineRef.current?.startMission(k)}
              onCallTaxi={() => engineRef.current?.callTaxi()}
              onFlyHome={() => engineRef.current?.flyToSafeHouse()}
              onOpenModBay={() => engineRef.current?.openModBay()}
            />
          )}

          {/* 3D Vehicle Mechanic & Customization Bay */}
          {hud.modBayOpen && (
            <ModBayModal
              hud={hud}
              onClose={() => engineRef.current?.closeModBay()}
              onSetPaint={(p) => engineRef.current?.setVehiclePaint(p)}
              onSetGlow={(g) => engineRef.current?.setVehicleGlow(g)}
              onToggleAttachment={(id) => engineRef.current?.toggleOrBuyVehicleAttachment(id)}
              onSelectVehicle={(id) => engineRef.current?.buyOrSelectVehicle(id)}
              onZoom={(d) => engineRef.current?.setModBayZoom(d)}
            />
          )}

          {/* Tech-Stack Wardrobe & Live 3D Preview Modal */}
          {wardrobeOpen && (
            <WardrobeModal
              hud={hud}
              onClose={() => setWardrobeOpen(false)}
              onSelectSuit={(id) => engineRef.current?.buyOrEquipSuit(id)}
              onSelectWeapon={(id) => engineRef.current?.buyOrEquipWeapon(id)}
              onBuyTechModule={(id) => engineRef.current?.buyTechModule(id)}
            />
          )}

          {/* Destination-Based Corridor Autopilot Navigation Modal */}
          {navOpen && (
            <NavModal
              hud={hud}
              getMinimapData={getMinimapData}
              onClose={() => setNavOpen(false)}
              onSetDestination={(dest) => engineRef.current?.setAutopilotDestination(dest)}
              onSelectSafeHouse={() => engineRef.current?.setAutopilotSafeHouse()}
              onSelectNearestPad={() => engineRef.current?.setAutopilotNearestPad()}
              onSelectMission={() => engineRef.current?.setAutopilotMission()}
              onClearRoute={() => engineRef.current?.clearAutopilot()}
            />
          )}

          {/* Full Interactive City Map (opened by clicking the minimap or pressing [M]) */}
          {cityMapOpen && (
            <CityMapModal
              getData={getMinimapData}
              onClose={() => setCityMapOpen(false)}
              onSetDestination={(dest) => engineRef.current?.setAutopilotDestination(dest)}
              onClearRoute={() => engineRef.current?.clearAutopilot()}
            />
          )}

          {/* AEGIS SAFE-01 Powered Desk Computer Focus Overlay (mobile-friendly 2D layer) */}
          {hud.pcFocused && (
            <DeskPcOverlay
              hud={hud}
              onStepBack={() => engineRef.current?.stepBackFromDeskPc()}
              onPowerOn={() => engineRef.current?.powerOnDeskPc()}
              onShutdown={() => engineRef.current?.shutdownDeskPc()}
              onSelectApp={(app) => engineRef.current?.setDeskPcApp(app)}
              onSetThrottle={(mode) => engineRef.current?.setDeskPcThrottle(mode)}
              onToggleCooling={() => engineRef.current?.toggleDeskPcCooling()}
              onFlushCoolant={() => engineRef.current?.flushDeskPcCoolant()}
              onSolveHash={(choice) => engineRef.current?.solveDeskPcHash(choice)}
              onClaimCredits={() => engineRef.current?.claimDeskPcCredits()}
              onLaunder={() => engineRef.current?.launderHotCredits()}
              onOpenGarage={() => {
                engineRef.current?.stepBackFromDeskPc();
                setTerminalOpen(true);
              }}
            />
          )}

          {/* Interactive Street-Level City Spot Modal (Supermarket, Bank, Cafe, Clinic) */}
          {activeSpot && (
            <CitySpotModal
              spot={activeSpot}
              credits={hud.credits}
              bankBalance={hud.bankBalance}
              bankInterestAccrued={hud.bankInterestAccrued}
              onClose={() => setActiveSpot(null)}
              onBuyItem={(item) => engineRef.current?.buyCitySpotItem(item)}
              onBuyToBag={(item) => engineRef.current?.buyCitySpotItemToBag(item)}
              onBankDeposit={(amt) => engineRef.current?.bankDeposit(amt)}
              onBankWithdraw={(amt) => engineRef.current?.bankWithdraw(amt)}
              onClaimInterest={() => engineRef.current?.claimBankInterest()}
            />
          )}

          {/* Player Bag (5x4) & Penthouse Smart Fridge (4x4) Row × Column Grid Modal */}
          {bagMode !== 'closed' && (
            <BagFridgeModal
              mode={bagMode}
              bagSlots={hud.bagSlots}
              fridgeSlots={hud.fridgeSlots}
              hunger={hud.hunger}
              thirst={hud.thirst}
              credits={hud.credits}
              onClose={() => {
                setBagMode('closed');
                engineRef.current?.setFridgeOpen(false);
              }}
              onConsume={(grid, idx) => engineRef.current?.consumeInventoryItem(grid, idx)}
              onTransfer={(from, idx, qty) => engineRef.current?.transferInventoryItem(from, idx, qty)}
              onMoveOrSwap={(grid, fromIdx, toIdx) => engineRef.current?.moveOrSwapInventorySlot(grid, fromIdx, toIdx)}
              onDrop={(grid, idx) => engineRef.current?.dropInventoryItem(grid, idx)}
            />
          )}

          {/* Vex's Note Modal (shown after picking up his holo-watch from the SAFE-01 table) */}
          {hud.vexWatchNoteOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/75 backdrop-blur-sm">
              <div className="w-[min(640px,94vw)] max-h-[86vh] overflow-y-auto rounded-2xl bg-slate-950/96 border border-cyan-400/45 p-4 text-slate-100 shadow-[0_0_40px_rgba(34,211,238,0.18)]">
                <div className="flex items-start justify-between gap-3 pb-2.5 mb-3 border-b border-cyan-400/20">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-400/15 border border-cyan-400/45 flex items-center justify-center text-cyan-300 shrink-0">
                      <Smartphone className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <div className="font-display text-[10px] font-bold tracking-widest uppercase text-cyan-300">
                        Left on the Coffee Table · Encrypted Note
                      </div>
                      <h2 className="font-display text-base font-bold text-white leading-tight">
                        Message from Vex — Your Holo-Watch
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.closeVexWatchNote(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0"
                    aria-label="Close Vex note"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1.1fr_1fr] gap-3">
                  <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3 text-xs text-slate-200 leading-relaxed space-y-2">
                    <p>
                      <span className="text-cyan-300 font-semibold">“Kid —</span> you handled that border run clean. I left my spare holo-watch on the table for you.”
                    </p>
                    <p className="text-slate-300">
                      “It’s already paired to your <span className="text-white font-semibold">AV-4 Hoverbike</span> on the roof pad and synced with <span className="text-amber-300 font-semibold">Blackjack</span> over at The Hangar Club. Run 10 contracts for him and the <span className="text-white font-semibold">Spectre V1</span> car is yours.”
                    </p>
                    <p className="text-slate-400 text-[11px] font-display tracking-wide pt-1 border-t border-white/10">
                      — VEX · STAY LOW, FLY FAST
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-900/80 border border-cyan-400/20 p-3 space-y-1.5 text-[11px]">
                    <div className="font-display text-[10px] font-bold tracking-wider text-cyan-300 uppercase mb-1">
                      How to Use It
                    </div>
                    <div className="flex items-start gap-2 text-slate-200">
                      <span className="font-display text-[10px] font-bold text-cyan-300 bg-cyan-400/15 px-1.5 py-0.5 rounded shrink-0">OPEN</span>
                      <span>Tap your left wrist, hit <strong>WATCH [P]</strong>, or press <strong>P</strong> anytime.</span>
                    </div>
                    <div className="flex items-start gap-2 text-slate-200">
                      <span className="font-display text-[10px] font-bold text-emerald-300 bg-emerald-400/15 px-1.5 py-0.5 rounded shrink-0">SWIPE</span>
                      <span>Swipe left/right across the floating holo-screen to switch apps.</span>
                    </div>
                    <div className="flex items-start gap-2 text-slate-200">
                      <span className="font-display text-[10px] font-bold text-amber-300 bg-amber-400/15 px-1.5 py-0.5 rounded shrink-0">APPS</span>
                      <span>Summon your hoverbike, launch pulse-scan, set autopilot, or answer calls.</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 mt-3 pt-2.5 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.closeVexWatchNote(false)}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-display font-bold text-slate-200 cursor-pointer"
                  >
                    GOT IT
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.closeVexWatchNote(true)}
                    className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-display font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>OPEN WATCH</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Passenger / Rear Seat Bar OR PROLOGUE Wave 2 Gunner Fire Controls */}
          {isPassenger && !anyModalOpen && (
            <>
              {hud.prologue.gunnerMode ? (
                <>
                  <div className="fixed bottom-[58px] left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-lg bg-slate-950/90 border border-rose-400/60 font-display text-[10px] font-bold tracking-wider text-rose-300 whitespace-nowrap pointer-events-none">
                    VEX DRIVING · GUNNER SEAT
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.fireWeapon();
                    }}
                    className="fixed right-4 bottom-4 z-30 w-24 h-20 rounded-2xl bg-rose-500 hover:bg-rose-400 active:bg-amber-400 border-2 border-rose-200/80 text-white font-display text-sm font-bold tracking-wider cursor-pointer shadow-2xl flex flex-col items-center justify-center gap-1 touch-none"
                  >
                    <Crosshair className="w-5 h-5" />
                    <span>FIRE</span>
                  </button>
                </>
              ) : (
                <div className="fixed bottom-[58px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 pointer-events-auto">
                  {hud.prologue.active ? (
                    !hud.prologue.promptLabel ? (
                      <div className="px-3 py-1 rounded-lg bg-slate-950/90 border border-amber-400/40 font-display text-[10px] font-bold tracking-wider text-amber-200 whitespace-nowrap">
                        VEX DRIVING · PASSENGER
                      </div>
                    ) : null
                  ) : (
                    <>
                      <div className="px-3 py-1 rounded-lg bg-slate-950/90 border border-amber-400/40 font-display text-[10px] font-bold tracking-wider text-amber-200 whitespace-nowrap">
                        {hud.seat === 'rear' ? 'REAR VIEW' : 'PASSENGER VIEW'} · AUTO ON
                      </div>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.setSeat('driver')}
                        className="px-3 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-[10px] font-bold tracking-wider cursor-pointer whitespace-nowrap"
                      >
                        TAKE DRIVER SEAT
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {/* On-Foot Action Stack + Watch Toggle, Drone Link & Blaster Energy Cell Readout */}
          {hud.mode === 'onfoot' && !anyModalOpen && !hud.wakingUp && (
            <div className="fixed right-3 sm:right-4 bottom-[58px] z-20 flex items-end gap-2.5 pointer-events-none">
              <div className="flex flex-col items-end gap-2 pointer-events-auto touch-none">
                {hud.weaponEquipped && hud.equippedWeapon !== null && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.fireWeapon();
                    }}
                    className={`w-[72px] h-14 rounded-xl border flex flex-col items-center justify-center text-[11px] font-display font-bold tracking-wider touch-none ${
                      hud.targetLocked
                        ? 'bg-rose-500 border-amber-300 text-white active:bg-rose-400'
                        : 'bg-cyan-400/90 border-white/60 text-slate-950 active:bg-white'
                    }`}
                    aria-label="Fire Blaster"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span>FIRE</span>
                  </button>
                )}
                {hud.jetpackActive && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      engineRef.current?.setTouchJetpackThrust(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchJetpackThrust(false);
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchJetpackThrust(false)}
                    onLostPointerCapture={() => engineRef.current?.setTouchJetpackThrust(false)}
                    className={`w-[72px] h-12 rounded-xl border flex flex-col items-center justify-center text-[9px] font-display font-bold tracking-wider touch-none ${
                      hud.jetpackThrusting
                        ? 'bg-amber-400 border-white text-slate-950'
                        : 'bg-teal-500/85 border-teal-200/70 text-slate-950 active:bg-amber-300'
                    }`}
                    aria-label="Jetpack Thrust"
                  >
                    <ArrowUp className="w-4 h-4" />
                    <span>THRUST</span>
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    engineRef.current?.setTouchSprint(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setTouchSprint(false);
                  }}
                  onPointerCancel={() => engineRef.current?.setTouchSprint(false)}
                  onLostPointerCapture={() => engineRef.current?.setTouchSprint(false)}
                  className={`w-[72px] h-11 rounded-xl border flex items-center justify-center text-[10px] font-display font-bold tracking-wider touch-none ${
                    hud.isSprinting
                      ? 'bg-emerald-400 border-white/60 text-slate-950'
                      : 'bg-slate-900/80 border-white/25 text-slate-100 active:bg-emerald-500/40'
                  }`}
                  aria-label="Sprint"
                >
                  SPRINT
                </button>
              </div>
              <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
              {hud.droneOwned && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.deployMiniDrone()}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-slate-950/85 border-fuchsia-400/45 text-fuchsia-200 hover:bg-slate-900 text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap"
                  aria-label="Deploy FPV Mini-Drone"
                >
                  <Radio className="w-3 h-3" />
                  <span>DRONE [V]</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveSheet('none');
                  setBagMode('bag');
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-slate-950/85 border-emerald-400/45 text-emerald-200 hover:bg-slate-900 text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap"
                aria-label="Open Player Bag"
              >
                <Backpack className="w-3 h-3" />
                <span>BAG [B]</span>
              </button>
              {hud.watchUnlocked && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleWatch()}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap ${
                    hud.watchOpen
                      ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                      : 'bg-slate-950/85 border-cyan-400/40 text-cyan-200 hover:bg-slate-900'
                  }`}
                  aria-label="Toggle 3D Smartwatch Phone"
                >
                  <Smartphone className="w-3 h-3" />
                  <span>{hud.watchOpen ? 'CLOSE [P]' : 'WATCH [P]'}</span>
                </button>
              )}
              {hud.equippedWeapon !== null && (
                <>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleHolster()}
                      className={`px-2.5 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap ${
                        hud.weaponEquipped
                          ? 'bg-slate-950/85 border-cyan-400/50 text-cyan-300 hover:bg-slate-900'
                          : 'bg-slate-950/85 border-white/20 text-slate-300 hover:text-white'
                      }`}
                    >
                      {hud.weaponEquipped ? 'HOLSTER [H]' : 'EQUIP [H]'}
                    </button>
                    {hud.weaponEquipped && hud.ammo < hud.maxAmmo && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.reloadWeapon()}
                        className="px-2 py-1 rounded-md border border-amber-400/50 bg-slate-950/85 text-amber-300 text-[10px] font-display font-bold tracking-wider cursor-pointer whitespace-nowrap"
                      >
                        RECHARGE [R]
                      </button>
                    )}
                  </div>
                  {hud.weaponEquipped && (
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/85 border border-cyan-400/35 text-right pointer-events-none">
                  <div className="flex items-center justify-end gap-0.5 mb-1">
                    {Array.from({ length: 6 }).map((_, i) => {
                      const threshold = (i + 1) / 6;
                      const lit = hud.ammo / hud.maxAmmo >= threshold - 0.1;
                      return (
                        <span
                          key={i}
                          className={`w-3 h-1.5 rounded-[1px] ${
                            lit
                              ? hud.ammo <= Math.ceil(hud.maxAmmo * 0.25)
                                ? 'bg-rose-400'
                                : 'bg-cyan-300'
                              : 'bg-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="font-display text-[11px] font-bold tracking-wider text-cyan-100 tabular-nums whitespace-nowrap">
                    {Math.round((hud.ammo / hud.maxAmmo) * 100)}%
                    <span className="text-white/35 mx-1.5">|</span>
                    {hud.ammo}/{hud.maxAmmo}
                  </div>
                </div>
                  )}
                </>
              )}
              </div>
            </div>
          )}

          {/* Deployable FPV Mini-Drone Optical Feed Overlay */}
          {hud.mode === 'drone' && !anyModalOpen && (
            <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
              {/* Optical Tint + Signal Static Vignette */}
              <div
                className="fixed inset-0 pointer-events-none transition-colors"
                style={{
                  background: hud.drone.thermalOn
                    ? 'radial-gradient(circle, rgba(251,146,60,0.06) 45%, rgba(124,45,18,0.42) 100%)'
                    : 'radial-gradient(circle, rgba(34,211,238,0.04) 48%, rgba(2,6,23,0.48) 100%)',
                  boxShadow: hud.drone.thermalOn
                    ? 'inset 0 0 0 2px rgba(251,191,36,0.45)'
                    : 'inset 0 0 0 2px rgba(34,211,238,0.4)',
                }}
              />
              {hud.drone.signal < 55 && (
                <div
                  className="fixed inset-0 pointer-events-none"
                  style={{
                    opacity: Math.min(0.6, (55 - hud.drone.signal) / 65),
                    backgroundImage:
                      'repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 1px, transparent 1px, transparent 4px)',
                  }}
                />
              )}

              {/* Subtle always-on FPV scanline layer */}
              <div
                className="fixed inset-0 pointer-events-none opacity-25"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(34,211,238,0.12) 0px, rgba(34,211,238,0.12) 1px, transparent 1px, transparent 3px)',
                }}
              />

              {/* Center FPV Crosshair */}
              <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative w-12 h-12 rounded-full border border-cyan-300/65 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
                  <span className="absolute -left-3 w-3 h-px bg-cyan-300/80" />
                  <span className="absolute -right-3 w-3 h-px bg-cyan-300/80" />
                  <span className="absolute -top-3 h-3 w-px bg-cyan-300/80" />
                  <span className="absolute -bottom-3 h-3 w-px bg-cyan-300/80" />
                </div>
              </div>

              {/* Top-Center FPV Telemetry Bar */}
              <div className="mx-auto mt-14 px-3 py-1 rounded-lg bg-slate-950/88 border border-cyan-400/40 font-display text-[10px] tracking-wider flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 tabular-nums">
                <span className={hud.drone.battery < 20 ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
                  BAT {hud.drone.battery}%
                </span>
                <span className={hud.drone.signal < 35 ? 'text-rose-400 font-bold' : 'text-cyan-300 font-bold'}>
                  SIG {hud.drone.signal}%
                </span>
                <span className="text-slate-200">ALT {hud.drone.altitudeM}m</span>
                <span className="text-slate-200">DIST {hud.drone.distanceM}m</span>
                <span className="text-fuchsia-300 font-bold">
                  {DRONE_PAYLOADS.find((p) => p.id === hud.drone.payload)?.label ?? 'SCAN'}
                </span>
                {hud.drone.fromVehicle && (
                  <span className="text-amber-300">WIN-LINK</span>
                )}
              </div>

              {/* Status Hint + Bottom Payload & Altitude Controls */}
              <div className="mb-[74px] flex flex-col items-center gap-2 px-3 pointer-events-auto">
                {hud.drone.statusHint && (
                  <div className="px-2.5 py-0.5 rounded bg-slate-950/90 border border-cyan-400/40 font-display text-[10px] font-bold tracking-wider text-cyan-200">
                    {hud.drone.statusHint}
                  </div>
                )}
                {hud.drone.drillProgress > 0 && hud.drone.drillProgress < 1 && (
                  <div className="w-40 h-1.5 rounded bg-slate-900 overflow-hidden border border-amber-400/40">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${Math.round(hud.drone.drillProgress * 100)}%` }}
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {DRONE_PAYLOADS.map((p, idx) => {
                    const active = hud.drone.payload === p.id;
                    const unlocked = hud.drone.unlockedPayloads.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => engineRef.current?.setDronePayload(p.id)}
                        className={`font-display px-2.5 py-1.5 rounded-md border text-[10px] font-bold tracking-wider cursor-pointer ${
                          active
                            ? 'text-slate-950 border-white'
                            : unlocked
                              ? 'bg-slate-950/88 text-slate-200 border-white/20 hover:bg-slate-900'
                              : 'bg-slate-950/60 text-slate-500 border-white/10'
                        }`}
                        style={active ? { backgroundColor: p.accent } : undefined}
                        title={unlocked ? p.shortDesc : `Unlock via Blackjack: ${p.unlockJobTitle}`}
                      >
                        {idx + 1} {p.label}{!unlocked ? ' · LOCK' : ''}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerDroneAction()}
                    className="font-display px-3 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[10px] tracking-wider cursor-pointer"
                  >
                    USE TOOL [F]
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleDroneThermal()}
                    className={`font-display px-2.5 py-1.5 rounded-md border text-[10px] font-bold tracking-wider cursor-pointer ${
                      hud.drone.thermalOn
                        ? 'bg-amber-400 border-amber-200 text-slate-950'
                        : 'bg-slate-950/88 border-white/20 text-slate-200'
                    }`}
                  >
                    THERMAL [T]
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchDroneUp(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchDroneUp(false);
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchDroneUp(false)}
                    className="font-display px-2.5 py-1.5 rounded-md bg-slate-950/88 border border-white/25 text-white text-[10px] font-bold cursor-pointer touch-none"
                  >
                    UP
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchDroneDown(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchDroneDown(false);
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchDroneDown(false)}
                    className="font-display px-2.5 py-1.5 rounded-md bg-slate-950/88 border border-white/25 text-white text-[10px] font-bold cursor-pointer touch-none"
                  >
                    DN
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.recallMiniDrone()}
                    className="font-display px-3 py-1.5 rounded-md bg-rose-500 hover:bg-rose-400 text-white font-bold text-[10px] tracking-wider cursor-pointer"
                  >
                    RETURN [X]
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Landscape Corner Touch Controls (Left: Steer + Yoke Pitch / Right: Gas + Brake) */}
          {isTouch && showControls && hud.mode !== 'taxiRide' && !isPassenger && !anyModalOpen && !hud.wakingUp && (
            <div className="fixed inset-x-3 sm:inset-x-5 bottom-3 z-20 flex items-end justify-between pointer-events-none">
              {(hud.mode === 'onfoot' || hud.mode === 'drone') ? (
                <div className="pointer-events-auto mb-1">
                  <Thumbstick
                    onChange={handleThumbChange}
                    label={hud.mode === 'onfoot' ? 'WALK' : 'DRONE'}
                  />
                </div>
              ) : isDriver ? (
                <div className="flex items-end gap-2.5 pointer-events-auto touch-none">
                  {/* Left thumb cluster: Yoke Up/Down pitch rocker (when flying enabled) + bigger Left/Right steering */}
                  {canFly && (
                    <div className="flex flex-col rounded-2xl overflow-hidden border border-white/25 bg-slate-950/70 backdrop-blur-sm shadow-lg">
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          engineRef.current?.setTouchInput({ vertical: 1 });
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          engineRef.current?.setTouchInput({ vertical: 0 });
                        }}
                        onPointerCancel={() => engineRef.current?.setTouchInput({ vertical: 0 })}
                        onLostPointerCapture={() => engineRef.current?.setTouchInput({ vertical: 0 })}
                        className="w-[58px] h-[54px] sm:w-16 sm:h-[60px] flex items-center justify-center text-sky-200 active:bg-sky-400/85 active:text-slate-950 border-b border-white/15 touch-none"
                        aria-label="Yoke Up / Ascend"
                      >
                        <ArrowUp className="w-6 h-6" />
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          engineRef.current?.setTouchInput({ vertical: -1 });
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          engineRef.current?.setTouchInput({ vertical: 0 });
                        }}
                        onPointerCancel={() => engineRef.current?.setTouchInput({ vertical: 0 })}
                        onLostPointerCapture={() => engineRef.current?.setTouchInput({ vertical: 0 })}
                        className="w-[58px] h-[54px] sm:w-16 sm:h-[60px] flex items-center justify-center text-sky-200 active:bg-sky-400/85 active:text-slate-950 touch-none"
                        aria-label="Yoke Down / Descend"
                      >
                        <ArrowDown className="w-6 h-6" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        engineRef.current?.setTouchInput({ steer: 1 });
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        engineRef.current?.setTouchInput({ steer: 0 });
                      }}
                      onPointerCancel={() => engineRef.current?.setTouchInput({ steer: 0 })}
                      onLostPointerCapture={() => engineRef.current?.setTouchInput({ steer: 0 })}
                      className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-2xl bg-slate-950/70 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center active:bg-sky-400/85 active:text-slate-950 active:border-white touch-none shadow-lg"
                      aria-label="Steer Left"
                    >
                      <ArrowLeft className="w-7 h-7" />
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        engineRef.current?.setTouchInput({ steer: -1 });
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        engineRef.current?.setTouchInput({ steer: 0 });
                      }}
                      onPointerCancel={() => engineRef.current?.setTouchInput({ steer: 0 })}
                      onLostPointerCapture={() => engineRef.current?.setTouchInput({ steer: 0 })}
                      className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-2xl bg-slate-950/70 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center active:bg-sky-400/85 active:text-slate-950 active:border-white touch-none shadow-lg"
                      aria-label="Steer Right"
                    >
                      <ArrowRight className="w-7 h-7" />
                    </button>
                  </div>
                </div>
              ) : (
                <div />
              )}

              {isDriver && (
                <div className="flex flex-col items-end gap-2 pointer-events-auto touch-none">
                  {/* Right thumb utility row: Boost (+ Fire when armed) */}
                  <div className="flex items-center gap-2">
                    {hud.switches.weaponsArmed && (
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          engineRef.current?.fireWeapon();
                        }}
                        className={`w-14 h-11 rounded-xl border flex flex-col items-center justify-center text-[9px] font-display font-bold tracking-wider touch-none shadow-lg ${
                          hud.targetLocked
                            ? 'bg-rose-500 border-amber-300 text-white active:bg-rose-400'
                            : 'bg-rose-500/85 border-white/35 text-white active:bg-rose-400'
                        }`}
                        aria-label="Fire Laser Cannons"
                      >
                        <Crosshair className="w-4 h-4" />
                        <span>FIRE</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        engineRef.current?.setTouchInput({ boost: true });
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        engineRef.current?.setTouchInput({ boost: false });
                      }}
                      onPointerCancel={() => engineRef.current?.setTouchInput({ boost: false })}
                      onLostPointerCapture={() => engineRef.current?.setTouchInput({ boost: false })}
                      className={`w-16 h-11 rounded-xl border flex flex-col items-center justify-center text-[9px] font-display font-bold tracking-wider touch-none shadow-lg ${
                        hud.switches.boostArmed
                          ? 'bg-sky-400/85 border-white/45 text-slate-950 active:bg-white'
                          : 'bg-slate-900/65 border-white/20 text-slate-400'
                      }`}
                      aria-label="Boost"
                    >
                      <Zap className="w-4 h-4" />
                      <span>BOOST</span>
                    </button>
                  </div>

                  {/* Bigger Stacked GAS / BRAKE Pedals on Right Side */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      engineRef.current?.setTouchInput({ throttle: 1 });
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchInput({ throttle: 0 });
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchInput({ throttle: 0 })}
                    onLostPointerCapture={() => engineRef.current?.setTouchInput({ throttle: 0 })}
                    className="w-[92px] h-[68px] sm:w-[104px] sm:h-[76px] rounded-2xl bg-emerald-500/40 backdrop-blur-sm border-2 border-emerald-300/70 text-emerald-50 flex items-center justify-center text-sm font-display font-bold tracking-widest active:bg-emerald-400 active:text-slate-950 touch-none shadow-lg"
                    aria-label="Gas Pedal"
                  >
                    GAS
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      engineRef.current?.setTouchInput({ throttle: -1 });
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchInput({ throttle: 0 });
                    }}
                    onPointerCancel={() => engineRef.current?.setTouchInput({ throttle: 0 })}
                    onLostPointerCapture={() => engineRef.current?.setTouchInput({ throttle: 0 })}
                    className="w-[92px] h-[52px] sm:w-[104px] sm:h-[58px] rounded-xl bg-rose-500/35 backdrop-blur-sm border-2 border-rose-300/65 text-rose-50 flex items-center justify-center text-xs font-display font-bold tracking-widest active:bg-rose-400 active:text-slate-950 touch-none shadow-lg"
                    aria-label="Brake Pedal"
                  >
                    BRAKE
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pop-Up Sheet: Missions */}
          {activeSheet === 'missions' && !anyModalOpen && (
            <div className="fixed bottom-[64px] left-1/2 -translate-x-1/2 z-30 w-[min(460px,84vw)] max-h-[calc(100vh-80px)] overflow-y-auto rounded-xl bg-slate-950/96 border border-white/20 p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="font-display text-xs font-bold tracking-wider text-sky-300 uppercase">
                  Missions
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSheet('none')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Close missions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.startMission('courier');
                    setActiveSheet('none');
                  }}
                  className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-lg bg-slate-900 border border-sky-400/35 hover:border-sky-300 text-sky-200 cursor-pointer"
                >
                  <Package className="w-4 h-4" />
                  <span className="text-[11px] font-semibold">Courier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.startMission('checkpoint');
                    setActiveSheet('none');
                  }}
                  className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-lg bg-slate-900 border border-amber-400/35 hover:border-amber-300 text-amber-200 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span className="text-[11px] font-semibold">Dash</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.toggleTaxiDuty();
                    setActiveSheet('none');
                  }}
                  className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-lg border cursor-pointer ${
                    hud.taxiDuty
                      ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                      : 'bg-slate-900 border-emerald-400/35 hover:border-emerald-300 text-emerald-200'
                  }`}
                >
                  <Car className="w-4 h-4" />
                  <span className="text-[11px] font-semibold">Taxi</span>
                </button>
              </div>
              {hud.mission.active && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.cancelMission();
                    setActiveSheet('none');
                  }}
                  className="w-full py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-semibold text-rose-200 cursor-pointer"
                >
                  Cancel Active Mission
                </button>
              )}
            </div>
          )}

          {/* Pop-Up Sheet: Safe House Quick Actions */}
          {activeSheet === 'safe' && !anyModalOpen && (
            <div className="fixed bottom-[64px] left-1/2 -translate-x-1/2 z-30 w-[min(480px,84vw)] max-h-[calc(100vh-80px)] overflow-y-auto rounded-xl bg-slate-950/96 border border-white/20 p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="font-display text-xs font-bold tracking-wider text-emerald-300 uppercase">
                  AEGIS SAFE-01
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSheet('none')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Close safe house options"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.flyToSafeHouse();
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-900 border border-emerald-400/35 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Fly Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTerminalOpen(true);
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-900 border border-white/15 hover:border-sky-400/50 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Garage</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWardrobeOpen(true);
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-900 border border-cyan-400/35 hover:border-cyan-300 text-xs font-semibold text-cyan-200 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Wardrobe</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.callTaxi();
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-900 border border-amber-400/35 hover:border-amber-300 text-xs font-semibold text-amber-200 cursor-pointer"
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>Call Taxi</span>
                </button>
              </div>
              {hud.mode === 'onfoot' && hud.landedOnSafeHouse && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.goToSafeHouseFloor('ground');
                      setActiveSheet('none');
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-sky-500/20 border border-sky-400/40 text-xs font-semibold text-sky-200 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Ground Plaza</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.restOnBed();
                      setActiveSheet('none');
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200 cursor-pointer"
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Rest (+6h)</span>
                  </button>
                </div>
              )}
              {hud.mode === 'onfoot' && !hud.landedOnSafeHouse && hud.altitudeM < 14 && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.goToSafeHouseFloor('penthouse');
                    setActiveSheet('none');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-xs font-semibold text-emerald-200 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Ride Elevator to Penthouse</span>
                </button>
              )}
            </div>
          )}

          {/* Slide-Up Drawer: Menu (Audio, Respawn, Controls, Hover Lock, Weapons, Windows, Seats, Recenter) */}
          {activeSheet === 'menu' && !anyModalOpen && (
            <div className="fixed bottom-[64px] left-1/2 -translate-x-1/2 z-30 w-[min(520px,86vw)] max-h-[calc(100vh-80px)] overflow-y-auto rounded-xl bg-slate-950/96 border border-white/20 p-3 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-bold tracking-wider text-slate-200 uppercase">
                    Systems & Settings
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-400/15 border border-sky-400/35 text-[10px] font-display font-bold tracking-wider text-sky-300 uppercase">
                    Slot {hud.activeSlot}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <PWAInstallButton compact />
                  <button
                    type="button"
                    onClick={() => setActiveSheet('none')}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {hud.mode === 'playing' && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {!hud.prologue.usingPrologueCar && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.toggleSwitch('hoverLock')}
                        className={`flex items-center justify-center gap-1 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                          hud.switches.hoverLock
                            ? 'bg-sky-400 text-slate-950 border-sky-300'
                            : 'bg-slate-900 text-sky-200 border-white/10'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Hover</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleSwitch('weaponsArmed')}
                      className={`flex items-center justify-center gap-1 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        hud.switches.weaponsArmed
                          ? 'bg-rose-500 text-white border-rose-300'
                          : 'bg-slate-900 text-slate-300 border-white/10'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>Weapons</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleSwitch('windowsDown')}
                      className={`flex items-center justify-center gap-1 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        hud.switches.windowsDown
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                          : 'bg-slate-900 text-cyan-200 border-white/10'
                      }`}
                    >
                      <Wind className="w-3.5 h-3.5" />
                      <span>Win [V]</span>
                    </button>
                  </div>

                  {hud.activeVehicle !== 'viperx' && (
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-white/10">
                      {SEAT_OPTIONS.map((s) => {
                        const active = hud.cameraMode === 'cockpit' && hud.seat === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => engineRef.current?.setSeat(s.id)}
                            className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                              active ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-sky-300" />}
                  <span>{hud.muted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowControls((v) => !v)}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{showControls ? 'Hide Touch' : 'Show Touch'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.recenterCamera();
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                  <span>Recenter</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.respawn();
                    setActiveSheet('none');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Respawn</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSheet('none');
                  setNavOpen(true);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-semibold text-amber-200 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-amber-300" />
                <span>DEST / NAV · Autopilot Map</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSheet('none');
                  setTitlePanel('main');
                  setConfirmOverwriteSlot(null);
                  engineRef.current?.returnToTitle();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-sky-300" />
                <span>Main Menu · Save Slots</span>
              </button>
            </div>
          )}

          {/* Slim, Low-Profile 5-Button Bottom Dock (centered between thumb clusters) */}
          {hud.mode !== 'drone' && (
          <div className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-20 w-[min(340px,46vw)] min-w-[240px] rounded-xl bg-slate-950/88 border border-white/15 grid grid-cols-5 gap-0.5 p-0.5">
            <button
              type="button"
              onClick={() => toggleSheet('missions')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[9px] font-semibold transition-colors cursor-pointer ${
                activeSheet === 'missions' || hud.mission.active
                  ? 'bg-sky-400/25 text-sky-200'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
              aria-label="Missions"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Missions</span>
            </button>

            <button
              type="button"
              disabled={hud.mode !== 'playing'}
              onClick={() => engineRef.current?.cycleViewMode()}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[9px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.mode === 'playing' && hud.cameraMode === 'chase'
                  ? 'bg-sky-400/25 text-sky-200'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
              aria-label="Cycle Camera View"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View</span>
            </button>

            <button
              type="button"
              disabled={hud.mode !== 'playing'}
              onClick={() => {
                if (hud.switches.autopilot) {
                  engineRef.current?.clearAutopilot();
                } else {
                  setActiveSheet('none');
                  setNavOpen(true);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[9px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.switches.autopilot
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
              aria-label="Open Autopilot Navigation"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>

            <button
              type="button"
              onClick={() => toggleSheet('safe')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[9px] font-semibold transition-colors cursor-pointer ${
                activeSheet === 'safe'
                  ? 'bg-emerald-400/25 text-emerald-200'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
              aria-label="Safe House Options"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Safe</span>
            </button>

            <button
              type="button"
              onClick={() => toggleSheet('menu')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[9px] font-semibold transition-colors cursor-pointer ${
                activeSheet === 'menu'
                  ? 'bg-white/20 text-white'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
              aria-label="Menu"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
          </div>
          )}
        </>
      )}

      {/* Portrait Rotate Overlay (shown on touch devices held vertically) */}
      {isTouch && isPortrait && (
        <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="w-16 h-16 rounded-2xl border border-sky-400/40 bg-sky-400/10 flex items-center justify-center">
            <Smartphone className="w-8 h-8 text-sky-300 -rotate-90 animate-pulse" />
          </div>
          <div className="font-display text-lg font-bold tracking-[0.18em] text-white uppercase">
            Rotate Device to Play
          </div>
          <p className="text-xs text-slate-400 max-w-xs">
            Skyline Drift is built for landscape widescreen play. Turn your device sideways to continue.
          </p>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
