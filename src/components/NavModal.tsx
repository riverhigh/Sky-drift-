import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, MapPin, Navigation, X } from 'lucide-react';
import type { AutopilotDestination, HudSnapshot, LandmarkEntry, MinimapData } from '../game/types';

interface NavModalProps {
  hud: HudSnapshot;
  getMinimapData: () => MinimapData | null;
  onClose: () => void;
  onSetDestination: (dest: AutopilotDestination) => void;
  onSelectSafeHouse: () => void;
  onSelectNearestPad: () => void;
  onSelectMission: () => void;
  onClearRoute: () => void;
}

const MAP_LIMIT = 800;

function parseCoordinates(raw: string): { x: number; y?: number; z: number } | null {
  const cleaned = raw.trim().replace(/[()[\]]/g, '');
  const parts = cleaned.split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== 2 && parts.length !== 3) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return { x: nums[0], z: nums[1] };
  return { x: nums[0], y: nums[1], z: nums[2] };
}

export const NavModal: React.FC<NavModalProps> = ({
  hud,
  getMinimapData,
  onClose,
  onSetDestination,
  onSelectSafeHouse,
  onSelectNearestPad,
  onSelectMission,
  onClearRoute,
}) => {
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ x: number; z: number; name: string } | null>(
    hud.autopilotDestPos ? { x: hud.autopilotDestPos.x, z: hud.autopilotDestPos.z, name: hud.autopilotDestName } : null
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const matches = useMemo<LandmarkEntry[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return hud.landmarks.slice(0, 6);
    if (parseCoordinates(query)) return [];
    return hud.landmarks
      .filter((lm) => {
        const hay = `${lm.name} ${lm.district} ${(lm.tags ?? []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [query, hud.landmarks]);

  // Draw crisp interactive 1600m x 1600m city radar map
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const data = getMinimapData();
    const w = canvas.width;
    const h = canvas.height;
    const pad = 12;
    const scale = (Math.min(w, h) - pad * 2) / (MAP_LIMIT * 2);
    const toCX = (wx: number) => w * 0.5 + wx * scale;
    const toCY = (wz: number) => h * 0.5 + wz * scale;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070e1c';
    ctx.fillRect(0, 0, w, h);

    // Coordinate grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let g = -600; g <= 600; g += 200) {
      ctx.beginPath();
      ctx.moveTo(toCX(g), pad);
      ctx.lineTo(toCX(g), h - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pad, toCY(g));
      ctx.lineTo(w - pad, toCY(g));
      ctx.stroke();
    }

    // Valid 1600x1600 border
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(toCX(-MAP_LIMIT), toCY(-MAP_LIMIT), MAP_LIMIT * 2 * scale, MAP_LIMIT * 2 * scale);

    // Buildings
    if (data) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.38)';
      for (let i = 0; i < data.buildings.length; i++) {
        const b = data.buildings[i];
        const bw = Math.max(2, b.w * scale);
        const bd = Math.max(2, b.d * scale);
        ctx.fillRect(toCX(b.x) - bw * 0.5, toCY(b.z) - bd * 0.5, bw, bd);
      }
    }

    // Landmarks & Pads
    for (const lm of hud.landmarks) {
      const lx = toCX(lm.x);
      const ly = toCY(lm.z);
      const isHome = lm.id === 'safehouse';
      ctx.beginPath();
      ctx.arc(lx, ly, isHome ? 4.5 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isHome ? '#22d3ee' : lm.isPad ? '#34d399' : '#fbbf24';
      ctx.fill();
    }

    // Route dashed line & target marker
    if (data && picked) {
      const px = toCX(data.playerX);
      const py = toCY(data.playerZ);
      const tx = toCX(picked.x);
      const ty = toCY(picked.z);
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
    }

    // Player indicator
    if (data) {
      ctx.save();
      ctx.translate(toCX(data.playerX), toCY(data.playerZ));
      ctx.rotate(-data.headingRad);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 4.5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-4.5, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Subtle axis label
    ctx.fillStyle = 'rgba(148,163,184,0.6)';
    ctx.font = '600 10px Oxanium, system-ui, sans-serif';
    ctx.fillText('N', w * 0.5 - 3, pad + 10);
    ctx.fillText('1600m × 1600m', pad + 4, h - pad - 4);
  }, [getMinimapData, hud.landmarks, picked]);

  const handleMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const pad = 12;
    const scale = (Math.min(canvas.width, canvas.height) - pad * 2) / (MAP_LIMIT * 2);
    const wx = Math.round(Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, (px - canvas.width * 0.5) / scale)));
    const wz = Math.round(Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, (py - canvas.height * 0.5) / scale)));
    setError(null);
    const label = `Pin (${wx}, ${wz})`;
    setPicked({ x: wx, z: wz, name: label });
    onSetDestination({ name: label, x: wx, y: 155, z: wz, source: 'map' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) {
      setError('Enter a landmark name or X, Z coordinates.');
      return;
    }
    const coords = parseCoordinates(raw);
    if (coords) {
      const outOfBounds = Math.abs(coords.x) > MAP_LIMIT || Math.abs(coords.z) > MAP_LIMIT;
      const cx = Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, Math.round(coords.x)));
      const cz = Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, Math.round(coords.z)));
      const cy = coords.y !== undefined ? Math.max(18, Math.min(440, Math.round(coords.y))) : 155;
      if (outOfBounds) {
        setError(`Clamped inside ±${MAP_LIMIT}m city bounds (${cx}, ${cz}).`);
      } else {
        setError(null);
      }
      const name = `Coord ${cx}, ${cz}`;
      setPicked({ x: cx, z: cz, name });
      onSetDestination({ name, x: cx, y: cy, z: cz, source: 'custom' });
      return;
    }

    if (matches.length > 0) {
      const best = matches[0];
      setError(null);
      setPicked({ x: best.x, z: best.z, name: best.name });
      onSetDestination({
        name: best.name,
        x: best.x,
        y: best.y,
        z: best.z,
        isPad: best.isPad,
        district: best.district,
        source: 'preset',
      });
      return;
    }
    setError('No matching landmark. Try "SAFE-01", "Solara", or "120, -240".');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="w-[min(820px,95vw)] max-h-[88vh] flex flex-col rounded-xl bg-slate-950/96 border border-cyan-400/30 p-3 sm:p-3.5 text-slate-100 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5">
              <h2 className="font-display text-sm font-bold tracking-wider uppercase text-white leading-tight whitespace-nowrap">
                Autopilot Navigation
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {hud.switches.autopilot && hud.autopilotDestName
                  ? `${hud.autopilotPhase.toUpperCase()} → ${hud.autopilotDestName} (${Math.round(hud.autopilotDestDist)}m)`
                  : 'Enter landmark, coordinates, or tap radar'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1.08fr_1fr] gap-3 flex-1 min-h-0 overflow-y-auto">
          {/* Left column: Interactive Tap-to-Set Radar */}
          <div className="flex flex-col gap-1.5 min-h-0">
            <div className="relative rounded-lg overflow-hidden border border-white/15 bg-slate-900">
              <canvas
                ref={canvasRef}
                width={420}
                height={210}
                onClick={handleMapClick}
                className="w-full aspect-[2/1] max-h-[245px] block cursor-crosshair"
                title="Tap anywhere on radar to set autopilot waypoint"
              />
              <div className="absolute top-1.5 right-2 text-[10px] font-display text-sky-200/85 bg-slate-950/65 px-1.5 py-0.5 rounded pointer-events-none">
                TAP TO PIN
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 shrink-0 px-0.5">
              <span className="flex items-center gap-1 truncate">
                <Navigation className="w-3 h-3 text-amber-300 shrink-0" />
                Steer or drag throttle to override
              </span>
              <span className="font-display tabular-nums shrink-0 ml-2 text-cyan-200/80">
                {picked ? `${picked.x}, ${picked.z}` : 'FREE'}
              </span>
            </div>
          </div>

          {/* Right column: Search, Quick Chips & Landmarks */}
          <div className="flex flex-col gap-2 min-h-0">
            <form onSubmit={handleSubmit} className="flex gap-1.5 shrink-0">
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setError(null);
                }}
                placeholder="SAFE-01, Solara, or 120, -240"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 focus:border-sky-400 outline-none text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                GO
              </button>
            </form>

            {error && (
              <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-md px-2.5 py-1 shrink-0">
                {error}
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onSelectSafeHouse}
                className="py-1.5 px-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-cyan-400/35 text-[10px] font-display font-bold text-cyan-200 cursor-pointer"
              >
                SAFE-01
              </button>
              <button
                type="button"
                onClick={onSelectNearestPad}
                className="py-1.5 px-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-emerald-400/35 text-[10px] font-display font-bold text-emerald-200 cursor-pointer"
              >
                NEAR PAD
              </button>
              <button
                type="button"
                onClick={onSelectMission}
                className="py-1.5 px-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-amber-400/35 text-[10px] font-display font-bold text-amber-200 cursor-pointer"
              >
                MISSION
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicked(null);
                  onClearRoute();
                }}
                className="py-1.5 px-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-[10px] font-display font-bold text-slate-300 cursor-pointer"
              >
                CLEAR
              </button>
            </div>

            {matches.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 flex-1 min-h-[84px]">
                {matches.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => {
                      setError(null);
                      setPicked({ x: lm.x, z: lm.z, name: lm.name });
                      onSetDestination({
                        name: lm.name,
                        x: lm.x,
                        y: lm.y,
                        z: lm.z,
                        isPad: lm.isPad,
                        district: lm.district,
                        source: 'preset',
                      });
                    }}
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/10 hover:border-sky-400/40 text-left cursor-pointer h-fit"
                  >
                    <MapPin className={`w-3 h-3 shrink-0 ${lm.isPad ? 'text-emerald-300' : 'text-amber-300'}`} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white truncate">{lm.name}</div>
                      <div className="text-[9px] text-slate-400 truncate">{lm.district}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
