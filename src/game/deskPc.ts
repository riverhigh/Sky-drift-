import * as THREE from 'three';

export type PcState = 'off' | 'booting' | 'on';
export type PcAppId = 'miner' | 'fleet' | 'logs' | 'sysmon';
export type PcSecAppId = 'launder' | 'markets' | 'intel' | 'sys';
export type PcThrottleMode = 'eco' | 'normal' | 'turbo';

export interface PcAppMeta {
  id: PcAppId;
  label: string;
  accent: string;
  shortDesc: string;
}

export const PC_APPS: PcAppMeta[] = [
  { id: 'miner', label: 'MINER', accent: '#34d399', shortDesc: 'Credit Hash Rig' },
  { id: 'fleet', label: 'FLEET', accent: '#38bdf8', shortDesc: 'Vehicles & Pad' },
  { id: 'logs', label: 'LOGS', accent: '#fbbf24', shortDesc: 'Flight & Events' },
  { id: 'sysmon', label: 'SYSMON', accent: '#a78bfa', shortDesc: 'Rig & Slots' },
];

export const PC_SEC_APPS: { id: PcSecAppId; label: string; accent: string }[] = [
  { id: 'launder', label: 'LAUNDER', accent: '#fbbf24' },
  { id: 'markets', label: 'MARKETS', accent: '#38bdf8' },
  { id: 'intel', label: 'INTEL', accent: '#fb7185' },
  { id: 'sys', label: 'SYS', accent: '#a78bfa' },
];

export interface PcLogEntry {
  clock: string;
  kind: 'sys' | 'mission' | 'auto' | 'miner';
  text: string;
}

export interface PcTelemetryContext {
  clockLabel: string;
  credits: number;
  hotCredits: number;
  launderQueue: number;
  launderProgress: number;
  activeVehicle: string;
  ownedVehicles: string[];
  padStatus: string;
  safeHouseDist: number;
  autopilotLabel: string;
  autopilotPhase: string;
  shardsCollected: number;
  shardsTotal: number;
  missionsCompleted: number;
  weather: string;
  heatLevel?: number;
  heatState?: string;
  safeHouseCompromised?: boolean;
  missionLabel?: string;
  missionActive?: boolean;
  bankBalance?: number;
}

export interface PcHashChallenge {
  active: boolean;
  code: string;
  options: string[];
  expiresIn: number;
  rewardCr: number;
}

export interface PcSnapshot {
  pcState: PcState;
  pcActiveApp: PcAppId;
  pcBootProgress: number; // 0..1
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
  pcCoolantWear: number; // 0..100 (higher = worse cooling)
  pcPowerCostPerMin: number;
  pcHeatSpikeActive: boolean;
  pcOverheatCount: number;
  pcBlocksSolved: number;
  pcHashChallenge: PcHashChallenge | null;
}

export type PcHitAction =
  | { type: 'powerOn' }
  | { type: 'shutdown' }
  | { type: 'stepBack' }
  | { type: 'selectApp'; app: PcAppId }
  | { type: 'selectSecApp'; app: PcSecAppId }
  | { type: 'setThrottle'; mode: PcThrottleMode }
  | { type: 'toggleCooling' }
  | { type: 'flushCoolant' }
  | { type: 'solveHash'; choice: string }
  | { type: 'claim' }
  | { type: 'launder' }
  | { type: 'openGarage' };

interface HitRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  action: PcHitAction;
}

const BOOT_LINES = [
  'AEGIS BIOS v4.12 // SAFE-01 TERMINAL',
  'CPU: NEURAL-X8 64-CORE  OK',
  'MEM: 128 GB QUANTUM ECC  OK',
  'GPU: SKYCORE-RTX 9900   LINKED',
  'MINER DAEMON ........... READY',
  'THERMAL GUARD v2.8 ..... ARMED',
  'LOADING DESKTOP SHELL...',
];

const HEX_CHARS = '0123456789ABCDEF';
const CW = 640;
const CH = 360;
const BOOT_DURATION = 1.5;

function randomHexCode(len = 4): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += HEX_CHARS[Math.floor(Math.random() * HEX_CHARS.length)];
  }
  return out;
}

export class DeskPcController {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private hitRects: HitRect[] = [];

  public readonly secondaryCanvas: HTMLCanvasElement;
  public readonly secondaryTexture: THREE.CanvasTexture;
  private readonly secCtx: CanvasRenderingContext2D;
  private secHitRects: HitRect[] = [];

  private state: PcState = 'off';
  private activeApp: PcAppId = 'miner';
  private activeSecApp: PcSecAppId = 'launder';
  private bootTimer = 0;
  private minedBalance = 0;
  private rigTemp = 34;
  private throttleMode: PcThrottleMode = 'normal';
  private coolingOn = true;
  private thermalThrottled = false;
  private hashrate = 0;
  private powerDraw = 0;
  private gpuLoad = 0;
  private uptimeSec = 0;
  private logs: PcLogEntry[] = [];
  private redrawAccum = 0;
  private dirty = true;

  // Challenge & risk mechanics
  private difficulty = 1.15; // rises as blocks are mined, cuts passive CR/s
  private coolantWear = 0; // 0..100; degrades cooling efficiency until flushed
  private heatSpikeTimer = 0;
  private heatSpikeRemaining = 0;
  private overheatCount = 0;
  private blocksSolved = 0;
  private challengeTimer = 14;
  private activeChallenge: PcHashChallenge | null = null;
  private lastOverheatCooldown = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;

    this.secondaryCanvas = document.createElement('canvas');
    this.secondaryCanvas.width = CW;
    this.secondaryCanvas.height = CH;
    this.secCtx = this.secondaryCanvas.getContext('2d')!;
    this.secondaryTexture = new THREE.CanvasTexture(this.secondaryCanvas);
    this.secondaryTexture.colorSpace = THREE.SRGBColorSpace;
    this.secondaryTexture.minFilter = THREE.LinearFilter;
    this.secondaryTexture.magFilter = THREE.LinearFilter;
    this.secondaryTexture.needsUpdate = true;

