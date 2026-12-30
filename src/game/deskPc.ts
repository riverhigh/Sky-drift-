import * as THREE from 'three';

export type PcState = 'off' | 'booting' | 'on';
export type PcAppId = 'miner' | 'fleet' | 'logs' | 'sysmon';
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

export interface PcLogEntry {
  clock: string;
  kind: 'sys' | 'mission' | 'auto' | 'miner';
  text: string;
}

export interface PcTelemetryContext {
  clockLabel: string;
  credits: number;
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
}

export type PcHitAction =
  | { type: 'powerOn' }
  | { type: 'shutdown' }
  | { type: 'stepBack' }
  | { type: 'selectApp'; app: PcAppId }
  | { type: 'setThrottle'; mode: PcThrottleMode }
  | { type: 'toggleCooling' }
  | { type: 'claim' }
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
  'FLEET TELEMETRY UPLINK . SYNCED',
  'LOADING DESKTOP SHELL...',
];

const CW = 640;
const CH = 360;
const BOOT_DURATION = 1.5;

export class DeskPcController {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private hitRects: HitRect[] = [];

  private state: PcState = 'off';
  private activeApp: PcAppId = 'miner';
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
    this.addLog('18:40', 'sys', 'AEGIS SAFE-01 workstation initialized.');
    this.draw({
      clockLabel: '18:40',
      credits: 0,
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
    });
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
    this.state = 'booting';
    this.bootTimer = 0;
    this.uptimeSec = 0;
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
    this.addLog(clock, 'sys', 'Workstation shut down. Miner draw stopped.');
    this.dirty = true;
  }

  public setApp(app: PcAppId): void {
    this.activeApp = app;
    this.dirty = true;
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

  public claimCredits(clock: string): number {
    const payout = Math.floor(this.minedBalance);
    if (payout <= 0) return 0;
    this.minedBalance -= payout;
    this.addLog(clock, 'miner', `Claimed +${payout} CR to pilot wallet.`);
    this.dirty = true;
    return payout;
  }

  public getSnapshot(): PcSnapshot {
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

  public update(dt: number, ctx: PcTelemetryContext, forceRedraw = false): boolean {
    let stateChanged = false;
    if (this.state === 'booting') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= BOOT_DURATION) {
        this.state = 'on';
        this.addLog(ctx.clockLabel, 'sys', 'Boot complete. Miner daemon active.');
        stateChanged = true;
      }
    } else if (this.state === 'on') {
      this.uptimeSec += dt;
      const baseHash = this.throttleMode === 'eco' ? 42 : this.throttleMode === 'turbo' ? 118 : 76;
      const targetTemp =
        this.throttleMode === 'eco'
          ? this.coolingOn ? 46 : 62
          : this.throttleMode === 'turbo'
            ? this.coolingOn ? 74 : 94
            : this.coolingOn ? 58 : 80;

      const tempRate = this.rigTemp < targetTemp ? 1.8 : 2.6;
      this.rigTemp = THREE.MathUtils.lerp(this.rigTemp, targetTemp, Math.min(1, dt * tempRate * 0.14));
      this.thermalThrottled = this.rigTemp >= 88;
      const throttleMult = this.thermalThrottled ? 0.52 : 1.0;
      const ripple = 1 + Math.sin(this.uptimeSec * 1.9) * 0.035;
      this.hashrate = baseHash * throttleMult * ripple;
      const baseWatts = this.throttleMode === 'eco' ? 145 : this.throttleMode === 'turbo' ? 385 : 245;
      this.powerDraw = baseWatts * throttleMult + (this.coolingOn ? 38 : 0);
      this.gpuLoad = THREE.MathUtils.clamp(
        (this.throttleMode === 'eco' ? 48 : this.throttleMode === 'turbo' ? 96 : 74) * throttleMult +
          Math.sin(this.uptimeSec * 2.6) * 3,
        12,
        99
      );
      // Smooth credit trickle while PC runs (~0.18 CR/s eco, ~0.32 normal, ~0.50 turbo)
      const crPerSec = (this.hashrate / 240);
      this.minedBalance = Math.min(99999, this.minedBalance + crPerSec * dt);
    } else {
      // Cool down gently when powered off
      this.rigTemp = THREE.MathUtils.lerp(this.rigTemp, 29, Math.min(1, dt * 0.2));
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
    }
    return stateChanged;
  }

  private draw(t: PcTelemetryContext): void {
    const ctx = this.ctx;
    this.hitRects = [];

    if (this.state === 'off') {
      ctx.fillStyle = '#060a12';
      ctx.fillRect(0, 0, CW, CH);
      // Subtle standby dot & faint bezel
      ctx.strokeStyle = 'rgba(51,65,85,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, CW - 20, CH - 20);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 22px Oxanium, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AEGIS SAFE-01', CW * 0.5, CH * 0.44);
      ctx.fillStyle = '#334155';
      ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('STANDBY · PRESS POWER SWITCH OR [E]', CW * 0.5, CH * 0.54);
      // Standby LED
      ctx.fillStyle = '#f59e0b';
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
      // Boot progress bar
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

    // Subtle crisp frame & top bar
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
    ctx.fillText(`${t.clockLabel}  ·  ${Math.floor(t.credits).toLocaleString()} CR`, CW - 18, 30);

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

    // Bottom sidebar actions: STEP BACK & SHUT DOWN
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

    // Main content pane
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
      ctx.font = '700 16px Oxanium, system-ui, sans-serif';
      ctx.fillText('CRYPTO HASH MINER', px + 16, py + 28);
      if (this.thermalThrottled) {
        ctx.fillStyle = '#fb7185';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('THERMAL THROTTLE ACTIVE', px + pw - 16, py + 27);
      }
      ctx.textAlign = 'left';

      const cards = [
        { label: 'HASHRATE', val: `${this.hashrate.toFixed(1)} MH/s`, col: '#34d399' },
        { label: 'RIG TEMP', val: `${this.rigTemp.toFixed(1)}°C`, col: this.rigTemp > 84 ? '#fb7185' : '#fde68a' },
        { label: 'POWER DRAW', val: `${Math.round(this.powerDraw)} W`, col: '#38bdf8' },
      ];
      cards.forEach((c, i) => {
        const cx = px + 16 + i * 154;
        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.fillRect(cx, py + 44, 144, 66);
        ctx.strokeStyle = 'rgba(148,163,184,0.2)';
        ctx.strokeRect(cx, py + 44, 144, 66);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(c.label, cx + 10, py + 64);
        ctx.fillStyle = c.col;
        ctx.font = '700 20px Oxanium, system-ui, sans-serif';
        ctx.fillText(c.val, cx + 10, py + 94);
      });

      // Balance & claim button
      ctx.fillStyle = 'rgba(6,78,59,0.35)';
      ctx.fillRect(px + 16, py + 126, pw - 32, 62);
      ctx.strokeStyle = 'rgba(52,211,153,0.45)';
      ctx.strokeRect(px + 16, py + 126, pw - 32, 62);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText('MINED BALANCE (RUNS IN BACKGROUND)', px + 28, py + 148);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px Oxanium, system-ui, sans-serif';
      ctx.fillText(`${this.minedBalance.toFixed(2)} CR`, px + 28, py + 176);

      const claimX = px + pw - 166;
      const claimY = py + 138;
      const canClaim = Math.floor(this.minedBalance) > 0;
      ctx.fillStyle = canClaim ? '#34d399' : '#1e293b';
      ctx.fillRect(claimX, claimY, 136, 38);
      ctx.textAlign = 'center';
      ctx.fillStyle = canClaim ? '#020617' : '#64748b';
      ctx.font = '700 13px Oxanium, system-ui, sans-serif';
      ctx.fillText('CLAIM TO CR', claimX + 68, claimY + 24);
      this.hitRects.push({ x0: claimX, y0: claimY, x1: claimX + 136, y1: claimY + 38, action: { type: 'claim' } });

      // Throttle & cooling buttons
      const modes: PcThrottleMode[] = ['eco', 'normal', 'turbo'];
      modes.forEach((m, i) => {
        const bx = px + 16 + i * 98;
        const by = py + 206;
        const active = this.throttleMode === m;
        ctx.fillStyle = active ? 'rgba(56,189,248,0.28)' : 'rgba(15,23,42,0.85)';
        ctx.fillRect(bx, by, 90, 38);
        ctx.strokeStyle = active ? '#38bdf8' : 'rgba(148,163,184,0.25)';
        ctx.strokeRect(bx, by, 90, 38);
        ctx.fillStyle = active ? '#7dd3fc' : '#cbd5e1';
        ctx.font = '700 12px Oxanium, system-ui, sans-serif';
        ctx.fillText(m.toUpperCase(), bx + 45, by + 23);
        this.hitRects.push({ x0: bx, y0: by, x1: bx + 90, y1: by + 38, action: { type: 'setThrottle', mode: m } });
      });

      const coolX = px + pw - 166;
      const coolY = py + 206;
      ctx.fillStyle = this.coolingOn ? 'rgba(56,189,248,0.25)' : 'rgba(127,29,29,0.5)';
      ctx.fillRect(coolX, coolY, 150, 38);
      ctx.strokeStyle = this.coolingOn ? '#38bdf8' : '#fb7185';
      ctx.strokeRect(coolX, coolY, 150, 38);
      ctx.fillStyle = this.coolingOn ? '#bae6fd' : '#fecdd3';
      ctx.font = '700 11px Oxanium, system-ui, sans-serif';
      ctx.fillText(`COOLING: ${this.coolingOn ? 'ON' : 'OFF'}`, coolX + 75, coolY + 23);
      this.hitRects.push({ x0: coolX, y0: coolY, x1: coolX + 150, y1: coolY + 38, action: { type: 'toggleCooling' } });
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
      ctx.fillText(`UPTIME: ${upStr}    GPU LOAD: ${Math.round(this.gpuLoad)}%    MISSIONS: ${t.missionsCompleted}`, px + 28, py + 72);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 28, py + 86, pw - 56, 12);
      ctx.fillStyle = this.gpuLoad > 85 ? '#fb7185' : '#a78bfa';
      ctx.fillRect(px + 28, py + 86, (pw - 56) * (this.gpuLoad / 100), 12);

      // 2 Reserved Future App Slots
      for (let i = 0; i < 2; i++) {
        const sx = px + 16 + i * 232;
        const sy = py + 132;
        ctx.fillStyle = 'rgba(15,23,42,0.52)';
        ctx.fillRect(sx, sy, 218, 118);
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = 'rgba(148,163,184,0.3)';
        ctx.strokeRect(sx, sy, 218, 118);
        ctx.setLineDash([]);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#64748b';
        ctx.font = '700 13px Oxanium, system-ui, sans-serif';
        ctx.fillText('RESERVED SLOT', sx + 109, sy + 56);
        ctx.font = '500 10px ui-monospace, monospace';
        ctx.fillText(`MODULE BAY 0${i + 1} · EMPTY`, sx + 109, sy + 76);
      }
      ctx.textAlign = 'left';
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
