import { useState } from 'react';
import { Activity, Cpu, Flame, Monitor, Power, ScrollText, Shield, ShieldAlert, Snowflake, Thermometer, TrendingUp, Zap } from 'lucide-react';
import { PC_APPS, PC_SEC_APPS, type PcAppId, type PcSecAppId, type PcThrottleMode } from '../game/deskPc';
import type { HudSnapshot } from '../game/types';

interface DeskPcOverlayProps {
  hud: HudSnapshot;
  onStepBack: () => void;
  onPowerOn: () => void;
  onShutdown: () => void;
  onSelectApp: (app: PcAppId) => void;
  onSetThrottle: (mode: PcThrottleMode) => void;
  onToggleCooling: () => void;
  onFlushCoolant: () => void;
  onSolveHash: (choice: string) => void;
  onClaimCredits: () => void;
  onLaunder: () => void;
  onOpenGarage: () => void;
}

const BOOT_STEPS = [
  'AEGIS BIOS v4.12 // SAFE-01 TERMINAL',
  'CPU: NEURAL-X8 64-CORE  OK',
  'MEM: 128 GB QUANTUM ECC  OK',
  'GPU: SKYCORE-RTX 9900   LINKED',
  'MINER DAEMON ........... READY',
  'FLEET TELEMETRY UPLINK . SYNCED',
  'LOADING DESKTOP SHELL...',
];

