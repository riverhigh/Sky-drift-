import React, { useState } from 'react';
import { X, Check, Lock, Palette, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import {
  BLACKJACK_SPECTRE_GOAL,
  VEHICLE_ATTACHMENTS,
  VEHICLE_GLOWS,
  VEHICLE_PAINTS,
  VEHICLE_SPECS,
  type HudSnapshot,
  type VehicleAttachmentId,
  type VehicleGlowId,
  type VehicleId,
  type VehiclePaintId,
} from '../game/types';

interface ModBayModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSetPaint: (paint: VehiclePaintId) => void;
  onSetGlow: (glow: VehicleGlowId) => void;
  onToggleAttachment: (id: VehicleAttachmentId) => void;
  onSelectVehicle: (id: VehicleId) => void;
  onZoom: (delta: number) => void;
}

export const ModBayModal: React.FC<ModBayModalProps> = ({
  hud,
  onClose,
  onSetPaint,
  onSetGlow,
  onToggleAttachment,
  onSelectVehicle,
  onZoom,
}) => {
  const [tab, setTab] = useState<'paint' | 'tech'>('paint');
  const activeSpec = VEHICLE_SPECS.find((v) => v.id === hud.activeVehicle) ?? VEHICLE_SPECS[0];
  const cfg = hud.vehicleCustom;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex justify-between">
      {/* Top-Left Minimal 3D Turntable Title & Zoom */}
      <div className="p-3 sm:p-4 flex flex-col items-start gap-2 pointer-events-none">
        <div className="px-3 py-2 rounded-lg bg-slate-950/75 backdrop-blur-sm border border-cyan-400/35">
          <div className="text-[10px] font-display font-bold tracking-[0.18em] text-cyan-300 uppercase">
            3D Mechanic Bay
          </div>
          <div className="font-display text-lg font-bold text-white leading-tight">
            {activeSpec.name}
          </div>
          <div className="text-[10px] text-slate-300/80 mt-0.5">
            Drag anywhere to orbit 360°
          </div>
        </div>

        {!hud.spectreUnlocked && (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 border border-amber-400/40 flex items-center gap-2 text-[10px] font-display tracking-wider text-amber-200">
            <Lock className="w-3 h-3 shrink-0" />
            <span>
              SPECTRE V1: {hud.blackjackMissionsCompleted}/{BLACKJACK_SPECTRE_GOAL} BLACKJACK JOBS
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => onZoom(-0.8)}
            className="w-8 h-8 rounded-lg bg-slate-950/80 border border-white/15 text-slate-200 hover:border-cyan-400/60 flex items-center justify-center cursor-pointer"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onZoom(0.8)}
            className="w-8 h-8 rounded-lg bg-slate-950/80 border border-white/15 text-slate-200 hover:border-cyan-400/60 flex items-center justify-center cursor-pointer"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Right-Hand Landscape Customization Drawer */}
      <aside className="pointer-events-auto w-[min(320px,44vw)] max-w-[340px] h-full bg-slate-950/92 backdrop-blur-md border-l border-white/15 flex flex-col p-3 sm:p-4 text-slate-100">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-sm font-bold tracking-wider text-white uppercase">
              Customize Craft
            </h2>
            <p className="text-[11px] text-amber-300 font-display font-semibold tabular-nums">
              {hud.credits.toLocaleString()} CR
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-white/15 text-slate-300 hover:text-white hover:border-cyan-400/60 flex items-center justify-center cursor-pointer"
            aria-label="Exit Mod Bay"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vehicle Switcher Row */}
        <div className="flex items-center gap-1.5 py-2.5 border-b border-white/10 overflow-x-auto">
          {VEHICLE_SPECS.map((v) => {
            const owned = hud.ownedVehicles.includes(v.id);
            const isActive = hud.activeVehicle === v.id;
            const isSpectreLocked = v.id === 'spectre' && !hud.spectreUnlocked && !owned;
            return (
              <button
                key={v.id}
                type="button"
                disabled={!owned && isSpectreLocked}
                onClick={() => onSelectVehicle(v.id)}
                className={`px-2 py-1 rounded-md border text-[10px] font-display font-bold tracking-wider whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1 ${
                  isActive
                    ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                    : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/30'
                }`}
              >
                {!owned && <Lock className="w-2.5 h-2.5" />}
                {v.id === 'viperx' ? 'AV-4 BIKE' : v.id === 'spectre' ? 'SPECTRE' : 'PHANTOM'}
              </button>
            );
          })}
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-900 border border-white/10 my-2.5">
          <button
            type="button"
            onClick={() => setTab('paint')}
            className={`py-1.5 rounded-md text-[11px] font-display font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'paint' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>PAINT & GLOW</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tech')}
            className={`py-1.5 rounded-md text-[11px] font-display font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'tech' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>BODY & TECH</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-3">
          {tab === 'paint' ? (
            <>
              <div>
                <div className="text-[10px] font-display font-bold tracking-widest text-slate-400 uppercase mb-2">
                  Hull Finish
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {VEHICLE_PAINTS.map((p) => {
                    const selected = cfg.paint === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSetPaint(p.id)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                          selected
                            ? 'bg-cyan-500/15 border-cyan-400 text-white'
                            : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                          style={{ backgroundColor: p.swatchCss }}
                        />
                        <span className="text-[11px] font-semibold truncate">{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10">
                <div className="text-[10px] font-display font-bold tracking-widest text-slate-400 uppercase mb-2">
                  Repulsor & Thruster Glow
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {VEHICLE_GLOWS.map((g) => {
                    const selected = cfg.glow === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onSetGlow(g.id)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                          selected
                            ? 'bg-cyan-500/15 border-cyan-400 text-white'
                            : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: g.css, boxShadow: `0 0 8px ${g.css}` }}
                        />
                        <span className="text-[11px] font-semibold">{g.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <div className="text-[10px] font-display font-bold tracking-widest text-slate-400 uppercase mb-1">
                3D Hardpoint Modules
              </div>
              {VEHICLE_ATTACHMENTS.map((att) => {
                const unlocked = cfg.unlockedAttachments.includes(att.id);
                const equipped = cfg.equippedAttachments.includes(att.id);
                const canAfford = hud.credits >= att.cost;
                return (
                  <button
                    key={att.id}
                    type="button"
                    disabled={!unlocked && !canAfford}
                    onClick={() => onToggleAttachment(att.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      equipped
                        ? 'bg-emerald-500/15 border-emerald-400/70'
                        : 'bg-slate-900 border-white/10 hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white leading-tight">
                        {att.name}
                      </span>
                      {equipped ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-display font-bold text-emerald-300 shrink-0">
                          <Check className="w-3 h-3" /> ON
                        </span>
                      ) : unlocked ? (
                        <span className="text-[10px] font-display font-bold text-cyan-300 shrink-0">
                          MOUNT
                        </span>
                      ) : (
                        <span className="text-[10px] font-display font-bold text-amber-300 tabular-nums shrink-0">
                          {att.cost} CR
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{att.tagline}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display text-xs font-bold tracking-widest uppercase cursor-pointer"
        >
          Exit Mod Bay
        </button>
      </aside>
    </div>
  );
};
