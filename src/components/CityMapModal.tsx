import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Crosshair, Plus, Minus, Navigation, Trash2 } from 'lucide-react';
import type { AutopilotDestination, MinimapData } from '../game/types';

interface CityMapModalProps {
  getData: () => MinimapData | null;
  onClose: () => void;
  onSetDestination: (dest: AutopilotDestination) => void;
  onClearRoute: () => void;
}

type SelectedPoint = {
  x: number;
  z: number;
  y: number;
  label: string;
  subtitle: string;
  color: string;
  isPad?: boolean;
};

const DISTRICTS: { x: number; z: number; name: string }[] = [
  { x: 0, z: -260, name: 'DOWNTOWN CORE' },
  { x: 220, z: -40, name: 'HARBOR EAST' },
  { x: -240, z: -40, name: 'INDUSTRIAL WEST' },
  { x: 110, z: 165, name: 'AEGIS HEIGHTS' },
  { x: -165, z: 155, name: 'UNDERWORLD WEST' },
  { x: 0, z: 392, name: 'BORDER HIGHWAY' },
];

export const CityMapModal: React.FC<CityMapModalProps> = ({
  getData,
  onClose,
  onSetDestination,
  onClearRoute,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const viewRef = useRef({ cx: 0, cz: 40, zoom: 0.72 });
  const dragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 });
  const [selected, setSelected] = useState<SelectedPoint | null>(null);
  const [filters, setFilters] = useState({
    pads: true,
    spots: true,
    jetpack: true,
    police: true,
    shards: true,
  });

  // Center on player when opened
  useEffect(() => {
    const d = getData();
    if (d) {
      viewRef.current.cx = d.playerX;
      viewRef.current.cz = d.playerZ;
    }
  }, [getData]);

  // Close with Escape (M hotkey is toggled at App level)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const worldToScreen = (
    wx: number,
    wz: number,
    w: number,
    h: number,
    baseScale: number
  ): [number, number] => {
    const v = viewRef.current;
    const s = baseScale * v.zoom;
    return [w * 0.5 + (wx - v.cx) * s, h * 0.5 + (wz - v.cz) * s];
  };

  const screenToWorld = (
    sx: number,
    sy: number,
    w: number,
    h: number,
    baseScale: number
  ): [number, number] => {
    const v = viewRef.current;
    const s = baseScale * v.zoom;
    return [v.cx + (sx - w * 0.5) / s, v.cz + (sy - h * 0.5) / s];
  };

  // Live animated canvas render
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      const data = getData();
      if (canvas && wrap && data) {
        const rect = wrap.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(200, Math.floor(rect.width * dpr));
        const targetH = Math.max(200, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const w = rect.width;
          const h = rect.height;
          const baseScale = Math.min(w, h) / 760;
          const scale = baseScale * viewRef.current.zoom;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);

          // Deep tactical dark-slate backdrop
          ctx.fillStyle = '#060c18';
          ctx.fillRect(0, 0, w, h);

          // World 200m coordinate grid
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.lineWidth = 1;
          for (let g = -800; g <= 800; g += 200) {
            const [gx] = worldToScreen(g, 0, w, h, baseScale);
            const [, gz] = worldToScreen(0, g, w, h, baseScale);
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, gz);
            ctx.lineTo(w, gz);
            ctx.stroke();
          }

          // Outer city perimeter border frame
          const [blX, blZ] = worldToScreen(-560, -560, w, h, baseScale);
          const [trX, trZ] = worldToScreen(560, 560, w, h, baseScale);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(blX, blZ, trX - blX, trZ - blZ);

          // Road avenues
          if (data.roadCoords && data.roadCoords.length > 0) {
            ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
            ctx.lineWidth = Math.max(2, 18 * scale);
            for (const rc of data.roadCoords) {
              const [rx] = worldToScreen(rc, 0, w, h, baseScale);
              ctx.beginPath();
              ctx.moveTo(rx, 0);
              ctx.lineTo(rx, h);
              ctx.stroke();
              const [, rz] = worldToScreen(0, rc, w, h, baseScale);
              ctx.beginPath();
              ctx.moveTo(0, rz);
              ctx.lineTo(w, rz);
              ctx.stroke();
            }
          }

          // South Highway leading out to Border Gate 04 & Prologue Staging Bay
          const [hwX, hwY0] = worldToScreen(0, 120, w, h, baseScale);
          const [, hwY1] = worldToScreen(0, 460, w, h, baseScale);
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.34)';
          ctx.lineWidth = Math.max(4, 24 * scale);
          ctx.beginPath();
          ctx.moveTo(hwX, hwY0);
          ctx.lineTo(hwX, hwY1);
          ctx.stroke();

          // Buildings & towers
          ctx.fillStyle = 'rgba(51, 65, 85, 0.65)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = 0.75;
          for (const b of data.buildings) {
            if (b.isBridge) continue;
            const [bx, bz] = worldToScreen(b.x, b.z, w, h, baseScale);
            const bw = b.w * scale;
            const bd = b.d * scale;
            if (bx + bw < 0 || bx - bw > w || bz + bd < 0 || bz - bd > h) continue;
            ctx.fillRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
            ctx.strokeRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
          }

          // Elevated sky-bridges (cyan translucent decks)
          ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
          for (const b of data.buildings) {
            if (!b.isBridge) continue;
            const [bx, bz] = worldToScreen(b.x, b.z, w, h, baseScale);
            const bw = b.w * scale;
            const bd = b.d * scale;
            ctx.fillRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
          }

          // Subtle district names
          ctx.font = '700 10px Oxanium, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
          for (const dist of DISTRICTS) {
            const [dx, dz] = worldToScreen(dist.x, dist.z, w, h, baseScale);
            ctx.fillText(dist.name, dx, dz);
          }

          // Dynamic blips (shards, taxis, police interceptors, scanned targets)
          for (const blip of data.blips) {
            if (blip.kind === 'shard' && !filters.shards) continue;
            if (blip.kind === 'interceptor' && !filters.police) continue;
            if (blip.kind === 'pad' || blip.kind === 'safehouse' || blip.kind === 'target') continue;
            const [bx, bz] = worldToScreen(blip.x, blip.z, w, h, baseScale);
            if (bx < -20 || bx > w + 20 || bz < -20 || bz > h + 20) continue;

            if (blip.kind === 'shard') {
              ctx.fillStyle = blip.color;
              ctx.beginPath();
              ctx.arc(bx, bz, 3, 0, Math.PI * 2);
              ctx.fill();
            } else if (blip.kind === 'taxi') {
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(bx - 2, bz - 2, 4, 4);
            } else if (blip.kind === 'interceptor') {
              ctx.fillStyle = pulse > 0.5 ? '#ef4444' : '#38bdf8';
              ctx.beginPath();
              ctx.arc(bx, bz, 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            } else {
              ctx.fillStyle = blip.color;
              ctx.beginPath();
              ctx.arc(bx, bz, 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Autopilot route dashed line
          if (data.autopilotTarget) {
            const [px, pz] = worldToScreen(data.playerX, data.playerZ, w, h, baseScale);
            const [tx, tz] = worldToScreen(data.autopilotTarget.x, data.autopilotTarget.z, w, h, baseScale);
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(px, pz);
            ctx.lineTo(tx, tz);
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(tx, tz, 9 + pulse * 3, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Labeled landmark points (Safe House, Hangar Club, Pads, Spots, Jetpack Stalls, Boost Lots, Border)
          const pts = data.mapPoints ?? [];
          for (const pt of pts) {
            if (pt.kind === 'pad' && !filters.pads) continue;
            if (pt.kind === 'spot' && !filters.spots) continue;
            if (pt.kind === 'jetpack' && !filters.jetpack) continue;
            const [mx, my] = worldToScreen(pt.x, pt.z, w, h, baseScale);
            if (mx < -60 || mx > w + 60 || my < -60 || my > h + 60) continue;

            const isSelected = selected && Math.hypot(selected.x - pt.x, selected.z - pt.z) < 4;

            if (pt.kind === 'safehouse' || pt.kind === 'club' || pt.kind === 'boost' || pt.kind === 'mission') {
              ctx.beginPath();
              ctx.arc(mx, my, (pt.kind === 'boost' || pt.kind === 'mission' ? 12 : 10) + pulse * 3, 0, Math.PI * 2);
              ctx.fillStyle = `${pt.color}33`;
              ctx.fill();
            }

            if (isSelected) {
              ctx.beginPath();
              ctx.arc(mx, my, 13, 0, Math.PI * 2);
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            ctx.fillStyle = pt.color;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;

            if (pt.kind === 'safehouse') {
              ctx.save();
              ctx.translate(mx, my);
              ctx.rotate(Math.PI * 0.25);
              ctx.fillRect(-6, -6, 12, 12);
              ctx.strokeRect(-6, -6, 12, 12);
              ctx.restore();
            } else if (pt.kind === 'jetpack') {
              ctx.beginPath();
              ctx.moveTo(mx, my - 6);
              ctx.lineTo(mx + 5.5, my + 4.5);
              ctx.lineTo(mx - 5.5, my + 4.5);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else if (pt.kind === 'border') {
              ctx.fillRect(mx - 9, my - 3.5, 18, 7);
              ctx.strokeRect(mx - 9, my - 3.5, 18, 7);
            } else if (pt.kind === 'spot') {
              ctx.fillRect(mx - 4.5, my - 4.5, 9, 9);
              ctx.strokeRect(mx - 4.5, my - 4.5, 9, 9);
            } else {
              ctx.beginPath();
              ctx.arc(mx, my, pt.kind === 'club' || pt.kind === 'boost' || pt.kind === 'mission' ? 6.5 : 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            // Crisp readable label pills for major points (or all when zoomed in)
            const showLabel =
              pt.kind === 'safehouse' ||
              pt.kind === 'club' ||
              pt.kind === 'border' ||
              pt.kind === 'boost' ||
              pt.kind === 'mission' ||
              viewRef.current.zoom >= 0.95 ||
              isSelected;
            if (showLabel) {
              ctx.font = '700 10px Oxanium, system-ui, sans-serif';
              const tw = ctx.measureText(pt.label).width;
              ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
              ctx.fillRect(mx - tw * 0.5 - 4, my + 9, tw + 8, 14);
              ctx.fillStyle = '#f8fafc';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(pt.label, mx, my + 16);
            }
          }

          // Live Player Heading Cone + Arrow
          const [plX, plY] = worldToScreen(data.playerX, data.playerZ, w, h, baseScale);
          ctx.save();
          ctx.translate(plX, plY);
          ctx.rotate(-data.headingRad);
          // Vision cone
          const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
          coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
          coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = coneGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 42, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
          ctx.closePath();
          ctx.fill();

          // Player arrow
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(7, 7);
          ctx.lineTo(0, 3.5);
          ctx.lineTo(-7, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [getData, filters, selected]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !wrapRef.current) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    const rect = wrapRef.current.getBoundingClientRect();
    const baseScale = Math.min(rect.width, rect.height) / 760;
    const scale = baseScale * viewRef.current.zoom;
    viewRef.current.cx -= dx / scale;
    viewRef.current.cz -= dy / scale;
  };

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const wasClick = dragRef.current.active && !dragRef.current.moved;
      dragRef.current.active = false;
      if (!wasClick || !wrapRef.current) return;

      const data = getData();
      if (!data) return;
      const rect = wrapRef.current.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const baseScale = Math.min(rect.width, rect.height) / 760;

      // Hit-test nearby labeled landmark first
      let best: SelectedPoint | null = null;
      let bestDist = 24;
      for (const pt of data.mapPoints ?? []) {
        const [mx, my] = worldToScreen(pt.x, pt.z, rect.width, rect.height, baseScale);
        const d = Math.hypot(sx - mx, sy - my);
        if (d < bestDist) {
          bestDist = d;
          best = {
            x: pt.x,
            z: pt.z,
            y: pt.y ?? 42,
            label: pt.label,
            subtitle: pt.subtitle ?? 'Landmark',
            color: pt.color,
            isPad: pt.kind === 'safehouse' || pt.kind === 'pad' || pt.kind === 'club',
          };
        }
      }
      if (best) {
        setSelected(best);
      } else {
        const [wx, wz] = screenToWorld(sx, sy, rect.width, rect.height, baseScale);
        setSelected({
          x: Math.round(wx),
          z: Math.round(wz),
          y: 65,
          label: 'CUSTOM PIN',
          subtitle: `${Math.round(wx)}m, ${Math.round(wz)}m`,
          color: '#fbbf24',
          isPad: false,
        });
      }
    },
    [getData]
  );

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    viewRef.current.zoom = Math.max(0.42, Math.min(3.4, viewRef.current.zoom * factor));
  };

  const liveData = getData();
  const distToSelected =
    selected && liveData
      ? Math.round(Math.hypot(selected.x - liveData.playerX, selected.z - liveData.playerZ))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col p-3 sm:p-5 select-none pointer-events-auto"
      role="dialog"
      aria-label="City Map"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div>
          <div className="font-display text-sm sm:text-base font-bold tracking-widest text-sky-300">
            NEO-HORIZON CITY MAP
          </div>
          <div className="text-[11px] text-slate-400">
            Drag to pan · Tap any landmark or road to set GPS waypoint · [M] / [ESC] to close
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer"
          aria-label="Close map"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 py-2">
        {(
          [
            ['pads', 'PADS', '#38bdf8'],
            ['spots', 'SPOTS', '#a78bfa'],
            ['jetpack', 'JETPACK', '#2dd4bf'],
            ['police', 'POLICE', '#ef4444'],
            ['shards', 'SHARDS', '#4ade80'],
          ] as const
        ).map(([key, label, col]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilters((f) => ({ ...f, [key]: !f[key] }))}
            className={`px-2.5 py-1 rounded text-[10px] font-display font-bold tracking-wider border cursor-pointer transition ${
              filters[key]
                ? 'bg-slate-800/90 border-white/30 text-white'
                : 'bg-slate-950/60 border-white/10 text-slate-500'
            }`}
          >
            <span
              className="inline-block w-2 h-2 rounded-full mr-1.5"
              style={{ backgroundColor: filters[key] ? col : '#475569' }}
            />
            {label}
          </button>
        ))}

        {liveData?.autopilotTarget && (
          <button
            type="button"
            onClick={onClearRoute}
            className="ml-auto px-2.5 py-1 rounded text-[10px] font-display font-bold tracking-wider bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" /> CLEAR ROUTE
          </button>
        )}
      </div>

      {/* Main Interactive Map Canvas */}
      <div
        ref={wrapRef}
        className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-sky-400/25 bg-[#060c18]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
          onWheel={handleWheel}
          className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Zoom & Center Controls */}
        <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => {
              viewRef.current.zoom = Math.min(3.4, viewRef.current.zoom * 1.28);
            }}
            className="h-9 w-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            aria-label="Zoom in"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              viewRef.current.zoom = Math.max(0.42, viewRef.current.zoom * 0.78);
            }}
            className="h-9 w-9 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center cursor-pointer"
            aria-label="Zoom out"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const d = getData();
              if (d) {
                viewRef.current.cx = d.playerX;
                viewRef.current.cz = d.playerZ;
              }
            }}
            className="h-9 w-9 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/40 text-sky-200 flex items-center justify-center cursor-pointer"
            aria-label="Center on player"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Waypoint Action Card */}
        {selected && (
          <div className="absolute left-3 bottom-3 right-14 sm:right-auto sm:w-72 rounded-xl bg-slate-950/92 border border-white/20 p-3 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div
                  className="font-display text-xs font-bold tracking-wider"
                  style={{ color: selected.color }}
                >
                  {selected.label}
                </div>
                <div className="text-[11px] text-slate-300">
                  {selected.subtitle} · {distToSelected}m away
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss selection"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onSetDestination({
                  name: selected.label,
                  x: selected.x,
                  y: selected.y,
                  z: selected.z,
                  isPad: selected.isPad,
                  source: 'map',
                });
                onClose();
              }}
              className="mt-2.5 w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" /> SET GPS WAYPOINT
            </button>
          </div>
        )}
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 text-[10px] font-display tracking-wider text-slate-400">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rotate-45 bg-cyan-400 inline-block" /> SAFE HOUSE</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400 inline-block" /> HANGAR CLUB</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> MISSION / BOOST</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> ROUTE / TAXI</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-orange-400 inline-block" /> BORDER GATE</span>
      </div>
    </div>
  );
};