function formatUptime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DeskPcOverlay({
  hud,
  onStepBack,
  onPowerOn,
  onShutdown,
  onSelectApp,
  onSetThrottle,
  onToggleCooling,
  onFlushCoolant,
  onSolveHash,
  onClaimCredits,
  onLaunder,
  onOpenGarage,
}: DeskPcOverlayProps) {
  const [activeScreen, setActiveScreen] = useState<'main' | 'aux'>('main');
  const [secApp, setSecApp] = useState<PcSecAppId>('launder');
  const canClaim = Math.floor(hud.pcMinedBalance) > 0;
  const bootLinesCount = Math.max(1, Math.min(BOOT_STEPS.length, Math.ceil(hud.pcBootProgress * BOOT_STEPS.length)));

  const roster = [
    { id: 'spectre', name: 'Spectre V1', role: 'Command Hovercar' },
    { id: 'phantomgt', name: 'Phantom-GT', role: 'High-Speed Interceptor' },
    { id: 'viperx', name: 'Viper-X', role: 'Open-Air Hoverbike' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75">
      <div className="w-[min(760px,96vw)] max-h-[88vh] flex flex-col rounded-xl bg-slate-950 border border-sky-400/45 shadow-2xl overflow-hidden">
        {/* Top OS Chrome */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-900 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Monitor className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-sky-300 truncate">
              AEGIS-OS // SAFE-01
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-display font-bold uppercase ${
                hud.pcState === 'on'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : hud.pcState === 'booting'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {hud.pcState}
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 text-[11px] font-display tabular-nums text-slate-200 shrink-0">
            {hud.pcState === 'on' && (
              <div className="flex items-center rounded-md bg-slate-950 border border-white/15 p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveScreen('main')}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider cursor-pointer transition-colors ${
                    activeScreen === 'main' ? 'bg-sky-400/25 text-sky-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  MAIN-01
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen('aux')}
                  className={`relative px-2 py-0.5 rounded text-[10px] font-bold tracking-wider cursor-pointer transition-colors ${
                    activeScreen === 'aux' ? 'bg-amber-400/25 text-amber-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  DISP-02
                  {(hud.hotCredits > 0 || hud.heatLevel > 0) && activeScreen !== 'aux' && (
                    <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-rose-400 align-middle" />
                  )}
                </button>
              </div>
            )}
            <span className="text-amber-300 font-semibold hidden sm:inline">{hud.credits.toLocaleString()} CR</span>
            {hud.hotCredits > 0 && (
              <span className="text-rose-400 font-bold hidden sm:inline">{hud.hotCredits.toLocaleString()} HOT</span>
            )}
            <span className="text-slate-400 hidden md:inline">{hud.clockLabel}</span>
          </div>
        </div>

        {/* Body */}
        {hud.pcState === 'off' ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
            <Power className="w-10 h-10 text-amber-400" />
            <div>
              <div className="font-display text-lg font-bold text-white">Workstation Standby</div>
              <p className="text-xs text-slate-400 mt-1">
                Power on AEGIS SAFE-01 to run background mining and inspect fleet telemetry.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onPowerOn}
                className="font-display px-5 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs tracking-wider cursor-pointer"
              >
                POWER ON
              </button>
              <button
                type="button"
                onClick={onStepBack}
                className="font-display px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs tracking-wider cursor-pointer"
              >
                STEP BACK
              </button>
            </div>
          </div>
        ) : hud.pcState === 'booting' ? (
          <div className="flex-1 flex flex-col justify-between gap-4 p-5 sm:p-7 bg-[#030812] font-mono">
            <div className="space-y-2 text-xs sm:text-sm">
              {BOOT_STEPS.slice(0, bootLinesCount).map((line, i) => (
                <div
                  key={line}
                  className={
                    i === 0 ? 'text-sky-400 font-semibold' : i === bootLinesCount - 1 ? 'text-amber-300' : 'text-emerald-300'
                  }
                >
                  &gt; {line}
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="w-full h-3 rounded bg-slate-900 overflow-hidden border border-sky-400/30">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{ width: `${Math.round(hud.pcBootProgress * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>POST SEQUENCE</span>
                <span>{Math.round(hud.pcBootProgress * 100)}%</span>
              </div>
            </div>
          </div>
        ) : activeScreen === 'aux' ? (
          <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
            {/* DISP-02 Auxiliary Navigation Rail */}
            <div className="flex sm:flex-col gap-1.5 p-2.5 bg-slate-900/60 border-b sm:border-b-0 sm:border-r border-white/10 overflow-x-auto sm:w-40 shrink-0">
              {PC_SEC_APPS.map((app) => {
                const active = secApp === app.id;
                const descMap: Record<PcSecAppId, string> = {
                  launder: 'Clean Hot CR',
                  markets: 'Live Exchange',
                  intel: 'Heat & Hideout',
                  sys: 'Dual-Link Switch',
                };
                const Icon =
                  app.id === 'launder'
                    ? Zap
                    : app.id === 'markets'
                      ? TrendingUp
                      : app.id === 'intel'
                        ? ShieldAlert
                        : Activity;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSecApp(app.id)}
                    className={`flex items-center sm:items-start gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-amber-400/18 border-amber-400/60 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: app.accent }} />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold tracking-wider">{app.label}</div>
                      <div className="text-[10px] text-slate-400 hidden sm:block truncate">{descMap[app.id]}</div>
                    </div>
                  </button>
                );
              })}

              <div className="hidden sm:flex flex-col gap-1.5 mt-auto pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onStepBack}
                  className="font-display w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
                >
                  STEP BACK
                </button>
                <button
                  type="button"
                  onClick={onShutdown}
                  className="font-display w-full py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
                >
                  SHUT DOWN
                </button>
              </div>
            </div>

            {/* DISP-02 Content */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {secApp === 'launder' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold tracking-wider text-amber-300">
                      CRYPTO LAUNDERER // DISP-02
                    </h3>
                    <span className="font-mono text-[10px] text-slate-400">10% WASH FEE</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">CLEAN CR</div>
                      <div className="font-display text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                        {hud.credits.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-rose-400/30 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">HOT CR</div>
                      <div className="font-display text-base font-bold text-rose-300 tabular-nums mt-0.5">
                        {hud.hotCredits.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">RIG TEMP</div>
                      <div
                        className={`font-display text-base font-bold tabular-nums mt-0.5 ${
                          hud.pcRigTemp >= 90 ? 'text-rose-400' : hud.pcRigTemp > 80 ? 'text-amber-300' : 'text-sky-200'
                        }`}
                      >
                        {hud.pcRigTemp.toFixed(1)}°C
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-400/45 bg-amber-950/20 p-3.5 space-y-2.5">
                    {hud.launderQueue > 0 ? (
                      <>
                        <div className="flex items-center justify-between text-xs font-mono text-amber-200">
                          <span>WASHING {hud.launderQueue.toLocaleString()} CR</span>
                          <span>{Math.round(hud.launderProgress * 100)}%</span>
                        </div>
                        <div className="w-full h-2.5 rounded bg-slate-900 overflow-hidden border border-amber-400/30">
                          <div
                            className="h-full bg-amber-400 transition-all duration-150"
                            style={{ width: `${Math.round(hud.launderProgress * 100)}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-slate-300">
                          Route underground payouts through the miner rig to clean them.
                        </div>
                        <button
                          type="button"
                          disabled={hud.hotCredits <= 0}
                          onClick={onLaunder}
                          className="font-display px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                        >
                          {hud.hotCredits > 0 ? `START LAUNDER (${hud.hotCredits})` : 'NO HOT CR'}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={onFlushCoolant}
                      className="font-display flex items-center justify-center gap-1 py-2.5 rounded-lg border bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/60 text-cyan-100 text-xs font-bold cursor-pointer"
                    >
                      <Snowflake className="w-3.5 h-3.5" />
                      <span>FLUSH</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleCooling}
                      className={`font-display py-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                        hud.pcCoolingOn
                          ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                          : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      }`}
                    >
                      COOL: {hud.pcCoolingOn ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={onClaimCredits}
                      className="font-display py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      CLAIM ({Math.floor(hud.pcMinedBalance)})
                    </button>
                  </div>
                </>
              )}

              {secApp === 'markets' && (
                <>
                  <h3 className="font-display text-sm font-bold tracking-wider text-emerald-300">
                    SKYLINE EXCHANGE // LIVE FEED
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { sym: 'CYBER', price: (142.8 + (hud.pcBlocksSolved % 7) * 1.4).toFixed(2), chg: '+4.2%', up: true },
                      { sym: 'AEGIS', price: (88.4 + hud.missionsCompleted * 0.6).toFixed(2), chg: '+2.1%', up: true },
                      { sym: 'SPCTR', price: (314.0 + hud.ownedVehicles.length * 8.5).toFixed(2), chg: '-0.8%', up: false },
                      { sym: 'VIPER', price: (59.2 + (hud.pcHashrate * 0.05)).toFixed(2), chg: '+6.7%', up: true },
                    ].map((t) => (
                      <div key={t.sym} className="rounded-lg bg-slate-900 border border-white/10 p-3 flex items-center justify-between">
                        <div>
                          <div className="font-display text-xs font-bold text-white">{t.sym}</div>
                          <div className="font-mono text-sm font-bold text-sky-200 mt-0.5">{t.price}</div>
                        </div>
                        <span className={`font-mono text-xs font-bold ${t.up ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {t.chg}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-slate-900 border border-emerald-400/35 p-3 flex items-center justify-between gap-2 text-xs font-mono">
                    <div>
                      <div className="text-slate-400">HASH: {hud.pcHashrate.toFixed(1)} MH/s · MINED: {hud.pcMinedBalance.toFixed(2)} CR</div>
                      <div className="text-emerald-300 mt-0.5">BANK: {hud.bankBalance.toLocaleString()} CR</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={onClaimCredits}
                      className="font-display px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      CLAIM CR
                    </button>
                  </div>
                </>
              )}

              {secApp === 'intel' && (
                <>
                  <h3 className="font-display text-sm font-bold tracking-wider text-rose-300">
                    HEAT &amp; SAFE-HOUSE INTEL
                  </h3>
                  <div className="rounded-lg bg-slate-900 border border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-display">
                      <span className="text-slate-300">WANTED LEVEL</span>
                      <span className={hud.heatLevel > 0 ? 'text-rose-400 font-bold uppercase' : 'text-emerald-300 font-bold uppercase'}>
                        {hud.heatLevel}/5 · {hud.heatState}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <div
                          key={lvl}
                          className={`h-3 rounded ${
                            lvl <= hud.heatLevel ? 'bg-rose-500' : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-3">
                      <div className="text-[10px] text-slate-400 font-display">AEGIS SAFE-01</div>
                      <div className={`font-display text-sm font-bold mt-0.5 ${hud.safeHouseCompromised ? 'text-rose-400' : 'text-emerald-300'}`}>
                        {hud.safeHouseCompromised ? 'COMPROMISED' : hud.landedOnSafeHouse ? 'DOCKED' : 'CLEAR'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Break line-of-sight or engage Stealth to clear heat.
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-3">
                      <div className="text-[10px] text-slate-400 font-display">ACTIVE CONTRACT</div>
                      <div className="font-display text-sm font-bold text-amber-300 mt-0.5 truncate">
                        {hud.mission.active ? hud.mission.label : 'Free Roam'}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Done: {hud.missionsCompleted} · Shards: {hud.shardsCollected}/{hud.shardsTotal}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenGarage}
                    className="font-display w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold tracking-wider cursor-pointer"
                  >
                    OPEN UNDERGROUND CONTRACTS
                  </button>
                </>
              )}

              {secApp === 'sys' && (
                <>
                  <h3 className="font-display text-sm font-bold tracking-wider text-sky-300">
                    DUAL-LINK QUICK SWITCH
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {PC_APPS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          onSelectApp(app.id);
                          setActiveScreen('main');
                        }}
                        className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 p-3 text-left cursor-pointer transition-colors"
                      >
                        <div className="font-display text-xs font-bold" style={{ color: app.accent }}>
                          MAIN-01 → {app.label}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{app.shortDesc}</div>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onStepBack}
                      className="font-display flex-1 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
                    >
                      STEP BACK
                    </button>
                    <button
                      type="button"
                      onClick={onShutdown}
                      className="font-display flex-1 py-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
                    >
                      SHUT DOWN RIG
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
            {/* App Navigation Rail */}
            <div className="flex sm:flex-col gap-1.5 p-2.5 bg-slate-900/60 border-b sm:border-b-0 sm:border-r border-white/10 overflow-x-auto sm:w-40 shrink-0">
              {PC_APPS.map((app) => {
                const active = hud.pcActiveApp === app.id;
                const Icon =
                  app.id === 'miner'
                    ? Zap
                    : app.id === 'fleet'
                      ? Shield
                      : app.id === 'logs'
                        ? ScrollText
                        : Cpu;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onSelectApp(app.id)}
                    className={`flex items-center sm:items-start gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-sky-400/18 border-sky-400/60 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: app.accent }} />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold tracking-wider">{app.label}</div>
                      <div className="text-[10px] text-slate-400 hidden sm:block truncate">{app.shortDesc}</div>
                    </div>
                  </button>
                );
              })}

              <div className="hidden sm:flex flex-col gap-1.5 mt-auto pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onStepBack}
                  className="font-display w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
                >
                  STEP BACK
                </button>
                <button
                  type="button"
                  onClick={onShutdown}
                  className="font-display w-full py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
                >
                  SHUT DOWN
                </button>
              </div>
            </div>

            {/* Active App Content */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3">
              {hud.pcActiveApp === 'miner' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-bold tracking-wider text-emerald-300">
                        CRYPTO HASH MINER
                      </h3>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/10 text-[10px] font-mono text-amber-200">
                        DIFF {hud.pcDifficulty.toFixed(2)}x
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {hud.pcHeatSpikeActive && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-display font-bold text-amber-300 animate-pulse">
                          <Flame className="w-3 h-3" />
                          HEAT WAVE
                        </span>
                      )}
                      {hud.pcThermalThrottled && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-[10px] font-display font-bold text-rose-300">
                          <Flame className="w-3 h-3" />
                          THROTTLED
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">HASHRATE</div>
                      <div className="font-display text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                        {hud.pcHashrate.toFixed(1)}
                        <span className="text-[10px] font-normal text-slate-400 ml-1">MH/s</span>
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display flex items-center gap-1">
                        <Thermometer className="w-3 h-3" />
                        <span>TEMP</span>
                      </div>
                      <div
                        className={`font-display text-base font-bold tabular-nums mt-0.5 ${
                          hud.pcRigTemp >= 90 ? 'text-rose-400 animate-pulse' : hud.pcRigTemp > 80 ? 'text-amber-300' : 'text-sky-200'
                        }`}
                      >
                        {hud.pcRigTemp.toFixed(1)}°C
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">COOLANT</div>
                      <div
                        className={`font-display text-base font-bold tabular-nums mt-0.5 ${
                          hud.pcCoolantWear >= 65 ? 'text-rose-400' : hud.pcCoolantWear >= 40 ? 'text-amber-300' : 'text-cyan-300'
                        }`}
                      >
                        {Math.round(100 - hud.pcCoolantWear)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-white/10 p-2.5">
                      <div className="text-[10px] text-slate-400 font-display">POWER</div>
                      <div className="font-display text-base font-bold text-sky-300 tabular-nums mt-0.5">
                        {hud.pcPowerDraw}
                        <span className="text-[10px] font-normal text-slate-400 ml-1">W</span>
                      </div>
                    </div>
                  </div>

                  {/* Temp Danger Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>THERMAL HEADROOM (THROTTLE 86°C · SHUTDOWN 98°C)</span>
                      <span>BLOCKS: {hud.pcBlocksSolved}</span>
                    </div>
                    <div className="w-full h-2 rounded bg-slate-900 overflow-hidden border border-white/10">
                      <div
                        className={`h-full transition-all duration-150 ${
                          hud.pcRigTemp >= 90 ? 'bg-rose-500' : hud.pcRigTemp >= 80 ? 'bg-amber-400' : 'bg-cyan-400'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(4, ((hud.pcRigTemp - 28) / 70) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg bg-emerald-950/35 border border-emerald-400/40 p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-display tracking-wider text-emerald-200/80">
                        MINED BALANCE · UPKEEP ~{hud.pcPowerCostPerMin.toFixed(2)} CR/MIN
                      </div>
                      <div className="font-display text-xl font-bold text-white tabular-nums mt-0.5">
                        {hud.pcMinedBalance.toFixed(2)} CR
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canClaim}
                      onClick={onClaimCredits}
                      className="font-display px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs tracking-wider cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      CLAIM TO CR
                    </button>
                  </div>

                  {/* Encrypted Hash Nonce Challenge */}
                  {hud.pcHashChallenge ? (
                    <div className="rounded-lg bg-amber-950/40 border border-amber-400/60 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-display font-bold text-amber-300">
                          VERIFY HASH: <span className="font-mono text-white ml-1 tracking-widest">{hud.pcHashChallenge.code}</span>
                        </span>
                        <span className="font-mono text-[11px] text-amber-200 tabular-nums">
                          +{hud.pcHashChallenge.rewardCr} CR · {Math.max(1, Math.ceil(hud.pcHashChallenge.expiresIn))}s
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {hud.pcHashChallenge.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onSolveHash(opt)}
                            className="font-mono py-2 rounded-lg bg-slate-900 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/50 text-amber-100 text-xs font-bold tracking-widest cursor-pointer transition-colors"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <div className="text-[10px] text-amber-200/75">
                        Match the exact hex code to earn bonus CR and lower difficulty. Wrong code spikes temp +11°C.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-slate-900/60 border border-white/10 px-3 py-2 text-[11px] text-slate-400 text-center font-mono">
                      Scanning for next encrypted hash block… solve challenges for bonus CR &amp; lower difficulty.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {(['eco', 'normal', 'turbo'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onSetThrottle(m)}
                          className={`font-display px-3 py-2 rounded-lg border text-xs font-bold uppercase cursor-pointer ${
                            hud.pcThrottleMode === m
                              ? 'bg-sky-400/25 border-sky-400 text-sky-200'
                              : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onFlushCoolant}
                        className="font-display flex items-center gap-1 px-3 py-2 rounded-lg border bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/60 text-cyan-100 text-xs font-bold cursor-pointer"
                      >
                        <Snowflake className="w-3.5 h-3.5" />
                        <span>FLUSH</span>
                      </button>
                      <button
                        type="button"
                        onClick={onToggleCooling}
                        className={`font-display flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                          hud.pcCoolingOn
                            ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                            : 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        }`}
                      >
                        <span>COOL: {hud.pcCoolingOn ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {hud.pcActiveApp === 'fleet' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold tracking-wider text-sky-300">
                      FLEET &amp; SAFE-01 PAD
                    </h3>
                    <button
                      type="button"
                      onClick={onOpenGarage}
                      className="font-display px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      OPEN GARAGE
                    </button>
                  </div>
                  <div className="space-y-2">
                    {roster.map((v) => {
                      const owned = hud.ownedVehicles.includes(v.id as HudSnapshot['activeVehicle']);
                      const active = hud.activeVehicle === v.id;
                      return (
                        <div
                          key={v.id}
                          className={`rounded-lg border p-3 flex items-center justify-between ${
                            active
                              ? 'bg-sky-400/15 border-sky-400/50'
                              : 'bg-slate-900 border-white/10'
                          }`}
                        >
                          <div>
                            <div className="font-display text-xs font-bold text-white">{v.name}</div>
                            <div className="text-[11px] text-slate-400">{v.role}</div>
                          </div>
                          <span
                            className={`font-display text-[10px] font-bold tracking-wider ${
                              active ? 'text-sky-300' : owned ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          >
                            {active ? 'ACTIVE' : owned ? 'HANGAR' : 'LOCKED'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="rounded-lg bg-slate-900 border border-emerald-400/35 p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-display font-bold text-emerald-300">AEGIS SAFE-01 PAD</div>
                      <div className="text-slate-400 text-[11px]">
                        {hud.landedOnSafeHouse ? 'Docked on Penthouse Pad' : `${hud.safeHouseDist}m from player`}
                      </div>
                    </div>
                    <span className="font-display text-[11px] font-bold text-slate-200 uppercase">
                      {hud.weather}
                    </span>
                  </div>
                </>
              )}

              {hud.pcActiveApp === 'logs' && (
                <>
                  <h3 className="font-display text-sm font-bold tracking-wider text-amber-300">
                    MISSION &amp; TELEMETRY LOGS
                  </h3>
                  <div className="space-y-1.5 font-mono text-[11px]">
                    {hud.pcLogs.length === 0 ? (
                      <div className="text-slate-400">No entries recorded yet.</div>
                    ) : (
                      hud.pcLogs.map((entry, idx) => (
                        <div
                          key={`${entry.clock}-${idx}`}
                          className="rounded-md bg-slate-900/85 border border-white/5 px-2.5 py-1.5 flex items-start gap-2"
                        >
                          <span className="text-slate-500 shrink-0">{entry.clock}</span>
                          <span
                            className={`uppercase font-bold shrink-0 w-14 ${
                              entry.kind === 'mission'
                                ? 'text-emerald-300'
                                : entry.kind === 'auto'
                                  ? 'text-amber-300'
                                  : entry.kind === 'miner'
                                    ? 'text-violet-300'
                                    : 'text-sky-300'
                            }`}
                          >
                            {entry.kind}
                          </span>
                          <span className="text-slate-200 break-words">{entry.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}

              {hud.pcActiveApp === 'sysmon' && (
                <>
                  <h3 className="font-display text-sm font-bold tracking-wider text-violet-300">
                    SYSTEM MONITOR
                  </h3>
                  <div className="rounded-lg bg-slate-900 border border-white/10 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-display tabular-nums">
                      <span className="text-slate-300">UPTIME: {formatUptime(hud.pcUptimeSec)}</span>
                      <span className="text-violet-300 font-bold">GPU LOAD: {hud.pcGpuLoad}%</span>
                      <span className="text-emerald-300">MISSIONS: {hud.missionsCompleted}</span>
                    </div>
                    <div className="w-full h-2.5 rounded bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          hud.pcGpuLoad > 85 ? 'bg-rose-400' : 'bg-violet-400'
                        }`}
                        style={{ width: `${hud.pcGpuLoad}%` }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-amber-400/45 bg-amber-950/20 p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="font-display text-xs font-bold tracking-wider text-amber-300">
                          CRYPTO LAUNDERER
                        </div>
                        <div className="text-[11px] font-mono text-slate-300 mt-1">
                          HOT CR: <span className="text-rose-300 font-bold">{hud.hotCredits.toLocaleString()}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Converts dirty contract payouts into clean CR (10% fee). Runs faster while PC stays ON.
                        </div>
                      </div>
                      {hud.launderQueue > 0 ? (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono text-amber-200">
                            <span>WASHING {hud.launderQueue} CR</span>
                            <span>{Math.round(hud.launderProgress * 100)}%</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div
                              className="h-full bg-amber-400 transition-all duration-150"
                              style={{ width: `${Math.round(hud.launderProgress * 100)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={hud.hotCredits <= 0}
                          onClick={onLaunder}
                          className="font-display w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                        >
                          {hud.hotCredits > 0 ? `LAUNDER ${hud.hotCredits} HOT CR` : 'NO HOT CREDITS'}
                        </button>
                      )}
                    </div>

                    <div className="rounded-lg border border-sky-400/35 bg-slate-900/55 p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="font-display text-xs font-bold tracking-wider text-sky-300">
                          UNDERGROUND UPLINK
                        </div>
                        <div className="text-[11px] text-slate-300 mt-1">
                          Access high-risk Contraband Drops, Hot Car Boosts &amp; Data Heists.
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 font-mono">
                          PAD: {hud.safeHouseCompromised ? 'COMPROMISED' : hud.landedOnSafeHouse ? 'DOCKED' : 'CLEAR'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenGarage}
                        className="font-display w-full py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        OPEN CONTRACTS
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Mobile bottom actions bar */}
        {hud.pcState === 'on' && (
          <div className="flex sm:hidden items-center gap-2 p-2.5 bg-slate-900 border-t border-white/10">
            <button
              type="button"
              onClick={onStepBack}
              className="font-display flex-1 py-2 rounded-lg bg-slate-800 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
            >
              STEP BACK
            </button>
            <button
              type="button"
              onClick={onShutdown}
              className="font-display flex-1 py-2 rounded-lg bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
            >
              SHUT DOWN
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