    this.addLog('18:40', 'sys', 'AEGIS SAFE-01 dual-screen workstation initialized.');
    const initialCtx: PcTelemetryContext = {
      clockLabel: '18:40',
      credits: 0,
      hotCredits: 0,
      launderQueue: 0,
      launderProgress: 0,
      activeVehicle: 'spectre',
      ownedVehicles: ['spectre'],
      padStatus: 'READY',
      safeHouseDist: 0,
      autopilotLabel: '',
      autopilotPhase: 'idle',
      shardsCollected: 0,
      shardsTotal: 12,
      missionsCompleted: 0,
      weather: 'clear',
      heatLevel: 0,
      heatState: 'clear',
      safeHouseCompromised: false,
      missionLabel: 'Free Roam',
      missionActive: false,
      bankBalance: 0,
    };
    this.draw(initialCtx);
    this.drawSecondary(initialCtx);
  }

  public hydrate(opts: { pcState?: PcState; minedBalance?: number; rigTemp?: number }): void {
    this.state = opts.pcState === 'on' || opts.pcState === 'booting' ? 'on' : 'off';
    this.bootTimer = this.state === 'on' ? BOOT_DURATION : 0;
    this.minedBalance = typeof opts.minedBalance === 'number' && Number.isFinite(opts.minedBalance)
      ? Math.max(0, opts.minedBalance)
      : 0;
    this.rigTemp = typeof opts.rigTemp === 'number' && Number.isFinite(opts.rigTemp)
      ? THREE.MathUtils.clamp(opts.rigTemp, 28, 99)
      : 34;
    if (this.state === 'off') {
      this.hashrate = 0;
      this.powerDraw = 0;
      this.gpuLoad = 0;
      this.thermalThrottled = false;
      this.activeChallenge = null;
    }
    this.dirty = true;
  }

  public getSaveFields(): { pcState: PcState; minedBalance: number; rigTemp: number } {
    return {
      pcState: this.state === 'booting' ? 'on' : this.state,
      minedBalance: Math.round(this.minedBalance * 100) / 100,
      rigTemp: Math.round(this.rigTemp * 10) / 10,
    };
  }

  public getState(): PcState {
    return this.state;
  }

  public addLog(clock: string, kind: PcLogEntry['kind'], text: string): void {
    this.logs.unshift({ clock, kind, text });
    if (this.logs.length > 18) this.logs.length = 18;
    this.dirty = true;
  }

  public powerOn(clock: string): void {
    if (this.state !== 'off') return;
    if (this.lastOverheatCooldown > 0) {
      this.addLog(clock, 'miner', `Wait ${Math.ceil(this.lastOverheatCooldown)}s — thermal lockout active.`);
      this.dirty = true;
      return;
    }
    this.state = 'booting';
    this.bootTimer = 0;
    this.uptimeSec = 0;
    this.challengeTimer = 10;
    this.addLog(clock, 'sys', 'Power switch engaged — running POST...');
    this.dirty = true;
  }

  public shutdown(clock: string): void {
    if (this.state === 'off') return;
    this.state = 'off';
    this.bootTimer = 0;
    this.hashrate = 0;
    this.powerDraw = 0;
    this.gpuLoad = 0;
    this.thermalThrottled = false;
    this.heatSpikeRemaining = 0;
    this.activeChallenge = null;
    this.addLog(clock, 'sys', 'Workstation shut down. Miner draw stopped.');
    this.dirty = true;
  }

  public setApp(app: PcAppId): void {
    this.activeApp = app;
    this.dirty = true;
  }

  public setSecondaryApp(app: PcSecAppId): void {
    this.activeSecApp = app;
    this.dirty = true;
  }

  public getSecondaryApp(): PcSecAppId {
    return this.activeSecApp;
  }

  public setThrottleMode(mode: PcThrottleMode, clock: string): void {
    this.throttleMode = mode;
    this.addLog(clock, 'miner', `Miner profile set to ${mode.toUpperCase()}.`);
    this.dirty = true;
  }

  public toggleCooling(clock: string): void {
    this.coolingOn = !this.coolingOn;
    this.addLog(clock, 'miner', `Liquid cooling ${this.coolingOn ? 'ENABLED' : 'PAUSED'}.`);
    this.dirty = true;
  }

  public flushCoolant(clock: string): void {
    if (this.state !== 'on') return;
    this.coolantWear = 0;
    this.heatSpikeRemaining = 0;
    this.rigTemp = Math.max(36, this.rigTemp - 18);
    this.addLog(clock, 'miner', 'Coolant loop flushed — temp dropped 18°C.');
    this.dirty = true;
  }

  public solveHashChallenge(choice: string, clock: string): { success: boolean; reward: number } {
    if (!this.activeChallenge || !this.activeChallenge.active) {
      return { success: false, reward: 0 };
    }
    const ch = this.activeChallenge;
    this.activeChallenge = null;
    this.challengeTimer = 14 + Math.random() * 10;

    if (choice === ch.code) {
      const reward = ch.rewardCr;
      this.minedBalance = Math.min(99999, this.minedBalance + reward);
      this.blocksSolved += 1;
      this.difficulty = Math.max(1.05, this.difficulty - 0.14);
      this.rigTemp = Math.max(36, this.rigTemp - 5);
      this.addLog(clock, 'miner', `Hash lock ${ch.code} verified! +${reward} CR bonus.`);
      this.dirty = true;
      return { success: true, reward };
    }

    // Wrong hash spikes temperature & burns unbanked partial progress
    this.rigTemp = Math.min(99, this.rigTemp + 11);
    this.difficulty = Math.min(2.8, this.difficulty + 0.08);
    this.minedBalance = Math.max(0, this.minedBalance - 0.6);
    this.addLog(clock, 'miner', `Bad nonce ${choice}! Thermal spike +11°C.`);
    this.dirty = true;
    return { success: false, reward: 0 };
  }

  public claimCredits(clock: string): number {
    const payout = Math.floor(this.minedBalance);
    if (payout <= 0) return 0;
    this.minedBalance -= payout;
    this.difficulty = Math.min(2.8, this.difficulty + 0.06);
    this.addLog(clock, 'miner', `Claimed +${payout} CR to pilot wallet.`);
    this.dirty = true;
    return payout;
  }

  private spawnChallenge(clock: string): void {
    const code = randomHexCode(4);
    const opts = new Set<string>([code]);
    while (opts.size < 4) {
      // Create tricky near-miss hex codes so players have to read carefully
      const arr = code.split('');
      const idx = Math.floor(Math.random() * arr.length);
      arr[idx] = HEX_CHARS[(HEX_CHARS.indexOf(arr[idx]) + 1 + Math.floor(Math.random() * 14)) % HEX_CHARS.length];
      opts.add(arr.join(''));
    }
    const options = Array.from(opts).sort(() => Math.random() - 0.5);
    const baseReward = this.throttleMode === 'turbo' ? 7 : this.throttleMode === 'normal' ? 5 : 3;
    const rewardCr = Math.round(baseReward + Math.min(4, this.difficulty));
    this.activeChallenge = {
      active: true,
      code,
      options,
      expiresIn: 14,
      rewardCr,
    };
    this.addLog(clock, 'miner', `Encrypted block ready! Verify ${code} (+${rewardCr} CR).`);
    this.dirty = true;
  }

  public getSnapshot(): PcSnapshot {
    const powerCostPerMin =
      this.state === 'on'
        ? Math.round((this.powerDraw / 300) * 1.45 * 100) / 100
        : 0;
    return {
      pcState: this.state,
      pcActiveApp: this.activeApp,
      pcBootProgress: this.state === 'on' ? 1 : this.state === 'booting' ? Math.min(1, this.bootTimer / BOOT_DURATION) : 0,
      pcMinedBalance: Math.floor(this.minedBalance * 100) / 100,
      pcRigTemp: Math.round(this.rigTemp * 10) / 10,
      pcHashrate: Math.round(this.hashrate * 10) / 10,
      pcPowerDraw: Math.round(this.powerDraw),
      pcThrottleMode: this.throttleMode,
      pcCoolingOn: this.coolingOn,
      pcThermalThrottled: this.thermalThrottled,
      pcUptimeSec: Math.floor(this.uptimeSec),
      pcGpuLoad: Math.round(this.gpuLoad),
      pcLogs: this.logs.slice(0, 10),
      pcDifficulty: Math.round(this.difficulty * 100) / 100,
      pcCoolantWear: Math.round(this.coolantWear),
      pcPowerCostPerMin: powerCostPerMin,
      pcHeatSpikeActive: this.heatSpikeRemaining > 0,
      pcOverheatCount: this.overheatCount,
      pcBlocksSolved: this.blocksSolved,
      pcHashChallenge: this.activeChallenge ? { ...this.activeChallenge, options: [...this.activeChallenge.options] } : null,
    };
  }

  public hitTestUv(u: number, v: number): PcHitAction | null {
    const px = u * CW;
    const py = (1 - v) * CH;
    for (let i = 0; i < this.hitRects.length; i++) {
      const r = this.hitRects[i];
      if (px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1) return r.action;
    }
    return null;
  }

  public hitTestSecondaryUv(u: number, v: number): PcHitAction | null {
    const px = u * CW;
    const py = (1 - v) * CH;
    for (let i = 0; i < this.secHitRects.length; i++) {
      const r = this.secHitRects[i];
      if (px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1) return r.action;
    }
    return null;
  }

  public update(dt: number, ctx: PcTelemetryContext, forceRedraw = false): boolean {
    let stateChanged = false;
    if (this.lastOverheatCooldown > 0) {
      this.lastOverheatCooldown = Math.max(0, this.lastOverheatCooldown - dt);
    }

    if (this.state === 'booting') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= BOOT_DURATION) {
        this.state = 'on';
        this.addLog(ctx.clockLabel, 'sys', 'Boot complete. Difficulty guard online.');
        stateChanged = true;
      }
    } else if (this.state === 'on') {
      this.uptimeSec += dt;

      // Coolant degrades gradually under load (faster on Turbo)
      const wearRate = this.throttleMode === 'turbo' ? 2.4 : this.throttleMode === 'normal' ? 1.1 : 0.45;
      if (this.coolingOn) {
        this.coolantWear = Math.min(100, this.coolantWear + wearRate * dt);
      }

      // Periodic thermal spike waves (forces players to manage temp or flush coolant)
      this.heatSpikeTimer += dt;
      if (this.heatSpikeRemaining > 0) {
        this.heatSpikeRemaining = Math.max(0, this.heatSpikeRemaining - dt);
      } else if (this.heatSpikeTimer >= (this.throttleMode === 'turbo' ? 18 : 30)) {
        this.heatSpikeTimer = 0;
        this.heatSpikeRemaining = this.throttleMode === 'turbo' ? 8 : 5.5;
        this.addLog(ctx.clockLabel, 'miner', 'Thermal wave detected! Flush coolant or throttle down.');
        this.dirty = true;
      }

      const wearPenalty = (this.coolantWear / 100) * 16; // up to +16°C penalty when worn
      const spikePenalty = this.heatSpikeRemaining > 0 ? (this.throttleMode === 'turbo' ? 15 : 10) : 0;

      const baseHash = this.throttleMode === 'eco' ? 32 : this.throttleMode === 'turbo' ? 98 : 60;
      const baseTargetTemp =
        this.throttleMode === 'eco'
          ? this.coolingOn ? 48 : 70
          : this.throttleMode === 'turbo'
            ? this.coolingOn ? 78 : 104
            : this.coolingOn ? 63 : 90;
      const targetTemp = Math.min(106, baseTargetTemp + wearPenalty + spikePenalty);

      const tempRate = this.rigTemp < targetTemp ? 2.4 : 2.8;
      this.rigTemp = THREE.MathUtils.lerp(this.rigTemp, targetTemp, Math.min(1, dt * tempRate * 0.16));
      this.thermalThrottled = this.rigTemp >= 86;

      // Critical overheat shutdown!
      if (this.rigTemp >= 98) {
        const lost = Math.min(this.minedBalance, 1.5);
        this.minedBalance = Math.max(0, this.minedBalance - lost);
        this.overheatCount += 1;
        this.lastOverheatCooldown = 8;
        this.state = 'off';
        this.heatSpikeRemaining = 0;
        this.activeChallenge = null;
        this.hashrate = 0;
        this.powerDraw = 0;
        this.gpuLoad = 0;
        this.thermalThrottled = false;
        this.addLog(
          ctx.clockLabel,
          'miner',
          `OVERHEAT SHUTDOWN! Lost ${lost.toFixed(1)} CR. Cool down 8s.`
        );
        this.dirty = true;
        stateChanged = true;
      } else {
        const throttleMult = this.thermalThrottled ? 0.35 : 1.0;
        const ripple = 1 + Math.sin(this.uptimeSec * 1.9) * 0.04;
        this.hashrate = baseHash * throttleMult * ripple;
        const baseWatts = this.throttleMode === 'eco' ? 165 : this.throttleMode === 'turbo' ? 460 : 285;
        this.powerDraw = baseWatts * (this.thermalThrottled ? 0.8 : 1) + (this.coolingOn ? 48 : 0);
        this.gpuLoad = THREE.MathUtils.clamp(
          (this.throttleMode === 'eco' ? 50 : this.throttleMode === 'turbo' ? 98 : 76) * throttleMult +
            Math.sin(this.uptimeSec * 2.6) * 3,
          14,
          99
        );

        // Network difficulty slowly climbs as rig runs, cutting passive CR/s
        this.difficulty = Math.min(2.8, this.difficulty + dt * 0.0022);

        // Much harder passive rate (~0.032 eco, ~0.068 normal, ~0.125 turbo before difficulty/upkeep)
        const rawCrPerSec = this.hashrate / (680 * this.difficulty);
        const upkeepPerSec = (this.powerDraw / 300) * (1.45 / 60);
        const netCrPerSec = Math.max(-0.004, rawCrPerSec - upkeepPerSec * 0.35);
        this.minedBalance = THREE.MathUtils.clamp(this.minedBalance + netCrPerSec * dt, 0, 99999);

        // Active encrypted hash challenge loop
        if (this.activeChallenge) {
          this.activeChallenge.expiresIn -= dt;
          if (this.activeChallenge.expiresIn <= 0) {
            this.activeChallenge = null;
            this.difficulty = Math.min(2.8, this.difficulty + 0.05);
            this.challengeTimer = 16 + Math.random() * 8;
            this.addLog(ctx.clockLabel, 'miner', 'Hash window expired — difficulty rose.');
            this.dirty = true;
          }
        } else {
          this.challengeTimer -= dt;
          if (this.challengeTimer <= 0) {
            this.spawnChallenge(ctx.clockLabel);
          }
        }
      }
    } else {
      // Cool down gently when powered off
      this.rigTemp = THREE.MathUtils.lerp(this.rigTemp, 29, Math.min(1, dt * 0.25));
      this.coolantWear = Math.max(0, this.coolantWear - dt * 1.6);
      this.hashrate = 0;
      this.powerDraw = 0;
      this.gpuLoad = 0;
      this.thermalThrottled = false;
    }

    this.redrawAccum += dt;
    if (forceRedraw || this.dirty || (this.state !== 'off' && this.redrawAccum >= 0.28)) {
      this.redrawAccum = 0;
      this.dirty = false;
      this.draw(ctx);
      this.drawSecondary(ctx);
    }
    return stateChanged;
  }

  private draw(t: PcTelemetryContext): void {
    const ctx = this.ctx;
    this.hitRects = [];

    if (this.state === 'off') {
      ctx.fillStyle = '#060a12';
      ctx.fillRect(0, 0, CW, CH);
      ctx.strokeStyle = this.lastOverheatCooldown > 0 ? 'rgba(251,113,133,0.65)' : 'rgba(51,65,85,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, CW - 20, CH - 20);
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fb7185' : '#1e293b';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.lastOverheatCooldown > 0 ? 'THERMAL LOCKOUT' : 'AEGIS SAFE-01', CW * 0.5, CH * 0.44);
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fda4af' : '#334155';
      ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        this.lastOverheatCooldown > 0
          ? `COOLING DOWN · ${Math.ceil(this.lastOverheatCooldown)}s`
          : 'STANDBY · PRESS POWER SWITCH OR [E]',
        CW * 0.5,
        CH * 0.54
      );
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fb7185' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(CW - 26, CH - 22, 4, 0, Math.PI * 2);
      ctx.fill();
      this.hitRects.push({ x0: 0, y0: 0, x1: CW, y1: CH, action: { type: 'powerOn' } });
      this.texture.needsUpdate = true;
      return;
    }

    if (this.state === 'booting') {
      ctx.fillStyle = '#030812';
      ctx.fillRect(0, 0, CW, CH);
      ctx.strokeStyle = 'rgba(56,189,248,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, CW - 16, CH - 16);
      const prog = Math.min(1, this.bootTimer / BOOT_DURATION);
      const count = Math.max(1, Math.min(BOOT_LINES.length, Math.ceil(prog * BOOT_LINES.length)));
      ctx.textAlign = 'left';
      ctx.font = '600 14px ui-monospace, monospace';
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i === 0 ? '#38bdf8' : i === count - 1 ? '#fde68a' : '#34d399';
        ctx.fillText(`> ${BOOT_LINES[i]}`, 30, 56 + i * 32);
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(30, CH - 52, CW - 60, 16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(32, CH - 50, (CW - 64) * prog, 12);
      this.texture.needsUpdate = true;
      return;
    }

    // Desktop OS background
    const grad = ctx.createLinearGradient(0, 0, 0, CH);
    grad.addColorStop(0, '#071324');
    grad.addColorStop(1, '#040912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CW, CH);

    ctx.strokeStyle = 'rgba(56,189,248,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, CW - 12, CH - 12);

    ctx.fillStyle = 'rgba(15,23,42,0.92)';
    ctx.fillRect(8, 8, CW - 16, 36);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 14px Oxanium, system-ui, sans-serif';
    ctx.fillText('AEGIS-OS // SAFE-01', 18, 31);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.fillText(
      `${t.clockLabel}  ·  ${Math.floor(t.credits).toLocaleString()} CR${t.hotCredits > 0 ? `  ·  ${Math.floor(t.hotCredits)} HOT` : ''}`,
      CW - 18,
      30
    );

    // Left sidebar app tabs
    const tabX = 14;
    const tabW = 114;
    PC_APPS.forEach((app, idx) => {
      const y = 56 + idx * 54;
      const active = this.activeApp === app.id;
      ctx.fillStyle = active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.72)';
      ctx.fillRect(tabX, y, tabW, 46);
      ctx.strokeStyle = active ? app.accent : 'rgba(148,163,184,0.22)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeRect(tabX, y, tabW, 46);
      ctx.textAlign = 'left';
      ctx.fillStyle = active ? app.accent : '#cbd5e1';
      ctx.font = '700 13px Oxanium, system-ui, sans-serif';
      ctx.fillText(app.label, tabX + 10, y + 21);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(app.shortDesc, tabX + 10, y + 36);
      this.hitRects.push({ x0: tabX, y0: y, x1: tabX + tabW, y1: y + 46, action: { type: 'selectApp', app: app.id } });
    });

    ctx.fillStyle = 'rgba(30,41,59,0.85)';
    ctx.fillRect(tabX, 278, tabW, 30);
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.strokeRect(tabX, 278, tabW, 30);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px Oxanium, system-ui, sans-serif';
    ctx.fillText('STEP BACK', tabX + tabW * 0.5, 297);
    this.hitRects.push({ x0: tabX, y0: 278, x1: tabX + tabW, y1: 308, action: { type: 'stepBack' } });

    ctx.fillStyle = 'rgba(127,29,29,0.75)';
    ctx.fillRect(tabX, 314, tabW, 30);
    ctx.strokeStyle = 'rgba(251,113,133,0.6)';
    ctx.strokeRect(tabX, 314, tabW, 30);
    ctx.fillStyle = '#fecdd3';
    ctx.fillText('SHUT DOWN', tabX + tabW * 0.5, 333);
    this.hitRects.push({ x0: tabX, y0: 314, x1: tabX + tabW, y1: 344, action: { type: 'shutdown' } });

    const px = 140;
    const py = 56;
    const pw = CW - px - 14;
    const ph = CH - py - 16;
    ctx.fillStyle = 'rgba(9,16,30,0.86)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(56,189,248,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);

    if (this.activeApp === 'miner') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#34d399';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText(`HASH MINER · DIFF ${this.difficulty.toFixed(2)}x`, px + 16, py + 26);
      if (this.thermalThrottled || this.heatSpikeRemaining > 0) {
        ctx.fillStyle = '#fb7185';
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(this.rigTemp >= 86 ? 'THERMAL THROTTLE!' : 'HEAT WAVE!', px + pw - 16, py + 25);
      }
      ctx.textAlign = 'left';

      const cards = [
        { label: 'HASHRATE', val: `${this.hashrate.toFixed(1)} MH`, col: '#34d399' },
        { label: 'RIG TEMP', val: `${this.rigTemp.toFixed(1)}°C`, col: this.rigTemp > 84 ? '#fb7185' : '#fde68a' },
        { label: 'COOLANT', val: `${Math.round(100 - this.coolantWear)}%`, col: this.coolantWear > 60 ? '#fb7185' : '#38bdf8' },
      ];
      cards.forEach((c, i) => {
        const cx = px + 16 + i * 154;
        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.fillRect(cx, py + 38, 144, 56);
        ctx.strokeStyle = 'rgba(148,163,184,0.2)';
        ctx.strokeRect(cx, py + 38, 144, 56);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(c.label, cx + 10, py + 55);
        ctx.fillStyle = c.col;
        ctx.font = '700 19px Oxanium, system-ui, sans-serif';
        ctx.fillText(c.val, cx + 10, py + 82);
      });

      // Balance & claim button
      ctx.fillStyle = 'rgba(6,78,59,0.35)';
      ctx.fillRect(px + 16, py + 104, pw - 32, 54);
      ctx.strokeStyle = 'rgba(52,211,153,0.45)';
      ctx.strokeRect(px + 16, py + 104, pw - 32, 54);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText('MINED BALANCE (98°C = SHUTDOWN)', px + 26, py + 123);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${this.minedBalance.toFixed(2)} CR`, px + 26, py + 148);

      const claimX = px + pw - 160;
      const claimY = py + 114;
      const canClaim = Math.floor(this.minedBalance) > 0;
      ctx.fillStyle = canClaim ? '#34d399' : '#1e293b';
      ctx.fillRect(claimX, claimY, 132, 34);
      ctx.textAlign = 'center';
      ctx.fillStyle = canClaim ? '#020617' : '#64748b';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('CLAIM CR', claimX + 66, claimY + 21);
      this.hitRects.push({ x0: claimX, y0: claimY, x1: claimX + 132, y1: claimY + 34, action: { type: 'claim' } });

      // Active Nonce Challenge on 3D monitor
      if (this.activeChallenge) {
        const ch = this.activeChallenge;
        ctx.fillStyle = 'rgba(120,53,15,0.42)';
        ctx.fillRect(px + 16, py + 166, pw - 32, 60);
        ctx.strokeStyle = 'rgba(251,191,36,0.65)';
        ctx.strokeRect(px + 16, py + 166, pw - 32, 60);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`VERIFY BLOCK: ${ch.code}  (+${ch.rewardCr} CR · ${Math.ceil(ch.expiresIn)}s)`, px + 26, py + 183);
        ch.options.forEach((opt, i) => {
          const ox = px + 24 + i * 108;
          const oy = py + 191;
          ctx.fillStyle = 'rgba(15,23,42,0.92)';
          ctx.fillRect(ox, oy, 98, 28);
          ctx.strokeStyle = '#fbbf24';
          ctx.strokeRect(ox, oy, 98, 28);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef3c7';
          ctx.font = '700 11px ui-monospace, monospace';
          ctx.fillText(opt, ox + 49, oy + 18);
          this.hitRects.push({ x0: ox, y0: oy, x1: ox + 98, y1: oy + 28, action: { type: 'solveHash', choice: opt } });
        });
      } else {
        ctx.fillStyle = 'rgba(15,23,42,0.58)';
        ctx.fillRect(px + 16, py + 166, pw - 32, 54);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.strokeRect(px + 16, py + 166, pw - 32, 54);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillText(`NEXT ENCRYPTED BLOCK IN ${Math.max(1, Math.ceil(this.challengeTimer))}s · SOLVE TO DROP DIFF`, px + pw * 0.5, py + 197);
      }

      // Throttle & cooling/flush buttons
      const modes: PcThrottleMode[] = ['eco', 'normal', 'turbo'];
      modes.forEach((m, i) => {
        const bx = px + 16 + i * 80;
        const by = py + 236;
        const active = this.throttleMode === m;
        ctx.fillStyle = active ? 'rgba(56,189,248,0.28)' : 'rgba(15,23,42,0.85)';
        ctx.fillRect(bx, by, 74, 36);
        ctx.strokeStyle = active ? '#38bdf8' : 'rgba(148,163,184,0.25)';
        ctx.strokeRect(bx, by, 74, 36);
        ctx.textAlign = 'center';
        ctx.fillStyle = active ? '#7dd3fc' : '#cbd5e1';
        ctx.font = '700 11px Oxanium, system-ui, sans-serif';
        ctx.fillText(m.toUpperCase(), bx + 37, by + 22);
        this.hitRects.push({ x0: bx, y0: by, x1: bx + 74, y1: by + 36, action: { type: 'setThrottle', mode: m } });
      });

      const flushX = px + pw - 216;
      const by = py + 236;
      ctx.fillStyle = 'rgba(14,116,144,0.35)';
      ctx.fillRect(flushX, by, 98, 36);
      ctx.strokeStyle = '#22d3ee';
      ctx.strokeRect(flushX, by, 98, 36);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a5f3fc';
      ctx.font = '700 11px Oxanium, system-ui, sans-serif';
      ctx.fillText('FLUSH', flushX + 49, by + 22);
      this.hitRects.push({ x0: flushX, y0: by, x1: flushX + 98, y1: by + 36, action: { type: 'flushCoolant' } });

      const coolX = px + pw - 112;
      ctx.fillStyle = this.coolingOn ? 'rgba(56,189,248,0.25)' : 'rgba(127,29,29,0.5)';
      ctx.fillRect(coolX, by, 96, 36);
      ctx.strokeStyle = this.coolingOn ? '#38bdf8' : '#fb7185';
      ctx.strokeRect(coolX, by, 96, 36);
      ctx.fillStyle = this.coolingOn ? '#bae6fd' : '#fecdd3';
      ctx.fillText(this.coolingOn ? 'COOL ON' : 'COOL OFF', coolX + 48, by + 22);
      this.hitRects.push({ x0: coolX, y0: by, x1: coolX + 96, y1: by + 36, action: { type: 'toggleCooling' } });
    } else if (this.activeApp === 'fleet') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('FLEET & SAFE-01 PAD', px + 16, py + 28);

      const roster = [
        { id: 'spectre', name: 'Spectre V1', role: 'Command Hovercar' },
        { id: 'phantomgt', name: 'Phantom-GT', role: 'High-Speed Interceptor' },
        { id: 'viperx', name: 'Viper-X', role: 'Open-Air Hoverbike' },
      ];
      roster.forEach((v, i) => {
        const y = py + 46 + i * 52;
        const owned = t.ownedVehicles.includes(v.id);
        const active = t.activeVehicle === v.id;
        ctx.fillStyle = active ? 'rgba(56,189,248,0.2)' : 'rgba(15,23,42,0.85)';
        ctx.fillRect(px + 16, y, pw - 32, 44);
        ctx.strokeStyle = active ? '#38bdf8' : owned ? 'rgba(52,211,153,0.35)' : 'rgba(148,163,184,0.18)';
        ctx.strokeRect(px + 16, y, pw - 32, 44);
        ctx.fillStyle = owned ? '#f8fafc' : '#64748b';
        ctx.font = '700 14px Oxanium, system-ui, sans-serif';
        ctx.fillText(v.name, px + 28, y + 20);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(v.role, px + 28, y + 36);
        ctx.textAlign = 'right';
        ctx.fillStyle = active ? '#38bdf8' : owned ? '#34d399' : '#64748b';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(active ? 'ACTIVE' : owned ? 'HANGAR' : 'LOCKED', px + pw - 28, y + 26);
        ctx.textAlign = 'left';
      });

      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(px + 16, py + 210, pw - 32, 58);
      ctx.strokeStyle = 'rgba(52,211,153,0.35)';
      ctx.strokeRect(px + 16, py + 210, pw - 32, 58);
      ctx.fillStyle = '#34d399';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText(`PAD: AEGIS SAFE-01 · ${t.padStatus}`, px + 28, py + 234);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 11px ui-monospace, monospace';
      ctx.fillText(`DIST: ${Math.round(t.safeHouseDist)}m  ·  WX: ${t.weather.toUpperCase()}`, px + 28, py + 254);

      const gx = px + pw - 154;
      const gy = py + 220;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gx, gy, 126, 36);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#020617';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('GARAGE / JOBS', gx + 63, gy + 22);
      this.hitRects.push({ x0: gx, y0: gy, x1: gx + 126, y1: gy + 36, action: { type: 'openGarage' } });
    } else if (this.activeApp === 'logs') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('MISSION & TELEMETRY LOGS', px + 16, py + 28);
      const shown = this.logs.slice(0, 8);
      shown.forEach((entry, i) => {
        const y = py + 52 + i * 28;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.72)' : 'rgba(15,23,42,0.38)';
        ctx.fillRect(px + 14, y - 16, pw - 28, 24);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillText(entry.clock, px + 22, y);
        const col = entry.kind === 'mission' ? '#34d399' : entry.kind === 'auto' ? '#fbbf24' : entry.kind === 'miner' ? '#a78bfa' : '#38bdf8';
        ctx.fillStyle = col;
        ctx.fillText(entry.kind.toUpperCase(), px + 70, y);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(entry.text.slice(0, 44), px + 126, y);
      });
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a78bfa';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('SYSTEM MONITOR', px + 16, py + 28);

      const mins = Math.floor(this.uptimeSec / 60);
      const secs = Math.floor(this.uptimeSec % 60);
      const upStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(px + 16, py + 46, pw - 32, 66);
      ctx.strokeStyle = 'rgba(167,139,250,0.35)';
      ctx.strokeRect(px + 16, py + 46, pw - 32, 66);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(`UPTIME: ${upStr}    GPU: ${Math.round(this.gpuLoad)}%    BLOCKS: ${this.blocksSolved}`, px + 28, py + 72);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 28, py + 86, pw - 56, 12);
      ctx.fillStyle = this.gpuLoad > 85 ? '#fb7185' : '#a78bfa';
      ctx.fillRect(px + 28, py + 86, (pw - 56) * (this.gpuLoad / 100), 12);

      // Laundering terminal bay inside reserved slot 01
      const lx = px + 16;
      const sy = py + 132;
      ctx.fillStyle = t.hotCredits > 0 || t.launderQueue > 0 ? 'rgba(120,53,15,0.28)' : 'rgba(15,23,42,0.72)';
      ctx.fillRect(lx, sy, 218, 118);
      ctx.strokeStyle = t.hotCredits > 0 || t.launderQueue > 0 ? 'rgba(251,191,36,0.55)' : 'rgba(148,163,184,0.3)';
      ctx.strokeRect(lx, sy, 218, 118);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('CRYPTO LAUNDERER', lx + 109, sy + 28);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(`HOT: ${Math.floor(t.hotCredits)} CR`, lx + 109, sy + 52);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillText(
        t.launderQueue > 0 ? `WASHING ${Math.floor(t.launderQueue)} CR (${Math.round(t.launderProgress * 100)}%)` : 'READY · 10% FEE',
        lx + 109,
        sy + 72
      );
      if (t.hotCredits > 0 && t.launderQueue <= 0) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(lx + 44, sy + 82, 130, 26);
        ctx.fillStyle = '#020617';
        ctx.font = '700 11px Oxanium, system-ui, sans-serif';
        ctx.fillText('START LAUNDER', lx + 109, sy + 99);
        this.hitRects.push({ x0: lx + 44, y0: sy + 82, x1: lx + 174, y1: sy + 108, action: { type: 'launder' } });
      }

      // Reserved slot 02 -> Underground Contract Link
      const sx2 = px + 16 + 232;
      ctx.fillStyle = 'rgba(15,23,42,0.52)';
      ctx.fillRect(sx2, sy, 218, 118);
      ctx.strokeStyle = 'rgba(56,189,248,0.35)';
      ctx.strokeRect(sx2, sy, 218, 118);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('UNDERGROUND UPLINK', sx2 + 109, sy + 42);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillText('OPEN TERMINAL -> MISSIONS', sx2 + 109, sy + 64);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(sx2 + 44, sy + 82, 130, 26);
      ctx.fillStyle = '#020617';
      ctx.font = '700 11px Oxanium, system-ui, sans-serif';
      ctx.fillText('CONTRACTS', sx2 + 109, sy + 99);
      this.hitRects.push({ x0: sx2 + 44, y0: sy + 82, x1: sx2 + 174, y1: sy + 108, action: { type: 'openGarage' } });
      ctx.textAlign = 'left';
    }

    this.texture.needsUpdate = true;
  }

  private drawSecondary(t: PcTelemetryContext): void {
    const ctx = this.secCtx;
    this.secHitRects = [];

    if (this.state === 'off') {
      ctx.fillStyle = '#050911';
      ctx.fillRect(0, 0, CW, CH);
      ctx.strokeStyle = this.lastOverheatCooldown > 0 ? 'rgba(251,113,133,0.6)' : 'rgba(51,65,85,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, CW - 20, CH - 20);
      ctx.textAlign = 'center';
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fb7185' : '#1e293b';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.fillText('DISP-02 // AUX', CW * 0.5, CH * 0.44);
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fda4af' : '#334155';
      ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        this.lastOverheatCooldown > 0
          ? `COOLING DOWN · ${Math.ceil(this.lastOverheatCooldown)}s`
          : 'STANDBY · CLICK TO POWER ON',
        CW * 0.5,
        CH * 0.54
      );
      ctx.fillStyle = this.lastOverheatCooldown > 0 ? '#fb7185' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(CW - 26, CH - 22, 4, 0, Math.PI * 2);
      ctx.fill();
      this.secHitRects.push({ x0: 0, y0: 0, x1: CW, y1: CH, action: { type: 'powerOn' } });
      this.secondaryTexture.needsUpdate = true;
      return;
    }

    if (this.state === 'booting') {
      const prog = Math.min(1, this.bootTimer / BOOT_DURATION);
      ctx.fillStyle = '#030812';
      ctx.fillRect(0, 0, CW, CH);
      ctx.strokeStyle = 'rgba(56,189,248,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, CW - 16, CH - 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 18px Oxanium, system-ui, sans-serif';
      ctx.fillText('SYNCING DISPLAY-02', CW * 0.5, CH * 0.4);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 12px ui-monospace, monospace';
      ctx.fillText('LINKING LAUNDERER · MARKETS · INTEL', CW * 0.5, CH * 0.49);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(100, CH * 0.58, CW - 200, 14);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(102, CH * 0.58 + 2, (CW - 204) * prog, 10);
      this.secondaryTexture.needsUpdate = true;
      return;
    }

    // Active secondary desktop chrome
    const grad = ctx.createLinearGradient(0, 0, 0, CH);
    grad.addColorStop(0, '#071426');
    grad.addColorStop(1, '#040912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CW, CH);

    ctx.strokeStyle = 'rgba(56,189,248,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, CW - 12, CH - 12);

    ctx.fillStyle = 'rgba(15,23,42,0.92)';
    ctx.fillRect(8, 8, CW - 16, 36);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#34d399';
    ctx.font = '700 13px Oxanium, system-ui, sans-serif';
    ctx.fillText('DISP-02 // AUX TERMINAL', 18, 30);

    const heat = Math.max(0, Math.min(5, Math.floor(t.heatLevel ?? 0)));
    ctx.textAlign = 'right';
    ctx.fillStyle = heat > 0 ? '#fb7185' : '#94a3b8';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(
      heat > 0 ? `WANTED H${heat}/5  ·  ${(t.heatState ?? 'pursuit').toUpperCase()}` : `SECURE  ·  ${t.clockLabel}`,
      CW - 18,
      30
    );

    // Top tab rail for secondary monitor
    const tabW = 148;
    PC_SEC_APPS.forEach((tab, idx) => {
      const tx = 14 + idx * 155;
      const ty = 52;
      const active = this.activeSecApp === tab.id;
      ctx.fillStyle = active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.72)';
      ctx.fillRect(tx, ty, tabW, 34);
      ctx.strokeStyle = active ? tab.accent : 'rgba(148,163,184,0.22)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeRect(tx, ty, tabW, 34);
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? tab.accent : '#cbd5e1';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText(tab.label, tx + tabW * 0.5, ty + 21);
      this.secHitRects.push({
        x0: tx,
        y0: ty,
        x1: tx + tabW,
        y1: ty + 34,
        action: { type: 'selectSecApp', app: tab.id },
      });
    });

    const px = 14;
    const py = 96;
    const pw = CW - 28;
    const ph = CH - py - 14;
    ctx.fillStyle = 'rgba(9,16,30,0.88)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(56,189,248,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);

    if (this.activeSecApp === 'launder') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('CRYPTO LAUNDERER & COOLING', px + 18, py + 28);

      // Clean CR vs Hot CR cards
      const cCards = [
        { label: 'CLEAN CR', val: `${Math.floor(t.credits).toLocaleString()} CR`, col: '#34d399' },
        { label: 'HOT CR (DIRTY)', val: `${Math.floor(t.hotCredits).toLocaleString()} CR`, col: '#fb7185' },
        { label: 'RIG TEMP', val: `${this.rigTemp.toFixed(1)}°C`, col: this.rigTemp > 84 ? '#fb7185' : '#fde68a' },
      ];
      cCards.forEach((c, i) => {
        const cx = px + 18 + i * 195;
        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.fillRect(cx, py + 42, 184, 62);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.strokeRect(cx, py + 42, 184, 62);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(c.label, cx + 12, py + 62);
        ctx.fillStyle = c.col;
        ctx.font = '700 20px Oxanium, system-ui, sans-serif';
        ctx.fillText(c.val, cx + 12, py + 90);
      });

      // Wash progress bar & primary CTA
      ctx.fillStyle = 'rgba(120,53,15,0.28)';
      ctx.fillRect(px + 18, py + 118, pw - 36, 62);
      ctx.strokeStyle = 'rgba(251,191,36,0.5)';
      ctx.strokeRect(px + 18, py + 118, pw - 36, 62);
      ctx.fillStyle = '#fde68a';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(
        t.launderQueue > 0
          ? `WASHING ${Math.floor(t.launderQueue)} CR  ·  ${Math.round(t.launderProgress * 100)}%`
          : 'LAUNDRY PIPELINE IDLE · 10% CONVERSION FEE',
        px + 30,
        py + 140
      );
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 30, py + 152, pw - 230, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(px + 30, py + 152, Math.max(4, (pw - 230) * (t.launderQueue > 0 ? t.launderProgress : 0)), 14);

      const btnX = px + pw - 182;
      const canLaunder = t.hotCredits > 0 && t.launderQueue <= 0;
      ctx.fillStyle = canLaunder ? '#fbbf24' : '#1e293b';
      ctx.fillRect(btnX, py + 131, 148, 36);
      ctx.textAlign = 'center';
      ctx.fillStyle = canLaunder ? '#020617' : '#64748b';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText(t.launderQueue > 0 ? 'WASHING...' : 'START LAUNDER', btnX + 74, py + 153);
      if (canLaunder) {
        this.secHitRects.push({ x0: btnX, y0: py + 131, x1: btnX + 148, y1: py + 167, action: { type: 'launder' } });
      }

      // Quick thermal controls row
      const actions: { label: string; bg: string; stroke: string; col: string; action: PcHitAction }[] = [
        { label: 'FLUSH COOLANT', bg: 'rgba(14,116,144,0.35)', stroke: '#22d3ee', col: '#a5f3fc', action: { type: 'flushCoolant' } },
        {
          label: this.coolingOn ? 'COOLING: ON' : 'COOLING: OFF',
          bg: this.coolingOn ? 'rgba(56,189,248,0.25)' : 'rgba(127,29,29,0.48)',
          stroke: this.coolingOn ? '#38bdf8' : '#fb7185',
          col: this.coolingOn ? '#bae6fd' : '#fecdd3',
          action: { type: 'toggleCooling' },
        },
        { label: 'CLAIM MINED', bg: Math.floor(this.minedBalance) > 0 ? '#34d399' : '#1e293b', stroke: '#34d399', col: Math.floor(this.minedBalance) > 0 ? '#020617' : '#64748b', action: { type: 'claim' } },
      ];
      actions.forEach((a, i) => {
        const ax = px + 18 + i * 195;
        const ay = py + 194;
        ctx.fillStyle = a.bg;
        ctx.fillRect(ax, ay, 184, 38);
        ctx.strokeStyle = a.stroke;
        ctx.strokeRect(ax, ay, 184, 38);
        ctx.textAlign = 'center';
        ctx.fillStyle = a.col;
        ctx.font = '700 11px Oxanium, system-ui, sans-serif';
        ctx.fillText(a.label, ax + 92, ay + 23);
        this.secHitRects.push({ x0: ax, y0: ay, x1: ax + 184, y1: ay + 38, action: a.action });
      });
    } else if (this.activeSecApp === 'markets') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('LIVE MARKETS & MINING FEED', px + 18, py + 28);

      const stocks = [
        { sym: 'CYBER', price: 412.8 + Math.sin(this.uptimeSec * 0.7) * 14.2, chg: '+4.2%', col: '#34d399' },
        { sym: 'AEGIS', price: 894.1 + Math.cos(this.uptimeSec * 0.5) * 18.6, chg: '+2.8%', col: '#38bdf8' },
        { sym: 'SPCTR', price: 256.4 + Math.sin(this.uptimeSec * 1.1 + 1.2) * 9.5, chg: '-1.3%', col: '#fb7185' },
        { sym: 'VIPER', price: 178.9 + Math.cos(this.uptimeSec * 0.9 + 0.4) * 8.1, chg: '+6.1%', col: '#fbbf24' },
      ];
      stocks.forEach((s, i) => {
        const sx = px + 18 + (i % 2) * 292;
        const sy = py + 44 + Math.floor(i / 2) * 66;
        ctx.fillStyle = 'rgba(15,23,42,0.92)';
        ctx.fillRect(sx, sy, 280, 56);
        ctx.strokeStyle = 'rgba(148,163,184,0.2)';
        ctx.strokeRect(sx, sy, 280, 56);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px Oxanium, system-ui, sans-serif';
        ctx.fillText(s.sym, sx + 12, sy + 22);
        ctx.fillStyle = s.col;
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.fillText(`${s.price.toFixed(1)} CR  ${s.chg}`, sx + 12, sy + 42);

        // Sparkline chart
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const lx = sx + 168 + k * 10.5;
          const ly = sy + 28 + Math.sin(this.uptimeSec * 0.8 + i * 2 + k * 0.7) * 14;
          if (k === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        }
        ctx.stroke();
      });

      // Mined CR claim bar
      ctx.fillStyle = 'rgba(6,78,59,0.34)';
      ctx.fillRect(px + 18, py + 182, pw - 36, 48);
      ctx.strokeStyle = 'rgba(52,211,153,0.45)';
      ctx.strokeRect(px + 18, py + 182, pw - 36, 48);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(`HASH ${this.hashrate.toFixed(1)} MH  ·  MINED ${this.minedBalance.toFixed(2)} CR  ·  BANK ${Math.floor(t.bankBalance ?? 0)} CR`, px + 30, py + 211);

      const canClaim = Math.floor(this.minedBalance) > 0;
      const cx = px + pw - 166;
      ctx.fillStyle = canClaim ? '#34d399' : '#1e293b';
      ctx.fillRect(cx, py + 190, 134, 32);
      ctx.textAlign = 'center';
      ctx.fillStyle = canClaim ? '#020617' : '#64748b';
      ctx.font = '700 11px Oxanium, system-ui, sans-serif';
      ctx.fillText('CLAIM CR', cx + 67, py + 210);
      this.secHitRects.push({ x0: cx, y0: py + 190, x1: cx + 134, y1: py + 222, action: { type: 'claim' } });
    } else if (this.activeSecApp === 'intel') {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fb7185';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('SECURITY & UNDERGROUND INTEL', px + 18, py + 28);

      // Heat gauge strip
      ctx.fillStyle = heat > 0 ? 'rgba(136,19,55,0.34)' : 'rgba(15,23,42,0.88)';
      ctx.fillRect(px + 18, py + 44, pw - 36, 60);
      ctx.strokeStyle = heat > 0 ? 'rgba(251,113,133,0.65)' : 'rgba(52,211,153,0.35)';
      ctx.strokeRect(px + 18, py + 44, pw - 36, 60);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 14px Oxanium, system-ui, sans-serif';
      ctx.fillText(
        heat > 0 ? `WANTED LEVEL ${heat}/5 · ${(t.heatState ?? 'pursuit').toUpperCase()}` : 'AIRSPACE CLEAR · NO PURSUERS',
        px + 30,
        py + 70
      );
      for (let i = 1; i <= 5; i++) {
        ctx.fillStyle = i <= heat ? '#fb7185' : '#1e293b';
        ctx.fillRect(px + 30 + (i - 1) * 38, py + 82, 30, 10);
      }

      // Safe house + contract readout
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.fillRect(px + 18, py + 116, 280, 110);
      ctx.strokeStyle = t.safeHouseCompromised ? '#fb7185' : 'rgba(52,211,153,0.4)';
      ctx.strokeRect(px + 18, py + 116, 280, 110);
      ctx.fillStyle = t.safeHouseCompromised ? '#fb7185' : '#34d399';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('AEGIS SAFE-01 STATUS', px + 30, py + 140);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText(t.safeHouseCompromised ? 'COMPROMISED' : t.padStatus, px + 30, py + 168);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px ui-monospace, monospace';
      ctx.fillText('BREAK LOS OR STEALTH TO CLEAR', px + 30, py + 196);

      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.fillRect(px + 314, py + 116, 280, 110);
      ctx.strokeStyle = 'rgba(56,189,248,0.4)';
      ctx.strokeRect(px + 314, py + 116, 280, 110);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('ACTIVE CONTRACT', px + 326, py + 140);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText((t.missionLabel || 'Free Roam').slice(0, 28), px + 326, py + 164);

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 326, py + 180, 256, 32);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#020617';
      ctx.font = '700 11px Oxanium, system-ui, sans-serif';
      ctx.fillText('OPEN UNDERGROUND CONTRACTS', px + 454, py + 200);
      this.secHitRects.push({
        x0: px + 326,
        y0: py + 180,
        x1: px + 582,
        y1: py + 212,
        action: { type: 'openGarage' },
      });
    } else {
      // SYS mirror / quick launcher controlling MAIN monitor & workstation power
      ctx.textAlign = 'left';
      ctx.fillStyle = '#a78bfa';
      ctx.font = '700 15px Oxanium, system-ui, sans-serif';
      ctx.fillText('MAIN-01 DISPLAY SYNC & POWER', px + 18, py + 28);

      PC_APPS.forEach((app, i) => {
        const bx = px + 18 + (i % 2) * 292;
        const by = py + 46 + Math.floor(i / 2) * 60;
        const active = this.activeApp === app.id;
        ctx.fillStyle = active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.88)';
        ctx.fillRect(bx, by, 280, 48);
        ctx.strokeStyle = active ? app.accent : 'rgba(148,163,184,0.24)';
        ctx.strokeRect(bx, by, 280, 48);
        ctx.textAlign = 'left';
        ctx.fillStyle = active ? app.accent : '#f8fafc';
        ctx.font = '700 13px Oxanium, system-ui, sans-serif';
        ctx.fillText(`MAIN: ${app.label}`, bx + 14, by + 22);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(app.shortDesc, bx + 14, by + 38);
        this.secHitRects.push({
          x0: bx,
          y0: by,
          x1: bx + 280,
          y1: by + 48,
          action: { type: 'selectApp', app: app.id },
        });
      });

      // Step Back & Shut Down
      ctx.fillStyle = 'rgba(30,41,59,0.9)';
      ctx.fillRect(px + 18, py + 178, 280, 46);
      ctx.strokeStyle = 'rgba(148,163,184,0.4)';
      ctx.strokeRect(px + 18, py + 178, 280, 46);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px Oxanium, system-ui, sans-serif';
      ctx.fillText('STEP BACK FROM DESK', px + 158, py + 205);
      this.secHitRects.push({ x0: px + 18, y0: py + 178, x1: px + 298, y1: py + 224, action: { type: 'stepBack' } });

      ctx.fillStyle = 'rgba(127,29,29,0.78)';
      ctx.fillRect(px + 314, py + 178, 280, 46);
      ctx.strokeStyle = 'rgba(251,113,133,0.65)';
      ctx.strokeRect(px + 314, py + 178, 280, 46);
      ctx.fillStyle = '#fecdd3';
      ctx.fillText('SHUT DOWN RIG', px + 454, py + 205);
      this.secHitRects.push({ x0: px + 314, y0: py + 178, x1: px + 594, y1: py + 224, action: { type: 'shutdown' } });
    }

    this.secondaryTexture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
    this.secondaryTexture.dispose();
  }
}
