import React, { useState } from 'react';
import { X, Check, Flag, Package, Car, ShieldAlert, KeyRound, Database, Wrench, Lock } from 'lucide-react';
import {
  ACCENT_PRESETS,
  BLACKJACK_SPECTRE_GOAL,
  VEHICLE_SPECS,
  type CockpitAccent,
  type HudSnapshot,
  type MissionKind,
  type VehicleId,
} from '../game/types';

interface TerminalModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSelectVehicle: (id: VehicleId) => void;
  onPurchaseUpgrade: (type: 'speed' | 'boost') => void;
  onSetAccent: (accent: CockpitAccent) => void;
  onStartMission: (kind: MissionKind) => void;
  onCallTaxi: () => void;
  onFlyHome: () => void;
  onOpenModBay?: () => void;
}

export const TerminalModal: React.FC<TerminalModalProps> = ({
  hud,
  onClose,
  onSelectVehicle,
  onPurchaseUpgrade,
  onSetAccent,
  onStartMission,
  onCallTaxi,
  onFlyHome,
  onOpenModBay,
}) => {
  const [tab, setTab] = useState<'garage' | 'missions'>('garage');
  const speedCost = 400 + hud.speedUpgradeLevel * 350;
  const boostCost = 400 + hud.boostUpgradeLevel * 350;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="w-[min(760px,95vw)] max-h-[86vh] flex flex-col rounded-xl bg-slate-950 border border-white/20 p-3.5 sm:p-4 text-slate-100 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-3 pb-2.5 mb-2.5 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
              AEGIS SAFE-01 Terminal
            </h2>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {hud.credits.toLocaleString()} CR
              {hud.hotCredits > 0 ? <span className="text-rose-400 font-semibold"> · {hud.hotCredits.toLocaleString()} HOT</span> : null}
              {' · '}
              {hud.missionsCompleted} contracts
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-white/10">
              <button
                type="button"
                onClick={() => setTab('garage')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'garage' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Garage
              </button>
              <button
                type="button"
                onClick={() => setTab('missions')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'missions' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Missions
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close terminal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 min-h-0 pr-0.5">
        {tab === 'garage' ? (
          <div className="grid grid-cols-1 sm:grid-cols-[1.25fr_1fr] gap-3">
            {/* Vehicle Dealership */}
            <div className="space-y-2">
              {VEHICLE_SPECS.map((v) => {
                const owned = hud.ownedVehicles.includes(v.id);
                const active = hud.activeVehicle === v.id;
                const spectreLocked = v.id === 'spectre' && !hud.spectreUnlocked && !owned;
                const canAfford = !spectreLocked && hud.credits >= v.cost;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onSelectVehicle(v.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400/60'
                        : 'bg-slate-900 border-white/10 hover:border-sky-400/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                        <span>{v.name}</span>
                        {v.isBike && (
                          <span className="text-[10px] font-sans font-medium text-amber-300">
                            Hoverbike
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{v.tagline}</p>
                      <div className="text-[11px] text-slate-300/80 tabular-nums mt-1">
                        Speed {Math.round(v.maxSpeed * 3.2)} · Boost {Math.round(v.boostMaxSpeed * 3.2)} km/h
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {active ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                          <Check className="w-3.5 h-3.5" /> Active
                        </span>
                      ) : owned ? (
                        <span className="text-xs font-semibold text-sky-300">Equip</span>
                      ) : spectreLocked ? (
                        <span className="inline-flex items-center gap-1 font-display text-[11px] font-semibold text-amber-300 tabular-nums">
                          <Lock className="w-3 h-3" /> {hud.blackjackMissionsCompleted}/{BLACKJACK_SPECTRE_GOAL} BJ
                        </span>
                      ) : (
                        <span className="font-display text-xs font-semibold text-amber-300 tabular-nums">
                          {v.cost} CR
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 flex flex-col justify-between">
              {onOpenModBay && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenModBay();
                  }}
                  className="w-full py-2.5 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/50 text-cyan-200 font-display text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Open 3D Mod Bay
                </button>
              )}

              {/* Performance Tuning */}
              <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={hud.speedUpgradeLevel >= 3 || hud.credits < speedCost}
                onClick={() => onPurchaseUpgrade('speed')}
                className="text-left p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-sky-400/60 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <div className="text-xs font-semibold text-white">
                  Thrusters Lv.{hud.speedUpgradeLevel}/3
                </div>
                <div className="text-[11px] text-sky-300 tabular-nums mt-0.5">
                  {hud.speedUpgradeLevel >= 3 ? 'Maxed' : `${speedCost} CR`}
                </div>
              </button>
              <button
                type="button"
                disabled={hud.boostUpgradeLevel >= 3 || hud.credits < boostCost}
                onClick={() => onPurchaseUpgrade('boost')}
                className="text-left p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-sky-400/60 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <div className="text-xs font-semibold text-white">
                  Boost Cell Lv.{hud.boostUpgradeLevel}/3
                </div>
                <div className="text-[11px] text-sky-300 tabular-nums mt-0.5">
                  {hud.boostUpgradeLevel >= 3 ? 'Maxed' : `${boostCost} CR`}
                </div>
              </button>
            </div>

            {/* Cockpit Accent */}
            <div className="flex items-center justify-between pt-2.5 border-t border-white/10">
              <span className="text-xs text-slate-300">Trim & HUD Accent</span>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onSetAccent(a.id)}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                      hud.accent === a.id ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: a.css }}
                    aria-label={a.label}
                  />
                ))}
              </div>
            </div>
          </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onStartMission('courier');
                onClose();
              }}
              className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-sky-400/60 cursor-pointer text-left"
            >
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="text-xs font-semibold text-white">Rooftop Courier</div>
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">Deliver cargo across skyline pads</div>
              <span className="text-[11px] font-display text-sky-300 tabular-nums">450+ CR</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onStartMission('checkpoint');
                onClose();
              }}
              className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-amber-400/60 cursor-pointer text-left"
            >
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="text-xs font-semibold text-white">Checkpoint Dash</div>
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">Speed run through 5 sky-rings</div>
              <span className="text-[11px] font-display text-amber-300 tabular-nums">520+ CR</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onStartMission('taxi');
                onClose();
              }}
              className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-slate-900 border border-white/10 hover:border-emerald-400/60 cursor-pointer text-left"
            >
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="text-xs font-semibold text-white">Taxi Duty Fare</div>
              </div>
              <div className="text-[11px] text-slate-400 leading-snug">Pick up passenger hails for credits</div>
              <span className="text-[11px] font-display text-emerald-300 tabular-nums">320+ CR</span>
            </button>
            </div>

            <div className="pt-2 border-t border-rose-500/25">
              <div className="font-display text-[10px] font-bold tracking-widest text-rose-400 uppercase mb-1.5">
                Underground Network · Pays HOT CR (Launder at Desk PC)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onStartMission('contraband');
                    onClose();
                  }}
                  className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-rose-950/25 border border-rose-400/35 hover:border-rose-400 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <div className="text-xs font-semibold text-white">Contraband Drop</div>
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">Smuggle cargo past scans</div>
                  <span className="text-[11px] font-display text-rose-300 tabular-nums">760+ HOT</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onStartMission('boost');
                    onClose();
                  }}
                  className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-amber-950/25 border border-amber-400/35 hover:border-amber-400 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="text-xs font-semibold text-white">Hot Car Boost</div>
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">Deliver boosted rides</div>
                  <span className="text-[11px] font-display text-amber-300 tabular-nums">920+ HOT</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onStartMission('heist');
                    onClose();
                  }}
                  className="w-full flex flex-col items-start justify-between gap-1.5 p-2.5 rounded-lg bg-violet-950/25 border border-violet-400/35 hover:border-violet-400 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-violet-400 shrink-0" />
                    <div className="text-xs font-semibold text-white">Data Heist</div>
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">Relay breach (+2 Heat)</div>
                  <span className="text-[11px] font-display text-violet-300 tabular-nums">1050+ HOT</span>
                </button>
              </div>
            </div>

            {/* Rest / Time Cycle Info */}
            <div className="pt-2.5 border-t border-white/10 text-xs text-slate-400">
              Time and weather shift automatically. Walk up the stairs to the mezzanine bed and press Rest to sleep ahead ~6 hours.
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  onCallTaxi();
                  onClose();
                }}
                className="py-2.5 px-3 rounded-lg bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
              >
                Call Aero-Taxi
              </button>
              <button
                type="button"
                onClick={() => {
                  onFlyHome();
                  onClose();
                }}
                className="py-2.5 px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
              >
                AEGIS SAFE-01
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
